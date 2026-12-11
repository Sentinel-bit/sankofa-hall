// Keyboard, mouse, touch and pointer-lock. Writes into `keys` and calls the actions it is given.
export function createInput(stage, canvas, actions) {
  const keys = {}; let drag = null, mouse = null;
  const locked = () => document.pointerLockElement === canvas;
  function lock() { const no = () => document.getElementById('bLook').textContent = 'Use drag to look'; try { const p = canvas.requestPointerLock(); p?.catch?.(no); } catch { no(); } }
  addEventListener('keydown', e => {
    if (!actions.started() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') return actions.close();
    if (e.target.closest?.('input,select,textarea,.drawer')) return;
    const onControl = e.target.closest?.('button,a');
    if (e.code === 'KeyL') return locked() ? document.exitPointerLock() : lock();
    if ((e.code === 'Enter' || e.code === 'Space') && !onControl) { e.preventDefault(); return actions.activate(); }
    if (e.code.startsWith('Arrow')) e.preventDefault(); keys[e.code] = true;
  });
  addEventListener('keyup', e => keys[e.code] = false);
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  document.querySelectorAll('#pad button').forEach(b => {
    const k = b.dataset.k;
    b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys[k] = true; };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => keys[k] = false;
    // keyboard and switch users: one press is one step
    b.onkeydown = e => { if (e.code === 'Enter' || e.code === 'Space') { keys[k] = true; setTimeout(() => keys[k] = false, 250); } };
  });
  stage.addEventListener('pointerdown', e => { stage.focus({ preventScroll: true }); if (locked()) return actions.pick(); drag = { x: e.clientX, y: e.clientY, m: 0, id: e.pointerId }; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', e => {
    if (locked()) return; mouse = e.pointerType === 'mouse' ? [e.clientX, e.clientY] : null;
    if (drag && drag.id === e.pointerId) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.m += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; if (drag.m > 6) actions.look(dx, dy, .0042); }
  });
  stage.addEventListener('pointerup', e => { if (drag && drag.m <= 8) actions.pick(e.clientX, e.clientY); drag = null; });
  stage.addEventListener('pointercancel', () => drag = null); stage.addEventListener('pointerleave', () => mouse = null);
  document.addEventListener('mousemove', e => { if (locked()) actions.look(e.movementX, e.movementY, .0022); });
  document.addEventListener('pointerlockchange', () => { document.getElementById('cross').hidden = !locked(); });
  return { keys, lock, locked, mouse: () => drag ? null : mouse, dragging: () => !!drag && drag.m > 6 };
}
