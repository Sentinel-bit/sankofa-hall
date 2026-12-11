// Fill light, one following shadow light, a pool of exhibit spotlights, dust, and how each theme is lit.
import * as THREE from 'three';
import { setThemeColours } from './textures.js';
import { rnd } from './drawings.js';
import { radial } from './textures.js';

export const SPOT = 2.1;
export function createLighting(scene, renderer, L, M, arch, exhibits) {
  const hemi = new THREE.HemisphereLight(0xfff0dc, 0x4a3424, 1.5), sun = new THREE.DirectionalLight(0xffe0bd, .9), lamp = new THREE.PointLight(0xffc98a, 4, 11, 1.4);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 10, bottom: -10, near: 1, far: 24 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  scene.add(hemi, sun, sun.target, lamp);
  let pool = [], dustCount = 500;
  function buildPool(n, shadows) {
    pool.forEach(p => { scene.remove(p.l, p.l.target); p.l.dispose(); });
    pool = [...Array(Math.min(n, exhibits.list.length))].map((_, k) => { const l = new THREE.SpotLight(0xffe0b4, 0, 9, .5, .75, 1); l.castShadow = k < shadows; l.shadow.mapSize.set(512, 512); l.shadow.bias = -.0006; l.shadow.radius = 3; scene.add(l, l.target); return { l, e: null, k: 0 }; });
  }
  function updateSpots(dt, view, current) {
    const fx = -Math.sin(view.yaw), fz = -Math.cos(view.yaw);
    const rank = exhibits.list.map(e => { const p = e.light.target, dx = p.x - view.x, dz = p.z - view.z, d = Math.hypot(dx, dz); return { e, s: d - (dx * fx + dz * fz) / (d || 1) * 5 - (current === e ? 20 : 0) }; }).sort((a, b) => a.s - b.s);
    const want = new Set(), slots = pool.filter(p => p.l.castShadow).length;
    const objs = rank.filter(r => r.e.light.shadow).slice(0, slots).map(r => r.e); objs.forEach(e => want.add(e));
    for (const r of rank) { if (want.size >= pool.length) break; want.add(r.e); }
    const held = new Set(pool.filter(p => p.e && want.has(p.e)).map(p => p.e));
    for (const p of pool) {
      const keep = p.e && want.has(p.e); p.k += ((keep ? 1 : 0) - p.k) * Math.min(1, dt * (keep ? 2.5 : 6));
      if (!keep && (p.k < .03 || !p.e)) {
        const nxt = [...want].find(e => !held.has(e) && (!p.l.castShadow || e.light.shadow || !objs.length));
        if (nxt) { held.add(nxt); p.e = nxt; p.k = 0; p.l.position.copy(nxt.light.pos); p.l.target.position.copy(nxt.light.target); p.l.angle = nxt.light.angle; } else p.e = null;
      }
      p.l.intensity = p.e ? SPOT * p.k : 0;
    }
  }
  const dust = (() => {
    const n = 520, a = new Float32Array(n * 3), r = rnd(99); for (let i = 0; i < n; i++) a.set([r() * 7.4 - 3.7, .4 + r() * 4.2, L.end + r() * L.length], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ map: radial([[0, 'rgba(255,235,200,1)'], [1, 'rgba(255,235,200,0)']]), size: .03, transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(p); return { p, a, n };
  })();
  const roomColour = new THREE.Color();
  return {
    hemi, sun, buildPool,
    setDust(n, show) { dustCount = n; dust.p.geometry.setDrawRange(0, n); dust.p.visible = show; },
    applyTheme(dark) {
      setThemeColours(dark);
      const baked = arch.baked.ready;
      scene.background = new THREE.Color(dark ? '#120e0a' : '#2b2118'); scene.fog = new THREE.Fog(scene.background, dark ? 13 : 20, dark ? 40 : 60);
      hemi.intensity = (dark ? 1.15 : 1.55) * (baked ? 1.08 : 1); sun.intensity = dark ? .75 : .95; scene.environmentIntensity = dark ? .17 : .24; renderer.toneMappingExposure = dark ? 1.12 : 1;
      M.plaster.color.set(dark ? 0x4a3a2a : 0xd9c7a6); M.ceiling.color.set(dark ? 0x241b13 : 0xb9a888); M.niche.color.set(dark ? 0x2a1d14 : 0x6a4c38); M.plinth.color.set(dark ? 0x1d1712 : 0xe6dccb);
      exhibits.poolMaterial.opacity = (dark ? .5 : .28) * (baked ? .75 : 1);
      for (const m of arch.baked.maps) { m.lightMapIntensity = dark ? 2.4 : 1.7; m.needsUpdate = true; }
    },
    update(dt, now, view, current, roomColourHex, calm) {
      roomColour.set(roomColourHex); lamp.color.lerp(roomColour, Math.min(1, dt * 1.4)); lamp.position.set(view.x * .4, 3.9, view.z - 2.2);
      sun.position.set(view.x * .2 - 2.5, 9, view.z + 3.5); sun.target.position.set(0, 0, view.z - 3.5);
      updateSpots(dt, view, current);
      if (!calm && dust.p.visible) {
        for (let i = 0; i < dustCount; i++) { const j = i * 3; dust.a[j] += Math.sin(now * .0003 + i) * .02 * dt; dust.a[j + 1] -= (.012 + (i % 5) * .004) * dt; dust.a[j + 2] += Math.cos(now * .00025 + i * 1.7) * .02 * dt; if (dust.a[j + 1] < .3) dust.a[j + 1] = 4.6; }
        dust.p.geometry.attributes.position.needsUpdate = true;
      }
    }
  };
}
