// Loads and checks the museum's content. Everything visitors read comes from content/*.json.
import { dbGet } from './db.js';
const FILES = ['museum', 'exhibits', 'people'];
export async function loadPublished() {
  const parts = await Promise.all(FILES.map(async n => { const r = await fetch(`content/${n}.json`, { cache: 'no-cache' }); if (!r.ok) throw new Error(`content/${n}.json could not be read (${r.status})`); return r.json().catch(e => { throw new Error(`content/${n}.json is not valid JSON: ${e.message}`); }); }));
  return normalise({ museum: parts[0], exhibits: parts[1], people: parts[2] });
}
export async function loadContent() {
  if (new URLSearchParams(location.search).has('draft')) {
    const d = await dbGet('draft').catch(() => null);
    if (d) return { ...normalise(structuredClone(d)), draft: true };
  }
  return loadPublished();
}
export function normalise({ museum, exhibits, people }) {
  if (!museum || !Array.isArray(museum.rooms) || museum.rooms.length < 2) throw new Error('museum.json needs at least two rooms');
  if (!Array.isArray(exhibits)) throw new Error('exhibits.json must be a list');
  const seen = new Set();
  const list = exhibits.filter(e => e && e.id && e.title && !seen.has(e.id) && seen.add(e.id)).map(e => ({ meta: '', story: '', look: '', ...e, type: e.type === 'artefact' ? 'artefact' : 'painting', placement: e.placement || 'wall' }));
  people = people || {};
  return { museum: { title: 'Gallery', tagline: '', greeting: 'Akwaaba', plaque: '', ...museum }, exhibits: list,
    people: { guide: { name: 'Guide', model: 'guide', sex: 'f', greeting: 'Welcome.', ...people.guide }, visitors: people.visitors || [], lines: people.lines?.length ? people.lines : ['How lovely.'] } };
}
export const storyText = e => [e.title + '.', e.story, e.look && 'Look closely. ' + e.look].filter(Boolean).join(' ');
export const safeLink = url => { try { const u = new URL(url, location.href); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };
