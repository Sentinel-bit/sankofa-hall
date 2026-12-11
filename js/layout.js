// Turns the content files into positions. Pure data in, pure data out (no Three.js), so tools can use it too.
export const HW = 4, HH = 5, FRONT = 22, ENTRY_DEPTH = 5;
const BAY = { painting: 4.4, artefact: 3.3 };
const bayLength = e => !e ? 0 : e.type === 'painting' ? Math.max(BAY.painting, (e.width || 2.4) + 1.6) : BAY.artefact;

export function buildLayout(museum, exhibits) {
  const rooms = museum.rooms, items = [], portals = [], bays = [], pilasters = [];
  const entrance = exhibits.find(e => e.placement === 'entrance' && e.type === 'painting');
  const centre = exhibits.find(e => e.placement === 'centrepiece' && e.type === 'painting');
  const wall = exhibits.filter(e => e !== entrance && e !== centre);
  const known = new Set(rooms.map(r => r.id));
  const spans = [{ ...rooms[0], from: FRONT }];
  let z = FRONT - ENTRY_DEPTH;
  const place = (e, side, bz) => {
    if (!e) return;
    if (e.type === 'painting') items.push({ e, kind: 'painting', side, x: side * (HW - .01), z: bz, y: 2.55, ry: -side * Math.PI / 2,
      w: Math.min(e.width || 2.4, 3), h: Math.min(e.height || 2.1, 2.5), niche: true });
    else items.push({ e, kind: 'artefact', side, x: side * 2.72, z: bz, ry: side * -Math.PI / 2 });
  };
  const middle = rooms.slice(1);
  const hall = middle.slice(0, -1), last = middle[middle.length - 1];
  const roomList = hall.map(r => ({ room: r, list: wall.filter(e => e.room === r.id) }));
  // anything assigned to the entrance, the final room or a deleted room still gets a wall
  const orphans = wall.filter(e => !known.has(e.room) || e.room === rooms[0].id || (last && e.room === last.id));
  if (orphans.length) { if (roomList.length) roomList[roomList.length - 1].list.push(...orphans); else roomList.push({ room: last || rooms[0], list: orphans }); }
  for (const { room, list } of roomList) {
    portals.push({ z, before: spans[spans.length - 1].name, after: room.name });
    spans[spans.length - 1].to = z; spans.push({ ...room, from: z });
    z -= .55;
    const pairs = [];
    for (let i = 0; i < list.length; i += 2) pairs.push([list[i], list[i + 1]]);
    pairs.forEach(([a, b], k) => {
      const len = Math.max(bayLength(a), bayLength(b)), bz = z - len / 2;
      // the first work of a pair hangs on the left
      place(a, -1, bz); place(b, 1, bz); bays.push({ z: bz, len });
      z -= len; if (k < pairs.length - 1) pilasters.push(z);
    });
    z -= pairs.length ? .55 : 3;
  }
  if (last) { portals.push({ z, before: spans[spans.length - 1].name, after: last.name }); spans[spans.length - 1].to = z; spans.push({ ...last, from: z }); }
  const end = Math.round((z - 6.5) * 100) / 100;
  spans[spans.length - 1].to = end;
  if (entrance) items.push({ e: entrance, kind: 'painting', side: 0, x: 0, z: FRONT - .01, y: 2.55, ry: Math.PI, w: Math.min(entrance.width || 2, 3), h: Math.min(entrance.height || 2.4, 2.5), niche: true });
  if (centre) items.push({ e: centre, kind: 'painting', side: 0, x: 0, z: end + .01, y: 2.45, ry: 0, w: Math.min(centre.width || 5, 5.6), h: Math.min(centre.height || 3.2, 3.3), niche: false, big: true });
  // tour order follows the walk from the door to the far end; the entrance wall is behind the visitor and is left out
  const tour = items.filter(i => !(i.kind === 'painting' && i.ry === Math.PI)).sort((a, b) => b.z - a.z || a.x - b.x);
  items.sort((a, b) => b.z - a.z || a.x - b.x);
  return { front: FRONT, end, length: FRONT - end, mid: (FRONT + end) / 2, items, portals, bays, pilasters, rooms: spans, tourIds: tour.map(i => i.e.id) };
}
export const roomIndex = (layout, z) => { const i = layout.rooms.findIndex(r => z > r.to); return i < 0 ? layout.rooms.length - 1 : i; };
export function viewPoint(it) {
  if (it.kind === 'artefact') return { x: it.x - it.side * 2.05, z: it.z, yaw: it.side * -Math.PI / 2, pitch: -.24 };
  const d = it.big ? 5 : 3.4;
  return { x: it.x + Math.sin(it.ry) * d, z: it.z + Math.cos(it.ry) * d, yaw: it.ry, pitch: .04 };
}
