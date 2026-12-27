// Mode, colour and font. Only these preferences are kept outside IndexedDB.
import { $, cssColor } from './ui.js';

const KEY = 'health-tracker-appearance';
// The first choice of each setting is the default.
const CHOICES = {
  mode: ['auto', 'light', 'dark'],
  color: ['ocean', 'purple', 'orange', 'mono'],
  font: ['nunito', 'inter', 'poppins', 'system'],
};

function load() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch { /* a damaged preference falls back to the defaults */ }
  return Object.fromEntries(Object.entries(CHOICES)
    .map(([name, values]) => [name, values.includes(saved[name]) ? saved[name] : values[0]]));
}

export function initTheme(onChange) {
  const settings = load();
  const dialog = $('#appearance');
  const apply = () => {
    const { dataset } = document.documentElement;
    if (settings.mode === 'auto') delete dataset.theme;
    else dataset.theme = settings.mode;
    dataset.color = settings.color;
    dataset.font = settings.font;
    $('meta[name=theme-color]').content = cssColor('--bg');
  };
  // Canvas text does not update by itself, so wait for the font before redrawing.
  const changed = async () => {
    apply();
    await document.fonts.load(`16px ${getComputedStyle(document.body).fontFamily}`);
    onChange();
  };
  for (const [name, value] of Object.entries(settings)) {
    dialog.querySelector(`input[name=${name}][value=${value}]`).checked = true;
  }
  dialog.addEventListener('change', (event) => {
    settings[event.target.name] = event.target.value;
    localStorage.setItem(KEY, JSON.stringify(settings));
    changed();
  });
  $('#theme-btn').setAttribute('aria-label', 'Appearance: colour, font, light or dark');
  $('#theme-btn').addEventListener('click', () => dialog.showModal());
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', changed);
  apply();
}
