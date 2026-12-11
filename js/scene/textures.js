// Colour themes, canvas textures, procedural wood/plaster surfaces and the shared materials.
import * as THREE from 'three';
import { createDrawings, rnd } from './drawings.js';

export const PAL = {
  oled: { bg: '#120e0a', wall: '#2a2017', floor: '#3a2416', ground: '#21180f', ink: '#e5a91f', paper: '#21180f', gold: '#e5a91f', red: '#c8332a', green: '#128a56', blue: '#1c5f9e', dim: .35 },
  day: { bg: '#2b2118', wall: '#e3d2b3', floor: '#8b5938', ground: '#f1e5ce', ink: '#1d150b', paper: '#f6ecd6', gold: '#e3a416', red: '#b92d20', green: '#0f7a4c', blue: '#2473b5', dim: 1 }
};
export const theme = { P: PAL.day, dark: false };
const repaint = [];
export function setThemeColours(dark) { theme.dark = dark; theme.P = dark ? PAL.oled : PAL.day; repaint.forEach(f => f()); }

export const drawings = createDrawings(theme);
const { R, kente } = drawings;

// a canvas texture that redraws itself when the theme changes
export function tex(w, h, draw, themed = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const paint = () => { x.save(); x.clearRect(0, 0, w, h); draw(x, w, h); x.restore(); t.needsUpdate = true; };
  paint(); if (themed) repaint.push(paint); return t;
}

function noise(seed) {
  const r = rnd(seed), g = [...Array(4096)].map(r), at = (x, y) => g[((y & 63) << 6) | (x & 63)];
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v); return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t; };
}
function surface(size, fn, strength) { // fn(u,v) -> [height, shade, roughness]
  const make = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c; };
  const cc = make(), nc = make(), rc = make(), cx = cc.getContext('2d'), nx = nc.getContext('2d'), rx = rc.getContext('2d');
  const a = cx.createImageData(size, size), n = nx.createImageData(size, size), r = rx.createImageData(size, size), H = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const [h, s, ro] = fn(x / size, y / size), i = y * size + x; H[i] = h; a.data.set([s * 255, s * 255, s * 255, 255], i * 4); r.data.set([ro * 255, ro * 255, ro * 255, 255], i * 4); }
  const at = (x, y) => H[((y + size) % size) * size + (x + size) % size];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1); n.data.set([(dx / l * .5 + .5) * 255, (dy / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255, 255], (y * size + x) * 4); }
  cx.putImageData(a, 0, 0); nx.putImageData(n, 0, 0); rx.putImageData(r, 0, 0);
  const t = (c, srgb) => { const q = new THREE.CanvasTexture(c); q.wrapS = q.wrapT = THREE.RepeatWrapping; q.anisotropy = 8; if (srgb) q.colorSpace = THREE.SRGBColorSpace; return q; };
  return { map: t(cc, true), normalMap: t(nc), roughnessMap: t(rc), canvas: cc };
}

export const PBR = (o = {}) => new THREE.MeshStandardMaterial({ roughness: .72, metalness: .02, ...o });
export const radial = stops => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 2, 64, 64, 63); stops.forEach(s => g.addColorStop(...s)); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };

export function createMaterials(length) {
  const n1 = noise(31), n2 = noise(77), n3 = noise(131);
  const plaster = surface(256, (u, v) => { const a = n1(u * 64, v * 64), b = n2(u * 12, v * 12), c = n3(u * 128, v * 128); return [a * .5 + b + c * .25, .9 + b * .07 + c * .03, .82 + a * .16]; }, 1.4);
  const wood = surface(256, (u, v) => { const g = Math.sin((u * 34 + n1(u * 8, v * 2) * 5) * Math.PI), f = n2(u * 128, v * 8); return [g * .18 + f * .3, .72 + g * .1 + f * .18, .45 + f * .25]; }, 1.6);
  const floorS = surface(512, (u, v) => {
    const col = Math.floor(u * 8), off = (col * .37) % 1, row = Math.floor(v * 2 + off), seam = Math.min((u * 8) % 1, 1 - (u * 8) % 1) < .025 || Math.abs((v * 2 + off) % 1) < .006,
      tone = n3(col * 7.3 + row * 3.1, row * 5.7), grain = n1(u * 192, v * 10 + row * 9), wear = n2(u * 7, v * 7), scratch = n3(u * 20 + v * 55, v * 3) > .86 ? 1 : 0;
    return [seam ? -1.6 : grain * .25 + wear * .2, seam ? .35 : .66 + tone * .22 + grain * .14 - scratch * .04, Math.min(1, .2 + wear * .45 + scratch * .3 + (seam ? .5 : 0))];
  }, 1.8);
  const clone = (s, rx, ry, extra = {}) => { const o = {}; for (const k of ['map', 'normalMap', 'roughnessMap']) { o[k] = s[k].clone(); o[k].repeat.set(rx, ry); o[k].needsUpdate = true; } return PBR({ ...o, roughness: 1, normalScale: new THREE.Vector2(.55, .55), ...extra }); };
  const wallTex = rep => {
    const t = tex(512, 640, (x, w, h) => {
      const P = theme.P; R(x, P.wall, 0, 0, w, h); x.globalCompositeOperation = 'multiply'; x.drawImage(plaster.canvas, 0, 0, w, h); x.globalCompositeOperation = 'source-over';
      x.globalAlpha = P.dim * .45; x.strokeStyle = theme.dark ? '#8a661a' : '#a5804a'; x.lineWidth = 3; [24, 15, 7].forEach(r => { x.beginPath(); x.arc(256, 60, r, 0, 7); x.stroke(); });
      x.globalAlpha = theme.dark ? .75 : 1; x.save(); x.translate(0, h - 86); kente(x, w, 48, 23, 32); x.restore(); x.globalAlpha = 1; R(x, P.gold, 0, h - 92, w, 3); R(x, P.gold, 0, h - 36, w, 3);
    });
    t.wrapS = THREE.RepeatWrapping; t.repeat.set(rep, 1); return t;
  };
  const wall = rep => { const n = plaster.normalMap.clone(); n.repeat.set(rep, 2); n.needsUpdate = true; return PBR({ map: wallTex(rep), normalMap: n, normalScale: new THREE.Vector2(.45, .45), roughness: .93 }); };

  const floorTex = tex(512, 1024, (x, w, h) => {
    R(x, theme.P.floor, 0, 0, w, h); x.globalCompositeOperation = 'multiply'; x.drawImage(floorS.canvas, 0, 0, w, h / 2); x.drawImage(floorS.canvas, 0, h / 2, w, h / 2); x.globalCompositeOperation = 'source-over';
    x.save(); x.translate(160, 0); x.globalAlpha = theme.dark ? .6 : .92; kente(x, 192, h, 41, 64); x.globalCompositeOperation = 'multiply'; x.drawImage(plaster.canvas, 0, 0, 192, h); x.restore(); R(x, theme.P.gold, 150, 0, 5, h); R(x, theme.P.gold, 357, 0, 5, h);
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(1, length / 16);
  const fn = floorS.normalMap.clone(), fr = floorS.roughnessMap.clone(); for (const t of [fn, fr]) { t.repeat.set(1, length / 8); t.needsUpdate = true; }

  return {
    wood: clone(wood, 1, 2, { color: 0x6a4128 }), woodDark: clone(wood, 1, 3, { color: 0x3d2617 }),
    plaster: clone(plaster, 2, 3, { color: 0xd9c7a6 }), niche: clone(plaster, 2, 2, { color: 0x5c4332 }), plinth: clone(plaster, 1, 1, { color: 0xe6dccb }),
    ceiling: clone(plaster, 4, length / 2, { color: 0xb9a888 }),
    sideWall: wall(length / 4), endWall: wall(2),
    floor: PBR({ map: floorTex, normalMap: fn, roughnessMap: fr, roughness: .9, transparent: true, opacity: .86 }),
    brass: PBR({ color: 0xc59a52, metalness: .85, roughness: .32 }),
    cove: new THREE.MeshBasicMaterial({ color: 0xffd9a0 }), led: new THREE.MeshBasicMaterial({ color: 0xffe2ae }),
    glass: new THREE.MeshStandardMaterial({ color: 0xcfe4ee, metalness: .1, roughness: .03, transparent: true, opacity: .07, depthWrite: false, envMapIntensity: 2.2 })
  };
}

export function sign(text, w, h, size) {
  return new THREE.MeshBasicMaterial({ map: tex(1024, Math.round(1024 * h / w), (x, a, b) => { R(x, '#fffaf0', 0, 0, a, b); R(x, '#d6a441', 0, 0, a, 8); R(x, '#d6a441', 0, b - 8, a, 8); x.fillStyle = '#000'; x.font = `800 ${size}px "Bricolage Grotesque",Georgia,serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, a / 2, b / 2, a - 40); }), toneMapped: false });
}
