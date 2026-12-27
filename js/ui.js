// Small DOM helpers shared by the screens.
import { TIME_FIELDS, formatTime } from './logic.js';

export const $ = (selector) => document.querySelector(selector);

/** Creates an element. Children that are strings are inserted as text, never as HTML. */
export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

const SVG = 'http://www.w3.org/2000/svg';

/** One of the icons defined in index.html. */
export function icon(name) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

export const tile = (iconName, label, value) =>
  el('div', { class: 'tile' }, icon(iconName), el('span', {}, label), el('strong', {}, String(value)));

// Field, label and icon, in the order of the day.
const DETAILS = [
  ['wakeUp', 'Wake Up', 'sun'], ['breakfast', 'Breakfast', 'bread'], ['morningTea', 'Morning Tea', 'cup'], ['officeTea', 'Office Tea', 'cup'],
  ['lunch', 'Lunch', 'bowl'], ['afternoonTea', 'Afternoon Tea', 'cup'], ['snacks', 'Snacks', 'cookie'],
  ['dinner', 'Dinner', 'plate'], ['bedtime', 'Bedtime', 'moon'], ['remarks', 'Remarks', 'note'],
  ['healthType', 'Health', 'heart'], ['healthNote', 'Health Note', 'heart'],
];

/** A timeline of the filled-in parts of a daily record, or null if there are none. */
export function detailList(record) {
  const rows = DETAILS.filter(([field]) => record?.[field]).map(([field, label, iconName]) =>
    el('li', {}, el('span', { class: 'dot' }, icon(iconName)),
      el('span', {}, el('small', {}, label),
        TIME_FIELDS.includes(field) ? formatTime(record[field]) : String(record[field]))));
  return rows.length ? el('ul', { class: 'timeline' }, ...rows) : null;
}

/** The current light or dark value of a CSS colour variable, for drawing on canvas. */
export function cssColor(name) {
  const probe = el('span', { style: `color: var(${name})` });
  document.body.append(probe);
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
}

/** A goal ring. It starts empty and fills, using the CSS transition on .fill. */
export function ring(iconName, fraction, value, label) {
  const circle = (className) => {
    const node = document.createElementNS(SVG, 'circle');
    for (const [name, v] of Object.entries({ class: className, cx: 32, cy: 32, r: 27, pathLength: 100 })) {
      node.setAttribute(name, v);
    }
    return node;
  };
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  const fill = circle('fill');
  svg.append(circle('track'), fill);
  const amount = Math.max(0, Math.min(fraction || 0, 1));
  // Two frames, so the empty ring is painted before it fills.
  requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.strokeDashoffset = 100 - amount * 100; }));
  return el('div', { class: amount >= 1 ? 'ring done' : 'ring' },
    el('div', { class: 'dial' }, svg, icon(iconName)), el('strong', {}, value), el('small', {}, label));
}

/** Counts a number up from 0, unless the phone asks for less motion. */
export function countUp(node, target) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    node.textContent = target;
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const progress = Math.min((now - start) / 700, 1);
    node.textContent = Math.round(target * (1 - (1 - progress) ** 3));
    if (progress < 1) requestAnimationFrame(step);
  };
  node.textContent = 0;
  requestAnimationFrame(step);
}

let toastTimer;
export function toast(message) {
  const box = $('#toast');
  box.textContent = message;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, 3000);
}
