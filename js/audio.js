// All sound is synthesised here (no audio files). Narration uses the browser's voices; every cue can be captioned.
export function createAudio({ caption, cue }) {
  const a = { ctx: null, on: false, narrate: false, speaking: false };
  let timer = null, step = 0, next = 0, id = 0, wait = null;
  const canSpeak = 'speechSynthesis' in window;
  function init() {
    if (a.ctx) return true; const C = window.AudioContext || window.webkitAudioContext; if (!C) return false;
    const c = a.ctx = new C();
    a.master = c.createGain(); a.master.gain.value = 0; a.master.connect(c.destination); a.music = c.createGain(); a.music.gain.value = .5; a.music.connect(a.master);
    const echo = c.createDelay(1), fb = c.createGain(), wet = c.createGain(); echo.delayTime.value = .31; fb.gain.value = .32; wet.gain.value = .35; a.send = c.createGain(); a.send.connect(echo); echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(a.music);
    const len = c.sampleRate * 3, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0); let last = 0; for (let i = 0; i < len; i++) { last = (last + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3; } a.noise = buf;
    for (const [type, f, g, rate] of [['lowpass', 240, .09, .06], ['bandpass', 520, .025, .11]]) { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const gn = c.createGain(); gn.gain.value = g; const lfo = c.createOscillator(), amp = c.createGain(); lfo.frequency.value = rate; amp.gain.value = g * .4; lfo.connect(amp); amp.connect(gn.gain); s.connect(fl); fl.connect(gn); gn.connect(a.master); s.start(0, Math.random() * 2); lfo.start(); }
    return true;
  }
  function tone(f, t, dur, vol, type, out, bend) { const c = a.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (bend) o.frequency.exponentialRampToValueAtTime(f * bend, t + dur * .5); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(out); if (out === a.music) g.connect(a.send); o.start(t); o.stop(t + dur + .05); }
  // gentle 12/8: bell time-line, soft drum, plucked pentatonic phrases
  const SCALE = [196, 220, 261.6, 293.7, 329.6, 392, 440, 523.3, 587.3], BELL = [0, 2, 4, 5, 7, 9, 11], PHRASE = [[0, 2, 3, 5], [4, 3, 2, 0], [5, 6, 5, 3], [2, 4, 7, 5], [3, 2, 0, 1]];
  function schedule() {
    const c = a.ctx;
    while (next < c.currentTime + .5) {
      const s = step % 12, bar = step / 12 | 0, t = next;
      if (BELL.includes(s)) { tone(1180, t, .18, .011, 'triangle', a.music); tone(1765, t, .1, .005, 'sine', a.music); }
      if (s === 0 || s === 6) tone(86, t, .45, .11, 'sine', a.music, .62); if (s === 3 || s === 10) tone(150, t, .2, .04, 'sine', a.music, .7);
      const ph = PHRASE[(bar >> 1) % PHRASE.length], at = [0, 3, 6, 9].indexOf(s);
      if (at >= 0 && bar % 8 !== 7) { const f = SCALE[ph[at]]; tone(f, t, 1.5, .06, 'triangle', a.music); tone(f * 2.01, t, .35, .018, 'sine', a.music); }
      if (s === 8 && bar % 2) tone(SCALE[ph[1] + 2], t, .9, .03, 'triangle', a.music);
      if (s === 0 && bar % 4 === 0) tone(SCALE[0] / 2, t, 3.4, .05, 'sine', a.music);
      next += .19; step++;
    }
  }
  a.setSound = on => {
    if (on && !init()) return false; a.on = on; if (!a.ctx) return true;
    a.ctx.resume(); a.master.gain.setTargetAtTime(on ? .75 : 0, a.ctx.currentTime, .4); clearInterval(timer);
    if (on) { next = a.ctx.currentTime + .1; timer = setInterval(schedule, 120); cue('Soft bell, drum and plucked-string music begins'); } else cue('Music stops');
    return true;
  };
  a.footfall = vol => { if (!a.on) return; const c = a.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = a.noise; f.type = 'lowpass'; f.frequency.value = 620 + Math.random() * 250; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .09); s.connect(f); f.connect(g); g.connect(a.master); s.start(t, Math.random() * 2, .1); tone(190 + Math.random() * 30, t, .05, vol * .12, 'sine', a.master); };
  a.chime = () => { if (!a.on) return; const t = a.ctx.currentTime; [523.3, 784].forEach((f, i) => tone(f, t + i * .12, 1.1, .035, 'sine', a.master)); };
  const duck = down => { if (a.on) a.music.gain.setTargetAtTime(down ? .13 : .5, a.ctx.currentTime, down ? .3 : .8); };
  a.hush = () => { id++; clearTimeout(wait); a.speaking = false; if (canSpeak) speechSynthesis.cancel(); duck(false); caption(null); };
  // speaks sentence by sentence so the caption stays in step; without a voice the captions still run on a timer
  a.speak = (text, who = 'Narrator') => {
    a.hush(); const mine = ++id, lines = String(text).match(/[^.!?]+[.!?]*["’”)]?\s*/g) || [String(text)];
    a.speaking = true; duck(true); let i = 0;
    const done = () => { if (mine !== id) return; a.speaking = false; duck(false); caption(null); };
    const say = () => {
      if (mine !== id) return; if (i >= lines.length) return done();
      const line = lines[i++].trim(); if (!line) return say(); caption(who, line);
      let moved = false; const on = () => { if (moved || mine !== id) return; moved = true; clearTimeout(wait); say(); };
      const estimate = 900 + line.length * 68;
      if (canSpeak && speechSynthesis.getVoices().length) {
        const u = new SpeechSynthesisUtterance(line), vs = speechSynthesis.getVoices();
        u.voice = vs.find(v => /en[-_]GH/i.test(v.lang)) || vs.find(v => /en[-_](NG|ZA|GB)/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null; u.rate = .95;
        u.onend = u.onerror = on; speechSynthesis.speak(u); wait = setTimeout(on, estimate * 2.5);
      } else wait = setTimeout(on, estimate);
    };
    say();
  };
  return a;
}
