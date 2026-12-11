// Headset mode (WebXR): thumbstick walking, snap turns, point-and-select, teleport and in-world panels.
import * as THREE from 'three';
const W = 1024, H = 768;

function wrapText(x, text, left, top, width, lineHeight, maxLines) {
  const words = String(text).split(/\s+/); let line = '', n = 0;
  for (let i = 0; i < words.length; i++) {
    const t = line ? line + ' ' + words[i] : words[i];
    if (x.measureText(t).width > width && line) { if (++n >= maxLines) { x.fillText(line + ' …', left, top, width); return top + lineHeight; } x.fillText(line, left, top, width); top += lineHeight; line = words[i]; } else line = t;
  }
  if (line) { x.fillText(line, left, top, width); top += lineHeight; }
  return top;
}
function canvasPlane(w, h, pw, ph) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthTest: false, depthWrite: false, fog: false }));
  m.renderOrder = 50; m.visible = false; return { mesh: m, x: c.getContext('2d'), t };
}

export function createVR({ renderer, scene, rig, camera, me, world }) {
  const panel = canvasPlane(W, H, 1.05, .79); scene.add(panel.mesh);
  const sub = canvasPlane(1024, 160, .72, .1125); sub.mesh.position.set(0, -.27, -1); camera.add(sub.mesh);
  let buttons = [], hot = -1, content = null, session = null, snap = false, subTimer = null;
  const ray = new THREE.Raycaster(), m = new THREE.Matrix4(), head = new THREE.Vector3(), dir = new THREE.Vector3();
  const marker = new THREE.Mesh(new THREE.RingGeometry(.16, .21, 32), new THREE.MeshBasicMaterial({ color: 0xffd36a, side: THREE.DoubleSide })); marker.rotation.x = -Math.PI / 2; marker.visible = false; scene.add(marker);
  const controllers = [0, 1].map(i => {
    const c = renderer.xr.getController(i); rig.add(c);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xffe2ae })); line.scale.z = 3; c.add(line);
    c.add(new THREE.Mesh(new THREE.SphereGeometry(.018, 12, 8), new THREE.MeshBasicMaterial({ color: 0xe3a416 })));
    const s = { c, line, source: null, was: [] };
    c.addEventListener('connected', e => s.source = e.data); c.addEventListener('disconnected', () => s.source = null);
    c.addEventListener('selectstart', () => select(s)); c.addEventListener('squeezestart', () => world.close());
    return s;
  });
  const aim = c => { m.extractRotation(c.matrixWorld); ray.ray.origin.setFromMatrixPosition(c.matrixWorld); ray.ray.direction.set(0, 0, -1).applyMatrix4(m); ray.camera = camera; };

  function draw() {
    const { x, t } = panel, d = content; x.clearRect(0, 0, W, H);
    x.fillStyle = '#fffaf0'; x.beginPath(); x.roundRect(4, 4, W - 8, H - 8, 28); x.fill(); x.strokeStyle = '#d6a441'; x.lineWidth = 8; x.stroke();
    x.fillStyle = '#000'; x.textAlign = 'left'; x.textBaseline = 'top';
    x.font = '800 54px "Bricolage Grotesque",Georgia,serif'; let y = wrapText(x, d.title, 44, 36, W - 88, 62, 2);
    if (d.meta) { x.font = '400 26px Figtree,Arial'; y = wrapText(x, d.meta, 44, y + 4, W - 88, 32, 2); }
    const rows = Math.ceil(d.buttons.length / 3), top = H - 28 - rows * 92;
    x.font = '400 34px Figtree,Arial'; if (d.body) y = wrapText(x, d.body, 44, y + 18, W - 88, 44, Math.max(1, Math.floor((top - y - 30) / 44)));
    if (d.look && y + 100 < top) { x.font = '700 34px Figtree,Arial'; wrapText(x, 'Look closely: ' + d.look, 44, y + 14, W - 88, 44, Math.max(1, Math.floor((top - y - 20) / 44))); }
    buttons = d.buttons.map(([label, fn], i) => ({ label, fn, x: 44 + (i % 3) * 316, y: top + (i / 3 | 0) * 92, w: 300, h: 76 }));
    x.textAlign = 'center'; x.textBaseline = 'middle';
    buttons.forEach((b, i) => { x.fillStyle = i === hot ? '#e9b949' : '#f6e3b4'; x.beginPath(); x.roundRect(b.x, b.y, b.w, b.h, 38); x.fill(); x.strokeStyle = '#000'; x.lineWidth = i === hot ? 4 : 2; x.stroke(); x.fillStyle = '#000'; x.font = '700 28px Figtree,Arial'; x.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2, b.w - 24); });
    t.needsUpdate = true;
  }
  function headPose() { camera.getWorldPosition(head); camera.getWorldDirection(dir); dir.y = 0; if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1); dir.normalize(); }
  function show(data, keepPlace) {
    content = data; hot = -1;
    if (!panel.mesh.visible || !keepPlace) {
      headPose(); const p = panel.mesh.position.copy(head).addScaledVector(dir, 1.35); p.y = Math.max(.9, head.y - .18);
      p.x = THREE.MathUtils.clamp(p.x, -3.2, 3.2); panel.mesh.lookAt(head.x, p.y, head.z);
    }
    panel.mesh.visible = true; draw();
  }
  const hide = () => { panel.mesh.visible = false; content = null; };
  const panelHit = () => { if (!panel.mesh.visible) return null; const h = ray.intersectObject(panel.mesh)[0]; if (!h) return null; const px = h.uv.x * W, py = (1 - h.uv.y) * H; return { distance: h.distance, i: buttons.findIndex(b => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) }; };
  const floorPoint = () => { const { origin: o, direction: d } = ray.ray; if (d.y > -.12) return null; const k = -o.y / d.y; if (k > 9) return null; const p = o.clone().addScaledVector(d, k); return world.canStand(p.x, p.z) ? p : null; };

  function select(s) {
    s.c.updateMatrixWorld(); aim(s.c);
    const p = panelHit(); if (p) { if (p.i >= 0) buttons[p.i].fn(); return; }
    if (world.pick(ray)) return;
    const f = floorPoint(); if (f) moveHead(f.x, f.z);
  }
  function moveHead(x, z) { headPose(); rig.position.x += x - head.x; rig.position.z += z - head.z; rig.updateMatrixWorld(true); }
  function turn(angle) { headPose(); const x = head.x, z = head.z; rig.rotation.y += angle; rig.updateMatrixWorld(true); moveHead(x, z); }
  // put the viewer at a viewpoint, facing the way it asks, wherever they are standing in their own room
  function jump(v) {
    headPose(); turn(Math.atan2(Math.sin(v.yaw - Math.atan2(-dir.x, -dir.z)), Math.cos(v.yaw - Math.atan2(-dir.x, -dir.z)))); moveHead(v.x, v.z); hide();
  }

  const api = {
    get presenting() { return renderer.xr.isPresenting; }, get panelOpen() { return panel.mesh.visible; }, get buttons() { return buttons; },
    show, hide, jump,
    caption(text) { clearTimeout(subTimer); if (!text) return void (sub.mesh.visible = false); const { x, t } = sub; x.clearRect(0, 0, 1024, 160); x.fillStyle = '#fffaf0'; x.beginPath(); x.roundRect(4, 4, 1016, 152, 22); x.fill(); x.strokeStyle = '#000'; x.lineWidth = 4; x.stroke(); x.fillStyle = '#000'; x.font = '600 34px Figtree,Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
      const words = text.split(' '), lines = ['']; for (const w of words) { const n = (lines.at(-1) + ' ' + w).trim(); if (x.measureText(n).width > 960 && lines.at(-1)) lines.push(w); else lines[lines.length - 1] = n; }
      lines.slice(0, 3).forEach((l, i, a) => x.fillText(l, 512, 80 + (i - (a.length - 1) / 2) * 44, 970)); t.needsUpdate = true; sub.mesh.visible = true; subTimer = setTimeout(() => sub.mesh.visible = false, 9000); },
    async supported() { try { return !!navigator.xr && await navigator.xr.isSessionSupported('immersive-vr'); } catch { return false; } },
    async toggle() {
      if (session) return session.end();
      renderer.xr.enabled = true;
      const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
      renderer.xr.setReferenceSpaceType('local-floor'); session = s;
      const at = { x: me.x, z: me.z, yaw: me.yaw };
      s.addEventListener('end', () => { session = null; hide(); sub.mesh.visible = marker.visible = false; rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); world.ended(); });
      rig.position.set(at.x, 0, at.z); rig.rotation.set(0, at.yaw, 0); camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0); camera.clearViewOffset();
      await renderer.xr.setSession(s); world.started();
    },
    update(dt) {
      headPose();
      let hotNow = -1, mark = null;
      for (const s of controllers) {
        if (!s.source) { s.line.visible = false; continue; }
        s.line.visible = true; s.c.updateMatrixWorld(); aim(s.c);
        const p = panelHit(); if (p) { s.line.scale.z = p.distance; if (p.i >= 0) hotNow = p.i; } else { s.line.scale.z = 3; mark ||= floorPoint(); }
        const pad = s.source.gamepad; if (!pad) continue;
        const ax = pad.axes.length >= 4 ? pad.axes[2] : pad.axes[0] || 0, ay = pad.axes.length >= 4 ? pad.axes[3] : pad.axes[1] || 0;
        if (s.source.handedness === 'right') {
          if (Math.abs(ax) > .7 && !snap) { snap = true; turn(-Math.sign(ax) * Math.PI / 6); headPose(); } else if (Math.abs(ax) < .3) snap = false;
        } else if (Math.hypot(ax, ay) > .18) {
          const sp = 2.2 * dt, nx = head.x + (dir.x * -ay - dir.z * ax) * sp, nz = head.z + (dir.z * -ay + dir.x * ax) * sp;
          if (world.canStand(nx, head.z)) moveHead(nx, head.z); headPose(); if (world.canStand(head.x, nz)) moveHead(head.x, nz); headPose(); world.walked(sp);
        }
        const a = !!pad.buttons[4]?.pressed; if (a && !s.was[4]) { panel.mesh.visible ? world.close() : world.menu(); } s.was[4] = a;
      }
      marker.visible = !!mark; if (mark) marker.position.set(mark.x, .02, mark.z);
      if (hotNow !== hot && content) { hot = hotNow; draw(); }
      headPose(); me.x = head.x; me.z = head.z; me.eye = head.y; me.yaw = Math.atan2(-dir.x, -dir.z); me.pitch = 0;
    }
  };
  return api;
}
