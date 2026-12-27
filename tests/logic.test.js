import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { backupDue, formatTime, periodDates, sleepHours, summarize, withComputed } from '../js/logic.js';
import { buildBackup, dailyCsv, parseBackup, parseSheetCsv, planImport } from '../js/backup.js';

const day = (date, extra = {}) => ({
  date, wakeUp: '', exercise: false, breakfast: '', morningTea: 0, lunch: '', afternoonTea: 0,
  snacks: '', dinner: '', waterLitres: null, bedtime: '', remarks: '', ...extra,
});
const data = (daily = [], monthly = []) => ({ daily, monthly });

test('sleep crosses midnight, handles after-midnight bedtime and missing times', () => {
  assert.equal(sleepHours('23:00', '06:30'), 7.5);
  assert.equal(sleepHours('00:30', '07:00'), 6.5);
  assert.equal(sleepHours('', '07:00'), null);
  assert.equal(sleepHours('23:00', ''), null);
});

test('sleep uses only the previous calendar day; tea is summed', () => {
  const [, second, fourth] = withComputed([
    day('2026-12-31', { bedtime: '22:00' }),
    day('2027-01-01', { wakeUp: '06:00', morningTea: 2, afternoonTea: 1 }),
    day('2027-01-03', { wakeUp: '06:00' }),
  ]);
  assert.equal(second.sleepHours, 8);
  assert.equal(second.teaTotal, 3);
  assert.equal(fourth.sleepHours, null);
});

test('office tea is counted in the total', () => {
  const [record] = withComputed([day('2026-12-01', { morningTea: 1, officeTea: 2, afternoonTea: 1 })]);
  assert.equal(record.teaTotal, 4);
});

test('week runs Monday to Sunday and month covers leap February', () => {
  const week = periodDates('week', '2026-12-27');
  assert.deepEqual([week[0], week[6]], ['2026-12-21', '2026-12-27']);
  assert.equal(periodDates('month', '2028-02-10').length, 29);
});

test('quarters are calendar quarters', () => {
  const quarter = periodDates('quarter', '2026-12-27');
  assert.deepEqual([quarter[0], quarter.at(-1), quarter.length], ['2026-10-01', '2026-12-31', 92]);
  assert.equal(periodDates('quarter', '2027-01-01')[0], '2027-01-01');
});

test('times show as AM and PM', () => {
  assert.deepEqual(['00:05', '06:45', '12:00', '23:30', ''].map(formatTime),
    ['12:05 AM', '6:45 AM', '12:00 PM', '11:30 PM', '']);
});

test('averages ignore blank water', () => {
  const summary = summarize(withComputed([
    day('2026-12-01', { waterLitres: 2, exercise: true }),
    day('2026-12-02'),
  ]));
  assert.equal(summary.avgWater, 2);
  assert.equal(summary.avgSleep, null);
  assert.equal(summary.exerciseDays, 1);
});

test('backup reminder is monthly', () => {
  const now = new Date(2026, 11, 27);
  assert.equal(backupDue(null, false, now), false);
  assert.equal(backupDue(null, true, now), true);
  assert.equal(backupDue(new Date(2026, 10, 30).toISOString(), true, now), true);
  assert.equal(backupDue(new Date(2026, 11, 1, 12).toISOString(), true, now), false);
});

test('a backup round-trips', () => {
  const monthly = [{ month: '2026-12', measuredOn: '2026-12-01', weightKg: 70.5 }];
  const parsed = parseBackup(JSON.stringify(buildBackup([day('2026-12-01', { lunch: 'dal' })], monthly)));
  assert.equal(parsed.ok, true, parsed.errors.join());
  assert.equal(parsed.data.daily[0].lunch, 'dal');
  assert.equal(parsed.data.monthly[0].weightKg, 70.5);
});

test('old backups without health fields import and do not count as different', () => {
  const old = day('2026-12-01');
  const parsed = parseBackup(JSON.stringify({ ...buildBackup([old], []), schemaVersion: 1 }));
  assert.equal(parsed.data.daily[0].healthType, '');
  assert.equal(planImport(data([old]), parsed.data).daily.unchanged, 1);
});

test('health type and note survive a backup and appear in CSV', () => {
  const record = day('2026-12-01', { healthType: 'Headache, Fever', healthNote: 'rest' });
  const parsed = parseBackup(JSON.stringify(buildBackup([record], [])));
  assert.equal(parsed.data.daily[0].healthType, 'Headache, Fever');
  assert.ok(dailyCsv(parsed.data.daily).includes('"Headache, Fever",rest'));
});

test('invalid backups are rejected whole', () => {
  const bad = (daily) => parseBackup(JSON.stringify(buildBackup(daily, []))).ok;
  assert.equal(parseBackup('not json').ok, false);
  assert.equal(parseBackup('{"app":"other"}').ok, false);
  assert.equal(parseBackup(JSON.stringify({ ...buildBackup([], []), schemaVersion: 99 })).ok, false);
  assert.equal(bad([day('2026-02-30')]), false);
  assert.equal(bad([day('2026-12-01'), day('2026-12-01')]), false);
  assert.equal(bad([day('2026-12-01', { morningTea: -1 })]), false);
  assert.equal(bad([day('2026-12-01', { wakeUp: '25:00' })]), false);
  assert.equal(bad([null]), false);
});

test('merge keeps current records unless told to overwrite', () => {
  const current = data([day('2026-12-01', { lunch: 'old' })]);
  const incoming = data([day('2026-12-01', { lunch: 'new' }), day('2026-12-02')]);
  const keep = planImport(current, incoming, 'merge', 'keep');
  assert.deepEqual([keep.daily.add.length, keep.daily.overwrite.length, keep.daily.conflicts], [1, 0, 1]);
  assert.equal(planImport(current, incoming, 'merge', 'overwrite').daily.overwrite.length, 1);
});

test('replace reports what will be removed', () => {
  const plan = planImport(data([day('2026-11-01')]), data([day('2026-12-02')]), 'replace');
  assert.equal(plan.daily.removed, 1);
  assert.equal(plan.daily.add.length, 1);
});

test('CSV quotes text, blocks formulas and filters by month', () => {
  const csv = dailyCsv([
    day('2026-11-30', { bedtime: '23:00' }),
    day('2026-12-01', { wakeUp: '07:00', lunch: 'rice, "dal"', remarks: '=1+1' }),
  ], '2026-12');
  assert.ok(csv.startsWith('\uFEFFDate,Wake Up'));
  assert.ok(csv.includes('"rice, ""dal"""'));
  assert.ok(csv.includes("'=1+1"));
  assert.ok(!csv.includes('2026-11-30'));
  assert.ok(csv.includes(',8,0,'), 'sleep uses the previous month bedtime');
});

test('a Google Sheet CSV is converted and blank pre-filled rows are skipped', () => {
  const header = 'Date,Wake Up,Exercise,Breakfast,Morning Tea,Lunch,Afternoon Tea,Snacks,Dinner,Water Intake,Bedtime,Sleep Hours,Tea/Coffee,Remarks';
  const result = parseSheetCsv([header,
    '09/12/2026,05:00:00,TRUE,Toast,2,"Rice, dal",1,,,3,24:15:00,7.00,3,',
    '10/12/2026,05:00:00,FALSE,,2,,1,,,,22:00:00,7.00,3,',
  ].join('\r\n'));
  assert.equal(result.ok, true, result.errors?.join());
  assert.equal(result.skipped, 1);
  const [record] = result.data.daily;
  assert.deepEqual([record.date, record.wakeUp, record.bedtime, record.lunch, record.waterLitres, record.officeTea],
    ['2026-12-09', '05:00', '00:15', 'Rice, dal', 3, 0]);
  assert.equal(parseSheetCsv('Name,Age\na,1').ok, false);
  assert.equal(parseSheetCsv(`${header}\n31/02/2026,05:00,TRUE,x,1,,1,,,,22:00,,,`).ok, false);
});

test('the offline cache lists every app file', () => {
  const root = new URL('../', import.meta.url);
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  const listed = [...sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const path of listed) assert.ok(existsSync(new URL(path, root)), `${path} does not exist`);
  for (const folder of ['css', 'js', 'js/screens', 'vendor', 'icons', 'fonts']) {
    for (const entry of readdirSync(new URL(`${folder}/`, root), { withFileTypes: true })) {
      if (entry.isFile()) assert.ok(listed.includes(`${folder}/${entry.name}`), `${folder}/${entry.name} is not cached`);
    }
  }
});
