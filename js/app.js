import { $, toast } from './ui.js';
import { initTheme } from './theme.js';
import * as dashboard from './screens/dashboard.js';
import * as entry from './screens/entry.js';
import * as history from './screens/history.js';
import * as reports from './screens/reports.js';
import * as backup from './screens/backup.js';

const screens = {
  dashboard: ['Dashboard', dashboard],
  entry: ['Daily Entry', entry],
  history: ['History', history],
  reports: ['Reports', reports],
  backup: ['Backup & Restore', backup],
};

/** Routes look like #entry?date=2026-12-27 */
async function route() {
  const [hash, query] = location.hash.slice(1).split('?');
  const name = Object.hasOwn(screens, hash) ? hash : 'dashboard';
  const [title, screen] = screens[name];
  for (const section of document.querySelectorAll('.screen')) section.hidden = section.id !== `screen-${name}`;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.dataset.screen === name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  $('#title').textContent = title;
  window.scrollTo(0, 0);
  try {
    await screen.show(new URLSearchParams(query));
  } catch (error) {
    console.error(error);
    toast(`Something went wrong: ${error.message}`);
  }
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.register('sw.js');
  let updating = false;
  const offerUpdate = () => {
    if (!registration.waiting || !navigator.serviceWorker.controller) return;
    $('#update-bar').hidden = false;
    $('#update-btn').onclick = () => {
      updating = true;
      registration.waiting?.postMessage('skipWaiting');
    };
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updating) location.reload();
  });
  registration.addEventListener('updatefound', () => {
    registration.installing?.addEventListener('statechange', offerUpdate);
  });
  offerUpdate();
}

for (const [, screen] of Object.values(screens)) screen.init?.();
// Charts are drawn with fixed colours, so redraw them when the theme changes.
initTheme(() => {
  if (location.hash.startsWith('#reports')) reports.show();
});
window.addEventListener('hashchange', route);
route();
registerServiceWorker().catch((error) => console.error('Offline setup failed', error));
// Ask Android not to clear the database when storage runs low.
navigator.storage?.persist?.();
