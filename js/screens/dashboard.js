import { db } from '../db.js';
import { $, countUp, detailList, el, icon, ring } from '../ui.js';
import { DEFAULT_PROFILE, dailyScore, streak, weeklySummary } from '../insights.js';
import { addDays, backupDue, formatDate, formatSleep, formatTime, toDateString, withComputed } from '../logic.js';

const banner = (message, href, action) =>
  el('div', { class: 'banner' }, el('span', {}, message), el('a', { class: 'button', href }, action));

export function lastBackupText(lastBackupAt) {
  return lastBackupAt ? `Last backup: ${formatDate(toDateString(new Date(lastBackupAt)))}` : 'No backup yet.';
}

export const loadProfile = async () => ({ ...DEFAULT_PROFILE, ...await db.getMeta('profile') });

const lines = (items, empty) => (items.length ? items : [empty]).map((text) => el('li', {}, text));

export function init() {
  const form = $('#profile-form');
  form.addEventListener('submit', (event) => event.preventDefault());
  form.addEventListener('change', async () => {
    const profile = {};
    for (const [name, fallback] of Object.entries(DEFAULT_PROFILE)) {
      const input = form.elements[name];
      // An empty or out-of-range value falls back to the default.
      profile[name] = input.value !== '' && input.checkValidity() ? Number(input.value) : fallback;
    }
    await db.setMeta('profile', profile);
    await show();
  });
}

export async function show() {
  const today = toDateString();
  const [records, monthly, lastBackupAt, profile] = await Promise.all([
    db.getAll('daily'), db.getAll('monthly'), db.getMeta('lastBackupAt'), loadProfile(),
  ]);
  const computed = withComputed(records);
  const record = computed.find((r) => r.date === today);

  const reminders = [];
  if (backupDue(lastBackupAt, records.length + monthly.length > 0)) {
    reminders.push(banner('No backup saved this month.', '#backup', 'Back up'));
  }
  if (!monthly.some((m) => m.month === today.slice(0, 7))) {
    reminders.push(banner("Add this month's weight.", `#entry?month=${today.slice(0, 7)}`, 'Add'));
  }
  $('#reminders').replaceChildren(...reminders);

  $('#dash-date').textContent = formatDate(today);
  const score = dailyScore(record, profile);
  const number = el('strong', {}, '—');
  const previousBedtime = records.find((r) => r.date === addDays(today, -1))?.bedtime;
  $('#dash-hero').replaceChildren(
    el('span', {}, "Today's score"),
    number,
    el('span', {}, score === null ? "Add today's entry to get a score" : 'out of 100'),
    el('span', {}, icon('moon'), record?.sleepHours
      ? `${formatSleep(record.sleepHours)}: ${formatTime(previousBedtime)} to ${formatTime(record.wakeUp)}`
      : "Sleep needs yesterday's bedtime and today's wake up"),
  );
  if (score !== null) countUp(number, score);

  const water = record?.waterLitres;
  const teas = record?.teaTotal;
  $('#dash-rings').replaceChildren(
    ring('moon', record?.sleepHours / profile.sleepGoal, formatSleep(record?.sleepHours), `of ${profile.sleepGoal}h`),
    ring('drop', water / profile.waterGoal, water == null ? '—' : `${water} L`, `of ${profile.waterGoal} L`),
    ring('exercise', record?.exercise ? 1 : 0, record ? (record.exercise ? 'Done' : 'No') : '—', 'Exercise'),
    ring('cup', teas / profile.teaLimit, record ? `${teas}` : '—', `limit ${profile.teaLimit}`),
  );
  // For tea a full ring means the limit is reached, which is not a success.
  $('#dash-rings').lastElementChild.className = teas > profile.teaLimit ? 'ring over' : 'ring';

  const streaks = [
    ['exercise', 'exercise', (r) => r.exercise],
    ['drop', 'water goal', (r) => r.waterLitres >= profile.waterGoal],
    ['edit', 'diary filled', () => true],
  ].map(([iconName, name, met]) => [iconName, name, streak(computed, today, met)]);
  $('#dash-streaks').replaceChildren(...streaks.map(([iconName, name, days]) =>
    el('span', {}, icon(iconName), `${days} ${days === 1 ? 'day' : 'days'} ${name}`)));

  $('#dash-week').replaceChildren(...lines(weeklySummary(computed, today),
    'Needs records from this week and last week to compare.'));

  $('#dash-details').replaceChildren(detailList(record) ?? 'Nothing recorded yet today.');
  $('#dash-action').textContent = record ? "Edit today's entry" : "Add today's entry";
  $('#dash-action').href = `#entry?date=${today}`;
  $('#dash-backup').textContent = lastBackupText(lastBackupAt);

  const form = $('#profile-form');
  for (const name of Object.keys(DEFAULT_PROFILE)) form.elements[name].value = profile[name] ?? '';
}
