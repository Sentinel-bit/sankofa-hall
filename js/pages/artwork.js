// The picture of one exhibit for the flat pages: its image if it loads, otherwise the built-in drawing.
import { createDrawings } from '../scene/drawings.js';
import { el, PALETTE } from './dom.js';
export const drawings = createDrawings({ P: PALETTE, dark: false });
export function picture(e, alt) {
  const drawn = () => {
    const draw = drawings.art[e.drawing]; if (!draw) return null;
    const w = 600, h = Math.round(w * (e.height || 2.1) / (e.width || 2.4));
    const c = el('canvas', { width: w, height: h, role: 'img', 'aria-label': alt }); const x = c.getContext('2d'); x.save(); draw(x, w, h); x.restore(); return c;
  };
  if (!e.image) return drawn();
  const img = el('img', { src: e.image, alt, loading: 'lazy' });
  img.onerror = () => { const d = drawn(); if (d) { d.className = img.className; img.replaceWith(d); } else img.remove(); };
  return img;
}
