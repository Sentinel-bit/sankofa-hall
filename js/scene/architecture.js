// The building: floor, walls, ceiling, trim, doorways and signs. Shape data comes from arch-data.js.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { HW, HH } from '../layout.js';
import { architecture, layoutHash } from './arch-data.js';
import { radial, sign } from './textures.js';
import { mesh, mergeStatic } from './helpers.js';

function geometry(p) {
  const a = p.a, P = Math.PI;
  switch (p.s) {
    case 'box': return new THREE.BoxGeometry(...a);
    case 'plane': return new THREE.PlaneGeometry(...a);
    case 'cyl': return new THREE.CylinderGeometry(a[0], a[1], a[2], 14);
    case 'disc': return new THREE.CircleGeometry(a[0], 18);
    case 'halfdisc': return new THREE.CircleGeometry(a[0], 32, 0, P);
    case 'arch': return new THREE.TorusGeometry(a[0], a[1], 10, 32, P);
  }
  throw new Error('Unknown shape ' + p.s);
}

export function buildArchitecture(scene, L, M, museum) {
  const { parts, solids, ao } = architecture(L);
  const group = new THREE.Group(); scene.add(group);
  for (const p of parts) { const o = mesh(geometry(p), M[p.mat], ...p.p, group); o.rotation.set(...p.r); }

  const surfaces = {};
  const plane = (name, w, h, mat, pos, rot) => { const o = mesh(new THREE.PlaneGeometry(w, h), mat, ...pos, scene); o.rotation.set(...rot); o.receiveShadow = true; surfaces[name] = o; return o; };
  const P = Math.PI, len = L.length, mid = L.mid;
  // floor: a real planar reflection under a slightly translucent, imperfect timber surface
  const mirror = new Reflector(new THREE.PlaneGeometry(2 * HW, len), { textureWidth: 768, textureHeight: 768, color: 0x8a7a68, clipBias: .003 });
  mirror.rotation.x = -P / 2; mirror.position.set(0, -.004, mid); scene.add(mirror);
  plane('floor', 2 * HW, len, M.floor, [0, 0, mid], [-P / 2, 0, 0]).renderOrder = -1;
  plane('ceiling', 2 * HW, len, M.ceiling, [0, HH, mid], [P / 2, 0, 0]);
  const leftMat = M.sideWall, rightMat = M.sideWall.clone(); rightMat.map = M.sideWall.map;
  const endMat = M.endWall, frontMat = M.endWall.clone(); frontMat.map = M.endWall.map;
  plane('left', len, HH, leftMat, [-HW, HH / 2, mid], [0, P / 2, 0]);
  plane('right', len, HH, rightMat, [HW, HH / 2, mid], [0, -P / 2, 0]);
  plane('end', 2 * HW, HH, endMat, [0, HH / 2, L.end], [0, 0, 0]);
  plane('front', 2 * HW, HH, frontMat, [0, HH / 2, L.front], [0, P, 0]);

  // painted contact shadows: used where no baked lightmap matches this layout
  const painted = new THREE.Group(); scene.add(painted);
  const decal = (map, o = {}) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, ...o });
  const aoM = decal(radial([[0, 'rgba(0,0,0,.62)'], [.55, 'rgba(0,0,0,.3)'], [1, 'rgba(0,0,0,0)']]));
  const fadeC = document.createElement('canvas'); fadeC.width = 4; fadeC.height = 64; { const x = fadeC.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.6, 'rgba(0,0,0,.18)'); g.addColorStop(1, 'rgba(0,0,0,.65)'); x.fillStyle = g; x.fillRect(0, 0, 4, 64); }
  const edgeM = decal(new THREE.CanvasTexture(fadeC), { side: THREE.DoubleSide });
  const flat = (w, h, m, pos, rot) => { const o = mesh(new THREE.PlaneGeometry(w, h), m, ...pos, painted); o.rotation.set(...rot); o.renderOrder = 1; };
  for (const [x, z, w, d] of ao) flat(w, d, aoM, [x, .006, z], [-P / 2, 0, 0]);
  for (const s of [-1, 1]) {
    flat(len, .55, edgeM, [s * 3.72, .007, mid], [-P / 2, 0, -s * P / 2]);
    flat(len, .7, edgeM, [s * 3.992, HH - .55, mid], [0, -s * P / 2, P]);
    flat(len, .35, edgeM, [s * 3.985, .355, mid], [0, -s * P / 2, 0]);
  }
  for (const [z, d] of [[L.front, -1], [L.end, 1]]) flat(2 * HW, .55, edgeM, [0, .008, z + d * .28], [-P / 2, 0, d < 0 ? 0 : P]);

  // doorway signs, the welcome sign and the ceiling plaque
  for (const p of L.portals) {
    const f = mesh(new THREE.PlaneGeometry(3.2, .32), sign(p.after, 3.2, .32, 62), 0, 4.55, p.z + .256, scene);
    const b = mesh(new THREE.PlaneGeometry(3.2, .32), sign(p.before, 3.2, .32, 62), 0, 4.55, p.z - .256, scene); b.rotation.y = P; f.userData.sign = true;
  }
  if (L.portals[0]) mesh(new THREE.PlaneGeometry(2.6, .46), sign(String(museum.greeting || 'Akwaaba').toUpperCase(), 2.6, .46, 120), 0, 3.97, L.portals[0].z + .27, scene);
  if (museum.plaque) {
    const pz = L.portals[0] ? (L.front + L.portals[0].z) / 2 : L.mid;
    mesh(new THREE.BoxGeometry(5, .06, 1.1), M.brass, 0, HH - .235, pz, scene);
    const s = mesh(new THREE.PlaneGeometry(4.8, .96), sign(museum.plaque, 4.8, .96, 76), 0, HH - .268, pz, scene); s.rotation.x = P / 2;
  }
  mergeStatic(group);

  // baked light made in Blender (tools/bake_lighting.py); only valid for the layout it was baked from
  const baked = { ready: false, maps: [] };
  async function loadBaked(base) {
    try {
      const m = await (await fetch(base + '/manifest.json')).json();
      if (m.hash !== layoutHash(parts)) return false;
      const loader = new THREE.TextureLoader();
      await Promise.all(m.surfaces.map(async name => {
        const [ao, light] = await Promise.all([loader.loadAsync(`${base}/ao_${name}.jpg`), loader.loadAsync(`${base}/light_${name}.jpg`)]);
        light.colorSpace = THREE.SRGBColorSpace; ao.channel = light.channel = 1;
        const o = surfaces[name]; o.geometry.setAttribute('uv1', o.geometry.attributes.uv.clone());
        Object.assign(o.material, { aoMap: ao, lightMap: light, aoMapIntensity: .95 }); o.material.needsUpdate = true; baked.maps.push(o.material);
      }));
      painted.visible = false; baked.ready = true; return true;
    } catch (e) { console.info('Baked lighting not used:', e.message); return false; }
  }
  return { group, surfaces, mirror, painted, solids, aoMaterial: aoM, baked, loadBaked, hash: layoutHash(parts) };
}
