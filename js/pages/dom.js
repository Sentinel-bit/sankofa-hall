// Small helpers shared by the document pages. Content is always inserted as text, never as markup.
export const $ = id => document.getElementById(id);
export function el(tag, props = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v === undefined || v === null) continue; if (k.startsWith('aria-') || k === 'for' || k === 'scope') n.setAttribute(k, v); else n[k] = v; }
  n.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
  return n;
}
export const PALETTE = { bg: '#2b2118', wall: '#e3d2b3', floor: '#8b5938', ground: '#f1e5ce', ink: '#1d150b', paper: '#f6ecd6', gold: '#e3a416', red: '#b92d20', green: '#0f7a4c', blue: '#2473b5', dim: 1 };
