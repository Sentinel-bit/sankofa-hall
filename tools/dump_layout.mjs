import fs from 'fs';
import { buildLayout } from '../js/layout.js';
import { architecture, layoutHash } from '../js/scene/arch-data.js';
const read = f => JSON.parse(fs.readFileSync(new URL('../content/' + f, import.meta.url)));
const L = buildLayout(read('museum.json'), read('exhibits.json')), A = architecture(L);
process.stdout.write(JSON.stringify({ layout: { front: L.front, end: L.end, length: L.length, mid: L.mid, items: L.items.map(i => ({ ...i, e: i.e.id })) }, parts: A.parts, hash: layoutHash(A.parts) }));
