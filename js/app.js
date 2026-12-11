import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadContent, storyText } from './content.js';
import { settings, set, onSettings, reducedMotion, darkTheme } from './settings.js';
import { buildLayout, roomIndex } from './layout.js';
import { createMaterials } from './scene/textures.js';
import { buildArchitecture } from './scene/architecture.js';
import { buildExhibits } from './scene/exhibits.js';
import { createLighting } from './scene/lighting.js';
import { createCharacterFactory } from './visitors/characters.js';
import { createCrowd, clamp, damp, wrap } from './visitors/behaviour.js';
import { createTour } from './tour.js';
import { createAudio } from './audio.js';
import { createHud, $ } from './ui/hud.js';
import { createInput } from './ui/input.js';
import { createRecorder } from './analytics.js';
import { createVR } from './vr.js';

const LEVELS = { high: { pr: 1.75, spots: 8, shadows: 2, sun: true, mirror: true, dust: 520 }, medium: { pr: 1.25, spots: 6, shadows: 1, sun: true, mirror: false, dust: 300 }, low: { pr: .85, spots: 3, shadows: 0, sun: false, mirror: false, dust: 100 } };

export async function start() {
  const progress = (v, t) => { $('load').value = v; if (t) $('wText').textContent = t; return new Promise(r => setTimeout(r, 16)); };
  const content = await loadContent();
  await progress(8, 'Opening the gallery…');
  $('draftNote').hidden = !content.draft;
  if (content.draft) document.querySelectorAll('a[href="text-tour.html"]').forEach(a => a.href = 'text-tour.html?draft');
  const stage = $('stage');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
  catch { throw new Error('this browser could not start WebGL 2. Try a recent browser or turn on hardware acceleration. The text-only tour below works without it.'); }
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  stage.appendChild(renderer.domElement);
  renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); window.hallFail('The graphics system was interrupted. Reload the page, and pick lower graphics if it happens again.'); });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, 1, .08, 80), rig = new THREE.Group();
  camera.rotation.order = 'YXZ'; rig.add(camera); scene.add(rig);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture;

  const layout = buildLayout(content.museum, content.exhibits);
  const me = { x: 0, z: layout.front - 1.4, yaw: 0, pitch: 0, eye: 1.66 };
  if (document.fonts) await Promise.race([Promise.all(['800 40px "Bricolage Grotesque"', '700 30px Figtree', '400 30px Figtree'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
  await progress(18, 'Building the hall…');
  const M = createMaterials(layout.length);
  const arch = buildArchitecture(scene, layout, M, content.museum);
  await progress(34, 'Hanging the exhibits…');
  const exhibits = await buildExhibits(scene, layout, M, arch);
  await arch.loadBaked('assets/lightmaps');
  const lighting = createLighting(scene, renderer, layout, M, arch, exhibits);
  await progress(52, 'Welcoming the visitors…');

  /* ---------- state ---------- */
  const state = { started: false, current: null, near: null, hover: null, hoverPerson: null, room: 0, glide: null, zoom: 0, bob: 0, level: 'high' };
  let hud, vr, input, tour, crowd;
  const recorder = createRecorder(matchMedia('(pointer:coarse)').matches ? 'touch' : 'desktop', content.museum.analytics || {});
  const audio = createAudio({
    caption: (who, line) => { hud?.caption(who, line); if (settings.captions) vr?.caption(line ? `${who}: ${line}` : null); },
    cue: text => { hud?.caption(null, text, 3500); }
  });
  const hooks = {
    said: (v, text) => { v.talk = Math.min(6, text.length * .06); if (Math.hypot(v.x - me.x, v.z - me.z) < 5.5 && !audio.speaking && crowd?.active !== v) { hud.caption(v.name, text, 3500); if (vr?.presenting && settings.captions) vr.caption(`${v.name}: ${text}`); } },
    step: v => { const d = Math.hypot(me.x - v.x, me.z - v.z); if (d < 5) audio.footfall(.05 * (1 - d / 5)); }
  };
  const solids = arch.solids;
  const canStand = (x, z) => Math.abs(x) < 3.45 && z < layout.front - .6 && z > layout.end + .8 && solids.every(o => Math.abs(x - o[0]) > o[2] || Math.abs(z - o[1]) > o[3]);
  const peopleBase = 'assets/people';
  try {
    const createBody = await createCharacterFactory(peopleBase, 8, p => progress(52 + p * 34));
    crowd = await createCrowd({ scene, people: content.people, createBody, layout, exhibits, solids, shadowMaterial: arch.aoMaterial, me, hooks });
  } catch (e) {
    console.warn('People unavailable:', e);
    crowd = await createCrowd({ scene, people: { ...content.people, visitors: [] }, createBody: () => Promise.reject(e), layout, exhibits, solids, shadowMaterial: arch.aoMaterial, me, hooks });
  }
  $('bTour').hidden = $('bWTour').hidden = !crowd.guide || !exhibits.list.length;

  /* ---------- actions ---------- */
  function flyTo(v) {
    if (vr.presenting) return vr.jump(v);
    if (reducedMotion()) { // no gliding: dip to black and arrive
      state.glide = null; $('fade').classList.add('on'); setTimeout(() => $('fade').classList.remove('on'), 120);
      Object.assign(me, { x: v.x, z: v.z, yaw: v.yaw, pitch: v.pitch }); return;
    }
    const dy = wrap(v.yaw - me.yaw), dist = Math.hypot(v.x - me.x, v.z - me.z);
    state.glide = { t: 0, d: clamp(.7 + dist * .1 + Math.abs(dy) * .2, .9, 3.6), a: { ...me }, b: { x: v.x, z: v.z, yaw: me.yaw + dy, pitch: v.pitch }, c: dist > 4 ? 0 : (me.x + v.x) / 2 };
  }
  function stepGlide(dt) {
    const g = state.glide; g.t = Math.min(1, g.t + dt / g.d); const k = g.t < .5 ? 4 * g.t ** 3 : 1 - (-2 * g.t + 2) ** 3 / 2, u = 1 - k;
    me.x = u * u * g.a.x + 2 * u * k * g.c + k * k * g.b.x; me.z = g.a.z + (g.b.z - g.a.z) * k; me.yaw = g.a.yaw + (g.b.yaw - g.a.yaw) * k; me.pitch = g.a.pitch + (g.b.pitch - g.a.pitch) * k; if (g.t >= 1) state.glide = null;
  }
  function markSeen(e) { e.seen = true; hud.count(exhibits.list); }
  function listen(e) { if (audio.speaking) return audio.hush(); recorder.count(e.data, 'listens'); audio.speak(storyText(e.data)); }
  const beside = e => exhibits.list[(e.i + 1) % exhibits.list.length];
  function vrExhibit(e) {
    vr.show({ title: e.data.title, meta: e.data.meta, body: e.data.story, look: e.data.look, buttons: [['Listen', () => listen(e)], ['Next exhibit', () => go(beside(e))], ['Close', close]] });
  }
  function open(e) {
    release(); state.current = e; markSeen(e); recorder.count(e.data, 'opens'); audio.chime();
    hud.exhibit(e); if (vr.presenting) vrExhibit(e);
    if (audio.narrate) listen(e); if (input.locked()) document.exitPointerLock();
  }
  function release() { crowd.release(); }
  function close() { hud.closeDrawers(); vr.hide(); state.current = null; release(); audio.hush(); }
  function go(e) {
    const v = { ...e.view };
    if (stage.clientWidth <= 700 && !vr.presenting) { const p = e.group.position, k = e.item.kind === 'painting' ? 1.5 : 1.3; v.x = clamp(p.x + (v.x - p.x) * k, -3.4, 3.4); v.z = p.z + (v.z - p.z) * k; }
    tour.setFollow(false); flyTo(v); open(e);
  }
  function talkTo(person) {
    close(); crowd.engage(person);
    const nearest = () => exhibits.list.reduce((a, e) => Math.hypot(e.item.x - person.x, e.item.z - person.z) < Math.hypot(a.item.x - person.x, a.item.z - person.z) ? e : a, exhibits.list[0]);
    const reply = text => { hud.reply(text); person.talk = Math.min(9, text.length * .05); if (audio.narrate) audio.speak(text, person.name); if (vr.presenting) showTalk(text); };
    const sankofa = exhibits.byId.get('sankofa'), first = exhibits.tourOrder[0], last = exhibits.tourOrder.at(-1);
    const asks = person.guide ? [
      ['Start the guided tour', () => { close(); tour.start(); }],
      first && ['What should I see first?', () => reply(`Begin with ${first.data.title}, then walk through each room toward ${last.data.title} at the far end.`)],
      sankofa && ['What does Sankofa mean?', () => reply(sankofa.data.story)]
    ].filter(Boolean) : [
      ['What are you looking at?', () => { const e = person.target || nearest(); reply(e ? `I have been looking at ${e.data.title}. ${e.data.look || e.data.story}` : 'Just taking it all in.'); }],
      ['What do you think of the hall?', () => reply('I like how each room has its own mood, and the way the light falls on every piece.')],
      ['About you', () => reply(person.spec.bio || 'I am enjoying my visit.')]
    ];
    const showTalk = text => vr.show({ title: person.name, meta: person.guide ? 'Museum guide' : 'Gallery visitor', body: text, buttons: [...asks, ['Close', close]] }, true);
    hud.person(person, asks);
    reply(person.guide ? person.spec.greeting : `Hello! I’m ${person.name}. ${person.spec.bio || ''}`);
    if (input.locked()) document.exitPointerLock();
  }
  function vrMenu() {
    vr.show({ title: content.museum.title, meta: 'Left stick walks · right stick turns · trigger selects or teleports', body: tour.active ? tour.state.text : 'Point at a work or a person and pull the trigger.', buttons: [
      tour.active ? ['Next stop', () => { tour.next(); vr.hide(); }] : ['Guided tour', () => { vr.hide(); tour.start(); }],
      ...(tour.active ? [['End tour', () => { tour.end(); vr.hide(); }]] : []),
      ['First exhibit', () => exhibits.tourOrder[0] && go(exhibits.tourOrder[0])],
      ['Sound ' + (audio.on ? 'off' : 'on'), () => { setSound(!audio.on); vrMenu(); }],
      ['Narration ' + (audio.narrate ? 'off' : 'on'), () => { setNarration(!audio.narrate); vrMenu(); }],
      ['Leave VR', () => vr.toggle()], ['Close', close]] }, true);
  }
  function setSound(on) { if (!audio.setSound(on)) { $('bSound').textContent = 'Sound unavailable'; return; } hud.toggle('bSound', 'Sound', on); }
  function setNarration(on) { audio.narrate = on; hud.toggle('bNarr', 'Audio guide', on); if (!on) audio.hush(); else if (state.current) listen(state.current); else audio.speak('Audio guide on.'); }

  hud = createHud(content, { close, go, visit: p => { if (!p.guide && !crowd.isShown(p)) set('visitors', true); flyTo({ x: clamp(p.x + Math.sin(p.yaw) * 1.5, -3.2, 3.2), z: clamp(p.z + Math.cos(p.yaw) * 1.5, layout.end + 1, layout.front - .8), yaw: Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw)), pitch: -.08 }); talkTo(p); }, stops: () => exhibits.tourOrder.length });
  tour = createTour({ crowd, exhibits, layout, me, audio, hooks: {
    greeting: content.museum.greeting, started: () => state.started,
    starting: () => close(),
    changed: s => { hud.tour(s); if (vr?.presenting && s && settings.captions && !audio.speaking) vr.caption(s.text); },
    announce: (g, text) => { if (audio.narrate) audio.speak(text, g.name); else hud.caption(g.name, text, 8000); },
    presented: (e, text) => { markSeen(e); recorder.count(e.data, 'tour'); audio.chime(); if (audio.narrate) audio.speak(text, content.people.guide.name); else if (vr.presenting) vrExhibit(e); }
  } });

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function castScreen(list, x, y, max) {
    const r = renderer.domElement.getBoundingClientRect(); ndc.set(input.locked() || x === undefined ? 0 : (x - r.left) / r.width * 2 - 1, input.locked() || y === undefined ? 0 : -(y - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, camera); const h = ray.intersectObjects(list, false)[0]; return h && h.distance < max ? h.object : null;
  }
  const personAt = (x, y) => { const o = castScreen(crowd.picks, x, y, 6); return o && crowd.isShown(o.userData.visitor) ? o.userData.visitor : null; };
  const exhibitAt = (x, y) => castScreen(exhibits.picks, x, y, 14)?.userData.exhibit || null;
  function look(dx, dy, s) { state.glide = null; tour.setFollow(false); me.yaw -= dx * s; me.pitch = clamp(me.pitch - dy * s, -1.1, 1.1); }
  input = createInput(stage, renderer.domElement, {
    started: () => state.started, close, look,
    pick: (x, y) => { const p = personAt(x, y); if (p) return talkTo(p); const e = exhibitAt(x, y); if (e) go(e); },
    activate: () => { if (state.hoverPerson) return talkTo(state.hoverPerson); if (state.hover) return go(state.hover); if (state.near) go(state.near); else if (crowd.guide && Math.hypot(crowd.guide.x - me.x, crowd.guide.z - me.z) < 3) talkTo(crowd.guide); }
  });

  vr = createVR({ renderer, scene, rig, camera, me, world: {
    canStand, close, menu: vrMenu,
    pick: r => {
      const p = r.intersectObjects(crowd.picks, false)[0]; if (p && p.distance < 7 && crowd.isShown(p.object.userData.visitor)) { talkTo(p.object.userData.visitor); return true; }
      const e = r.intersectObjects(exhibits.picks, false)[0]; if (e && e.distance < 12) { open(e.object.userData.exhibit); return true; }
      return false;
    },
    walked: d => { tour.setFollow(false); const b = state.bob; state.bob += d * 3.6; if (Math.floor(b / Math.PI) !== Math.floor(state.bob / Math.PI)) audio.footfall(.1); },
    started: () => { recorder.session.mode = 'vr'; state.glide = null; close(); arch.mirror.visible = false; M.floor.transparent = false; M.floor.opacity = 1; M.floor.needsUpdate = true; vrMenu(); },
    ended: () => { me.eye = 1.66; me.pitch = 0; applyQuality(state.level); close(); }
  } });
  vr.supported().then(ok => $('bVR').hidden = !ok);
  $('bVR').onclick = () => vr.toggle().catch(e => { console.warn(e); hud.caption(null, 'The headset could not start: ' + e.message, 6000); });

  /* ---------- buttons ---------- */
  const near = () => state.near;
  $('bPrev').onclick = () => go(exhibits.list[(state.current.i + exhibits.list.length - 1) % exhibits.list.length]); $('bNext').onclick = () => go(beside(state.current));
  $('iPlay').onclick = () => listen(state.current); $('sOpen').onclick = () => near() && go(near()); $('sPlay').onclick = () => near() && listen(near());
  $('bCat').onclick = () => { if (!$('cat').hidden) return close(); close(); hud.catalogue(exhibits.list, crowd.all); };
  const openAccess = () => { if (!$('access').hidden) return close(); close(); hud.drawer('access'); };
  $('bAccess').onclick = openAccess;
  $('wAccess').onclick = () => { enter(false); openAccess(); };
  $('bSound').onclick = () => setSound(!audio.on); $('bNarr').onclick = () => setNarration(!audio.narrate);
  $('bLook').onclick = () => { stage.focus(); input.lock(); };
  $('bTour').onclick = () => tour.active ? tour.end() : tour.start(); $('tEnd').onclick = () => tour.end(); $('tNext').onclick = () => tour.next(); $('tFollow').onclick = () => tour.setFollow(!tour.state.follow);

  /* ---------- graphics quality, theme, preferences ---------- */
  const graphics = document.createElement('select'); graphics.setAttribute('aria-label', 'Graphics quality');
  for (const [v, t] of [['auto', 'Automatic'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']]) graphics.add(new Option(t, v));
  graphics.value = settings.quality; graphics.onchange = () => set('quality', graphics.value); $('aGraphics').append(graphics);
  const guess = () => { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), n = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; if (/swiftshader|llvmpipe|software/i.test(n)) return 'low'; return matchMedia('(pointer:coarse)').matches || (navigator.hardwareConcurrency || 4) <= 4 ? 'medium' : 'high'; };
  function applyQuality(name) {
    state.level = name; const q = LEVELS[name];
    if (!renderer.xr.isPresenting) renderer.setPixelRatio(Math.min(devicePixelRatio, q.pr));
    lighting.buildPool(q.spots, q.shadows); lighting.sun.castShadow = q.sun; lighting.setDust(q.dust, !reducedMotion());
    arch.mirror.visible = q.mirror && !renderer.xr.isPresenting; M.floor.transparent = arch.mirror.visible; M.floor.opacity = arch.mirror.visible ? .86 : 1; M.floor.needsUpdate = true; size();
  }
  const chooseQuality = () => applyQuality(settings.quality === 'auto' ? guess() : settings.quality);
  function applyPreferences(key) {
    if (!key || key === 'theme' || key === 'system') lighting.applyTheme(darkTheme());
    if (!key || key === 'quality' || key === 'motion' || key === 'system') chooseQuality();
    if (!key || key === 'visitors') crowd.setShown(settings.visitors);
    if (key === 'captions' && !settings.captions) { hud.caption(null, null); vr.caption(null); }
    if (key === 'textSize') requestAnimationFrame(size);
  }
  onSettings(applyPreferences);
  let frames = 0, time = 0, slow = 0;
  function adapt(dt) { frames++; time += dt; if (time < 2) return; const fps = frames / time; frames = time = 0; if (settings.quality !== 'auto' || state.level === 'low' || document.hidden) return; slow = fps < 28 ? slow + 1 : 0; if (slow >= 3) { slow = 0; applyQuality(state.level === 'high' ? 'medium' : 'low'); } }
  function size() {
    if (renderer.xr.isPresenting) return; const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h); camera.aspect = w / h; camera.fov = (w < h ? 80 : 66) - state.zoom; camera.updateProjectionMatrix();
  }
  addEventListener('resize', size);

  /* ---------- frame ---------- */
  let mapTime = 0, hoverTime = 0;
  const camPos = new THREE.Vector3();
  function simulate(dt) {
    const keys = input.keys, k = (...a) => a.some(c => keys[c]), calm = reducedMotion();
    if (!vr.presenting) {
      const f = (k('ArrowUp', 'KeyW') ? 1 : 0) - (k('ArrowDown', 'KeyS') ? 1 : 0), s = (k('ArrowRight', 'KeyD') ? 1 : 0) - (k('ArrowLeft', 'KeyA') ? 1 : 0), t = (k('KeyQ') ? 1 : 0) - (k('KeyE') ? 1 : 0);
      if (f || s || t) { state.glide = null; tour.setFollow(false); recorder.active(); }
      me.yaw += t * 1.8 * dt;
      const sp = (k('ShiftLeft', 'ShiftRight') ? 5.2 : 2.8) * dt / Math.max(1, Math.hypot(f, s)), sn = Math.sin(me.yaw), cs = Math.cos(me.yaw), nx = me.x + (-sn * f + cs * s) * sp, nz = me.z + (-cs * f - sn * s) * sp;
      const clear = (x, z) => crowd.all.every(v => { if (!crowd.isShown(v)) return true; const d = Math.hypot(x - v.x, z - v.z); return d > .55 || d >= Math.hypot(me.x - v.x, me.z - v.z); });
      if (canStand(nx, me.z) && clear(nx, me.z)) me.x = nx; if (canStand(me.x, nz) && clear(me.x, nz)) me.z = nz;
      if (f || s) { const b = state.bob; state.bob += sp * 3.6; if (Math.floor(b / Math.PI) !== Math.floor(state.bob / Math.PI)) audio.footfall(.16); }
      if (state.glide) stepGlide(dt);
    }
    tour.follow(dt, { flyTo, gliding: !!state.glide, jumpOnly: calm || vr.presenting, canStand });
    crowd.update(dt, me, tour.brain);
    return { calm, walking: k('ArrowUp', 'ArrowDown', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD') };
  }
  function nearest() {
    let best = null, bd = 1e9;
    for (const e of exhibits.list) { const it = e.item, d = Math.hypot(it.x - me.x, it.z - me.z), reach = it.big ? 5.8 : it.kind === 'artefact' ? 2.6 : 3.7; if (d < reach && d < bd && Math.abs(wrap(Math.atan2(-(it.x - me.x), -(it.z - me.z)) - me.yaw)) < .6) { bd = d; best = e; } }
    return best;
  }
  function present(dt, now, { calm, walking }) {
    const presenting = vr.presenting, w = stage.clientWidth, h = stage.clientHeight;
    if (presenting) vr.update(dt);
    else {
      const reading = hud.reading(), narrow = innerWidth <= 700, low = reading && narrow ? '55%' : '0px';
      if (stage.style.bottom !== low) { stage.style.bottom = low; size(); }
      if (reading && !narrow) camera.setViewOffset(w, h, ($('info').offsetWidth || $('visitorInfo').offsetWidth) / 2, 0, w, h); else camera.clearViewOffset();
      const z = state.current && !calm ? 6 : 0; if (Math.abs(state.zoom - z) > .01) { state.zoom = damp(state.zoom, z, 2.5, dt); camera.fov = (w < h ? 80 : 66) - state.zoom; camera.updateProjectionMatrix(); }
      camera.position.set(me.x, me.eye + (!calm && walking ? Math.abs(Math.sin(state.bob)) * .03 : 0), me.z); camera.rotation.set(me.pitch, me.yaw, 0); camera.updateMatrixWorld();
    }
    const r = roomIndex(layout, me.z);
    if (r !== state.room) { state.room = r; const name = layout.rooms[r].name; $('room').textContent = name; if (state.started) { audio.chime(); hud.announce('Now in ' + name); hud.caption(null, 'Entering ' + name, 2500); if (presenting) vr.caption(name); } }
    lighting.update(dt, now, me, state.current, layout.rooms[state.room].light || '#ffc277', calm);
    for (const s of exhibits.spin) if (!calm && (state.hover === s.entry || state.current === s.entry)) s.o.rotation.y += dt * .6;
    state.near = nearest();
    const reading = presenting ? vr.panelOpen : hud.reading();
    const focus = !state.started ? null : state.current || (tour.active && tour.state.told && tour.state.follow ? tour.state.entry : state.near);
    if (state.started) recorder.tick(dt, focus?.data, audio.speaking || tour.active || presenting);
    if (presenting) return;
    const showStory = state.started && state.near && !reading && !tour.active && !hud.drawerOpen();
    hud.story(showStory ? state.near : null); $('help').style.visibility = showStory || tour.active ? 'hidden' : '';
    $('room').hidden = reading && innerWidth <= 700;
    hoverTime += dt;
    if (hoverTime > .08) { hoverTime = 0; const m = input.mouse(); const on = input.locked() || m; state.hover = on ? exhibitAt(...(m || [])) : null; state.hoverPerson = on ? personAt(...(m || [])) : null; }
    const tip = $('tip');
    if ((state.hover || state.hoverPerson) && !hud.drawerOpen()) {
      tip.hidden = false; tip.textContent = state.hoverPerson ? 'Talk to ' + state.hoverPerson.name : state.hover.data.title + ' · click to read';
      const p = input.locked() ? [w / 2, h / 2] : input.mouse() || [w / 2, h / 2]; tip.style.left = Math.min(p[0] + 14, w - tip.offsetWidth - 8) + 'px'; tip.style.top = p[1] + 16 + 'px';
    } else tip.hidden = true;
    stage.style.cursor = input.dragging() ? 'grabbing' : state.hover || state.hoverPerson ? 'pointer' : 'grab';
    mapTime += dt; if (mapTime > .1) { mapTime = 0; hud.map(layout, me, exhibits.list, crowd, state.room); }
  }
  let last = null;
  function step(dt, now) { present(dt, now, simulate(dt)); }
  function frame(now) { const raw = last === null ? .016 : (now - last) / 1000, dt = clamp(raw, 0, .05); last = now; step(dt, now); renderer.render(scene, camera); if (state.started && !vr.presenting) adapt(raw); }
  function enter(sound, withTour) {
    if (state.started) return; state.started = true; if (sound) setSound(true);
    $('veil').classList.add('gone'); setTimeout(() => $('veil').hidden = true, reducedMotion() ? 0 : 950); stage.focus();
    if (withTour) { audio.narrate = !!sound; hud.toggle('bNarr', 'Audio guide', audio.narrate); tour.start(); } else flyTo({ x: 0, z: layout.front - 2.3, yaw: 0, pitch: 0 });
  }
  $('bEnter').onclick = () => enter(true); $('bQuiet').onclick = () => enter(false); $('bWTour').onclick = () => enter(true, true);

  await progress(90, 'Lighting the hall…');
  applyPreferences(); $('room').textContent = layout.rooms[0].name; hud.count(exhibits.list);
  for (let i = 0; i < 30; i++) step(.05, performance.now());
  renderer.compile(scene, camera); renderer.render(scene, camera);
  clearTimeout(window.hallTimer);
  await progress(100, `Walk through ${layout.rooms.length} rooms of Ghanaian cloth, symbols, places and craft.${crowd.guide ? ` ${crowd.guide.name}, your guide, is waiting just inside.` : ''}`);
  $('load').hidden = true; $('wBtns').hidden = false; $('wAccess').hidden = false;
  renderer.setAnimationLoop(frame);
  // a small handle for automated tests and for debugging in the browser console
  window.__hall = { THREE, renderer, scene, camera, rig, me, layout, content, exhibits, crowd, tour, audio, vr, arch, state, recorder, input, go, talkTo, enter, close, step, applyQuality };
}
