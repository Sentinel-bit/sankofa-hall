import { loadPublished } from '../content.js';
import { readVisits, clearVisits, summarise } from '../analytics.js';
import { $, el } from './dom.js';

let content = null, server = [];
try { content = await loadPublished(); } catch (e) { console.warn(e); }
try { const r = await fetch('api/analytics', { cache: 'no-store' }); if (r.ok) { const d = await r.json(); if (Array.isArray(d)) { server = d; $('source').add(new Option(`This server (${new Set(d.map(v => v.id)).size} visits)`, 'server')); } } } catch { /* opened without serve.py */ }
// a visit may be sent more than once as it grows: keep the latest copy of each
const latest = list => [...new Map(list.filter(v => v && v.id).map(v => [v.id, v])).values()];
const visits = () => latest($('source').value === 'server' ? server : readVisits()).filter(v => !$('mode').value || v.mode === $('mode').value);
const time = s => s < 60 ? `${Math.round(s)} s` : s < 3600 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min`;
function table(list) {
  const rows = summarise(list), have = new Set(rows.map(r => r.id));
  for (const e of content?.exhibits || []) if (!have.has(e.id)) rows.push({ id: e.id, title: e.title, seconds: 0, visits: 0, opens: 0, listens: 0, tour: 0, sessions: 0 });
  for (const r of rows) r.stopped = list.filter(v => (v.exhibits?.[r.id]?.seconds || 0) >= 2).length;
  return rows;
}
function render() {
  const list = visits(), rows = table(list), total = list.reduce((a, v) => a + (Number(v.seconds) || 0), 0), looked = rows.reduce((a, r) => a + r.seconds, 0);
  $('note').textContent = list.length ? `${list.length} visit${list.length === 1 ? '' : 's'} recorded.` : 'No visits recorded yet. Walk through the gallery, then come back here.';
  const stat = (label, value) => el('div', { className: 'panel' }, label, el('b', { textContent: value }));
  $('stats').replaceChildren(stat('Visits', String(list.length)), stat('Average visit', list.length ? time(total / list.length) : '–'), stat('Time at exhibits', time(looked)), stat('Exhibits someone stopped at', `${rows.filter(r => r.stopped).length} of ${rows.length}`));
  const max = Math.max(1, ...rows.map(r => r.seconds));
  $('bars').replaceChildren(...rows.map(r => { const fill = el('div', { className: 'fill' }); fill.style.width = r.seconds / max * 100 + '%'; if (!r.seconds) fill.hidden = true; return el('div', { className: 'bar', title: `${r.title}: ${time(r.seconds)}` }, el('span', { textContent: r.title }), el('div', { className: 'track', 'aria-hidden': 'true' }, fill), el('span', { textContent: time(r.seconds) })); }));
  $('rows').replaceChildren(...rows.map(r => el('tr', {}, el('th', { scope: 'row', textContent: r.title }), ...[time(r.seconds), r.stopped, r.stopped ? time(r.seconds / r.stopped) : '–', r.visits, r.opens, r.listens, r.tour].map(v => el('td', { className: 'num', textContent: String(v) })))));
}
function download(name, type, text) { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
// quote every cell, and stop spreadsheets from treating text as a formula
const cell = v => { let s = String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
$('csv').onclick = () => download('sankofa-exhibits.csv', 'text/csv', [['id', 'title', 'seconds', 'visits_stopped', 'looks', 'opens', 'listens', 'tour'], ...table(visits()).map(r => [r.id, r.title, Math.round(r.seconds), r.stopped, r.visits, r.opens, r.listens, r.tour])].map(r => r.map(cell).join(',')).join('\r\n'));
$('json').onclick = () => download('sankofa-visits.json', 'application/json', JSON.stringify(visits(), null, 1));
$('clear').onclick = () => { $('confirm').hidden = false; $('no').focus(); };
$('no').onclick = () => $('confirm').hidden = true;
$('yes').onclick = () => { clearVisits(); $('confirm').hidden = true; render(); };
$('source').onchange = $('mode').onchange = render;
addEventListener('storage', render);
render();
