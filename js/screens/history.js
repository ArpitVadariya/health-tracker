import { db } from '../db.js';
import { $, detailList, el, icon } from '../ui.js';
import { DAILY_COLUMNS } from '../backup.js';
import {
  addMonths, formatDate, formatSleep, formatTime, periodDates, toDateString, withComputed,
} from '../logic.js';

let view = 'cards';
let tableMonth = toDateString().slice(0, 7);

// The sheet columns after Date. Meals and remarks may wrap onto several lines.
const COLUMNS = DAILY_COLUMNS.slice(1);
const WRAPPED = new Set(['Breakfast', 'Lunch', 'Snacks', 'Dinner', 'Remarks', 'Health Note']);

/** One row for every day of the month, blank where nothing was recorded. */
function drawTable(records) {
  const byDate = new Map(records.map((r) => [r.date, r]));
  $('#table-label').textContent = new Date(`${tableMonth}-01T00:00:00`)
    .toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const header = el('tr', {}, el('th', {}, 'Date'), ...COLUMNS.map(([title]) => el('th', {}, title)));
  const rows = periodDates('month', `${tableMonth}-01`).map((date) => {
    const record = byDate.get(date);
    const day = new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', weekday: 'short' });
    return el('tr', {}, el('th', {}, el('a', { href: `#entry?date=${date}` }, day)), ...COLUMNS.map(([title, read]) => {
      let value = record ? read(record) : '';
      if (record && title === 'Sleep Hours') value = formatSleep(record.sleepHours);
      if (record && (title === 'Wake Up' || title === 'Bedtime')) value = formatTime(value);
      return el('td', WRAPPED.has(title) && value ? { class: 'wrap' } : {}, String(value ?? ''));
    }));
  });
  $('#sheet').replaceChildren(el('thead', {}, header), el('tbody', {}, ...rows));
}

const card = (href, title, chips, details) =>
  el('a', { class: 'card record', href }, el('strong', {}, title),
    el('div', { class: 'chips' }, ...chips.map(([name, text]) => el('span', {}, icon(name), text))),
    ...(details ? [details] : []));

export function init() {
  for (const button of document.querySelectorAll('[data-view]')) {
    button.addEventListener('click', () => {
      view = button.dataset.view;
      show();
    });
  }
  const move = (step) => {
    tableMonth = addMonths(tableMonth, step);
    show();
  };
  $('#table-prev').addEventListener('click', () => move(-1));
  $('#table-next').addEventListener('click', () => move(1));
  const month = $('#history-month');
  const from = $('#history-from');
  const to = $('#history-to');
  month.addEventListener('change', () => {
    const dates = month.value ? periodDates('month', `${month.value}-01`) : [''];
    from.value = dates[0];
    to.value = dates.at(-1);
    show();
  });
  for (const input of [from, to]) {
    input.addEventListener('change', () => {
      month.value = '';
      show();
    });
  }
  $('#history-clear').addEventListener('click', () => {
    month.value = from.value = to.value = '';
    show();
  });
}

export async function show() {
  const from = $('#history-from').value;
  const to = $('#history-to').value;
  const [records, monthly] = await Promise.all([db.getAll('daily'), db.getAll('monthly')]);
  for (const button of document.querySelectorAll('[data-view]')) {
    button.setAttribute('aria-pressed', button.dataset.view === view);
  }
  $('#history-table').hidden = view !== 'table';
  $('#history-cards').hidden = view !== 'cards';
  const computed = withComputed(records);
  if (view === 'table') drawTable(computed);
  const matching = computed
    .filter((r) => (!from || r.date >= from) && (!to || r.date <= to))
    .reverse();

  $('#history-count').textContent = matching.length === 1 ? '1 record' : `${matching.length} records`;
  $('#history-list').replaceChildren(...matching.map((r) => card(
    `#entry?date=${r.date}`,
    formatDate(r.date),
    [
      ['moon', formatSleep(r.sleepHours)],
      ['drop', r.waterLitres == null ? '—' : `${r.waterLitres} L`],
      ['cup', `${r.teaTotal}`],
      ['exercise', r.exercise ? 'Done' : 'No'],
    ],
    detailList(r),
  )));
  $('#history-monthly').replaceChildren(...monthly.reverse().map((m) => card(
    `#entry?month=${m.month}`,
    formatDate(m.measuredOn),
    [
      ['scale', `${m.weightKg ?? '—'} kg`],
      m.waistCm && ['note', `Waist ${m.waistCm} cm`],
      m.bloodPressure && ['note', `BP ${m.bloodPressure}`],
      m.bloodSugar && ['note', `Sugar ${m.bloodSugar}`],
    ].filter(Boolean),
  )));
}
