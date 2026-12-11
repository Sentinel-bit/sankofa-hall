// The guided tour: Akosua walks to each work in turn, presents it, and (optionally) your view follows her.
import { clamp, damp, wrap } from './visitors/behaviour.js';
import { storyText } from './content.js';

export function createTour({ crowd, exhibits, layout, me, audio, hooks }) {
  let state = null;
  const home = { x: -1.45, z: layout.front - 3.6 };
  const api = {
    get state() { return state; }, get active() { return !!state; },
    start() {
      const g = crowd.guide; if (!g || !exhibits.tourOrder.length) return false;
      hooks.starting(); state = { n: -1, follow: true, told: false, text: '' }; g.say.say('Please follow me.'); g.sayT = 2.5; api.next(); return true;
    },
    next() {
      if (!state || state.done) return; audio.hush(); state.n++; const g = crowd.guide, stops = exhibits.tourOrder;
      if (state.n >= stops.length) { state.done = true; state.text = 'That completes our tour. Medaase, thank you for visiting. Stay as long as you like.'; hooks.changed(state); hooks.announce(g, state.text); return; }
      const e = stops[state.n], it = e.item; state.entry = e; crowd.reserve(e); state.told = false; state.viewed = false;
      const spot = it.big ? { x: -1.7, z: layout.end + 2.8 } : it.kind === 'artefact' ? { x: it.side * 1.5, z: it.z - 1.15 } : { x: it.side * 2.45, z: it.z - Math.min(1.5, it.w / 2 + .3) };
      crowd.walkTo(g, spot); g.state = 'lead'; state.text = `${g.name} is walking to stop ${state.n + 1} of ${stops.length}: ${e.data.title}.`; hooks.changed(state);
    },
    end() { if (!state) return; state = null; crowd.reserve(null); audio.hush(); const g = crowd.guide; g.say.visible = false; crowd.walkTo(g, home); g.state = 'return'; hooks.changed(null); },
    setFollow(on) { if (state && state.follow !== on) { state.follow = on; state.viewed = false; hooks.changed(state); } },
    brain(v, dt) {
      const pd = Math.hypot(me.x - v.x, me.z - v.z), eye = { x: me.x, y: me.eye, z: me.z };
      if (v.sayT > 0) { v.sayT -= dt; if (v.sayT <= 0) v.say.visible = false; }
      if (crowd.active === v) { v.speed = 0; v.look = eye; crowd.turnTo(v, me, dt); v.timer -= dt; if (v.timer <= 0) v.gesture = v.talk > 0 ? 'talk' : 'listen'; v.talk = Math.max(0, v.talk - dt); return; }
      if (state && v.state === 'lead') {
        v.look = pd < 2.5 ? eye : null; v.gesture = 'rest';
        if (pd > 5 && !state.follow) { v.speed = 0; crowd.turnTo(v, me, dt); v.gesture = 'wave'; v.look = eye; }
        else if (crowd.steer(v, dt, 1.1)) { v.state = 'present'; state.timer = 0; }
        else if (v.stuck > 4) { const p = v.path.at(-1); v.x = clamp(v.x * .9, -1.2, 1.2); crowd.walkTo(v, p); }
      } else if (state && v.state === 'present') {
        v.speed = 0; crowd.turnTo(v, me, dt);
        if (state.done) { v.gesture = 'welcome'; v.look = eye; return; }
        const e = state.entry;
        if (!state.told && (pd < 4.8 || state.follow)) { state.told = true; state.timer = 0; state.text = `${e.data.title}. ${e.data.story}`; hooks.changed(state); hooks.presented(e, storyText(e.data)); }
        if (state.told) { state.timer += dt; const talking = audio.narrate ? audio.speaking : state.timer < 9; v.gesture = state.timer < 3 ? 'point' : talking ? 'talk' : 'clasp'; v.look = state.timer % 6 < 2.6 ? e.faceAt : eye; }
        else { v.gesture = 'wave'; v.look = eye; }
      } else if (v.state === 'return') {
        v.gesture = 'rest'; v.look = null; if (crowd.steer(v, dt, 1)) { v.state = 'host'; v.welcomed = false; } else if (v.stuck > 4) { v.state = 'host'; v.path = []; }
      } else {
        v.speed = 0; crowd.turnTo(v, pd < 6 ? me : { x: 0, z: layout.front - 1 }, dt); v.look = pd < 5 ? eye : null;
        if (!v.welcomed && hooks.started() && pd < 3.6) { v.welcomed = true; v.gTimer = 4.5; v.say.say(`${hooks.greeting}! Choose me for a tour.`); v.sayT = 5; }
        v.gTimer -= dt; v.gesture = v.gTimer > 1.8 ? 'wave' : v.gTimer > 0 ? 'welcome' : 'clasp';
      }
    },
    // moves your view along with the guide; in a headset or with reduced motion it jumps instead of gliding
    follow(dt, { flyTo, gliding, jumpOnly, canStand }) {
      const t = state; if (!t || !t.follow || gliding) return; const g = crowd.guide;
      if (g.state === 'present' || jumpOnly) { if (!t.viewed && t.entry && !t.done && (g.state === 'present' || jumpOnly)) { t.viewed = true; const q = t.entry.view; flyTo({ ...q, z: q.z + (t.entry.item.big ? 0 : .35) }); } return; }
      const bx = clamp(g.x * .25, -.8, .8), gap = Math.hypot(g.x - me.x, g.z - me.z);
      if (gap > 2.5) { const dx = g.x - me.x, dz = g.z - me.z, sp = Math.min(1.35, (gap - 2.4) * 1.2) * dt; const tx = me.x + dx / gap * sp + (bx - me.x) * dt * .8, tz = me.z + dz / gap * sp; if (canStand(tx, me.z)) me.x = tx; if (canStand(me.x, tz)) me.z = tz; }
      const yaw = Math.atan2(-(g.x - me.x), -(g.z - me.z)); me.yaw += wrap(yaw - me.yaw) * Math.min(1, dt * 2); me.pitch = damp(me.pitch, -.1, 2, dt);
    }
  };
  return api;
}
