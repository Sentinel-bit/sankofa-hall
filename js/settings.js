// Viewer preferences shared by every page: theme, text size, contrast, motion, captions, statistics.
const KEY = 'sankofa-settings';
const DEFAULTS = { theme: 'auto', quality: 'auto', textSize: 1, contrast: false, motion: 'auto', captions: true, visitors: true, statistics: true };
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const settings = { ...DEFAULTS, ...read() };
const listeners = new Set();
const query = q => matchMedia(q);
export const reducedMotion = () => settings.motion === 'reduce' || (settings.motion === 'auto' && query('(prefers-reduced-motion: reduce)').matches);
export const darkTheme = () => settings.theme === 'oled' || (settings.theme === 'auto' && query('(prefers-color-scheme: dark)').matches);

export function applyToDocument() {
  const r = document.documentElement;
  r.style.fontSize = Math.round(100 * (Number(settings.textSize) || 1)) + '%';
  r.classList.toggle('contrast', !!settings.contrast);
  r.classList.toggle('calm', reducedMotion());
  r.classList.toggle('dark', darkTheme());
}
export function set(key, value) {
  settings[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private window: keep for this visit only */ }
  applyToDocument(); listeners.forEach(f => f(key, value));
}
export const onSettings = f => listeners.add(f);
for (const q of ['(prefers-color-scheme: dark)', '(prefers-reduced-motion: reduce)']) query(q).addEventListener('change', () => { applyToDocument(); listeners.forEach(f => f('system')); });
applyToDocument();

// the settings panel markup is the same on every page
export function settingsForm(container) {
  const row = (label, control) => { const l = document.createElement('label'); l.className = 'field'; const s = document.createElement('span'); s.textContent = label; l.append(s, control); container.append(l); };
  const select = (key, options) => { const s = document.createElement('select'); for (const [v, t] of options) s.add(new Option(t, v)); s.value = String(settings[key]); s.onchange = () => set(key, key === 'textSize' ? Number(s.value) : s.value); return s; };
  const check = key => { const c = document.createElement('input'); c.type = 'checkbox'; c.checked = !!settings[key]; c.onchange = () => set(key, c.checked); return c; };
  container.replaceChildren();
  row('Text size', select('textSize', [[1, 'Standard'], [1.25, 'Large'], [1.5, 'Larger'], [1.8, 'Largest']]));
  row('Motion', select('motion', [['auto', 'Follow my device'], ['reduce', 'Reduced'], ['full', 'Full']]));
  row('Theme', select('theme', [['auto', 'Follow my device'], ['oled', 'Dark (OLED)'], ['day', 'Daylight']]));
  row('High contrast', check('contrast'));
  row('Captions', check('captions'));
  row('Show visitors in the hall', check('visitors'));
  row('Record viewing statistics', check('statistics'));
}
