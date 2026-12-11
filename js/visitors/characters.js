// Rigged people (Microsoft Rocketbox, MIT) driven by motion-captured clips.
// This file only knows how to load, retarget and animate a body. What people decide to do is in behaviour.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const gltf = new GLTFLoader();
const load = url => gltf.loadAsync(url);
const bone = (root, name) => root.getObjectByName('Bip01_' + name);

// In these clips the "Bip01" root carries hip travel and bob. Bake root + pelvis into the pelvis alone,
// expressed in the avatar's own space, scaled to its hip height and turned to face +Z. Any clip then fits any body.
function retarget(clip, src, dst) {
  const srcRoot = src.getObjectByName('Bip01'), srcPelvis = src.getObjectByName('Bip01_Pelvis'), dstRoot = dst.getObjectByName('Bip01');
  const scale = dstRoot.position.y / srcRoot.position.y;
  const sample = (name, fallback) => { const t = clip.tracks.find(k => k.name === name); if (!t) return () => fallback; const i = t.createInterpolant(); return time => i.evaluate(time); };
  const rootP = sample('Bip01.position', srcRoot.position.toArray()), rootQ = sample('Bip01.quaternion', srcRoot.quaternion.toArray());
  const hipP = sample('Bip01_Pelvis.position', srcPelvis.position.toArray()), hipQ = sample('Bip01_Pelvis.quaternion', srcPelvis.quaternion.toArray());
  const n = Math.max(2, Math.round(clip.duration * 30) + 1), times = new Float32Array(n), pos = [], rot = [];
  for (let i = 0; i < n; i++) {
    const t = times[i] = clip.duration * i / (n - 1), r = Q().fromArray(rootQ(t)).normalize();
    pos.push(V().fromArray(hipP(t)).multiply(srcRoot.scale).applyQuaternion(r).add(V().fromArray(rootP(t))));
    rot.push(r.multiply(Q().fromArray(hipQ(t))));
  }
  const first = pos[0].clone(), drift = pos[n - 1].clone().sub(first).setY(0), walk = clip.name === 'walk';
  // heading: walking faces where it travels, everything else faces where the hips point on the first frame
  let heading;
  if (walk) heading = Math.atan2(drift.x, drift.z);
  else {
    srcRoot.position.fromArray(rootP(0)); srcRoot.quaternion.fromArray(rootQ(0)); srcPelvis.position.fromArray(hipP(0)); srcPelvis.quaternion.fromArray(hipQ(0)); src.updateMatrixWorld(true);
    const fwd = bone(src, 'L_Thigh').getWorldPosition(V()).sub(bone(src, 'R_Thigh').getWorldPosition(V())).cross(UP); heading = Math.atan2(fwd.x, fwd.z);
  }
  const turn = Q().setFromAxisAngle(UP, -heading), mean = V(); pos.forEach(w => mean.add(w)); mean.divideScalar(n);
  const inv = dstRoot.quaternion.clone().invert(), P = new Float32Array(n * 3), R = new Float32Array(n * 4);
  pos.forEach((w, i) => {
    if (walk) { const k = i / (n - 1); w.x -= first.x + drift.x * k; w.z -= first.z + drift.z * k; } else { w.x -= mean.x; w.z -= mean.z; }
    w.applyQuaternion(turn).multiplyScalar(scale).sub(dstRoot.position).applyQuaternion(inv).divide(dstRoot.scale).toArray(P, i * 3);
    rot[i].premultiply(turn).premultiply(inv).toArray(R, i * 4);
  });
  const tracks = clip.tracks.filter(t => !/^Bip01(_Pelvis)?\./.test(t.name));
  tracks.push(new THREE.VectorKeyframeTrack('Bip01_Pelvis.position', times, P), new THREE.QuaternionKeyframeTrack('Bip01_Pelvis.quaternion', times, R));
  const out = new THREE.AnimationClip(clip.name, clip.duration, tracks);
  out.userData = { speed: walk ? drift.length() * scale / clip.duration : 0 };
  return out;
}

function prepare(model, anisotropy) {
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
    for (const m of [].concat(o.material)) {
      m.metalness = 0; m.roughness = Math.max(.7, m.roughness); m.envMapIntensity = .5;
      if (m.map) m.map.anisotropy = anisotropy;
      if (m.transparent || m.alphaTest > 0) { m.transparent = false; m.alphaTest = .45; m.depthWrite = true; m.side = THREE.DoubleSide; }
    }
  });
}

export async function createCharacterFactory(base, anisotropy = 8, onProgress = () => {}) {
  const clipSets = {};
  for (const sex of ['m', 'f']) clipSets[sex] = await load(`${base}/clips_${sex}.glb`);
  let done = 0;
  return async function createBody(spec, total = 8) {
    const file = await load(`${base}/${spec.model}.glb`);
    const model = file.scene, set = clipSets[spec.sex === 'f' ? 'f' : 'm'];
    prepare(model, anisotropy);
    model.updateMatrixWorld(true);
    const legs = ['L', 'R'].map(s => ({ foot: bone(model, s + '_Foot'), toe: bone(model, s + '_Toe0') }));
    const rest = { foot: legs[0].foot.getWorldPosition(V()).y, toe: legs[0].toe.getWorldPosition(V()).y };
    const height = new THREE.Box3().setFromObject(model).max.y;
    const clips = {}; for (const c of set.animations) clips[c.name] = retarget(c, set.scene, model);
    const holder = new THREE.Group(); holder.add(model);
    onProgress(++done / total);
    return new Body(holder, model, clips, legs, rest, height);
  };
}

class Body {
  constructor(holder, model, clips, legs, rest, height) {
    Object.assign(this, { holder, model, clips, legs, rest, height, current: null, lift: 0, headYaw: 0, headPitch: 0, jawPhase: 0 });
    this.mixer = new THREE.AnimationMixer(model);
    this.actions = {}; for (const [n, c] of Object.entries(clips)) this.actions[n] = this.mixer.clipAction(c);
    this.neck = bone(model, 'Neck'); this.head = bone(model, 'Head'); this.walkSpeed = clips.walk.userData.speed;
  }
  play(name, fade = .45, offset = 0) {
    if (this.current === name || !this.actions[name]) return;
    const next = this.actions[name], prev = this.actions[this.current];
    next.enabled = true; next.reset(); next.setEffectiveTimeScale(1); next.setEffectiveWeight(1);
    next.time = (offset % 1) * next.getClip().duration; next.play();
    if (prev) next.crossFadeFrom(prev, fade, false);
    this.current = name;
  }
  // speed: metres per second the person is actually travelling. look: {yaw, pitch} relative to the body, or null.
  update(dt, speed, look) {
    if (this.current === 'walk') this.actions.walk.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / this.walkSpeed, .35, 1.7));
    this.mixer.update(dt);
    const k = Math.min(1, dt * 3.2);
    this.headYaw += ((look ? THREE.MathUtils.clamp(look.yaw, -1, 1) : 0) - this.headYaw) * k;
    this.headPitch += ((look ? THREE.MathUtils.clamp(look.pitch, -.35, .4) : 0) - this.headPitch) * k;
    this.holder.updateWorldMatrix(true, true);
    if (Math.abs(this.headYaw) + Math.abs(this.headPitch) > .005) {
      const bodyQ = this.holder.getWorldQuaternion(Q()), right = new THREE.Vector3(1, 0, 0).applyQuaternion(bodyQ);
      for (const [b, w] of [[this.neck, .4], [this.head, .6]]) {
        const turn = Q().setFromAxisAngle(UP, this.headYaw * w).multiply(Q().setFromAxisAngle(right, this.headPitch * w));
        const parent = b.parent.getWorldQuaternion(Q());
        b.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
        b.updateWorldMatrix(false, true);
      }
    }
    // keep the lower foot on the floor whatever the clip and body proportions do
    const base = this.holder.getWorldPosition(V()).y;
    let low = Infinity;
    for (const l of this.legs) low = Math.min(low, l.foot.getWorldPosition(V()).y - base - this.rest.foot, l.toe.getWorldPosition(V()).y - base - this.rest.toe);
    this.model.position.y -= low;
    this.low = low;
  }
}
