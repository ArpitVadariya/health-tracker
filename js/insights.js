// Score, streaks, summaries and patterns. Pure: no DOM, no database.
// Every function takes records that already have sleepHours and teaTotal (see withComputed).
import { addDays, formatSleep, summarize } from './logic.js';

export const DEFAULT_PROFILE = { sleepGoal: 8, waterGoal: 3, teaLimit: 2, heightCm: null };

const share = (value, goal) => (value === null || value === undefined ? 0 : Math.min(value / goal, 1));
const round = (value, places = 1) => Math.round(value * 10 ** places) / 10 ** places;

/** 0 to 100: sleep 30, water 30, exercise 25, tea 15. Each cup over the limit costs 5. */
export function dailyScore(record, profile = DEFAULT_PROFILE) {
  if (!record) return null;
  const tea = Math.max(0, 15 - 5 * Math.max(0, record.teaTotal - profile.teaLimit));
  return Math.round(30 * share(record.sleepHours, profile.sleepGoal)
    + 30 * share(record.waterLitres, profile.waterGoal)
    + (record.exercise ? 25 : 0)
    + tea);
}

/** Days in a row that pass `met`. Today not passing yet does not break the run. */
export function streak(records, today, met) {
  const byDate = new Map(records.map((r) => [r.date, r]));
  const passes = (date) => byDate.has(date) && met(byDate.get(date));
  let date = passes(today) ? today : addDays(today, -1);
  let days = 0;
  for (; passes(date); date = addDays(date, -1)) days += 1;
  return days;
}

/** The last 7 days compared with the 7 before them, as short sentences. */
export function weeklySummary(records, today) {
  const between = (from, to) => records.filter((r) => r.date >= addDays(today, from) && r.date <= addDays(today, to));
  const now = between(-6, 0);
  const before = between(-13, -7);
  if (!now.length || !before.length) return [];
  const a = summarize(now);
  const b = summarize(before);
  const change = (name, difference, smallest, amount) => {
    if (Math.abs(difference) < smallest) return `${name} is about the same`;
    return `${name} is ${difference > 0 ? 'up' : 'down'} ${amount(Math.abs(difference))}`;
  };
  const lines = [];
  if (a.avgSleep !== null && b.avgSleep !== null) {
    lines.push(change('Sleep', a.avgSleep - b.avgSleep, 0.25, (h) => `${Math.round(h * 60)} minutes a night`));
  }
  if (a.avgWater !== null && b.avgWater !== null) {
    lines.push(change('Water', a.avgWater - b.avgWater, 0.2, (l) => `${round(l)} L a day`));
  }
  lines.push(change('Tea/Coffee', a.teaTotal / a.days - b.teaTotal / b.days, 0.5, (c) => `${round(c)} cups a day`));
  lines.push(`Exercise on ${a.exerciseDays} days, ${b.exerciseDays} the week before`);
  return lines;
}

/** Change between the two latest monthly measurements, and BMI when height is known. */
export function bodyTrends(monthly, heightCm) {
  const sorted = [...monthly].sort((a, b) => a.month.localeCompare(b.month));
  const trend = (field) => {
    const known = sorted.filter((m) => typeof m[field] === 'number');
    if (!known.length) return null;
    const latest = known.at(-1);
    const previous = known.at(-2);
    return {
      value: latest[field],
      month: latest.month,
      change: previous ? round(latest[field] - previous[field]) : null,
      since: previous?.month ?? null,
    };
  };
  const weight = trend('weightKg');
  const bmi = weight && heightCm > 0 ? round(weight.value / (heightCm / 100) ** 2) : null;
  return { weight, waist: trend('waistCm'), bmi };
}

const MINIMUM_DAYS = 3;
const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length;

/** Differences seen in the records. Each side needs a few days, and small differences are ignored. */
export function patterns(records) {
  const byDate = new Map(records.map((r) => [r.date, r]));
  const found = [];
  const compare = (test, measure, smallest, sentence) => {
    const yes = [];
    const no = [];
    for (const record of records) {
      const value = measure(record);
      if (value !== null && value !== undefined) (test(record) ? yes : no).push(value);
    }
    if (yes.length < MINIMUM_DAYS || no.length < MINIMUM_DAYS) return;
    const difference = mean(yes) - mean(no);
    if (Math.abs(difference) >= smallest) found.push(sentence(difference));
  };
  // What happened on a day is compared with the sleep that followed it.
  const nextSleep = (record) => byDate.get(addDays(record.date, 1))?.sleepHours;
  const sleepSentence = (when) => (d) =>
    `You sleep ${formatSleep(Math.abs(d)).replace(/^0h /, '')} ${d > 0 ? 'more' : 'less'} ${when}.`;

  compare((r) => r.teaTotal >= 4, nextSleep, 0.25, sleepSentence('after days with 4 or more teas'));
  compare((r) => r.exercise, nextSleep, 0.25, sleepSentence('after days you exercise'));
  compare((r) => Boolean(r.healthType), (r) => r.waterLitres, 0.25,
    (d) => `On days with a health problem you drink ${round(Math.abs(d))} L ${d > 0 ? 'more' : 'less'} water.`);
  compare((r) => Boolean(r.healthType), (r) => r.sleepHours, 0.25, sleepSentence('before days with a health problem'));
  return found;
}
