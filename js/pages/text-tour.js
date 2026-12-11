// The whole museum as a plain, readable page: same content as the 3D hall, in walking order.
import { loadContent, storyText, safeLink } from '../content.js';
import { settings, settingsForm, onSettings } from '../settings.js';
import { buildLayout, roomIndex } from '../layout.js';
import { createRecorder } from '../analytics.js';
import { createAudio } from '../audio.js';
import { $, el } from './dom.js';
import { picture } from './artwork.js';

settingsForm($('aForm'));
$('aForm').querySelectorAll('.field').forEach(f => { if (/visitors/.test(f.textContent)) f.remove(); });
onSettings(k => { if (k === 'system') settingsForm($('aForm')); });
try {
  const content = await loadContent(), { museum } = content, layout = buildLayout(museum, content.exhibits);
  document.title = `Text tour · ${museum.title}`; $('title').textContent = museum.title; $('tagline').textContent = museum.tagline;
  $('intro').textContent = `${museum.greeting}. ${layout.items.length} exhibits in ${layout.rooms.length} rooms, listed in the order you would walk past them.${content.draft ? ' You are previewing your unpublished draft.' : ''}`;
  $('back').href = content.draft ? 'index.html?draft' : 'index.html';
  const recorder = createRecorder('text', museum.analytics || {});
  const audio = createAudio({ caption: (who, line) => { const c = $('caption'); c.hidden = !line || !settings.captions; if (line) c.textContent = line; }, cue: () => {} });
  let reading = null, number = 0;
  const stop = () => { audio.hush(); if (reading) { reading.textContent = 'Read aloud'; reading.setAttribute('aria-pressed', 'false'); reading = null; } };
  const entranceWall = i => i.kind === 'painting' && i.ry === Math.PI;
  const ordered = [...layout.items.filter(entranceWall), ...layout.items.filter(i => !entranceWall(i))];
  layout.rooms.forEach((room, r) => {
    const items = ordered.filter(i => (entranceWall(i) ? 0 : roomIndex(layout, i.z)) === r); if (!items.length) return;
    const id = 'room-' + r, section = el('section', { 'aria-labelledby': id }, el('h2', { id, textContent: room.name }));
    const links = el('ul');
    for (const it of items) {
      const e = it.e, anchor = 'work-' + e.id, n = ++number;
      const where = it.side === 0 ? (it.big ? 'On the far wall.' : 'On the entrance wall, behind you as you come in.') : `On your ${it.side < 0 ? 'left' : 'right'}.`;
      const say = el('button', { type: 'button', textContent: 'Read aloud', 'aria-pressed': 'false' });
      say.onclick = () => { const mine = reading === say; stop(); if (mine) return; reading = say; say.textContent = 'Stop reading'; say.setAttribute('aria-pressed', 'true'); recorder.count(e, 'listens'); audio.speak(storyText(e)); const watch = setInterval(() => { if (!audio.speaking) { clearInterval(watch); if (reading === say) stop(); } }, 400); };
      const link = e.credit && safeLink(e.credit.url);
      const alt = `${e.type === 'painting' ? 'Picture' : 'Object'}: ${e.title}. ${e.look || ''}`;
      const art = e.type === 'painting' ? picture(e, alt) : null;
      const article = el('article', { className: 'panel work', id: anchor, tabIndex: -1 },
        el('h3', { textContent: `${n}. ${e.title}` }),
        el('p', {}, el('b', { textContent: where + ' ' }), e.meta),
        art, el('p', { textContent: e.story }),
        e.look ? el('p', {}, el('b', { textContent: 'Look closely: ' }), e.look) : null,
        e.credit?.label ? el('p', {}, 'Picture: ', link ? el('a', { href: link, target: '_blank', rel: 'noopener', textContent: e.credit.label }) : e.credit.label) : null,
        say);
      article.exhibit = e; section.append(article);
      links.append(el('li', {}, el('a', { href: '#' + anchor, textContent: e.title })));
    }
    $('contents').append(el('li', {}, el('a', { href: '#' + id, textContent: room.name }), links));
    $('tour').append(section);
  });
  // statistics: the article that fills most of the screen counts as the one being read
  const visible = new Map();
  const watcher = new IntersectionObserver(list => list.forEach(x => visible.set(x.target, x.isIntersecting ? x.intersectionRect.height : 0)), { threshold: [0, .25, .5, .75, 1] });
  document.querySelectorAll('article.work').forEach(a => watcher.observe(a));
  let last = performance.now();
  setInterval(() => { const now = performance.now(), dt = Math.min(2, (now - last) / 1000); last = now; const top = [...visible].sort((a, b) => b[1] - a[1])[0]; recorder.tick(dt, top && top[1] > 120 ? top[0].exhibit : null, audio.speaking); }, 1000);
  addEventListener('keydown', e => { if (e.key === 'Escape') stop(); });
  addEventListener('pagehide', () => audio.hush());
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  if ('serviceWorker' in navigator && !content.draft) navigator.serviceWorker.register('sw.js').catch(() => {});
} catch (e) {
  console.error(e);
  $('intro').textContent = location.protocol === 'file:' ? 'Please start the included server (see README) — browsers do not let a page opened from disk read its content files.' : 'The text tour could not load: ' + e.message;
}
