// The static architecture as a list of primitives. The browser builds it with Three.js and
// tools/bake_lighting.py rebuilds the very same list in Blender, so baked light always lines up.
import { HW, HH } from '../layout.js';
export function architecture(L) {
  const p = [], solids = [], ao = [], P = Math.PI;
  const box = (mat, w, h, d, x, y, z, ry = 0) => p.push({ s: 'box', mat, a: [w, h, d], p: [x, y, z], r: [0, ry, 0] });
  const add = (s, mat, a, pos, r = [0, 0, 0]) => p.push({ s, mat, a, p: pos, r });
  const len = L.length, mid = L.mid;
  for (let z = L.front - 1.6; z > L.end + .6; z -= 3.4) { box('woodDark', 8, .2, .2, 0, HH - .1, z); box('brass', 7.4, .02, .03, 0, HH - .21, z); }
  for (const x of [-1.9, 1.9]) box('woodDark', .16, .16, len, x, HH - .08, mid);
  for (const s of [-1, 1]) {
    box('plaster', .2, .16, len, s * 3.9, HH - .08, mid); box('wood', .1, .07, len, s * 3.95, HH - .2, mid); box('cove', .035, .025, len - .2, s * 3.74, HH - .17, mid);
    box('woodDark', .09, .17, len, s * 3.96, .085, mid); box('brass', .11, .025, len, s * 3.95, .18, mid); box('wood', .07, .06, len, s * 3.97, .74, mid);
    for (const z of [L.front - .14, L.end + .14]) { box('woodDark', .28, HH, .28, s * 3.88, HH / 2, z); ao.push([s * 3.8, z, 1, 1]); }
  }
  for (const [z, d] of [[L.front, -1], [L.end, 1]]) { box('woodDark', 8, .17, .09, 0, .085, z + d * .045); box('wood', 8, .14, .16, 0, HH - .12, z + d * .08); }
  for (const z of L.pilasters) for (const s of [-1, 1]) {
    box('plaster', .3, HH - .2, .44, s * 3.85, HH / 2, z); box('woodDark', .4, .34, .56, s * 3.82, .17, z); box('wood', .4, .2, .56, s * 3.82, HH - .42, z); box('brass', .42, .04, .58, s * 3.82, .36, z); ao.push([s * 3.7, z, 1, 1.15]);
  }
  for (const { z } of L.portals) {
    for (const s of [-1, 1]) {
      box('plaster', .62, 4.3, .5, s * 3.69, 2.15, z); box('wood', .1, 4.3, .62, s * 3.36, 2.15, z); box('brass', .025, 4.1, .64, s * 3.3, 2.1, z); box('woodDark', .74, .3, .66, s * 3.66, .15, z);
      solids.push([s * 3.62, z, .36, .34]); ao.push([s * 3.45, z, 1.3, 1.3]);
    }
    box('plaster', 8, .5, .5, 0, 4.55, z); box('wood', 6.8, .1, .62, 0, 4.28, z); box('brass', 6.6, .025, .64, 0, 4.225, z);
  }
  for (const it of L.items) {
    if (it.kind === 'painting' && it.niche) {
      const hw = it.w / 2 + .42, c = Math.cos(it.ry), s = Math.sin(it.ry);
      const at = (lx, y, lz) => [it.x + lx * c + lz * s, y, it.z - lx * s + lz * c], r = [0, it.ry, 0];
      add('plane', 'niche', [hw * 2, 3.5], at(0, 2.55, .012), r);
      for (const q of [-1, 1]) { add('box', 'plaster', [.16, 3.55, .26], at(q * (hw + .08), 2.52, .12), r); add('box', 'brass', [.025, 3.5, .28], at(q * hw, 2.52, .12), r); }
      add('box', 'wood', [hw * 2 + .44, .18, .32], at(0, 4.38, .14), r); add('box', 'wood', [hw * 2 + .36, .12, .34], at(0, .84, .15), r); add('box', 'led', [hw * 2, .02, .05], at(0, 4.28, .2), r);
    }
    if (it.kind === 'painting') {
      const n = [Math.sin(it.ry), Math.cos(it.ry)], x = it.x + n[0] * 1.6, z = it.z + n[1] * 1.6;
      add('cyl', 'woodDark', [.09, .12, .22], [x, 4.68, z]); add('cyl', 'brass', [.015, .015, .2], [x, 4.86, z]); add('disc', 'led', [.085], [x, 4.565, z], [P / 2, 0, 0]);
    } else {
      const s = it.side, r = [0, -s * P / 2, 0], at = (lx, y, lz) => [s * 3.99 - s * lz, y, it.z + s * lx];
      add('plane', 'niche', [1.5, 2.05], at(0, 1.9, .012), r); add('halfdisc', 'niche', [.75], at(0, 2.92, .012), r);
      add('arch', 'plaster', [.8, .075], at(0, 2.92, .06), r); add('arch', 'led', [.73, .012], at(0, 2.92, .05), r);
      for (const q of [-1, 1]) { add('box', 'plaster', [.15, 2.1, .18], at(q * .8, 1.87, .07), r); add('box', 'led', [.015, 2.05, .02], at(q * .715, 1.89, .05), r); }
      add('box', 'wood', [1.86, .1, .26], at(0, .82, .11), r);
      const lx = it.x - s * .75, lz = it.z + .35;
      add('cyl', 'woodDark', [.09, .12, .22], [lx, 4.68, lz]); add('disc', 'led', [.085], [lx, 4.565, lz], [P / 2, 0, 0]);
      // pedestal: part of the baked geometry so it casts into the floor lightmap
      box('woodDark', 1.04, .08, 1.04, it.x, .04, it.z); box('plinth', .9, .84, .9, it.x, .5, it.z); box('led', .82, .025, .82, it.x, .932, it.z); box('wood', 1, .08, 1, it.x, .985, it.z);
      for (const q of [-.49, .49]) {
        box('brass', 1, .022, .022, it.x, 1.035, it.z + q); box('brass', .022, .022, 1, it.x + q, 1.035, it.z);
        box('brass', .96, .02, .02, it.x, 2.34, it.z + q * .98); box('brass', .02, .02, .96, it.x + q * .98, 2.34, it.z);
        for (const w of [-.48, .48]) box('brass', .016, 1.31, .016, it.x + q * .98, 1.69, it.z + w);
      }
      solids.push([it.x, it.z, .74, .74]); ao.push([it.x, it.z, 2, 2]);
    }
  }
  return { parts: p, solids, ao };
}
export function layoutHash(parts) { let h = 2166136261; for (const c of JSON.stringify(parts.map(q => [q.s, q.a.map(v => +v.toFixed(2)), q.p.map(v => +v.toFixed(2))]))) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
