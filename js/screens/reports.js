import { db } from '../db.js';
import { $, cssColor, el, tile } from '../ui.js';
import { bodyTrends, patterns } from '../insights.js';
import { loadProfile } from './dashboard.js';
import {
  addDays, addMonths, formatDate, formatSleep, periodDates, summarize, toDateString, withComputed,
} from '../logic.js';

let period = 'week';
let anchor = toDateString();
const charts = {};

function draw(id, type, labels, data, options = {}) {
  charts[id]?.destroy();
  const accent = cssColor('--accent');
  window.Chart.defaults.color = cssColor('--muted');
  window.Chart.defaults.borderColor = cssColor('--line');
  window.Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  charts[id] = new window.Chart($(`#chart-${id}`), {
    type,
    data: { labels, datasets: [{ data, backgroundColor: accent, borderColor: accent, borderRadius: 6, spanGaps: true }] },
    options: {
      animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 600 },
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: type === 'bar', ...options } },
    },
  });
}

export function init() {
  for (const button of document.querySelectorAll('[data-period]')) {
    button.addEventListener('click', () => {
      period = button.dataset.period;
      anchor = toDateString();
      show();
    });
  }
  const move = (step) => {
    if (period === 'week') anchor = addDays(anchor, step * 7);
    else anchor = `${addMonths(anchor.slice(0, 7), period === 'quarter' ? step * 3 : step)}-01`;
    show();
  };
  $('#report-prev').addEventListener('click', () => move(-1));
  $('#report-next').addEventListener('click', () => move(1));
}

const format = (date, options) => new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', options);

function periodLabel(dates) {
  if (period === 'week') return `${formatDate(dates[0])} – ${formatDate(dates[6])}`;
  if (period === 'month') return format(dates[0], { month: 'long', year: 'numeric' });
  return `${format(dates[0], { month: 'short' })} – ${format(dates.at(-1), { month: 'short', year: 'numeric' })}`;
}

const list = (items, empty) => (items.length ? items : [empty]).map((text) => el('li', {}, text));

function bodyLines({ weight, waist, bmi }, heightCm) {
  const line = (name, trend, unit) => {
    if (!trend) return null;
    const change = trend.change === null ? 'add another month to see the change'
      : trend.change === 0 ? `no change since ${trend.since}`
        : `${trend.change > 0 ? 'up' : 'down'} ${Math.abs(trend.change)} ${unit} since ${trend.since}`;
    return `${name} ${trend.value} ${unit}: ${change}`;
  };
  return [
    line('Weight', weight, 'kg'),
    line('Waist', waist, 'cm'),
    bmi !== null ? `BMI ${bmi} (Asian guideline for healthy: 18.5 to 22.9)`
      : weight && !heightCm ? 'Add your height on Home to see BMI' : null,
  ].filter(Boolean);
}

export async function show() {
  const [records, monthly] = await Promise.all([db.getAll('daily'), db.getAll('monthly')]);
  const computed = withComputed(records);
  const { heightCm } = await loadProfile();
  $('#report-body').replaceChildren(...list(bodyLines(bodyTrends(monthly, heightCm), heightCm),
    'Add your monthly weight on the Entry screen.'));
  $('#report-patterns').replaceChildren(...list(patterns(computed),
    'No clear pattern yet. A few weeks of records are needed.'));
  const byDate = new Map(computed.map((r) => [r.date, r]));
  const all = period === 'all';
  const dates = all ? computed.map((r) => r.date) : periodDates(period, anchor);
  const inPeriod = dates.map((date) => byDate.get(date));
  const found = inPeriod.filter(Boolean);
  const summary = summarize(found);

  for (const button of document.querySelectorAll('[data-period]')) {
    button.setAttribute('aria-pressed', button.dataset.period === period);
  }
  $('#report-nav').hidden = all;
  if (!all) $('#report-label').textContent = periodLabel(dates);
  $('#report-tiles').replaceChildren(
    tile('moon', 'Average sleep', formatSleep(summary.avgSleep)),
    tile('drop', 'Average water', summary.avgWater === null ? '—' : `${summary.avgWater} L`),
    tile('cup', 'Tea/Coffee total', summary.teaTotal),
    tile('exercise', 'Exercise days', `${summary.exerciseDays} of ${summary.days}`),
  );

  // Week and month show one bar per day; quarter and all show one bar per month.
  const byMonth = period === 'quarter' || all;
  let labels;
  let points;
  if (byMonth) {
    const months = [...new Set(dates.map((date) => date.slice(0, 7)))];
    labels = months.map((month) => format(`${month}-01`, { month: 'short', year: '2-digit' }));
    points = months.map((month) => {
      const rows = found.filter((r) => r.date.startsWith(month));
      if (!rows.length) return null;
      const total = summarize(rows);
      return {
        sleep: total.avgSleep,
        water: total.avgWater,
        tea: Math.round((total.teaTotal / total.days) * 10) / 10,
        exercise: total.exerciseDays,
      };
    });
  } else {
    labels = dates.map((date) => (period === 'week' ? format(date, { weekday: 'short' }) : Number(date.slice(8))));
    points = inPeriod.map((r) => r && {
      sleep: r.sleepHours, water: r.waterLitres, tea: r.teaTotal, exercise: Number(r.exercise),
    });
  }
  const series = (name) => points.map((point) => point?.[name] ?? null);

  $('#title-tea').textContent = byMonth ? 'Tea/Coffee (cups per day)' : 'Tea/Coffee (cups)';
  $('#title-exercise').textContent = byMonth ? 'Exercise (days)' : 'Exercise (1 = done)';
  draw('sleep', 'bar', labels, series('sleep'));
  draw('water', 'bar', labels, series('water'));
  draw('tea', 'bar', labels, series('tea'), byMonth ? {} : { ticks: { precision: 0 } });
  draw('exercise', 'bar', labels, series('exercise'),
    byMonth ? { ticks: { precision: 0 } } : { max: 1, ticks: { stepSize: 1 } });
  draw('weight', 'line', monthly.map((m) => m.month), monthly.map((m) => m.weightKg));
}
