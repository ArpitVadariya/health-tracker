import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../js/logic.js';
import { bodyTrends, dailyScore, patterns, streak, weeklySummary } from '../js/insights.js';

const day = (date, extra = {}) => ({
  date, sleepHours: null, waterLitres: null, exercise: false, teaTotal: 0, healthType: '', ...extra,
});

test('score uses goals and takes points for extra tea', () => {
  assert.equal(dailyScore(undefined), null);
  assert.equal(dailyScore(day('2026-12-01', { sleepHours: 9, waterLitres: 3, exercise: true, teaTotal: 2 })), 100);
  assert.equal(dailyScore(day('2026-12-01', { sleepHours: 4, waterLitres: 1.5, teaTotal: 4 })), 35);
  assert.equal(dailyScore(day('2026-12-01', { teaTotal: 9 })), 0);
});

test('a streak survives a day not yet done but not a missed day', () => {
  const records = [day('2026-12-01', { exercise: true }), day('2026-12-03', { exercise: true }),
    day('2026-12-04', { exercise: true }), day('2026-12-05')];
  assert.equal(streak(records, '2026-12-05', (r) => r.exercise), 2);
  assert.equal(streak(records, '2026-12-07', (r) => r.exercise), 0);
});

test('weekly summary needs both weeks', () => {
  assert.deepEqual(weeklySummary([day('2026-12-27')], '2026-12-27'), []);
  const lines = weeklySummary([
    day('2026-12-18', { sleepHours: 7, waterLitres: 3 }),
    day('2026-12-26', { sleepHours: 7.5, waterLitres: 2 }),
  ], '2026-12-27');
  assert.equal(lines[0], 'Sleep is up 30 minutes a night');
  assert.equal(lines[1], 'Water is down 1 L a day');
});

test('body trends and BMI', () => {
  const trends = bodyTrends([{ month: '2026-12', weightKg: 70 }, { month: '2026-11', weightKg: 72 }], 175);
  assert.equal(trends.weight.change, -2);
  assert.equal(trends.bmi, 22.9);
  assert.equal(trends.waist, null);
  assert.equal(bodyTrends([], 175).bmi, null);
});

test('patterns need enough days on both sides', () => {
  const records = [];
  for (let i = 0; i < 8; i += 1) {
    const heavy = i % 2 === 0;
    // The night after a heavy tea day is short.
    records.push(day(addDays('2026-12-01', i), { teaTotal: heavy ? 4 : 1, sleepHours: i % 2 === 1 ? 6 : 7 }));
  }
  assert.deepEqual(patterns(records), ['You sleep 1h 00m less after days with 4 or more teas.']);
  assert.deepEqual(patterns(records.slice(0, 3)), []);
});
