import { db } from '../db.js';
import { $, toast } from '../ui.js';
import {
  MEASURE_FIELDS, MEASURE_TEXT_FIELDS, TEA_FIELDS, TEXT_FIELDS, TIME_FIELDS,
  addDays, formatDate, formatSleep, formatTime, isValidDate, sleepHours, teaTotal, toDateString,
} from '../logic.js';
import { dailyBackup } from './backup.js';

let form;
let monthlyForm;
// What is loaded in each form, and whether it has unsaved typing.
const daily = { key: '', exists: false, dirty: false, previousBedtime: '' };
const monthly = { key: '', exists: false, dirty: false };

// Bottle sizes are a preference, not part of any record.
const BOTTLES_KEY = 'health-tracker-bottles';

function initBottles() {
  const water = form.elements.waterLitres;
  const setWater = (value) => {
    water.value = value;
    water.dispatchEvent(new Event('input', { bubbles: true }));
  };
  for (const select of form.querySelectorAll('[data-size]')) {
    const key = `${BOTTLES_KEY}-${select.dataset.size}`;
    const saved = localStorage.getItem(key);
    if ([...select.options].some((option) => option.value === saved)) select.value = saved;
    // Making the choice the default keeps it when form.reset() loads another day.
    const keep = () => { for (const option of select.options) option.defaultSelected = option.selected; };
    keep();
    select.addEventListener('change', () => {
      keep();
      localStorage.setItem(key, select.value);
    });
  }
  for (const button of form.querySelectorAll('[data-bottle]')) {
    button.addEventListener('click', () => {
      const litres = Number(form.querySelector(`[data-size=${button.dataset.bottle}]`).value) / 1000;
      setWater(Math.round(((Number(water.value) || 0) + litres) * 100) / 100);
      toast(`Water: ${water.value} L`);
    });
  }
  $('#water-clear').addEventListener('click', () => setWater(''));
}

const number = (input) => (input.value === '' ? null : Number(input.value));

function readDaily() {
  const fields = form.elements;
  const record = { date: fields.date.value, exercise: fields.exercise.checked };
  for (const name of TIME_FIELDS) record[name] = fields[name].value;
  for (const name of TEA_FIELDS) record[name] = number(fields[name]) ?? 0;
  record.waterLitres = number(fields.waterLitres);
  for (const name of TEXT_FIELDS.filter((n) => n !== 'healthType')) record[name] = fields[name].value.trim();
  record.healthType = [...form.querySelectorAll('[name=healthType]:checked')].map((box) => box.value).join(', ');
  return record;
}

function updateTotals() {
  const record = readDaily();
  $('#entry-sleep').textContent = formatSleep(sleepHours(daily.previousBedtime, record.wakeUp));
  $('#entry-tea').textContent = teaTotal(record);
  $('#entry-sleep-note').textContent = daily.previousBedtime
    ? `Previous bedtime: ${formatTime(daily.previousBedtime)}`
    : "Sleep needs the previous day's bedtime.";
}

async function loadDaily(date) {
  const [record, previous] = await Promise.all([db.get('daily', date), db.get('daily', addDays(date, -1))]);
  // Typing in a new, unsaved entry survives a date correction.
  const keepTyped = daily.dirty && !daily.exists && !record;
  if (!keepTyped) {
    form.reset();
    for (const name of TEA_FIELDS) form.elements[name].value = 0;
    if (record) {
      for (const [name, value] of Object.entries(record)) {
        const input = form.elements[name];
        if (name === 'healthType') {
          const ticked = value.split(', ');
          for (const box of input) box.checked = ticked.includes(box.value);
          continue;
        }
        if (!input) continue;
        if (input.type === 'checkbox') input.checked = value;
        else input.value = value ?? '';
      }
    }
    daily.dirty = false;
  }
  form.elements.date.value = date;
  daily.key = date;
  daily.exists = Boolean(record);
  daily.previousBedtime = previous?.bedtime ?? '';
  $('#entry-status').textContent = record ? `Editing ${formatDate(date)}` : `New entry for ${formatDate(date)}`;
  $('#entry-delete').hidden = !record;
  updateTotals();
}

async function loadMonthly(date) {
  const month = date.slice(0, 7);
  const record = await db.get('monthly', month);
  const keepTyped = monthly.dirty && !monthly.exists && !record;
  if (!keepTyped) {
    monthlyForm.reset();
    for (const name of [...MEASURE_FIELDS, ...MEASURE_TEXT_FIELDS]) {
      monthlyForm.elements[name].value = record?.[name] ?? '';
    }
    monthly.dirty = false;
  }
  monthlyForm.elements.measuredOn.value = record?.measuredOn ?? date;
  monthly.key = month;
  monthly.exists = Boolean(record);
  $('#monthly-status').textContent = record ? `Editing ${month}` : `No measurements yet for ${month}`;
  $('#monthly-delete').hidden = !record;
}

const mayDiscard = (state) => !(state.dirty && state.exists) || confirm('Discard unsaved changes?');

async function saveDaily(event) {
  event.preventDefault();
  const record = { ...readDaily(), updatedAt: new Date().toISOString() };
  try {
    await db[daily.exists ? 'put' : 'add']('daily', record);
  } catch (error) {
    if (error.name !== 'ConstraintError') throw error;
    toast('A record for this date already exists. Reopen it to edit.');
    return;
  }
  daily.dirty = false;
  await loadDaily(record.date);
  // The record is already saved, so a failed backup must not say otherwise.
  try {
    toast(await dailyBackup() ? 'Saved. Backup sent to Downloads.' : 'Saved');
  } catch {
    toast('Saved, but the backup failed. Use the Backup screen.');
  }
}

async function saveMonthly(event) {
  event.preventDefault();
  const fields = monthlyForm.elements;
  const measuredOn = fields.measuredOn.value;
  const record = { month: measuredOn.slice(0, 7), measuredOn, updatedAt: new Date().toISOString() };
  for (const name of MEASURE_FIELDS) record[name] = number(fields[name]);
  for (const name of MEASURE_TEXT_FIELDS) record[name] = fields[name].value.trim();
  await db[monthly.exists ? 'put' : 'add']('monthly', record);
  monthly.dirty = false;
  await loadMonthly(measuredOn);
  toast('Measurements saved');
}

export function init() {
  form = $('#entry-form');
  monthlyForm = $('#monthly-form');

  initBottles();
  form.addEventListener('submit', (event) => saveDaily(event).catch((e) => toast(`Not saved: ${e.message}`)));
  form.addEventListener('input', (event) => {
    // Bottle sizes have no name and are not part of the record.
    if (!event.target.name || event.target.name === 'date') return;
    daily.dirty = true;
    updateTotals();
  });
  form.elements.date.addEventListener('change', () => {
    const date = form.elements.date.value;
    if (isValidDate(date) && mayDiscard(daily)) loadDaily(date);
    else form.elements.date.value = daily.key;
  });
  form.addEventListener('click', (event) => {
    const button = event.target.closest('[data-dir]');
    if (!button) return;
    const stepper = button.parentElement;
    const input = stepper.querySelector('input');
    const next = (Number(input.value) || 0) + Number(button.dataset.dir) * Number(stepper.dataset.step);
    input.value = Math.max(0, Math.round(next * 100) / 100);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  $('#entry-delete').addEventListener('click', async () => {
    if (!confirm(`Delete the record for ${formatDate(daily.key)}? This cannot be undone.`)) return;
    await db.remove('daily', daily.key);
    daily.dirty = false;
    await loadDaily(daily.key);
    toast('Record deleted');
  });

  monthlyForm.addEventListener('submit', (event) => saveMonthly(event).catch((e) => toast(`Not saved: ${e.message}`)));
  monthlyForm.addEventListener('input', (event) => {
    if (event.target.name !== 'measuredOn') monthly.dirty = true;
  });
  monthlyForm.elements.measuredOn.addEventListener('change', () => {
    const date = monthlyForm.elements.measuredOn.value;
    if (!isValidDate(date) || date.slice(0, 7) === monthly.key) return;
    if (mayDiscard(monthly)) loadMonthly(date);
    else monthlyForm.elements.measuredOn.value = `${monthly.key}-01`;
  });
  $('#monthly-delete').addEventListener('click', async () => {
    if (!confirm(`Delete measurements for ${monthly.key}? This cannot be undone.`)) return;
    await db.remove('monthly', monthly.key);
    monthly.dirty = false;
    await loadMonthly(monthlyForm.elements.measuredOn.value);
    toast('Measurements deleted');
  });
}

export async function show(params) {
  const today = toDateString();
  const date = params.get('date');
  const month = params.get('month');

  if (isValidDate(date) && date !== daily.key && mayDiscard(daily)) await loadDaily(date);
  else if (!daily.dirty) await loadDaily(isValidDate(date) ? date : today);

  const monthDate = month === today.slice(0, 7) || !month ? today : `${month}-01`;
  if (isValidDate(monthDate) && (!monthly.dirty || (month && month !== monthly.key && mayDiscard(monthly)))) {
    await loadMonthly(monthDate);
  }
  if (month) $('#monthly-heading').scrollIntoView();
}
