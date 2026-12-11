// The content editor: everything the gallery shows, edited as forms. Drafts live in IndexedDB;
// Publish writes content/*.json through serve.py (on the computer running the server only).
import { loadPublished, normalise } from '../content.js';
import { dbGet, dbSet, dbDelete } from '../db.js';
import { $, el } from './dom.js';
import { picture, drawings } from './artwork.js';

const MODELS = [['guide', 'Woman, business dress', 'f'], ['isabella', 'Woman, party dress', 'f'], ['emmanuel', 'Man 1', 'm'], ['marnim', 'Man 2', 'm'], ['koomson', 'Man 3', 'm'], ['drey', 'Man in a suit', 'm'], ['junior', 'Man in sportswear', 'm'], ['farihan', 'Man 4', 'm']];
const PRESETS = [['stool', 'Stool'], ['drum', 'Drum'], ['akuaba', 'Akuaba figure'], ['beads', 'Beads'], ['basket', 'Basket'], ['fish', 'Fish carving']];
let data, published, canPublish = false, tab = 'exhibits', selected = 0, saveTimer = null, dirty = false;

const status = text => $('status').textContent = text;
const clean = () => structuredClone({ museum: data.museum, exhibits: data.exhibits, people: data.people });
function changed(redraw) {
  dirty = true; clearTimeout(saveTimer); status('Saving draft…');
  saveTimer = setTimeout(saveDraft, 350);
  if (redraw) render(); else renderList();
}
async function saveDraft() {
  clearTimeout(saveTimer);
  try { await dbSet('draft', clean()); status(problems()[0] || 'Draft saved in this browser. Not yet published.'); }
  catch (e) { status('The draft could not be saved here: ' + e.message + '. Use “Download backup” so you do not lose your work.'); }
}
function problems() {
  const out = [];
  for (const e of data.exhibits) { if (!String(e.title).trim()) out.push('An exhibit has no title.'); if (!String(e.story).trim()) out.push(`“${e.title}” has no story yet.`); }
  if (data.museum.rooms.some(r => !String(r.name).trim())) out.push('A room has no name.');
  return out;
}
const ask = text => new Promise(ok => { $('cText').textContent = text; $('confirm').hidden = false; $('cNo').focus(); const done = v => { $('confirm').hidden = true; ok(v); }; $('cYes').onclick = () => done(true); $('cNo').onclick = () => done(false); });
function slug(title, taken) { const base = String(title).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'exhibit'; let id = base, n = 2; while (taken.has(id)) id = `${base}-${n++}`; return id; }

/* ---------- form controls ---------- */
let uid = 0;
function field(label, control, hint) { const id = 'f' + ++uid; control.id = id; return el('label', { for: id }, label, control, hint ? el('small', { textContent: hint }) : null); }
function text(obj, key, o = {}) { const c = el(o.rows ? 'textarea' : 'input', { value: obj[key] ?? '', rows: o.rows, maxLength: o.max || (o.rows ? 4000 : 200), type: o.rows ? undefined : o.type || 'text' }); c.oninput = () => { obj[key] = c.value; changed(); }; return c; }
function number(obj, key, min, max, fallback) { const c = el('input', { type: 'number', min, max, step: .1, value: obj[key] ?? fallback }); c.onchange = () => { obj[key] = Math.min(max, Math.max(min, Number(c.value) || fallback)); c.value = obj[key]; changed(true); }; return c; }
function select(value, options, onchange) { const c = el('select'); for (const [v, t] of options) c.add(new Option(t, v)); if (value !== undefined && !options.some(o => o[0] === value)) c.add(new Option(String(value), value)); c.value = value ?? options[0]?.[0] ?? ''; c.onchange = () => onchange(c.value); return c; }
const two = (...c) => el('div', { className: 'two' }, ...c);
const button = (label, onclick, o = {}) => el('button', { type: 'button', textContent: label, onclick, ...o });
function move(list, i, d, lo = 0, hi = list.length - 1) { const j = i + d; if (j < lo || j > hi) return; [list[i], list[j]] = [list[j], list[i]]; selected = j; changed(true); }

/* ---------- uploads ---------- */
const dataUrl = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
async function shrink(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = el('canvas', { width: Math.max(1, Math.round(bmp.width * k)), height: Math.max(1, Math.round(bmp.height * k)) }), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
  return { url: c.toDataURL('image/jpeg', .88), ratio: bmp.width / bmp.height };
}
function upload(accept, handle) { const c = el('input', { type: 'file', accept }); c.onchange = async () => { const f = c.files[0]; if (!f) return; try { await handle(f); } catch (e) { status('That file could not be used: ' + e.message); } }; return c; }

/* ---------- exhibits ---------- */
function exhibitForm(e) {
  const rooms = data.museum.rooms, middle = rooms.slice(1, -1), roomOptions = (middle.length ? middle : rooms).map(r => [r.id, r.name]);
  const f = [el('h2', { textContent: e.title || 'Untitled exhibit' }),
    field('Title', text(e, 'title', { max: 80 })),
    two(field('Kind', select(e.type, [['painting', 'Painting or photograph (on a wall)'], ['artefact', 'Object (in a display case)']], v => { e.type = v; if (v === 'artefact') { e.placement = 'wall'; e.preset ||= 'stool'; e.model ??= `assets/artefacts/${e.preset}.glb`; } changed(true); })),
      e.placement === 'wall' ? field('Room', select(e.room, roomOptions, v => { e.room = v; changed(true); })) : el('p', { textContent: e.placement === 'entrance' ? 'Hangs on the entrance wall.' : 'Hangs on the far wall of the last room.' }))];
  if (e.type === 'painting') f.push(field('Position', select(e.placement, [['wall', 'In a room, along the side walls'], ['entrance', 'Entrance wall (one only)'], ['centrepiece', 'Centrepiece at the far end (one only)']], v => { if (v !== 'wall') data.exhibits.forEach(o => { if (o !== e && o.placement === v) { o.placement = 'wall'; o.room ||= roomOptions[0][0]; } }); e.placement = v; if (v === 'wall') e.room ||= roomOptions[0][0]; changed(true); })));
  f.push(field('Short description line', text(e, 'meta', { max: 120 }), 'For example: Woven cloth · Asante and Ewe'),
    field('Story', text(e, 'story', { rows: 5 }), 'Read on screen, narrated by the audio guide and shown in the text tour.'),
    field('Look closely', text(e, 'look', { rows: 2, max: 600 }), 'One detail to notice. It also describes the picture to people who cannot see it.'));
  if (e.type === 'painting') {
    f.push(two(field('Width in metres', number(e, 'width', .8, 5.6, 2.4)), field('Height in metres', number(e, 'height', .8, 3.3, 2.1))));
    const own = String(e.image || '').startsWith('data:');
    f.push(field('Upload a picture', upload('image/jpeg,image/png,image/webp', async file => { if (file.size > 30e6) throw new Error('pictures must be under 30 MB'); const r = await shrink(file); e.image = r.url; delete e.crop; delete e.credit; const w = e.width || 2.4; e.height = Math.round(Math.min(2.5, Math.max(.8, w / r.ratio)) * 10) / 10; e.width = Math.round(Math.min(3, e.height * r.ratio) * 10) / 10; changed(true); }), 'It is resized to at most 1600 pixels.'));
    if (!own) { const u = el('input', { type: 'text', value: e.image || '', placeholder: 'https://… or assets/uploads/…' }); u.onchange = () => { const v = u.value.trim(); if (v) e.image = v; else delete e.image; delete e.crop; changed(true); }; f.push(field('…or a picture address', u, 'Pictures on other websites need an internet connection.')); }
    if (e.image) f.push(button('Remove picture', () => { delete e.image; delete e.crop; delete e.credit; changed(true); }));
    f.push(field('Built-in drawing (used when there is no picture)', select(e.drawing || '', [['', 'Title card'], ...Object.keys(drawings.art).map(k => [k, k])], v => { if (v) e.drawing = v; else delete e.drawing; changed(true); })));
    const p = picture(e, 'Preview of ' + e.title); if (p) { p.className = 'preview'; f.push(p); }
    const credit = { label: e.credit?.label || '', url: e.credit?.url || '' };
    const bind = key => { const c = text(credit, key, { max: 300 }); c.oninput = () => { credit[key] = c.value; if (credit.label || credit.url) e.credit = { ...credit }; else delete e.credit; changed(); }; return c; };
    f.push(two(field('Picture credit', bind('label'), 'Who made it, and its licence.'), field('Credit link', bind('url'))));
  } else {
    f.push(field('Built-in model', select(e.preset || '', [['', 'None (plain brass form)'], ...PRESETS], v => { e.preset = v || undefined; if (v) e.model = `assets/artefacts/${v}.glb`; else delete e.model; changed(true); })));
    f.push(field('Upload your own 3D model (.glb)', upload('.glb,model/gltf-binary', async file => { if (file.size > 20e6) throw new Error('models must be under 20 MB'); const head = new TextDecoder().decode(await file.slice(0, 4).arrayBuffer()); if (head !== 'glTF') throw new Error('that is not a binary glTF (.glb) file'); const url = await dataUrl(file); e.model = 'data:model/gltf-binary;base64,' + url.slice(url.indexOf(',') + 1); delete e.preset; changed(true); }), 'A single .glb file without Draco compression. It is scaled to fit the case.'));
    if (e.model) f.push(el('p', { textContent: e.model.startsWith('data:') ? 'Your uploaded model is in the draft.' : 'Model file: ' + e.model }));
  }
  const i = data.exhibits.indexOf(e);
  f.push(el('div', { className: 'row' }, el('span', {}, button('Move earlier', () => move(data.exhibits, i, -1)), ' ', button('Move later', () => move(data.exhibits, i, 1))),
    button('Delete exhibit', async () => { if (await ask(`Delete “${e.title}”?`)) { data.exhibits.splice(data.exhibits.indexOf(e), 1); selected = Math.max(0, i - 1); changed(true); } })));
  return f;
}
function addExhibit(type) {
  const rooms = data.museum.rooms, room = (rooms[1] && rooms.length > 2 ? rooms[rooms.length - 2] : rooms[rooms.length - 1]).id;
  const title = type === 'painting' ? 'New painting' : 'New object';
  const e = { id: slug(title, new Set(data.exhibits.map(x => x.id))), title, type, room, placement: 'wall', meta: '', story: '', look: '', ...(type === 'painting' ? { width: 2.4, height: 2.1 } : { preset: 'stool', model: 'assets/artefacts/stool.glb' }) };
  data.exhibits.push(e); selected = data.exhibits.length - 1; changed(true); $('form').querySelector('input')?.select();
}

/* ---------- rooms, people, museum ---------- */
function roomForm(r, i) {
  const rooms = data.museum.rooms, last = rooms.length - 1;
  const colour = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(r.light) ? r.light : '#ffc277' }); colour.oninput = () => { r.light = colour.value; changed(); };
  const f = [el('h2', { textContent: r.name }), el('p', { textContent: i === 0 ? 'The first room is the entrance court, where the guide waits.' : i === last ? 'The last room holds the centrepiece.' : `${data.exhibits.filter(e => e.placement === 'wall' && e.room === r.id).length} exhibits hang here.` }),
    field('Name on the doorway', text(r, 'name', { max: 40 })), field('Light colour', colour)];
  if (i > 0 && i < last) f.push(el('div', { className: 'row' }, el('span', {}, button('Move earlier', () => move(rooms, i, -1, 1, last - 1)), ' ', button('Move later', () => move(rooms, i, 1, 1, last - 1))),
    button('Delete room', async () => { if (rooms.length <= 3) return status('Keep at least one exhibition room.'); if (!await ask(`Delete “${r.name}”? Its exhibits move to a neighbouring room.`)) return; rooms.splice(i, 1); const to = rooms[Math.max(1, i - 1)].id; data.exhibits.forEach(e => { if (e.room === r.id) e.room = to; }); selected = 0; changed(true); })));
  return f;
}
function addRoom() { const rooms = data.museum.rooms; rooms.splice(rooms.length - 1, 0, { id: slug('room', new Set(rooms.map(r => r.id))), name: 'New room', light: '#ffc277' }); selected = rooms.length - 2; changed(true); }
const modelSelect = (p, done) => select(p.model, MODELS.map(m => [m[0], m[1]]), v => { p.model = v; p.sex = MODELS.find(m => m[0] === v)?.[2] || 'm'; done(); });
function personForm(p, i) {
  const guide = i === 0, f = [el('h2', { textContent: p.name || 'Unnamed' }), field('Name', text(p, 'name', { max: 30 })), field('Appearance', modelSelect(p, () => changed(true)))];
  if (guide) f.push(field('Greeting', text(p, 'greeting', { rows: 3, max: 400 })), field('Things visitors say to each other (one per line)', (() => { const c = el('textarea', { rows: 8, value: data.people.lines.join('\n') }); c.oninput = () => { data.people.lines = c.value.split('\n').map(s => s.trim()).filter(Boolean).slice(0, 40); changed(); }; return c; })()));
  else f.push(field('What they say about themselves', text(p, 'bio', { rows: 3, max: 400 })), button('Remove visitor', async () => { if (await ask(`Remove ${p.name}?`)) { data.people.visitors.splice(i - 1, 1); selected = 0; changed(true); } }));
  return f;
}
function addVisitor() { if (data.people.visitors.length >= 12) return status('Twelve visitors is the most the hall can hold.'); data.people.visitors.push({ name: 'New visitor', model: 'emmanuel', sex: 'm', bio: '' }); selected = data.people.visitors.length; changed(true); }
function museumForm() {
  const m = data.museum; m.analytics ||= { sendToServer: false };
  const send = el('input', { type: 'checkbox', checked: !!m.analytics.sendToServer }); send.onchange = () => { m.analytics.sendToServer = send.checked; changed(); };
  return [el('h2', { textContent: 'Museum' }), field('Name', text(m, 'title', { max: 40 })), field('Line under the name', text(m, 'tagline', { max: 80 })), two(field('Greeting word', text(m, 'greeting', { max: 20 })), field('Ceiling plaque', text(m, 'plaque', { max: 40 }))),
    el('label', {}, el('span', {}, send, ' Collect viewing statistics to this server'), el('small', { textContent: 'Off: statistics stay in each visitor’s browser. Tell your visitors if you switch this on.' }))];
}

/* ---------- screen ---------- */
const TABS = {
  exhibits: { label: 'Exhibits', items: () => data.exhibits, name: e => e.title, note: e => e.placement === 'wall' ? data.museum.rooms.find(r => r.id === e.room)?.name || '' : e.placement, form: exhibitForm, add: [['+ Painting', () => addExhibit('painting')], ['+ Object', () => addExhibit('artefact')]] },
  rooms: { label: 'Rooms', items: () => data.museum.rooms, name: r => r.name, note: () => '', form: roomForm, add: [['+ Room', addRoom]] },
  people: { label: 'People', items: () => [data.people.guide, ...data.people.visitors], name: p => p.name, note: (p, i) => i === 0 ? 'Guide' : 'Visitor', form: personForm, add: [['+ Visitor', addVisitor]] },
  museum: { label: 'Museum', items: () => [data.museum], name: () => 'Name and settings', note: () => '', form: museumForm, add: [] }
};
function renderList() {
  const t = TABS[tab], items = t.items();
  $('list').replaceChildren(...t.add.map(([label, fn]) => button(label, fn, { className: 'primary' })), ...items.map((x, i) => { const b = button('', () => { selected = i; render(); }); b.append(t.name(x, i) || '(untitled)', el('span', { textContent: t.note(x, i) })); if (i === selected) b.setAttribute('aria-current', 'true'); return b; }));
}
function render() {
  const t = TABS[tab], items = t.items(); selected = Math.max(0, Math.min(selected, items.length - 1));
  $('tabs').replaceChildren(...Object.entries(TABS).map(([k, v]) => button(v.label, () => { tab = k; selected = 0; render(); }, { 'aria-pressed': String(k === tab) })));
  renderList();
  $('form').replaceChildren(...(items.length ? t.form(items[selected], selected) : [el('p', { textContent: 'Nothing here yet. Use the add button.' })]));
}

/* ---------- publish, backup, restore ---------- */
$('publish').onclick = async () => {
  const bad = problems().find(p => /no title|no name/.test(p)); if (bad) return status(bad);
  await saveDraft(); $('publish').disabled = true; status('Publishing…');
  try {
    const r = await fetch('api/content', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Sankofa': '1' }, body: JSON.stringify(clean()) });
    const reply = await r.json().catch(() => ({})); if (!r.ok) throw new Error(reply.error || `the server answered ${r.status}`);
    data.exhibits = reply.exhibits; published = clean(); await dbDelete('draft'); dirty = false; render(); status('Published. The gallery now shows these changes. A backup of the previous version is in data/backups.');
  } catch (e) { status('Not published: ' + e.message); }
  $('publish').disabled = false;
};
$('export').onclick = () => { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(clean(), null, 1)], { type: 'application/json' })), download: 'sankofa-content-backup.json' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
$('import').onclick = () => $('file').click();
$('file').onchange = async () => { const f = $('file').files[0]; $('file').value = ''; if (!f) return; try { const next = normalise(JSON.parse(await f.text())); if (!await ask('Replace the current draft with this backup?')) return; data = next; selected = 0; changed(true); } catch (e) { status('That backup could not be read: ' + e.message); } };
$('discard').onclick = async () => { if (!await ask('Throw away the draft and go back to the published content?')) return; clearTimeout(saveTimer); await dbDelete('draft').catch(() => {}); data = structuredClone(published); dirty = false; selected = 0; render(); status('Showing the published content.'); };
// finish writing the draft before a preview tab reads it
$('preview').addEventListener('pointerdown', () => { if (dirty) saveDraft(); });
addEventListener('beforeunload', () => { if (dirty) saveDraft(); });

try {
  published = await loadPublished();
  const draft = await dbGet('draft').catch(() => null);
  data = draft ? normalise(draft) : structuredClone(published); render();
  try { const r = await fetch('api/status', { cache: 'no-store' }); canPublish = r.ok && (await r.json()).editor === true; } catch { canPublish = false; }
  $('publish').disabled = !canPublish;
  status((draft ? 'Restored your unpublished draft.' : 'Showing the published content.') + (canPublish ? '' : ' Publishing needs serve.py, opened on the computer that runs it. You can still edit, preview and download a backup.'));
} catch (e) { console.error(e); status('The editor could not load: ' + e.message); }
