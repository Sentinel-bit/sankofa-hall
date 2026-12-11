// What people do: choose a work, walk to it, look, chat in pairs, greet you, and lead the tour.
import * as THREE from 'three';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const damp = (c, t, k, dt) => c + (t - c) * Math.min(1, k * dt);
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const CLIP = { rest: 'idle', clasp: 'idle2', chin: 'think', point: 'present', look: 'look', listen: 'listen', talk: 'talk', wave: 'wave', welcome: 'talk2' };

function nameTag(name, sub) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#fffaf0'; x.beginPath(); x.roundRect(6, 6, 500, 116, 22); x.fill(); x.strokeStyle = '#d6a441'; x.lineWidth = 7; x.stroke(); x.fillStyle = '#000'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 46px Figtree,Arial'; x.fillText(name, 256, sub ? 46 : 64, 460); if (sub) { x.font = '400 28px Figtree,Arial'; x.fillText(sub, 256, 92, 460); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, toneMapped: false, transparent: true })); s.scale.set(.62, .155, 1); return s;
}
function bubble(onSay) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 150; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, toneMapped: false, transparent: true })); s.scale.set(.96, .281, 1); s.visible = false;
  s.say = text => {
    const x = c.getContext('2d'); x.clearRect(0, 0, 512, 150); x.fillStyle = '#fffaf0'; x.beginPath(); x.roundRect(5, 5, 502, 140, 30); x.fill(); x.strokeStyle = '#000'; x.lineWidth = 3; x.stroke(); x.fillStyle = '#000'; x.font = '600 32px Figtree,Arial'; x.textAlign = 'center';
    const lines = ['']; for (const w of text.split(' ')) { const n = lines.at(-1) + w + ' '; if (x.measureText(n).width > 465 && lines.at(-1)) lines.push(w + ' '); else lines[lines.length - 1] = n; }
    lines.forEach((l, i) => x.fillText(l.trim(), 256, 82 + (i - (lines.length - 1) / 2) * 38)); t.needsUpdate = true; s.visible = true; onSay(text);
  };
  return s;
}

export async function createCrowd({ scene, people: content, createBody, layout, exhibits, solids, shadowMaterial, me, hooks }) {
  const specs = [content.guide, ...content.visitors.slice(0, 12)];
  const bodies = await Promise.all(specs.map((s, i) => createBody({ ...s, model: s.model }, specs.length).catch(err => { console.warn('Could not load person', s.name, err); return null; })));
  const all = [], visitors = [], picks = []; let guide = null;
  const sidePos = i => ({ x: (i % 2 ? 1 : -1) * .85, z: layout.front - 8 - (i % 7) * Math.min(4.6, (layout.length - 14) / 7) });

  specs.forEach((spec, k) => {
    const body = bodies[k]; if (!body) return;
    const isGuide = k === 0, idx = isGuide ? 7 : k - 1;
    const root = new THREE.Group(); root.add(body.holder); scene.add(root);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(.75, .65), shadowMaterial); shadow.rotation.x = -Math.PI / 2; shadow.position.y = .009; root.add(shadow);
    const proxy = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, 1.85, 8), new THREE.MeshBasicMaterial({ visible: false })); proxy.position.y = .92; root.add(proxy);
    const tag = nameTag(spec.name, isGuide ? 'Museum guide' : ''); tag.position.y = body.height + .17; root.add(tag);
    const v = { name: spec.name, spec, idx, guide: isGuide, root, body, tag, x: 0, z: 0, yaw: Math.PI, speed: 0, state: 'idle', timer: .5 + idx * .6, path: [], target: null, partner: null, gesture: 'rest', gTimer: 0, talk: 0, stuck: 0, cool: 8 + idx * 3, acc: 0, step: 0 };
    v.say = bubble(text => hooks.said(v, text)); v.say.position.y = body.height + .52; root.add(v.say);
    proxy.userData.visitor = v; picks.push(proxy); all.push(v);
    if (isGuide) { guide = v; v.x = -1.45; v.z = layout.front - 3.6; v.yaw = .5; v.state = 'host'; } else { Object.assign(v, sidePos(idx)); v.yaw = idx % 2 ? -1.2 : 1.2; visitors.push(v); }
    v.body.play('idle', 0, idx * .137);
  });
  let shown = true, active = null, reserved = null;

  function spotFor(e) {
    const it = e.item;
    if (it.big) return { x: (Math.random() - .5) * 3, z: layout.end + 3.2 + Math.random() * .6, face: e.faceAt };
    if (it.side === 0) return { x: .9, z: layout.front - 2.8, face: e.faceAt };
    if (it.kind === 'artefact') return { x: it.side * 1.5, z: it.z + (Math.random() - .5) * .8, face: e.faceAt };
    return { x: it.side * (2.35 + Math.random() * .35), z: it.z + (Math.random() - .5) * 1.2, face: e.faceAt };
  }
  function walkTo(v, spot) {
    const ax = clamp(v.x * .4 + (v.idx % 2 ? .55 : -.55), -1.1, 1.1); v.path = [];
    if (Math.abs(v.z - spot.z) > 1.6) v.path.push({ x: ax, z: v.z + Math.sign(spot.z - v.z) * .7 }, { x: ax, z: spot.z - Math.sign(spot.z - v.z) * .7 });
    v.path.push({ x: spot.x, z: spot.z }); v.stuck = 0;
  }
  function choose(v) {
    const taken = new Set(visitors.filter(o => o !== v && o.target).map(o => o.target));
    const pool = exhibits.list.filter(e => !taken.has(e) && e.item.side !== 0 && e !== v.target && e !== reserved);
    const c = pool.map(e => ({ e, s: Math.abs(e.item.z - v.z) + Math.random() * 14 })).sort((a, b) => a.s - b.s)[0] || { e: exhibits.list[Math.random() * exhibits.list.length | 0] };
    if (!c.e) { v.state = 'idle'; v.timer = 5; return; }
    v.target = c.e; v.spot = spotFor(v.target); walkTo(v, v.spot); v.state = 'walk'; v.gesture = 'rest'; v.look = null; v.say.visible = false;
  }
  const others = () => shown ? [...all, me] : [guide, me].filter(Boolean);
  function steer(v, dt, maxSpeed) {
    if (!v.path.length) { v.speed = damp(v.speed, 0, 8, dt); return true; }
    const p = v.path[0]; let dx = p.x - v.x, dz = p.z - v.z; const d = Math.hypot(dx, dz), last = v.path.length === 1;
    if (d < (last ? .12 : .45)) { v.path.shift(); if (!v.path.length) { v.speed = 0; return true; } return false; }
    dx /= d; dz /= d; let slow = 1; const around = others();
    for (const o of around) { if (o === v) continue; const ox = o.x - v.x, oz = o.z - v.z, od = Math.hypot(ox, oz); if (od > 1.25 || od < .001) continue; const ahead = (ox * dx + oz * dz) / od; if (ahead < .35) continue;
      const turn = ox * dz - oz * dx > 0 ? -1 : 1, k = (1.25 - od) * 1.5; dx += turn * dz * k; dz -= turn * dx * k * .8; if (od < .72) slow = Math.min(slow, clamp((od - .5) / .3, 0, 1)); }
    const turn = wrap(Math.atan2(dx, dz) - v.yaw); v.yaw += clamp(turn, -2.6 * dt, 2.6 * dt);
    const facing = clamp(1 - Math.abs(turn) / 1.3, 0, 1), speed = Math.min(maxSpeed, .3 + d * (last ? .9 : 2)) * facing * slow;
    v.speed = damp(v.speed, speed, 3.5, dt);
    const nx = v.x + Math.sin(v.yaw) * v.speed * dt, nz = v.z + Math.cos(v.yaw) * v.speed * dt;
    const clear = Math.abs(nx) < 3.15 && nz < layout.front - .8 && nz > layout.end + .8 && !solids.some(o => Math.abs(nx - o[0]) < o[2] + .2 && Math.abs(nz - o[1]) < o[3] + .2) && !around.some(o => o !== v && Math.hypot(nx - o.x, nz - o.z) < .5 && Math.hypot(nx - o.x, nz - o.z) < Math.hypot(v.x - o.x, v.z - o.z));
    if (clear) { v.x = nx; v.z = nz; } else v.speed = 0;
    v.stuck = v.speed < .08 ? v.stuck + dt : Math.max(0, v.stuck - dt * 2); return false;
  }
  function turnTo(v, p, dt) { const a = wrap(Math.atan2(p.x - v.x, p.z - v.z) - v.yaw); if (Math.abs(a) > .05) v.yaw += clamp(a, -1.9 * dt, 1.9 * dt); }
  const eye = () => ({ x: me.x, y: me.eye, z: me.z });

  function thinkVisitor(v, dt) {
    const pd = Math.hypot(me.x - v.x, me.z - v.z);
    if (active === v) { v.speed = 0; v.look = eye(); turnTo(v, me, dt); v.timer -= dt; if (v.timer <= 0) v.gesture = v.talk > 0 ? 'talk' : 'listen'; return; }
    v.cool -= dt;
    if (v.state === 'walk') {
      let near = null, nd = 3.4; for (const e of exhibits.list) { const d = Math.hypot(e.item.x - v.x, e.item.z - v.z); if (d < nd) { nd = d; near = e; } }
      v.look = pd < 1.7 ? eye() : near ? near.faceAt : null;
      if (steer(v, dt, .78 + (v.idx % 3) * .1)) { v.state = 'view'; v.timer = 8 + Math.random() * 8; v.gTimer = 1.2; } else if (v.stuck > 3) choose(v);
    } else if (v.state === 'view') {
      v.speed = 0; turnTo(v, v.spot.face, dt); v.look = pd < 1.5 ? eye() : v.target.faceAt; v.timer -= dt; v.gTimer -= dt;
      if (v.gTimer < 0) { const o = ['rest', 'clasp', 'chin', 'look', 'rest', 'chin', 'point', 'clasp']; v.gesture = o[Math.random() * o.length | 0]; v.gTimer = v.gesture === 'point' ? 3 : 4 + Math.random() * 4; if (Math.random() < .2) { v.say.say(content.lines[Math.random() * content.lines.length | 0]); v.sayT = 3.5; } }
      if (v.timer < 0) choose(v);
    } else if (v.state === 'chat') {
      const o = v.partner; v.speed = 0; v.timer -= dt; turnTo(v, o, dt); v.look = { x: o.x, y: o.body.height - .12, z: o.z };
      const turn = Math.floor(v.timer / 3.5), mine = turn % 2 === (v.idx < o.idx ? 0 : 1); v.gesture = mine ? 'talk' : 'listen';
      if (mine && v.turnSaid !== turn) { v.turnSaid = turn; o.say.visible = false; v.say.say(content.lines[Math.random() * content.lines.length | 0]); }
      if (v.timer < 0) { v.cool = 25 + Math.random() * 20; v.partner = null; choose(v); }
    } else { v.timer -= dt; if (v.timer < 0) choose(v); }
    if (v.sayT > 0) { v.sayT -= dt; if (v.sayT <= 0 && v.state !== 'chat') v.say.visible = false; }
    if (v.cool < 0 && v.state !== 'chat') for (const o of visitors) if (o !== v && o.cool < 0 && o.state !== 'chat' && o !== active) { const d = Math.hypot(o.x - v.x, o.z - v.z);
      if (d > .75 && d < 1.9 && Math.abs(v.x) < 2.6 && Math.abs(o.x) < 2.6) { const t = 10 + Math.random() * 5; for (const [a, b] of [[v, o], [o, v]]) { a.state = 'chat'; a.partner = b; a.timer = t; a.path = []; a.turnSaid = null; } break; } }
  }

  function animate(v, dt, camera) {
    const moving = v.speed > (v.body.current === 'walk' ? .07 : .16);
    const clip = moving ? 'walk' : v.gesture === 'talk' && v.idx % 2 ? 'talk2' : CLIP[v.gesture] || 'idle';
    v.body.play(clip, moving ? .3 : .55, moving ? 0 : v.idx * .21);
    v.root.position.set(v.x, 0, v.z); v.body.holder.rotation.y = v.yaw;
    const d = Math.hypot(v.x - camera.x, v.z - camera.z);
    v.tag.visible = d < 8 && d > 1.6 && !v.say.visible;
    // up close a speech bubble would fill the screen; the caption carries the words instead
    v.say.material.opacity = clamp((d - 2.4) / .8, 0, 1);
    v.acc += dt;
    // distant people are animated less often
    if (d > 16 && v.acc < .1) return;
    if (d > 9 && v.acc < .045) return;
    let look = null;
    if (v.look && !moving) { const dx = v.look.x - v.x, dz = v.look.z - v.z, rel = wrap(Math.atan2(dx, dz) - v.yaw); if (Math.abs(rel) < 1.9) look = { yaw: rel, pitch: -Math.atan2(v.look.y - (v.body.height - .12), Math.hypot(dx, dz)) }; }
    v.body.update(Math.min(v.acc, .12), v.speed, look);
    if (moving) { const a = v.body.actions.walk, s = Math.floor(a.time / a.getClip().duration * 2); if (s !== v.step) { v.step = s; hooks.step(v); } }
    v.acc = 0;
    const cast = d < 10; if (v.casting !== cast) { v.casting = cast; v.body.model.traverse(o => { if (o.isMesh) o.castShadow = cast; }); }
  }

  return {
    all, visitors, picks, get guide() { return guide; }, walkTo, steer, turnTo, choose,
    // the work the guide is about to present: other visitors make room for the tour
    reserve(e) { reserved = e; if (e) for (const v of visitors) if (v.target === e && v !== active && (v.state === 'walk' || v.state === 'view')) choose(v); },
    get active() { return active; },
    setShown(on) { shown = on; for (const v of visitors) v.root.visible = on; },
    isShown: v => v.guide || shown,
    engage(v) {
      active = v; if (v.partner) { const o = v.partner; o.partner = null; o.state = 'idle'; o.timer = 1; o.say.visible = false; }
      if (!v.guide) { v.partner = null; v.state = 'idle'; v.timer = 3; v.path = []; v.say.visible = false; }
      v.gesture = 'wave'; v.timer = 2.2;
    },
    release() { if (!active) return; active.say.visible = false; if (!active.guide && active.state !== 'walk') choose(active); active = null; },
    update(dt, camera, guideBrain) {
      if (guide) guideBrain(guide, dt);
      if (shown) for (const v of visitors) thinkVisitor(v, dt);
      for (const v of all) if (v.guide || shown) animate(v, dt, camera);
    }
  };
}
