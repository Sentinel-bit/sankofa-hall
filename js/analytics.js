// Which exhibits do people spend time with? Counts stay in this browser; nothing identifies a person.
import { settings } from './settings.js';
const KEY = 'sankofa-visits', LIMIT = 300, IDLE = 90;
export const readVisits = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
export const clearVisits = () => { try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } };

export function createRecorder(mode, { sendToServer = false } = {}) {
  const session = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), start: new Date().toISOString(), mode, seconds: 0, exhibits: {} };
  let idle = 0, sinceSave = 0, focus = null, held = 0, dirty = false;
  const row = e => session.exhibits[e.id] ||= { title: e.title, seconds: 0, visits: 0, opens: 0, listens: 0, tour: 0 };
  function save() {
    if (!settings.statistics || !dirty) return;
    try { const all = readVisits().filter(s => s.id !== session.id); all.push(session); localStorage.setItem(KEY, JSON.stringify(all.slice(-LIMIT))); } catch { /* storage full or blocked */ }
  }
  function send() {
    if (!sendToServer || !settings.statistics || !dirty) return;
    fetch('api/analytics', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-Sankofa': '1' }, body: JSON.stringify(session) }).catch(() => {});
  }
  for (const t of ['pointerdown', 'keydown', 'pointermove', 'wheel', 'scroll']) addEventListener(t, () => idle = 0, { passive: true, capture: true });
  addEventListener('visibilitychange', () => { if (document.hidden) { save(); send(); } });
  addEventListener('pagehide', () => { save(); send(); });
  return {
    session, save,
    active: () => idle = 0,
    // call every frame with the exhibit the visitor is looking at (or null)
    tick(dt, exhibit, busy = false) {
      if (!settings.statistics || document.hidden) return;
      idle = busy ? 0 : idle + dt; if (idle > IDLE) return;
      session.seconds += dt;
      if (exhibit?.id !== focus) { focus = exhibit?.id ?? null; held = 0; }
      if (exhibit) { const before = held; held += dt; const r = row(exhibit); r.seconds += dt; if (before < 2 && held >= 2) r.visits++; dirty = true; }
      sinceSave += dt; if (sinceSave > 5) { sinceSave = 0; save(); }
    },
    count(exhibit, what) { if (!settings.statistics || !exhibit) return; row(exhibit)[what]++; dirty = true; save(); }
  };
}

export function summarise(visits) {
  const by = new Map();
  for (const v of visits) for (const [id, r] of Object.entries(v.exhibits || {})) {
    const t = by.get(id) || { id, title: String(r.title || id), seconds: 0, visits: 0, opens: 0, listens: 0, tour: 0, sessions: 0 };
    for (const k of ['seconds', 'visits', 'opens', 'listens', 'tour']) t[k] += Number(r[k]) || 0;
    t.title = String(r.title || t.title); t.sessions++; by.set(id, t);
  }
  return [...by.values()].sort((a, b) => b.seconds - a.seconds);
}
