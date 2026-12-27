// Pure calculations: no DOM, no database.

// healthType holds the ticked types as text, such as "Headache, Fever".
export const TEXT_FIELDS = ['breakfast', 'lunch', 'snacks', 'dinner', 'remarks', 'healthType', 'healthNote'];
export const TIME_FIELDS = ['wakeUp', 'bedtime'];
export const TEA_FIELDS = ['morningTea', 'officeTea', 'afternoonTea'];
export const MEASURE_FIELDS = ['weightKg', 'waistCm', 'chestCm', 'hipsCm', 'bloodSugar'];
export const MEASURE_TEXT_FIELDS = ['bloodPressure', 'notes'];

const pad = (n) => String(n).padStart(2, '0');

/** Local calendar date as YYYY-MM-DD. */
export function toDateString(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isValidTime(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** "23:30" as "11:30 PM" for display. Records and CSV keep the 24-hour value. */
export function formatTime(value) {
  if (!isValidTime(value)) return '';
  const hour = Number(value.slice(0, 2));
  return `${hour % 12 || 12}:${value.slice(3)} ${hour < 12 ? 'AM' : 'PM'}`;
}

export function addDays(dateString, days) {
  const date = new Date(`${dateString}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function addMonths(month, count) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + count);
  return date.toISOString().slice(0, 7);
}

/** The Monday to Sunday week, calendar month or calendar quarter that contains `date`. */
export function periodDates(period, date) {
  let start;
  let end;
  if (period === 'week') {
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    start = addDays(date, -((weekday + 6) % 7));
    end = addDays(start, 6);
  } else {
    let month = date.slice(0, 7);
    let length = 1;
    if (period === 'quarter') {
      length = 3;
      month = addMonths(month, -((Number(month.slice(5)) - 1) % 3));
    }
    start = `${month}-01`;
    end = addDays(`${addMonths(month, length)}-01`, -1);
  }
  const dates = [];
  for (let d = start; d <= end; d = addDays(d, 1)) dates.push(d);
  return dates;
}

/** Hours slept from the previous bedtime to this wake-up, or null if either is missing. */
export function sleepHours(previousBedtime, wakeUp) {
  if (!isValidTime(previousBedtime) || !isValidTime(wakeUp)) return null;
  const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const slept = (minutes(wakeUp) - minutes(previousBedtime) + 1440) % 1440;
  return slept === 0 ? null : Math.round((slept / 60) * 100) / 100;
}

export function formatSleep(hours) {
  if (hours === null || hours === undefined) return '—';
  const minutes = Math.round(hours * 60);
  return `${Math.floor(minutes / 60)}h ${pad(minutes % 60)}m`;
}

export function teaTotal(record) {
  return TEA_FIELDS.reduce((sum, field) => sum + (record[field] || 0), 0);
}

/** Adds sleepHours and teaTotal to each record. Pass all records so previous days are found. */
export function withComputed(records) {
  const byDate = new Map(records.map((record) => [record.date, record]));
  return records.map((record) => ({
    ...record,
    sleepHours: sleepHours(byDate.get(addDays(record.date, -1))?.bedtime, record.wakeUp),
    teaTotal: teaTotal(record),
  }));
}

function average(values) {
  const known = values.filter((value) => value !== null && value !== undefined);
  if (!known.length) return null;
  return Math.round((known.reduce((sum, value) => sum + value, 0) / known.length) * 100) / 100;
}

/** Totals for records that already have computed values. */
export function summarize(records) {
  return {
    days: records.length,
    avgSleep: average(records.map((r) => r.sleepHours)),
    avgWater: average(records.map((r) => r.waterLitres)),
    teaTotal: records.reduce((sum, r) => sum + r.teaTotal, 0),
    exerciseDays: records.filter((r) => r.exercise).length,
  };
}

export function formatDate(dateString) {
  return new Date(`${dateString}T00:00:00`).toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  });
}

/** A backup is due when records exist and none was exported in the current calendar month. */
export function backupDue(lastBackupAt, hasRecords, now = new Date()) {
  if (!hasRecords) return false;
  return !lastBackupAt || toDateString(new Date(lastBackupAt)).slice(0, 7) < toDateString(now).slice(0, 7);
}
