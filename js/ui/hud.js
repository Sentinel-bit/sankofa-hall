// Everything drawn in HTML over the 3D view.
import { safeLink } from '../content.js';
import { settings, settingsForm, onSettings } from '../settings.js';

export const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const n = Object.assign(document.createElement(tag), props); n.append(...children); return n; };
const DRAWERS = ['info', 'cat', 'visitorInfo', 'access'];

export function createHud(content, actions) {
  const { museum } = content;
  let opener = null, captionTimer = null;
  document.title = museum.title; $('title').textContent = museum.title; $('tagline').textContent = museum.tagline; $('wTag').textContent = museum.tagline; $('wGreet').textContent = museum.greeting;
  settingsForm($('aForm'));
  const hud = {
    drawerOpen: () => DRAWERS.some(d => !$(d).hidden),
    reading: () => !$('info').hidden || !$('visitorInfo').hidden,
    drawer(id) {
      if (!hud.drawerOpen()) opener = document.activeElement;
      for (const d of DRAWERS) $(d).hidden = d !== id; $(id).scrollTop = 0;
      ($(id).querySelector('h2[tabindex]') || $(id).querySelector('button')).focus({ preventScroll: true });
    },
    closeDrawers() { if (!hud.drawerOpen()) return; for (const d of DRAWERS) $(d).hidden = true; const back = opener && opener.isConnected && opener.offsetParent ? opener : $('stage'); back.focus({ preventScroll: true }); opener = null; },
    exhibit(e) {
      const d = e.data; $('iTitle').textContent = d.title; $('iMeta').textContent = d.meta; $('iBody').textContent = d.story; $('iLook').textContent = d.look; $('iLookH').hidden = !d.look;
      const link = d.credit && safeLink(d.credit.url); $('iCredit').replaceChildren();
      if (d.credit?.label) $('iCredit').append('Picture: ', link ? el('a', { href: link, target: '_blank', rel: 'noopener', textContent: d.credit.label }) : d.credit.label);
      hud.drawer('info');
    },
    person(v, asks) {
      $('vTitle').textContent = v.name; $('vRole').textContent = v.guide ? 'Museum guide' : 'Gallery visitor'; $('vBody').textContent = '';
      $('vAsks').replaceChildren(...asks.map(([t, f]) => el('button', { textContent: t, onclick: f })));
      hud.drawer('visitorInfo');
    },
    reply(text) { $('vBody').textContent = text; },
    catalogue(exhibits, people) {
      $('list').replaceChildren(...exhibits.map(e => el('button', { onclick: () => actions.go(e) }, e.data.title, el('span', { textContent: e.seen ? 'Viewed' : e.data.type === 'painting' ? 'Painting' : 'Object' }))));
      $('folk').replaceChildren(...people.map(v => el('button', { onclick: () => actions.visit(v) }, v.name, el('span', { textContent: v.guide ? 'Guide' : 'Visitor' }))));
      hud.drawer('cat');
    },
    count(exhibits) { $('count').textContent = `${exhibits.filter(e => e.seen).length} of ${exhibits.length} exhibits viewed`; },
    tour(state) {
      $('tourbar').hidden = !state; $('bTour').textContent = state ? 'End tour' : 'Guided tour'; if (!state) return;
      if ($('tText').textContent !== state.text) { $('tText').textContent = state.text; hud.announce(state.text); }
      $('tFollow').textContent = 'Auto-follow: ' + (state.follow ? 'on' : 'off'); $('tFollow').setAttribute('aria-pressed', state.follow);
      $('tNext').hidden = !!state.done; $('tNext').textContent = state.n === actions.stops() - 1 ? 'Finish' : 'Next stop';
    },
    story(e) {
      $('story').hidden = !e; if (!e || $('sTitle').textContent === e.data.title) return;
      $('sTitle').textContent = e.data.title; const first = (e.data.story.match(/^.*?[.!?](\s|$)/) || [e.data.story])[0]; $('sText').textContent = first.trim(); hud.announce(`Near ${e.data.title}. Press Enter to read.`);
    },
    announce(text) { $('sr').textContent = text; },
    caption(who, text, ms) {
      clearTimeout(captionTimer); const c = $('captions');
      if (!text || !settings.captions) { c.hidden = true; return; }
      c.textContent = who ? `${who}: ${text}` : `[${text}]`; c.hidden = false; if (ms) captionTimer = setTimeout(() => c.hidden = true, ms);
    },
    toggle(id, label, on) { const b = $(id); b.textContent = `${label}: ${on ? 'on' : 'off'}`; b.setAttribute('aria-pressed', on); },
    map(layout, me, exhibits, crowd, room) {
      const g = $('map').getContext('2d'), k = 196 / layout.length, X = x => 52 + x * 10, Z = z => 7 + (z - layout.end) * k;
      const R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, dot = (c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
      const r = layout.rooms[room]; R('#fffaf0', 0, 0, 104, 210); R('#f1ddae', X(-4), Z(r.to), 80, (r.from - r.to) * k);
      g.strokeStyle = '#000'; g.lineWidth = 1; g.strokeRect(X(-4), Z(layout.end), 80, 196);
      for (const p of layout.portals) { R('#000', X(-4), Z(p.z), 9, 1.5); R('#000', X(4) - 9, Z(p.z), 9, 1.5); }
      for (const e of exhibits) R(e.seen ? '#0f7a4c' : '#8a7350', X(e.item.x * .93) - 2.5, Z(e.item.z * .995) - 2.5, 5, 5);
      for (const v of crowd.all) if (crowd.isShown(v)) dot(v.guide ? '#e3a416' : '#2473b5', X(v.x), Z(v.z), v.guide ? 3.6 : 2.4);
      g.save(); g.translate(X(me.x), Z(me.z)); g.rotate(-me.yaw); g.fillStyle = '#b92d20'; g.beginPath(); g.moveTo(0, -8); g.lineTo(5, 6); g.lineTo(-5, 6); g.fill(); g.restore();
    }
  };
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => actions.close());
  onSettings(key => { if (key === 'system') settingsForm($('aForm')); });
  return hud;
}
