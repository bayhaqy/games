"use strict";
const T = {
  en: { title: "AR Fishing", safety: "Stand still while playing and keep away from the water's edge. The camera stays on your phone: nothing is recorded or uploaded.",
    lang: "Language", ctrl: "Control", swipe: "Swipe", swing: "Swing phone", mode: "Difficulty", easy: "Relaxed", sim: "Simulation", sound: "Sound", on: "On", off: "Off",
    goCam: "Open camera", goPractice: "Practice mode (no camera)", back: "All games", shop: "Upgrade gear", close: "Close", rod: "Rod", reel: "Reel", line: "Line", max: "MAX",
    mark: "Point at the water, then tap it", cast_swipe: "Swipe up to cast", cast_swing: "Swing the phone forward to cast", wait: "Wait for the float…", bite: "BITE! Strike now!",
    strike: "STRIKE", reelBtn: "HOLD TO REEL", castBtn: "CAST", early: "Too early, it swam away", miss: "Missed it", snap: "The line snapped", off: "The hook came loose",
    caught: "Caught: Nile tilapia", menu: "Gear", coins: "Coins", release: "Ease off when the bar turns red", camFail: "Camera unavailable, using practice mode" },
  id: { title: "Mancing AR", safety: "Diam di tempat saat bermain dan jauhi tepi air. Kamera hanya di HP kamu: tidak direkam atau diunggah.",
    lang: "Bahasa", ctrl: "Kontrol", swipe: "Geser layar", swing: "Ayun HP", mode: "Tingkat", easy: "Santai", sim: "Simulasi", sound: "Suara", on: "Nyala", off: "Mati",
    goCam: "Buka kamera", goPractice: "Mode latihan (tanpa kamera)", back: "Semua game", shop: "Upgrade alat", close: "Tutup", rod: "Joran", reel: "Reel", line: "Senar", max: "MAKS",
    mark: "Arahkan ke air, lalu ketuk airnya", cast_swipe: "Geser ke atas untuk melempar", cast_swing: "Ayun HP ke depan untuk melempar", wait: "Tunggu pelampungnya…", bite: "DISAMBAR! Sentak sekarang!",
    strike: "SENTAK", reelBtn: "TAHAN GULUNG", castBtn: "LEMPAR", early: "Terlalu cepat, ikannya kabur", miss: "Lolos", snap: "Senarnya putus", off: "Kailnya lepas",
    caught: "Dapat: ikan nila", menu: "Alat", coins: "Koin", release: "Lepas sebentar saat bar merah", camFail: "Kamera tidak bisa dibuka, pakai mode latihan" }
};
const $ = (id) => document.getElementById(id);
const cv = $("cv"), g = cv.getContext("2d"), cam = $("cam");
const fishImg = new Image(); fishImg.src = "nila.webp";
let save = { coins: 0, gear: { rod: 0, reel: 0, line: 0 }, best: 0 };
try { const s = JSON.parse(localStorage.getItem("fishing-save")); if (s && s.gear) save = s; } catch (e) { /* fresh save */ }
const persist = () => { try { localStorage.setItem("fishing-save", JSON.stringify(save)); } catch (e) { /* private mode */ } };

let lang = (navigator.language || "").startsWith("id") ? "id" : "en";
let state = "menu", practice = false, W = 0, H = 0, time = 0, timer = 0;
let spot = null, bob = { x: 0, y: 0 }, flight = 0, reeling = false, fight = null, catchFish = null, strikeAt = 0;
let ripples = [], drops = [], bend = 0, yaw = null, pitch = null;
const t = (k) => T[lang][k];

// --- sound: synthesized, so no files and no licences ---
let ac = null, noise = null;
function audioInit() {
  if (ac || $("sound").value === "off") return;
  ac = new (window.AudioContext || window.webkitAudioContext)();
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = burst(300, 0.035, 0, "lowpass"); if (src) src.loop = true; // water ambience
}
function burst(freq, vol, dur, type) {
  if (!ac || $("sound").value === "off") return null;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), a = ac.createGain();
  s.buffer = noise; f.type = type || "bandpass"; f.frequency.value = freq; a.gain.value = vol;
  s.connect(f).connect(a).connect(ac.destination); s.start();
  if (dur) { a.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur); s.stop(ac.currentTime + dur); }
  return s;
}
const buzz = (p) => navigator.vibrate && navigator.vibrate(p);
function splash(x, y, n) {
  for (let i = 0; i < n; i++) drops.push({ x, y, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 260, life: 0.7 });
  ripples.push({ x, y, r: 4 });
  burst(1200, Math.min(0.5, n / 40), 0.45);
}

function text() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-t]").forEach((e) => (e.textContent = t(e.dataset.t)));
  $("menu").textContent = t("menu");
  shopText();
}
function shopText() {
  document.querySelectorAll("[data-part]").forEach((b) => {
    const p = b.dataset.part, lv = save.gear[p], cost = Fish.COSTS[lv];
    b.textContent = `${t(p)} Lv ${lv + 1} · ${cost ? cost + " " + t("coins") : t("max")}`;
    b.disabled = !cost || save.coins < cost;
  });
}
const say = (s) => ($("msg").textContent = s);

function set(next, message) {
  state = next; reeling = false;
  $("bar").hidden = next !== "fight";
  $("act").hidden = !["ready", "wait", "bite", "fight"].includes(next);
  $("menu").hidden = !["ready", "mark"].includes(next);
  $("act").textContent = next === "ready" ? t("castBtn") : next === "fight" ? t("reelBtn") : t("strike");
  if (message !== undefined) say(message);
}
const ready = (prefix) => set("ready", (prefix ? prefix + " · " : "") + t("cast_" + $("ctrl").value));

async function start(useCam) {
  audioInit();
  practice = !useCam;
  if ($("ctrl").value === "swing" && window.DeviceMotionEvent && DeviceMotionEvent.requestPermission) {
    try { await DeviceMotionEvent.requestPermission(); await DeviceOrientationEvent.requestPermission(); } catch (e) { $("ctrl").value = "swipe"; }
  }
  if (useCam) {
    try {
      cam.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      cam.style.display = "block";
      await cam.play();
    } catch (e) { practice = true; cam.style.display = "none"; }
  }
  $("start").hidden = true; $("hud").hidden = false;
  if (practice) { spot = { x: 0.5, y: 0.55, yaw, pitch }; ready(useCam ? t("camFail") : ""); }
  else set("mark", t("mark"));
}

// water spot stays put when the player turns (orientation offset, about 60° per screen width)
function water() {
  let x = spot.x * W, y = spot.y * H;
  if (spot.yaw !== null && yaw !== null) {
    x += (((yaw - spot.yaw + 540) % 360) - 180) * (W / 55);
    y += (pitch - spot.pitch) * (H / 75);
  }
  return { x, y };
}

function cast() {
  if (state !== "ready") return;
  flight = 0; set("cast", ""); burst(2500, 0.12, 0.5);
}
function action() {
  if (state === "ready") cast();
  else if (state === "wait" && timer > 0.6) ready(t("early"));
  else if (state === "bite") {
    fight = { fish: Fish.newFish(Math.random), tension: 0.5, over: 0, slack: 0 };
    splash(bob.x, bob.y, 24); buzz(120); set("fight", t("release"));
  }
}

function update(dt) {
  time += dt;
  ripples = ripples.filter((r) => (r.r += dt * 45) < 70);
  drops = drops.filter((d) => { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 600 * dt; return (d.life -= dt) > 0; });
  let wantBend = 0;
  if (spot) {
    const w = water();
    if (state === "cast") {
      flight += dt / 0.9;
      const tip = rodTip(), k = Math.min(1, flight);
      bob = { x: tip.x + (w.x - tip.x) * k, y: tip.y + (w.y - tip.y) * k - Math.sin(k * Math.PI) * H * 0.2 };
      if (flight >= 1) { splash(w.x, w.y, 10); timer = 0; strikeAt = 3 + Math.random() * 6; set("wait", t("wait")); }
    } else if (state === "wait") {
      timer += dt;
      const nib = timer > strikeAt - 1.6 && Math.sin(time * 14) > 0.7;
      bob = { x: w.x + Math.sin(time * 0.6) * 5, y: w.y + Math.sin(time * 2.2) * 2 + (nib ? 5 : 0) };
      if (nib && Math.random() < dt * 4) ripples.push({ x: bob.x, y: bob.y, r: 4 });
      if (timer >= strikeAt) { timer = 0; splash(bob.x, bob.y, 14); buzz([80, 40, 80]); set("bite", t("bite")); }
    } else if (state === "bite") {
      timer += dt; bob = { x: w.x, y: w.y + 14 + Math.sin(time * 20) * 4 }; wantBend = 0.4;
      if (timer > 1.6) ready(t("miss"));
    } else if (state === "fight") {
      const res = Fish.step(fight, dt, reeling, save.gear, $("mode").value === "sim", Math.random);
      const f = fight.fish, near = 1 - Math.min(1, f.dist / 18);
      bob = { x: w.x + Math.sin(time * (1.2 + f.run * 2)) * W * 0.2 * f.stamina, y: w.y + near * H * 0.14 };
      wantBend = Math.min(1, fight.tension);
      if (f.run > 0.3 && Math.random() < dt * 5) splash(bob.x, bob.y, 6);
      if (reeling && Math.random() < dt * 18) burst(3500, 0.1, 0.03);
      const bar = $("ten");
      bar.style.width = Math.min(100, fight.tension * 100) + "%";
      bar.style.background = fight.tension > 0.8 ? "#ff5454" : fight.tension > 0.55 ? "#ffc94a" : "#3ddc97";
      if (res === "snap" || res === "off") { buzz(300); ready(t(res)); }
      else if (res === "land") {
        catchFish = f; timer = 0; save.coins += Fish.reward(f); save.best = Math.max(save.best, f.kg); persist(); shopText();
        splash(bob.x, bob.y, 30);
        set("caught", `${t("caught")} ${f.kg} kg · ${f.cm} cm · +${Fish.reward(f)} ${t("coins")}`);
      }
    } else if (state === "caught") {
      if ((timer += dt) > 4) ready("");
    }
  }
  bend += (wantBend - bend) * Math.min(1, dt * 10);
  $("coins").textContent = `${t("coins")}: ${save.coins}`;
  $("info").textContent = state === "fight" ? fight.fish.dist.toFixed(1) + " m" : save.best ? "★ " + save.best + " kg" : "";
}

function rodTip() {
  const lift = state === "cast" ? Math.sin(Math.min(1, flight) * Math.PI) * -0.12 : 0;
  const side = state === "fight" ? Math.sin(time * 1.7) * 10 : Math.sin(time * 1.1) * 3;
  return { x: W * 0.52 + side + bend * W * 0.04, y: H * (0.48 + lift + bend * 0.14) };
}
function drawRod() {
  const tip = rodTip(), bx = W * 0.95, by = H * 1.03, mx = W * 0.74, my = H * (0.67 - bend * 0.13);
  const P = (u) => ({ x: (1 - u) ** 2 * bx + 2 * (1 - u) * u * mx + u * u * tip.x, y: (1 - u) ** 2 * by + 2 * (1 - u) * u * my + u * u * tip.y });
  g.lineCap = "round";
  for (let i = 0; i < 24; i++) {
    const a = P(i / 24), b = P((i + 1) / 24);
    g.strokeStyle = i < 5 ? "#b98a55" : ["#2c3440", "#173f6b", "#6b1730", "#8a6a12"][save.gear.rod];
    g.lineWidth = i < 5 ? 17 : 12 - i * 0.42;
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
  }
  const r = P(0.2), turn = reeling ? time * 18 : 0;
  g.fillStyle = "#c9d1d9"; g.beginPath(); g.arc(r.x - 12, r.y + 12, 17, 0, 7); g.fill();
  g.strokeStyle = "#333"; g.lineWidth = 4; g.beginPath(); g.moveTo(r.x - 12, r.y + 12);
  g.lineTo(r.x - 12 + Math.cos(turn) * 24, r.y + 12 + Math.sin(turn) * 24); g.stroke();
  if (["cast", "wait", "bite", "fight"].includes(state)) {
    const sag = state === "fight" || state === "bite" ? (1 - bend) * 25 : 70;
    g.strokeStyle = "#ffffffcc"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(tip.x, tip.y);
    g.quadraticCurveTo((tip.x + bob.x) / 2, (tip.y + bob.y) / 2 + sag, bob.x, bob.y); g.stroke();
  }
}

// travelling body wave: slices move more toward the tail (image head is on the right)
function drawFish(x, y, w, facing, speed, angle) {
  if (!fishImg.complete || !fishImg.naturalWidth) return;
  const n = 36, iw = fishImg.naturalWidth, ih = fishImg.naturalHeight, h = w * ih / iw;
  g.save(); g.translate(x, y); g.rotate(angle || 0); g.scale(facing, 1);
  for (let i = 0; i < n; i++) {
    const u = i / n, tail = (1 - u) ** 2, wave = Math.sin(time * speed + u * 4.5) * tail * h * 0.13;
    g.drawImage(fishImg, u * iw, 0, iw / n + 1, ih, -w / 2 + u * w, -h / 2 + wave, w / n + 1, h);
  }
  g.restore();
}

function underwater() {
  const x = 12, y = 132, w = Math.min(W - 24, 420), h = Math.min(H * 0.22, 180), f = fight.fish;
  g.save(); g.beginPath(); g.roundRect(x, y, w, h, 14); g.clip();
  const bg = g.createLinearGradient(0, y, 0, y + h); bg.addColorStop(0, "#1c7f86ee"); bg.addColorStop(1, "#04222cee");
  g.fillStyle = bg; g.fillRect(x, y, w, h);
  const vx = Math.cos(time * (0.7 + f.run)), size = w * (0.52 + f.kg * 0.05);
  const fx = x + w / 2 + Math.sin(time * (0.7 + f.run)) * w * 0.22, fy = y + h * 0.55 + Math.sin(time * 1.9) * h * 0.1;
  const facing = vx >= 0 ? 1 : -1;
  drawFish(fx, fy, size * (0.35 + 0.65 * Math.abs(vx)), facing, 6 + f.run * 12, Math.sin(time * 3) * 0.06);
  g.strokeStyle = "#ffffffaa"; g.lineWidth = 1; g.beginPath(); g.moveTo(x + w * 0.85, y); g.lineTo(fx + facing * size * (0.35 + 0.65 * Math.abs(vx)) * 0.48, fy); g.stroke();
  for (let i = 0; i < 14; i++) { g.fillStyle = "#ffffff30"; g.beginPath(); g.arc(x + ((i * 97 + time * 8) % w), y + h - ((i * 41 + time * 22) % h), 1 + (i % 3), 0, 7); g.fill(); }
  g.restore();
}

function draw() {
  g.clearRect(0, 0, W, H);
  if (practice && state !== "menu") {
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#9fd0e8"); sky.addColorStop(0.33, "#e8d9b8"); sky.addColorStop(0.34, "#2f7f7a"); sky.addColorStop(1, "#062a30");
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.strokeStyle = "#ffffff1c"; g.lineWidth = 2;
    for (let i = 0; i < 28; i++) {
      const y = H * 0.36 + (i * i * H * 0.64) / 784, x = ((i * 137 + time * (6 + i)) % (W + 80)) - 40;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 14 + i * 2, y); g.stroke();
    }
  }
  if (state === "menu") return;
  g.lineWidth = 2;
  ripples.forEach((r) => { g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - r.r / 70)})`; g.beginPath(); g.ellipse(r.x, r.y, r.r, r.r * 0.32, 0, 0, 7); g.stroke(); });
  if (["cast", "wait", "bite"].includes(state)) {
    g.fillStyle = "#e63946"; g.beginPath(); g.arc(bob.x, bob.y - 6, state === "bite" ? 4 : 8, Math.PI, 0); g.fill();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(bob.x, bob.y - 6, state === "bite" ? 4 : 8, 0, Math.PI); g.fill();
  }
  if (state === "fight") {
    g.fillStyle = "rgba(5,30,35,.35)"; g.beginPath(); g.ellipse(bob.x, bob.y + 6, 44, 12, 0, 0, 7); g.fill();
    underwater();
  }
  g.fillStyle = "#dff6ff"; drops.forEach((d) => g.fillRect(d.x, d.y, 3, 3));
  drawRod();
  if (state === "caught") {
    const k = Math.min(1, timer / 0.6), w = Math.min(W * 0.86, 520) * (0.6 + catchFish.kg * 0.13) * (0.5 + k * 0.5);
    drawFish(W / 2, H * 0.9 - H * 0.45 * k, Math.min(w, W * 0.95), 1, 11 * Math.max(0.25, 1 - timer / 4), Math.sin(time * 6) * 0.07);
  }
}

function resize() {
  const d = Math.min(2, devicePixelRatio || 1);
  W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
}
let last = 0;
function loop(ms) { const dt = Math.min(0.05, (ms - last) / 1000 || 0); last = ms; update(dt); draw(); requestAnimationFrame(loop); }

let downY = null;
cv.addEventListener("pointerdown", (e) => {
  downY = e.clientY;
  if (state === "mark") { spot = { x: e.clientX / W, y: Math.max(0.3, Math.min(0.75, e.clientY / H)), yaw, pitch }; splash(e.clientX, spot.y * H, 8); ready(""); downY = null; }
});
cv.addEventListener("pointerup", (e) => {
  if (downY !== null && downY - e.clientY > 60) { if (state === "ready") cast(); else if (state === "bite") action(); }
  downY = null;
});
$("act").addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (state === "fight") { reeling = true; $("act").setPointerCapture(e.pointerId); } else action();
});
["pointerup", "pointercancel", "lostpointercapture"].forEach((n) => $("act").addEventListener(n, () => (reeling = false)));
addEventListener("keydown", (e) => { if (e.code === "Space" && !e.repeat && state !== "menu") { e.preventDefault(); state === "fight" ? (reeling = true) : action(); } });
addEventListener("keyup", (e) => { if (e.code === "Space") reeling = false; });
addEventListener("devicemotion", (e) => {
  if ($("ctrl").value !== "swing" || !e.acceleration || e.acceleration.x === null) return;
  const a = e.acceleration;
  if (Math.hypot(a.x, a.y, a.z) > 13) { if (state === "ready") cast(); else if (state === "bite") action(); }
});
addEventListener("deviceorientation", (e) => {
  if (e.alpha === null) return;
  yaw = e.alpha; pitch = e.beta;
  if (spot && spot.yaw === null) { spot.yaw = yaw; spot.pitch = pitch; }
});
$("goCam").onclick = () => start(true);
$("goPractice").onclick = () => start(false);
$("lang").value = lang;
$("lang").onchange = (e) => { lang = e.target.value; text(); };
let before = "ready";
$("menu").onclick = () => { before = state; set("shop", ""); $("shop").hidden = false; shopText(); };
$("close").onclick = () => { $("shop").hidden = true; if (before === "mark") set("mark", t("mark")); else ready(""); };
document.querySelectorAll("[data-part]").forEach((b) => (b.onclick = () => { if (Fish.buy(save, b.dataset.part)) { persist(); shopText(); } }));
addEventListener("resize", resize);
document.addEventListener("visibilitychange", () => (reeling = false));
resize(); text(); requestAnimationFrame(loop);
