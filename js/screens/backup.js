import { db } from '../db.js';
import { $, toast } from '../ui.js';
import { buildBackup, dailyCsv, monthlyCsv, parseBackup, parseSheetCsv, planImport } from '../backup.js';
import { toDateString } from '../logic.js';
import { lastBackupText } from './dashboard.js';

let incoming = null;
let note = '';

const snapshot = async () => ({ daily: await db.getAll('daily'), monthly: await db.getAll('monthly') });

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function exportJson(prefix = 'health-backup') {
  const { daily, monthly } = await snapshot();
  const now = new Date();
  const time = now.toTimeString().slice(0, 5).replace(':', '');
  download(`${prefix}-${toDateString(now)}-${time}.json`,
    JSON.stringify(buildBackup(daily, monthly, now), null, 2), 'application/json');
  await db.setMeta('lastBackupAt', now.toISOString());
  await show();
}

/** Saves one backup a day to Downloads. Returns false if today already has one. */
export async function dailyBackup() {
  const last = await db.getMeta('lastBackupAt');
  if (last && toDateString(new Date(last)) === toDateString()) return false;
  await exportJson();
  return true;
}

async function exportDaily(month) {
  const records = await db.getAll('daily');
  if (!records.some((r) => !month || r.date.startsWith(month))) return toast('No records to export.');
  download(`health-${month || 'all'}.csv`, dailyCsv(records, month), 'text/csv;charset=utf-8');
}

const options = () => ({
  mode: $('input[name=mode]:checked').value,
  conflict: $('input[name=conflict]:checked').value,
});

async function preview() {
  if (!incoming) return;
  const { mode, conflict } = options();
  const plan = planImport(await snapshot(), incoming, mode, conflict);
  const line = (label, part) => (mode === 'replace'
    ? `${label}: ${part.add.length} will be loaded, ${part.removed} on this phone will be removed, ${part.conflicts} changed.`
    : `${label}: ${part.add.length} new, ${part.conflicts} different, ${part.unchanged} identical.`);
  $('#import-summary').textContent = `${line('Daily records', plan.daily)} ${line('Measurements', plan.monthly)}${note}`;
  $('#import-conflicts').hidden = mode === 'replace';
}

async function chooseFile(event) {
  incoming = null;
  $('#import-preview').hidden = true;
  $('#import-result').textContent = '';
  const file = event.target.files[0];
  if (!file) return;
  const text = await file.text();
  const sheet = !text.trimStart().startsWith('{') && file.name.toLowerCase().endsWith('.csv');
  const result = sheet ? parseSheetCsv(text) : parseBackup(text);
  if (!result.ok) {
    const more = result.errors.length > 5 ? ` (and ${result.errors.length - 5} more)` : '';
    $('#import-result').textContent = `Not imported. ${result.errors.slice(0, 5).join('; ')}${more}`;
    return;
  }
  incoming = result.data;
  note = result.skipped ? ` ${result.skipped} blank pre-filled rows will be skipped.` : '';
  // A sheet holds no measurements, so it may only add to what is here.
  $('input[name=mode][value=replace]').disabled = sheet;
  if (sheet) $('input[name=mode][value=merge]').checked = true;
  $('#import-preview').hidden = false;
  await preview();
}

async function runImport() {
  if (!incoming) return;
  const { mode, conflict } = options();
  const current = await snapshot();
  if (mode === 'replace') {
    if (current.daily.length + current.monthly.length > 0) await exportJson('health-before-replace');
    const ok = confirm(`Replace erases the ${current.daily.length} daily records and ${current.monthly.length} measurements on this phone, then loads the backup.\n\nA safety copy was just sent to Downloads. Check it is there before pressing OK.`);
    if (!ok) return;
  }
  const plan = planImport(await snapshot(), incoming, mode, conflict);
  await db.applyImport(plan);
  const written = (part) => part.add.length + part.overwrite.length;
  $('#import-result').textContent =
    `Import complete: ${written(plan.daily)} daily records and ${written(plan.monthly)} measurements written.`;
  incoming = null;
  $('#import-preview').hidden = true;
  $('#import-file').value = '';
}

export function init() {
  const report = (error) => toast(`Failed, nothing was changed: ${error.message}`);
  $('#export-json').addEventListener('click', () => exportJson().catch((e) => toast(`Backup failed: ${e.message}`)));
  $('#export-csv-month').addEventListener('click', () => {
    const month = $('#csv-month').value;
    if (month) exportDaily(month);
    else toast('Choose a month first.');
  });
  $('#export-csv-all').addEventListener('click', () => exportDaily(''));
  $('#export-csv-monthly').addEventListener('click', async () => {
    const records = await db.getAll('monthly');
    if (records.length) download('health-measurements.csv', monthlyCsv(records), 'text/csv;charset=utf-8');
    else toast('No measurements to export.');
  });
  $('#import-file').addEventListener('change', (event) => chooseFile(event).catch(report));
  for (const radio of document.querySelectorAll('input[name=mode], input[name=conflict]')) {
    radio.addEventListener('change', preview);
  }
  $('#import-run').addEventListener('click', () => runImport().catch(report));
}

export async function show() {
  $('#csv-month').value ||= toDateString().slice(0, 7);
  $('#backup-last').textContent = lastBackupText(await db.getMeta('lastBackupAt'));
}
