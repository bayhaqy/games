// All sounds are synthesized: no files, no licences.
let ac = null, noise = null, out = null;
export const sound = { on: true, speech: true, vibrate: true, lang: "id" };

export function unlock() {
  if (ac) { if (ac.state === "suspended") ac.resume(); return; }
  const A = window.AudioContext || window.webkitAudioContext;
  if (!A) return;
  ac = new A();
  out = ac.createDynamicsCompressor();
  out.connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function hiss(freq, vol, dur, type = "bandpass", at = 0, q = 0.8) {
  if (!ac || !sound.on) return;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + at;
  s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur);
}
function tone(from, to, vol, dur, type = "sine", at = 0) {
  if (!ac || !sound.on) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur);
}
const SHOT = { assault: [1700, 0.5, 0.13, 190], recon: [900, 0.9, 0.42, 120], medic: [2300, 0.4, 0.1, 240], defender: [1300, 0.55, 0.16, 150], pistol: [2000, 0.45, 0.12, 260] };
export const sfx = {
  shot(k) { const [f, v, d, t] = SHOT[k]; hiss(f, v, d, "lowpass"); hiss(4200, v * 0.35, 0.035, "highpass"); tone(t, 45, v * 0.9, d); },
  empty() { hiss(3000, 0.25, 0.03, "highpass"); },
  clipOut() { hiss(1400, 0.3, 0.06); tone(300, 180, 0.12, 0.06, "square"); },
  clipIn() { hiss(900, 0.45, 0.08); tone(170, 90, 0.25, 0.08, "square"); hiss(2600, 0.35, 0.05, "bandpass", 0.16); },
  swap() { hiss(1800, 0.25, 0.07); },
  hit(center) { tone(center ? 1500 : 1050, center ? 1900 : 1050, 0.22, 0.07, "triangle"); },
  kill() { tone(660, 660, 0.25, 0.09, "triangle"); tone(990, 990, 0.25, 0.16, "triangle", 0.09); },
  block() { tone(420, 880, 0.2, 0.12, "sine"); hiss(5000, 0.12, 0.1, "highpass"); },
  hurt() { tone(150, 50, 0.6, 0.25, "sawtooth"); hiss(500, 0.3, 0.2, "lowpass"); },
  charge() { tone(300, 900, 0.1, 0.9, "sawtooth"); },
  orb() { tone(900, 200, 0.18, 0.25, "square"); },
  tick() { tone(800, 800, 0.15, 0.05, "square"); },
  go() { tone(880, 880, 0.25, 0.35, "square"); },
  ability() { tone(300, 1200, 0.2, 0.3, "triangle"); },
  heal() { [520, 660, 880].forEach((f, i) => tone(f, f, 0.16, 0.14, "sine", i * 0.08)); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 0.22, "triangle", i * 0.13)); },
  lose() { [392, 330, 262].forEach((f, i) => tone(f, f, 0.2, 0.28, "triangle", i * 0.18)); },
  photo() { hiss(3500, 0.3, 0.04, "highpass"); hiss(2500, 0.3, 0.05, "highpass", 0.09); }
};
export const buzz = (p) => { if (sound.vibrate && navigator.vibrate) navigator.vibrate(p); };
/** Spoken callouts, so players can keep their eyes off the screen. */
export function speak(text) {
  if (!sound.speech || !sound.on || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = sound.lang === "id" ? "id-ID" : "en-US";
  u.rate = 1.15;
  speechSynthesis.speak(u);
}
