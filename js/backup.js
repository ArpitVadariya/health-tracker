// Pure backup, restore-planning and CSV functions.
import {
  MEASURE_FIELDS, MEASURE_TEXT_FIELDS, TEA_FIELDS, TEXT_FIELDS, TIME_FIELDS,
  isValidDate, isValidTime, withComputed,
} from './logic.js';

export const APP_ID = 'health-tracker';
// 2 added healthType, healthNote and officeTea. Older backups still import, with these blank or 0.
export const SCHEMA_VERSION = 2;

export function buildBackup(daily, monthly, now = new Date()) {
  return { app: APP_ID, schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), daily, monthly };
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isAmount = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isBlank = (value) => value === undefined || value === null || value === '';

function readText(source, field, fail) {
  const value = source[field] ?? '';
  if (typeof value !== 'string') fail(`${field} must be text`);
  return value;
}

function cleanDaily(source, fail) {
  if (!isValidDate(source.date)) fail('date is missing or invalid');
  const record = { date: source.date };
  for (const field of TIME_FIELDS) {
    const value = source[field] ?? '';
    if (value !== '' && !isValidTime(value)) fail(`${field} is not a time`);
    record[field] = value;
  }
  if (typeof source.exercise !== 'boolean') fail('exercise must be true or false');
  record.exercise = source.exercise;
  for (const field of TEA_FIELDS) {
    const value = source[field] ?? 0;
    if (!isAmount(value)) fail(`${field} must be a number, 0 or more`);
    record[field] = value;
  }
  record.waterLitres = isBlank(source.waterLitres) ? null : source.waterLitres;
  if (record.waterLitres !== null && !isAmount(record.waterLitres)) fail('waterLitres must be a number, 0 or more');
  for (const field of TEXT_FIELDS) record[field] = readText(source, field, fail);
  if (typeof source.updatedAt === 'string') record.updatedAt = source.updatedAt;
  return record;
}

function cleanMonthly(source, fail) {
  if (!isValidDate(source.measuredOn)) fail('measuredOn is missing or invalid');
  if (source.month !== source.measuredOn?.slice(0, 7)) fail('month does not match measuredOn');
  const record = { month: source.month, measuredOn: source.measuredOn };
  for (const field of MEASURE_FIELDS) {
    record[field] = isBlank(source[field]) ? null : source[field];
    if (record[field] !== null && !isAmount(record[field])) fail(`${field} must be a number, 0 or more`);
  }
  for (const field of MEASURE_TEXT_FIELDS) record[field] = readText(source, field, fail);
  if (typeof source.updatedAt === 'string') record.updatedAt = source.updatedAt;
  return record;
}

/** Checks a whole backup file. Any problem rejects all of it. */
export function parseBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['The file is not valid JSON.'] };
  }
  if (!isObject(data) || data.app !== APP_ID) return { ok: false, errors: ['This is not a Health Tracker backup.'] };
  if (!Number.isInteger(data.schemaVersion) || data.schemaVersion < 1) {
    return { ok: false, errors: ['The backup version is missing.'] };
  }
  if (data.schemaVersion > SCHEMA_VERSION) {
    return { ok: false, errors: ['This backup comes from a newer app. Update the app first.'] };
  }
  const errors = [];
  const result = { daily: [], monthly: [] };
  for (const [name, key, clean] of [['daily', 'date', cleanDaily], ['monthly', 'month', cleanMonthly]]) {
    if (!Array.isArray(data[name])) {
      errors.push(`The "${name}" list is missing.`);
      continue;
    }
    const seen = new Set();
    data[name].forEach((source, index) => {
      const fail = (message) => errors.push(`${name} record ${index + 1}: ${message}`);
      if (!isObject(source)) return fail('not a record');
      const record = clean(source, fail);
      if (seen.has(record[key])) fail(`duplicate ${key} ${record[key]}`);
      seen.add(record[key]);
      result[name].push(record);
    });
  }
  return errors.length ? { ok: false, errors } : { ok: true, errors, data: result };
}

const sameContent = (a, b) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  keys.delete('updatedAt');
  // A field that an older record does not have counts as blank, or 0 for a tea count.
  const value = (record, key) => record[key] ?? (TEA_FIELDS.includes(key) ? 0 : '');
  return [...keys].every((key) => value(a, key) === value(b, key));
};

/**
 * Works out what an import would do, without doing it.
 * mode: 'merge' | 'replace'. conflict (merge only): 'keep' | 'overwrite'.
 */
export function planImport(existing, incoming, mode = 'merge', conflict = 'keep') {
  const plan = { mode };
  for (const [name, key] of [['daily', 'date'], ['monthly', 'month']]) {
    const current = new Map(existing[name].map((record) => [record[key], record]));
    const part = { add: [], overwrite: [], conflicts: 0, unchanged: 0, removed: 0 };
    for (const record of incoming[name]) {
      const old = current.get(record[key]);
      if (!old) part.add.push(record);
      else if (sameContent(old, record)) part.unchanged += 1;
      else {
        part.conflicts += 1;
        if (mode === 'replace' || conflict === 'overwrite') part.overwrite.push(record);
      }
    }
    if (mode === 'replace') {
      const incomingKeys = new Set(incoming[name].map((record) => record[key]));
      part.removed = existing[name].filter((record) => !incomingKeys.has(record[key])).length;
      // The store is cleared first, so every incoming record has to be written.
      part.add = incoming[name];
      part.overwrite = [];
    }
    plan[name] = part;
  }
  return plan;
}

function csvCell(value) {
  if (value === null || value === undefined) return '';
  let text = String(value);
  // Stop spreadsheet apps from running typed text as a formula.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function toCsv(columns, records) {
  const rows = [columns.map(([title]) => title), ...records.map((r) => columns.map(([, read]) => read(r)))];
  // The leading BOM makes Excel read the file as UTF-8.
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}

const field = (name) => (record) => record[name];

/** The columns of the daily sheet, shared by CSV export and the History table. */
export const DAILY_COLUMNS = [
  ['Date', field('date')],
  ['Wake Up', field('wakeUp')],
  ['Exercise', (r) => (r.exercise ? 'Yes' : 'No')],
  ['Breakfast', field('breakfast')],
  ['Morning Tea', field('morningTea')],
  ['Office Tea', (r) => r.officeTea ?? 0],
  ['Lunch', field('lunch')],
  ['Afternoon Tea', field('afternoonTea')],
  ['Snacks', field('snacks')],
  ['Dinner', field('dinner')],
  ['Water Intake (L)', field('waterLitres')],
  ['Bedtime', field('bedtime')],
  ['Sleep Hours', field('sleepHours')],
  ['Tea/Coffee Total', field('teaTotal')],
  ['Remarks', field('remarks')],
  ['Health', field('healthType')],
  ['Health Note', field('healthNote')],
];

const MONTHLY_COLUMNS = [
  ['Month', field('month')],
  ['Measured On', field('measuredOn')],
  ['Weight (kg)', field('weightKg')],
  ['Waist (cm)', field('waistCm')],
  ['Chest (cm)', field('chestCm')],
  ['Hips (cm)', field('hipsCm')],
  ['Blood Pressure', field('bloodPressure')],
  ['Blood Sugar (mg/dL)', field('bloodSugar')],
  ['Notes', field('notes')],
];

const byKey = (key) => (a, b) => a[key].localeCompare(b[key]);

/** `records` must be all daily records; `month` (YYYY-MM) limits the rows written. */
export function dailyCsv(records, month) {
  const rows = withComputed(records).filter((r) => !month || r.date.startsWith(month)).sort(byKey('date'));
  return toCsv(DAILY_COLUMNS, rows);
}

export function monthlyCsv(records) {
  return toCsv(MONTHLY_COLUMNS, [...records].sort(byKey('month')));
}

/** Splits CSV text into rows of cells, allowing quoted commas and line breaks. */
function readCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; } else if (char === '\n') {
      rows.push([...row, cell]);
      row = [];
      cell = '';
    } else if (char !== '\r') cell += char;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

/** 09/12/2026 (day first) or 2026-12-09. Anything else is returned unchanged and rejected later. */
function sheetDate(text) {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  return match ? `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}` : text;
}

/** 05:00:00 to 05:00. A sheet may write 00:15 after midnight as 24:15. */
function sheetTime(text) {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(text);
  if (!match) return text;
  const hour = Number(match[1]) === 24 ? 0 : Number(match[1]);
  return `${String(hour).padStart(2, '0')}:${match[2]}`;
}

/**
 * Reads daily records from a Google Sheets (or this app's) CSV export. Columns are found by name.
 * Sleep Hours and Tea/Coffee columns are ignored because the app calculates them.
 * Rows with no meals, water, remarks or exercise are pre-filled blanks and are skipped.
 */
export function parseSheetCsv(text) {
  const [header = [], ...rows] = readCsv(text);
  const names = header.map((name) => name.trim().toLowerCase());
  if (!names.includes('date') || !names.includes('wake up')) {
    return { ok: false, errors: ['The CSV needs "Date" and "Wake Up" columns.'] };
  }
  const errors = [];
  const records = [];
  let skipped = 0;
  rows.forEach((cells, index) => {
    const read = (...titles) => {
      const at = names.findIndex((name) => titles.includes(name));
      return at < 0 ? '' : (cells[at] ?? '').trim().replace(/^'(?=[=+\-@])/, '');
    };
    if (cells.every((cell) => !cell.trim())) return;
    const fail = (message) => errors.push(`row ${index + 2}: ${message}`);
    const amount = (title) => {
      const value = read(title);
      if (value === '') return null;
      if (!isAmount(Number(value))) fail(`${title} is not a number`);
      return Number(value);
    };
    const exercise = read('exercise').toLowerCase();
    if (!['true', 'false', 'yes', 'no', ''].includes(exercise)) fail('exercise must be TRUE or FALSE');
    const record = {
      date: sheetDate(read('date')),
      wakeUp: sheetTime(read('wake up')),
      bedtime: sheetTime(read('bedtime')),
      exercise: exercise === 'true' || exercise === 'yes',
      breakfast: read('breakfast'),
      morningTea: amount('morning tea') ?? 0,
      officeTea: amount('office tea') ?? 0,
      lunch: read('lunch'),
      afternoonTea: amount('afternoon tea') ?? 0,
      snacks: read('snacks'),
      dinner: read('dinner'),
      waterLitres: amount(names.includes('water intake') ? 'water intake' : 'water intake (l)'),
      remarks: read('remarks'),
      healthType: read('health'),
      healthNote: read('health note'),
    };
    const filled = record.exercise || record.waterLitres !== null
      || TEXT_FIELDS.some((field) => record[field]);
    if (filled) records.push(record);
    else skipped += 1;
  });
  if (errors.length) return { ok: false, errors };
  // The same checks as a JSON backup: real dates and times, and no date twice.
  const checked = parseBackup(JSON.stringify(buildBackup(records, [])));
  return checked.ok ? { ...checked, skipped } : checked;
}
