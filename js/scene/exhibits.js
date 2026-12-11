// Hangs paintings and fills display cases from the content list.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { viewPoint } from '../layout.js';
import { tex, PBR, radial, drawings, theme } from './textures.js';
import { createObjects } from './objects-fallback.js';
import { mesh, box, cyl } from './helpers.js';

const { R, C, poly, kente, art } = drawings;
const gltf = new GLTFLoader();

function wrap(x, text, cx, y, width, step, max = 4) {
  const lines = ['']; for (const w of String(text).split(/\s+/)) { const n = (lines.at(-1) + ' ' + w).trim(); if (x.measureText(n).width > width && lines.at(-1)) lines.push(w); else lines[lines.length - 1] = n; }
  lines.slice(0, max).forEach((l, i, a) => x.fillText(l, cx, y + (i - (a.length - 1) / 2) * step, width));
}
const label = text => new THREE.MeshBasicMaterial({ map: tex(512, 96, (x, w, h) => { R(x, '#fffaf0', 0, 0, w, h); R(x, theme.P.gold, 0, 0, w, 4); R(x, theme.P.gold, 0, h - 4, w, 4); x.fillStyle = '#000'; x.font = '700 42px Figtree,system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2, w - 30); }), toneMapped: false });

export async function buildExhibits(scene, L, M, arch) {
  const list = [], picks = [], spin = [], pending = [];
  const poolM = new THREE.MeshBasicMaterial({ map: radial([[0, 'rgba(255,205,135,.5)'], [.5, 'rgba(255,195,120,.16)'], [1, 'rgba(255,190,110,0)']]), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, blending: THREE.AdditiveBlending, opacity: .4 });
  const photos = new Map(), photoLoader = new THREE.TextureLoader(); photoLoader.setCrossOrigin('anonymous');
  function usePhoto(e, material, aspect) {
    if (!e.image) return;
    if (!photos.has(e.image)) photos.set(e.image, photoLoader.loadAsync(e.image));
    photos.get(e.image).then(src => {
      const t = src.clone(), ia = src.image.width / src.image.height; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const [zoom = 1, ox = .5, oy = .5] = e.crop || [], rx = Math.min(1, aspect / ia) * zoom, ry = Math.min(1, ia / aspect) * zoom;
      t.repeat.set(rx, ry); t.offset.set((1 - rx) * ox, (1 - ry) * (1 - oy)); t.needsUpdate = true; material.map = material.emissiveMap = t; material.needsUpdate = true;
    }).catch(() => console.warn('Picture unavailable, keeping drawn artwork:', e.id));
  }
  function artwork(e, w, h) {
    const big = w > 4, width = big ? 960 : 800;
    return tex(width, Math.round(width * h / w), (c, a, b) => {
      if (art[e.drawing]) return art[e.drawing](c, a, b);
      R(c, theme.P.ground, 0, 0, a, b); kente(c, a, 96, e.title.length + 3, 48); c.save(); c.translate(0, b - 96); kente(c, a, 96, e.title.length + 9, 48); c.restore();
      c.fillStyle = theme.P.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 68px "Bricolage Grotesque",Georgia,serif'; wrap(c, e.title, a / 2, b / 2, a - 100, 80);
    });
  }
  function register(item, group, light) {
    const i = list.length, p = group.position;
    const entry = { i, id: item.e.id, data: item.e, item, group, view: viewPoint(item), light, seen: false, faceAt: new THREE.Vector3(p.x, item.kind === 'artefact' ? 1.4 : 2.4, p.z) };
    group.traverse(o => { if (o.isMesh && !o.userData.noPick) { o.userData.exhibit = entry; picks.push(o); } });
    list.push(entry); return entry;
  }
  const bars = (g, w, h, t, d, mat, z) => { for (const [bw, bh, x, y] of [[w + 2 * t, t, 0, h / 2 + t / 2], [w + 2 * t, t, 0, -h / 2 - t / 2], [t, h, -w / 2 - t / 2, 0], [t, h, w / 2 + t / 2, 0]]) mesh(box(bw, bh, d), mat, x, y, z, g); };

  function painting(it) {
    const { e, x, z, ry, w, h, y } = it, n = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
    const g = new THREE.Group(); g.position.set(x + n.x * .02, y, z + n.z * .02); g.rotation.y = ry; scene.add(g);
    mesh(box(w + .04, h + .04, .05), M.woodDark, 0, 0, .03, g);
    bars(g, w + .06, h + .06, .1, .14, M.wood, .075); bars(g, w, h, .035, .11, M.brass, .075); bars(g, w + .27, h + .27, .02, .16, M.brass, .075);
    const map = artwork(e, w, h);
    // mostly self-lit so colours stay true; the spotlight only adds shape on top
    const am = PBR({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: .42, color: 0xb4b4b4, roughness: .9, metalness: 0, envMapIntensity: .15 });
    mesh(new THREE.PlaneGeometry(w, h), am, 0, 0, .082, g); usePhoto(e, am, w / h);
    mesh(new THREE.PlaneGeometry(w, h), M.glass, 0, 0, .105, g).userData.noPick = true;
    mesh(new THREE.PlaneGeometry(1.4, .26), label(e.title), 0, -h / 2 - .34, it.niche ? .35 : .07, g);
    const wash = mesh(new THREE.PlaneGeometry(w * 1.7, h * 1.6), poolM, x + n.x * .035, y + .45, z + n.z * .035, scene); wash.rotation.y = ry;
    register(it, g, { pos: new THREE.Vector3(x + n.x * 1.6, 4.55, z + n.z * 1.6), target: new THREE.Vector3(x, y, z), angle: it.big ? .95 : Math.atan(Math.max(w, h) * .62 / 2.4), shadow: false });
  }

  function artefact(it) {
    const { e, x, z, side: s } = it, g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    const gm = mesh(box(.95, 1.3, .95), M.glass, 0, 1.69, 0, g); gm.userData.noPick = true;
    const front = mesh(new THREE.PlaneGeometry(.84, .16), label(e.title), -s * .456, .66, 0, g); front.rotation.y = -s * Math.PI / 2;
    // an invisible block makes the whole pedestal clickable (its visible wood is merged into the architecture)
    mesh(box(1.04, 1, 1.04), new THREE.MeshBasicMaterial({ visible: false }), 0, .5, 0, g);
    const o = new THREE.Group(); o.position.y = 1.025; o.rotation.y = it.ry; g.add(o);
    const contact = mesh(new THREE.PlaneGeometry(.85, .85), arch.aoMaterial, 0, 1.027, 0, g); contact.rotation.x = -Math.PI / 2; contact.userData.noPick = true;
    const pool = mesh(new THREE.PlaneGeometry(2.8, 2.8), poolM, x - s * .1, .012, z, scene); pool.rotation.x = -Math.PI / 2;
    const entry = register(it, g, { pos: new THREE.Vector3(x - s * .75, 4.55, z + .35), target: new THREE.Vector3(x, 1.3, z), angle: .34, shadow: true });
    spin.push({ o, entry });
    const finish = obj => { obj.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.userData.exhibit = entry; picks.push(m); } }); o.add(obj); };
    const fallback = () => {
      const make = createObjects({ T: THREE, mesh, box, cyl, tex, theme, R, poly, L: c => PBR({ color: c, roughness: .6 }), torus: (r, t, c, p, y) => { const q = mesh(new THREE.TorusGeometry(r, t, 8, 40), PBR({ color: c, roughness: .6 }), 0, y, 0, p); q.rotation.x = Math.PI / 2; return q; } });
      const h = new THREE.Group(); if (make[e.preset]) make[e.preset](h); else { mesh(cyl(.18, .26, .6), M.brass, 0, .3, 0, h); mesh(new THREE.SphereGeometry(.17, 24, 16), M.brass, 0, .75, 0, h); }
      finish(h);
    };
    if (!e.model) return fallback();
    pending.push(gltf.loadAsync(e.model).then(file => {
      const obj = file.scene, bb = new THREE.Box3().setFromObject(obj), size = bb.getSize(new THREE.Vector3()), centre = bb.getCenter(new THREE.Vector3());
      const holder = new THREE.Group(); holder.add(obj);
      if (e.fit !== false) { const k = Math.min(.8 / Math.max(size.x, size.z, 1e-6), 1.12 / Math.max(size.y, 1e-6)); obj.position.set(-centre.x, -bb.min.y, -centre.z); holder.scale.setScalar(k); }
      obj.traverse(m => { if (m.isMesh) m.material.envMapIntensity = 1.3; });
      finish(holder);
    }).catch(err => { console.warn('Model unavailable, using the simple version:', e.id, err.message); fallback(); }));
  }

  for (const it of L.items) (it.kind === 'painting' ? painting : artefact)(it);
  await Promise.all(pending);
  const byId = new Map(list.map(e => [e.id, e]));
  return { list, byId, picks, spin, poolMaterial: poolM, tourOrder: L.tourIds.map(id => byId.get(id)) };
}
