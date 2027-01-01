import { ROLES, PISTOL, MARKERS, COLORS, Gun, Steps, damage, offsetMeters, seeded } from "./rules.js";
import { Solo, LEVELS, PERKS, buyPerk, dailySeed } from "./solo.js";
import { TAG_CODES } from "./aim.js";
import { Camera, Spotter } from "./camera.js";
import { Room, cleanCode } from "./net.js";
import { World, Look } from "./world.js";
import { sfx, buzz, speak, sound, unlock } from "./audio.js";
import { t, setLang, getLang } from "./i18n.js";
import qrcode from "../vendor/qrcode.mjs";

const $ = (id) => document.getElementById(id);
const all = (q, root = document) => [...root.querySelectorAll(q)];
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

// ---------- saved data ----------
const fresh = { role: "assault", name: "", coins: 0, perks: {}, stars: [], best: {}, board: [], view: "cam",
  set: { sound: true, speech: true, vibrate: true, left: false, calm: matchMedia("(prefers-reduced-motion: reduce)").matches, assist: false, arc: false, auto: true, gps: false } };
let save = structuredClone(fresh);
try {
  const s = JSON.parse(localStorage.getItem("shooters-save"));
  if (s && typeof s === "object") save = { ...fresh, ...s, set: { ...fresh.set, ...s.set } };
  if (!ROLES[save.role]) save.role = "assault";
} catch (e) { /* fresh start */ }
const persist = () => { try { localStorage.setItem("shooters-save", JSON.stringify(save)); } catch (e) { /* private mode */ } };

const world = new World($("gl")), look = new Look(world.cam), camera = new Camera($("cam")), spotter = new Spotter(camera), steps = new Steps();
const ready = world.load().catch((e) => console.warn("models", e));

const g = { // the running game
  kind: null, clock: 0, paused: false, gun: null, solo: null, room: null, snap: null, firing: false, mouse: false, touch: false,
  target: null, photos: [], helpFrom: 0, helpSent: 0, feed: [], tip: 0, level: 0, run: "level", testing: false
};
const busy = () => g.kind !== null && g.gun !== null;

// ---------- small helpers ----------
let toastTimer = 0;
function toast(s) { const n = $("toast"); n.textContent = s; n.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => n.classList.remove("on"), 2600); }
function feed(s) { g.feed.push({ s, at: g.clock }); g.feed = g.feed.slice(-4); drawFeed(); }
const drawFeed = () => $("feed").replaceChildren(...g.feed.map((f) => el("div", "", f.s)));
const center = (s, big) => { const c = $("centerMsg"), key = (s || "") + "|" + (big ?? ""); if (c.dataset.k === key) return; c.dataset.k = key; c.replaceChildren(s || ""); if (big != null) c.append(el("b", "", big)); };
const time = (ms) => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
function restart(n, cls) { n.classList.remove(cls); void n.offsetWidth; n.classList.add(cls); }

function tagSvg(slot) {
  const c = TAG_CODES[slot];
  let r = "";
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((c >> (15 - (y * 4 + x))) & 1) r += `<rect x="${x + 1.5}" y="${y + 1.5}" width="1.02" height="1.02" fill="#fff"/>`;
  return `<svg viewBox="0 0 7 7" role="img" aria-label="Tag ${slot + 1}"><rect width="7" height="7" fill="#fff"/><rect x=".5" y=".5" width="6" height="6"/>${r}</svg>`;
}

// ---------- texts and menus ----------
function language(l, keep) {
  setLang(l);
  sound.lang = l;
  document.documentElement.lang = l;
  $("langBtn").textContent = l === "id" ? "English" : "Indonesia";
  if (keep) try { localStorage.setItem("bayhaqy-games-lang", l); } catch (e) { /* private mode */ }
  all("[data-t]").forEach((n) => { n.textContent = t(n.dataset.t); });
  $("joinCode").setAttribute("aria-label", t("code"));
  menus();
}
function roleCards(box) {
  box.replaceChildren(...Object.entries(ROLES).map(([id, r]) => {
    const b = el("button", "role");
    b.type = "button";
    b.setAttribute("aria-pressed", String(save.role === id));
    b.append(el("b", "", t(id)), el("span", "", `${r.hp} ${t("hp")} · ${r.dmg} ${t("dmg")} · ${r.mag} ${t("mag")}`), el("small", "", t(id + "_s")));
    b.onclick = () => { save.role = id; persist(); menus(); world.hold(id); sfx.swap(); if (g.room) g.room.send({ t: "role", role: id }); };
    return b;
  }));
}
function menus() {
  all(".roles").forEach(roleCards);
  all(".purse").forEach((n) => { n.textContent = `${save.coins} ${t("coins")}`; });
  const open = (i) => i === 0 || save.stars[i - 1] > 0;
  const pick = (run, level) => () => { g.run = run; g.level = level; menus(); };
  const lv = LEVELS.map((_, i) => {
    const b = el("button", "", String(i + 1));
    b.type = "button";
    b.disabled = !open(i);
    b.setAttribute("aria-pressed", String(g.run === "level" && g.level === i));
    b.append(el("small", "", "★".repeat(save.stars[i] || 0)));
    b.onclick = pick("level", i);
    return b;
  });
  for (const run of ["endless", "daily"]) {
    const b = el("button", "wide", t(run) + (save.best[run] ? ` · ${t("best")} ${save.best[run]}` : ""));
    b.type = "button";
    b.setAttribute("aria-pressed", String(g.run === run));
    b.onclick = pick(run, 0);
    lv.push(b);
  }
  $("levels").replaceChildren(...lv);
  all("#viewSeg button").forEach((b) => { b.setAttribute("aria-pressed", String(save.view === b.dataset.v)); b.onclick = () => { save.view = b.dataset.v; persist(); menus(); }; });
  $("board").replaceChildren(...(save.board.length ? save.board.slice(0, 5).map((r) => { const li = el("li"); li.append(el("span", "", `${r.run === "level" ? t("level") + " " + (r.level + 1) : t(r.run)} · ${t(r.role)}`), el("b", "", r.score)); return li; }) : [el("li", "", t("none_yet"))]));
  $("markerNote").textContent = t("m_" + $("marker").value + "_s");
  if (g.snap && !$("lobby").hidden) lobby(g.snap);
}
function show(id) {
  all(".screen").forEach((s) => { s.hidden = s.id !== id; });
  $("hud").hidden = id !== null;
  if (id) { world.hold(id === "home" ? null : save.role); const s = $(id); s.scrollTop = 0; }
  menus();
}

function dialog(...nodes) { $("dlg").firstElementChild.replaceChildren(...nodes); if (!$("dlg").open) $("dlg").showModal(); }
const pages = {
  how() { const d = el("div"); d.innerHTML = t("how_body"); dialog(el("h2", "", t("how")), d); },
  settings() {
    const row = (key, note) => {
      const l = el("label", "opt"), i = el("input");
      i.type = "checkbox";
      i.checked = save.set[key];
      i.onchange = () => { save.set[key] = i.checked; applySettings(); persist(); };
      const s = el("span", "", t("s_" + key));
      if (note) s.append(el("p", "note", t(note)));
      l.append(s, i);
      return l;
    };
    dialog(el("h2", "", t("settings")), ...["sound", "speech", "vibrate", "left", "calm", "auto", "assist", "arc"].map((k) => row(k)), row("gps", "s_gps_s"));
  },
  shop() {
    const list = Object.keys(PERKS).map((id) => {
      const lv = save.perks[id] || 0, cost = PERKS[id][lv], d = el("div", "perk"), b = el("button", "", cost ? `${cost} ${t("coins")}` : t("max"));
      b.type = "button";
      b.disabled = !cost || save.coins < cost;
      b.onclick = () => { if (buyPerk(save, id)) { persist(); sfx.heal(); menus(); pages.shop(); } };
      d.append(el("b", "", `${t("p_" + id)} ${lv}/3`), b, el("p", "note", t("p_" + id + "_s")));
      return d;
    });
    dialog(el("h2", "", `${t("shop")}: ${save.coins} ${t("coins")}`), el("p", "note", t("shop_s")), ...list);
  },
  tags() {
    const grid = el("div", "tagGrid");
    TAG_CODES.forEach((_, i) => { const b = el("button"); b.type = "button"; b.innerHTML = tagSvg(i); b.append(String(i + 1)); b.onclick = () => { $("dlg").close(); $("bigTag").innerHTML = tagSvg(i); $("bigTag").hidden = false; }; grid.append(b); });
    const p = el("button", "", t("print"));
    p.type = "button";
    p.onclick = () => {
      $("sheets").replaceChildren(...TAG_CODES.map((_, i) => { const d = el("div"); d.innerHTML = tagSvg(i); d.append(`Shooters ${i + 1} · ${t("print_cap")}`); return d; }));
      window.print();
    };
    dialog(el("h2", "", t("tags")), el("p", "", t("tags_s")), grid, p, el("p", "note", t("tap_tag")));
  },
  credits() {
    const d = el("div");
    d.innerHTML = `<p>Shooters · Achmad Bayhaqy</p><ul>
      <li>Robot, SciFi Drone: Polygonal Mind, <a href="https://github.com/ToxSam/cc0-models-Polygonal-Mind">ToxSam/cc0-models-Polygonal-Mind</a>, CC0 1.0</li>
      <li><a href="https://threejs.org">three.js</a>, MIT · <a href="https://peerjs.com">PeerJS</a>, MIT</li>
      <li><a href="https://github.com/damianofalcioni/js-aruco2">js-aruco2</a>, MIT · <a href="https://github.com/kazuhikoarase/qrcode-generator">qrcode-generator</a>, MIT</li>
      <li><a href="https://developers.google.com/edge/mediapipe">MediaPipe Tasks Vision</a> (jsDelivr), EfficientDet-Lite0: Google, Apache 2.0</li>
      <li>Barlow Condensed: Jeremy Tribby, SIL OFL 1.1</li></ul>`;
    dialog(el("h2", "", t("credits")), d);
  }
};
function applySettings() {
  Object.assign(sound, { on: save.set.sound, speech: save.set.speech, vibrate: save.set.vibrate });
  world.calm = save.set.calm;
  $("hud").classList.toggle("left", save.set.left);
}

// ---------- starting and stopping ----------
let safeOk = false;
function safety() {
  if (safeOk) return Promise.resolve(true);
  const d = $("safety");
  d.returnValue = "";
  d.showModal();
  return new Promise((ok) => { d.onclose = () => { safeOk = d.returnValue === "ok"; ok(safeOk); }; });
}
let lock = null;
async function awake() { try { lock = await navigator.wakeLock.request("screen"); } catch (e) { /* not supported */ } }
function enterPlay() {
  show(null);
  g.clock = 0;
  g.paused = false;
  g.firing = false;
  g.feed = [];
  g.tip = 0;
  steps.count = 0;
  world.clear();
  scope(false);
  drawFeed();
  $("notice").textContent = "";
  center("");
  $("hurt").className = "";
  const solo = g.kind === "solo";
  $("scoresBtn").hidden = $("talkBtn").hidden = solo || g.testing;
  awake();
}
// Called inside the tap on "ready", so iPhones accept the motion request and the sound unlock.
async function permissions() {
  unlock();
  await Look.permit();
  if (matchMedia("(pointer: coarse)").matches && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
}

async function startSolo() {
  if (!(await safety())) return;
  await permissions();
  await ready;
  let cam = false;
  if (save.view === "cam") {
    cam = await camera.open();
    if (!cam) toast(t("cam_fallback"));
  } else camera.close();
  world.arena.visible = !cam;
  g.solo = null;
  g.gun = null;
  g.kind = "solo";
  enterPlay();
  look.allow = true;
  await new Promise((r) => setTimeout(r, 300)); // let the motion sensor report which way is "ahead"
  if (g.kind !== "solo") return;
  if (!look.gyro) { look.yaw = look.pitch = 0; look.apply(); }
  g.gun = new Gun(save.role, save.perks);
  world.hold(save.role);
  const hp = ROLES[save.role].hp + 15 * (save.perks.vital || 0);
  g.solo = new Solo({ level: g.level, endless: g.run !== "level", role: save.role, hp, yaw: look.viewYaw(), arcLimit: save.set.arc ? 110 : 360,
    assist: save.set.assist ? 1.6 : 1.15, rnd: g.run === "daily" ? seeded(dailySeed(new Date())) : Math.random });
}
function endSolo() {
  const s = g.solo, clear = s.over === "clear", endless = g.run !== "level", key = g.run === "level" ? "l" + g.level : g.run;
  stopPlay();
  save.coins += s.coins;
  const record = s.score > (save.best[key] || 0) && (endless || clear);
  if (record) save.best[key] = s.score;
  if (clear) save.stars[g.level] = Math.max(save.stars[g.level] || 0, s.stars);
  if (endless || clear) save.board = [...save.board, { run: g.run, level: g.level, role: save.role, score: s.score }].sort((a, b) => b.score - a.score).slice(0, 10);
  persist();
  (clear || endless ? sfx.win : sfx.lose)();
  show("result");
  $("resTitle").textContent = endless ? t("endless_over", { n: Math.max(0, s.wave - 1) }) : t(clear ? "win_level" : s.over === "time" ? "lose_time" : "lose_down");
  $("resStars").textContent = endless ? "" : "★".repeat(s.stars) + "☆".repeat(3 - s.stars);
  stats([[record ? t("new_best") : t("score"), s.score], [t("kills"), s.kills], [t("accuracy"), pct(s.hits, s.shots)], [t("centers"), s.centers], [t("streak"), s.bestCombo], [t("coins"), "+" + s.coins], [t("steps"), steps.count]]);
  $("resTable").hidden = true;
  const btn = (text, fn, cta) => { const b = el("button", cta ? "cta" : "", text); b.type = "button"; b.onclick = fn; return b; };
  const next = clear && g.level + 1 < LEVELS.length;
  $("resBtns").replaceChildren(btn(t("menu"), () => home()), btn(t("again"), startSolo, !next), ...(next ? [btn(t("next"), () => { g.level++; startSolo(); }, true)] : []));
  gallery();
}
const pct = (a, b) => (b ? Math.round(a / b * 100) : 0) + "%";
const stats = (rows) => $("resStats").replaceChildren(...rows.flatMap(([a, b]) => [el("dt", "", a), el("dd", "", b)]));
function gallery() {
  $("resPhotos").hidden = !g.photos.length;
  all("#resPhotos .shots")[0].replaceChildren(...g.photos.map((u, i) => { const a = el("a"), im = el("img"); a.href = u; a.download = `shooters-${i + 1}.jpg`; im.src = u; im.alt = `${t("photo")} ${i + 1}`; a.append(im); return a; }));
}
function stopPlay() {
  g.kind = null;
  g.gun = null;
  g.testing = false;
  g.firing = false;
  scope(false);
  world.clear();
  world.arena.visible = true;
  camera.close();
  spotter.stop();
  if (lock) { lock.release().catch(() => {}); lock = null; }
  if (document.pointerLockElement) document.exitPointerLock();
  $("pausePane").hidden = true;
  $("scorePane").hidden = true;
}
function home() {
  if (busy()) stopPlay();
  g.photos.forEach((u) => URL.revokeObjectURL(u));
  g.photos = [];
  g.solo = null;
  show("home");
}

// ---------- rooms ----------
const me = () => g.snap && g.snap.players.find((p) => p.id === g.room.id);
const nameOf = (id) => { const p = g.snap && g.snap.players.find((q) => q.id === id); return p ? p.name : "?"; };
const voices = new Map();
function makeRoom() {
  return new Room({
    state: onState, events: onEvents,
    status: (s) => { $("notice").className = ""; $("notice").textContent = s === "reconnect" ? t("reconnect") : ""; },
    voice: (stream, from) => { let a = voices.get(from); if (!a) { a = new Audio(); voices.set(from, a); } a.srcObject = stream; a.play().catch(() => {}); },
    closed: (why) => { toast(t("e_" + why)); endRoom(); }
  });
}
const netError = (e) => t({ "no-room": "e_no_room", timeout: "e_timeout", full: "e_full", started: "e_started", kicked: "e_kicked" }[e && e.type] || "e_net");
async function openRoom(work) {
  if (g.opening) return;
  g.opening = true;
  unlock();
  save.name = $("nick").value.trim().slice(0, 14);
  persist();
  toast(t("connecting"));
  if (g.room) g.room.leave();
  const room = g.room = makeRoom();
  g.snap = null;
  g.phase = null;
  try { await work(room, { name: save.name, role: save.role }); if (g.room === room) { $("toast").classList.remove("on"); show("lobby"); if (g.snap) lobby(g.snap); } }
  catch (e) { room.leave(); if (g.room === room) g.room = null; toast(netError(e)); }
  g.opening = false;
}
function endRoom() {
  if (g.room) g.room.leave();
  g.room = null;
  g.snap = null;
  voices.forEach((a) => { a.srcObject = null; });
  voices.clear();
  if (location.hash) history.replaceState(null, "", location.pathname);
  home();
}
const link = () => `${location.origin}${location.pathname}#r=${g.room.code}`;
function lobby(s) {
  const my = me();
  if (!my) return;
  if ($("lobbyCode").textContent !== g.room.code) {
    $("lobbyCode").textContent = g.room.code;
    const q = qrcode(0, "M");
    q.addData(link());
    q.make();
    $("qr").innerHTML = q.createSvgTag({ cellSize: 4, margin: 12, scalable: true });
  }
  $("lobbyInfo").textContent = `${t(s.mode)} · ${s.minutes} ${t("min")} · ${s.players.length}/${MARKERS[s.marker]}`;
  const wear = s.marker + my.slot + getLang();
  if ($("wearPic").dataset.k !== wear) {
    $("wearPic").dataset.k = wear;
    $("wearPic").innerHTML = s.marker === "tag" ? tagSvg(my.slot) : "";
    $("wearPic").hidden = s.marker === "none";
    $("wearPic").style.background = s.marker === "color" ? { red: "#cd1e23", blue: "#1e46be", yellow: "#ebc81e", green: "#1e8c3c", pink: "#e1328c" }[COLORS[my.slot]] : "";
    $("wearText").textContent = s.marker === "tag" ? t("your_tag", { n: my.slot + 1 }) : s.marker === "color" ? t("your_color", { c: t(COLORS[my.slot]) }) : t("your_none");
    $("wearNote").textContent = t("m_" + s.marker + "_s");
  }
  $("roster").replaceChildren(...[...s.players].sort((a, b) => a.slot - b.slot).map((p) => {
    const li = el("li"), pip = el("span", "pip" + (s.mode === "team" ? " t" + p.team : ""), p.slot + 1);
    li.append(pip, el("span", "n", p.name), el("em", "", [t(p.role), p.id === "p0" && t("host"), !p.online && t("offline")].filter(Boolean).join(" · ")));
    if (p.id === my.id && s.mode === "team") { const b = el("button", "", t("switch_team")); b.type = "button"; b.onclick = () => g.room.send({ t: "team", team: 1 - p.team }); li.append(b); }
    else if (g.room.isHost && p.id !== my.id) { const b = el("button", "", t("kick")); b.type = "button"; b.onclick = () => g.room.kick(p.id); li.append(b); }
    return li;
  }));
  const on = s.phase === "countdown" || s.phase === "live"; // running without this phone, e.g. the camera was refused
  $("matchGo").hidden = !g.room.isHost && !on;
  $("matchGo").disabled = !on && !!s.startError;
  $("matchGo").textContent = t(on ? "enter" : "start_match");
  $("lobbyWhy").textContent = on ? "" : s.startError ? t(s.startError) : g.room.isHost ? "" : t("wait_host");
}
async function arena(testing) { // real-world play: the camera is required
  if (!(await safety())) return false;
  await permissions();
  if (!(await camera.open())) { toast(t("cam_fail")); return false; }
  world.arena.visible = false;
  g.kind = "multi";
  g.testing = testing;
  const my = me();
  g.gun = new Gun(my ? my.role : save.role);
  enterPlay();
  world.hold(my ? my.role : save.role);
  spotter.start(g.snap.marker);
  return true;
}
let roster = "";
function onState(s) {
  const was = g.phase;
  g.snap = s;
  g.phase = s.phase;
  const my = me();
  if (my && my.role !== save.role && s.phase === "live") save.role = my.role;
  if (s.phase === "countdown" && was !== "countdown") {
    if (g.kind === "multi") { g.testing = false; enterPlay(); if (my) { g.gun = new Gun(my.role); world.hold(my.role); } }
    else joinMatch();
  } else if (s.phase === "live" && !g.kind && was === null) joinMatch(); // came back after a reload
  if (s.phase === "over" && was !== "over" && was !== null) endMatch(s);
  if (s.phase === "lobby" && was === "over") { home(); show("lobby"); }
  if (!$("lobby").hidden) { const key = JSON.stringify([s.players.map((p) => [p.id, p.name, p.role, p.team, p.online]), s.startError, s.phase]); if (key !== roster) { roster = key; lobby(s); } }
  if (!$("scorePane").hidden) scoreTable($("scorePane").firstElementChild, s);
}
// A guest's phone needs a tap before it may open the camera and sound, so ask for one.
function joinMatch() {
  if (g.room.isHost || navigator.userActivation && navigator.userActivation.isActive) return void arena(false);
  const b = el("button", "cta", t("play"));
  b.type = "button";
  b.onclick = () => { $("dlg").close(); arena(false); };
  dialog(el("h2", "", t("spread")), b);
}
function onEvents(list) {
  const my = g.room && g.room.id;
  for (const e of list) {
    if (e.e === "hit" && e.by === my) { mark(e.zone === "center"); sfx.hit(e.zone === "center"); }
    if (e.e === "hit" && e.to === my) hurt();
    if (e.e === "down") {
      feed(t("f_down", { a: nameOf(e.by), b: nameOf(e.to) }));
      if (e.by === my) { sfx.kill(); buzz([30, 40, 60]); }
      if (e.to === my) { g.firing = false; scope(false); speak(t("say_out")); buzz(400); sfx.lose(); }
    }
    if (e.e === "block" && e.by === my) { notice(t("f_block")); sfx.block(); }
    if (e.e === "block" && e.to === my) sfx.block();
    if (e.e === "friend" && e.by === my) notice(t("f_friend"));
    if (e.e === "revive") feed(t("f_revive", { a: nameOf(e.by), b: nameOf(e.to) }));
    if (e.e === "heal" && (e.to === my || e.by === my)) { notice(t("f_heal")); sfx.heal(); }
    if ((e.e === "respawn" || e.e === "revive") && e.to === my && g.gun) { g.gun = new Gun(g.gun.role); speak(t("say_back")); sfx.heal(); }
    if (e.e === "live") { sfx.go(); speak(t("go")); if (g.gun) g.gun = new Gun(g.gun.role); }
  }
}
function scoreTable(tb, s) {
  const head = el("tr");
  head.append(...["name", "kills", "assists", "deaths", "accuracy"].map((k) => el("th", "", k === "name" ? "" : t(k))));
  tb.replaceChildren(head, ...s.players.map((p) => {
    const tr = el("tr", g.room && p.id === g.room.id ? "me" : ""), td = el("td");
    td.append(el("span", "pip" + (s.mode === "team" ? " t" + p.team : ""), p.slot + 1), p.name + (p.alive ? "" : " ✕"));
    tr.append(td, ...[p.kills, p.assists, p.deaths, pct(p.hits, p.shots)].map((v) => el("td", "", v)));
    return tr;
  }));
}
function endMatch(s) {
  if ($("dlg").open) $("dlg").close();
  stopPlay();
  const my = me(), w = s.winner || { draw: true };
  const won = w.draw ? false : w.team != null ? my && my.team === w.team : my && my.id === w.id;
  (won ? sfx.win : sfx.lose)();
  show("result");
  $("resTitle").textContent = w.draw ? t("draw") : w.team != null ? t("team_wins", { n: t("team" + w.team) }) : t("wins", { n: nameOf(w.id) });
  $("resStars").textContent = "";
  if (my) stats([[t("kills"), my.kills], [t("centers"), my.centers], [t("accuracy"), pct(my.hits, my.shots)], [t("steps"), steps.count], ...(s.mode === "team" ? [[`${t("team0")} : ${t("team1")}`, s.teamKills.join(" : ")]] : [])]);
  $("resTable").hidden = false;
  scoreTable($("resTable"), s);
  const b = el("button", "cta", t("to_lobby"));
  b.type = "button";
  b.onclick = () => g.room && g.room.match.toLobby();
  const q = el("button", "", t("leave"));
  q.type = "button";
  q.onclick = endRoom;
  $("resBtns").replaceChildren(q, g.room.isHost ? b : el("p", "", t("wait_host")));
  gallery();
}

// ---------- in play ----------
let noticeUntil = 0;
function notice(s, warn) { $("notice").className = warn ? "warn" : ""; $("notice").textContent = s; noticeUntil = performance.now() + (warn ? 2500 : 3500); }
function mark(isCenter) { const h = $("hitmark"); h.classList.toggle("center", isCenter); restart(h, "on"); buzz(25); }
function hurt() { const h = $("hurt"); h.classList.add("on"); setTimeout(() => h.classList.remove("on"), save.set.calm ? 60 : 130); sfx.hurt(); buzz([90, 40, 90]); }
function scope(on) {
  g.scoped = on;
  $("scope").hidden = !on;
  world.setZoom(on ? 3 : 1);
  camera.setZoom(on ? 3 : 1);
}
const canAct = () => {
  if (!busy() || g.paused) return false;
  if (g.kind === "solo") return !g.solo.over;
  const my = me();
  return g.testing || (g.snap && g.snap.phase === "live" && my && my.alive);
};
function trigger() {
  const gun = g.gun, r = gun.fire(g.clock);
  if (r === "empty") { g.firing = false; sfx.empty(); if (save.set.auto) reload(); return; }
  if (r !== "fire") return;
  const kind = gun.slot ? "pistol" : gun.role;
  sfx.shot(kind);
  buzz(12);
  let hitPoint = null;
  if (g.kind === "solo") {
    const res = g.solo.shoot(world.aim(), gun.role, gun.slot);
    if (res) {
      hitPoint = [...(res.orb || res.e).pos];
      mark(res.zone === "center");
      if (res.killed) { world.burst(hitPoint, res.e && res.e.kind === "heavy" ? 70 : 26); if (res.e && res.e.kind !== "crate") { sfx.kill(); if (g.solo.combo > 1 && g.solo.combo % 3 === 0) feed(t("combo", { n: g.solo.combo })); } else sfx.hit(false); }
      else { world.spark(hitPoint); sfx.hit(res.zone === "center"); if (res.zone === "center") feed(t("f_center")); }
    }
  } else {
    const aim = g.target;
    if (g.testing) { if (aim && aim.id) { mark(aim.zone === "center"); sfx.hit(aim.zone === "center"); notice(`${nameOf(aim.id)}: -${damage(gun.role, gun.slot, aim.zone)}`); } }
    else g.room.send({ t: "shot", slot: gun.slot, target: aim && aim.id, zone: aim && aim.zone });
  }
  world.fire(hitPoint);
  if (gun.role === "recon" && !gun.slot) g.firing = false;
}
function reload() {
  if (!canAct() || !g.gun.reload(g.clock)) return;
  scope(false);
  sfx.clipOut();
  g.clicked = false;
  if (g.kind === "multi" && !g.testing) g.room.send({ t: "reload", slot: g.gun.slot });
}
function swap() {
  if (!canAct()) return;
  g.gun.swap(g.clock);
  scope(false);
  world.hold(g.gun.slot ? "pistol" : g.gun.role);
  sfx.swap();
  if (g.kind === "multi" && !g.testing) g.room.send({ t: "swap" });
}
function ability(down) {
  const a = ROLES[g.gun ? g.gun.role : save.role].ability;
  if (!down) { g.helpFrom = 0; return; }
  if (!canAct()) return;
  if (a === "scope") { if (g.gun.slot) swap(); if (!g.gun.reloading(g.clock)) { scope(!g.scoped); sfx.swap(); } return; }
  if (a === "assist") { if (g.clock >= g.gun.readyAt) g.helpFrom = g.clock; return; }
  if (!g.gun.ability(g.clock)) return;
  sfx.ability();
  if (g.kind === "solo") { if (a === "shield") g.solo.shield = 3; } else if (!g.testing) g.room.send({ t: "ability" });
}
function helping() {
  if (!g.helpFrom) return;
  if (!canAct()) { g.helpFrom = 0; return; }
  const held = g.clock - g.helpFrom, done = held >= 4000;
  if (g.kind === "multi" && !g.testing && g.clock - g.helpSent > 250) {
    g.helpSent = g.clock;
    const aim = g.target && g.snap.players.find((p) => p.id === g.target.id), my = me();
    g.room.send({ t: "assist", target: aim && g.snap.mode === "team" && aim.team === my.team ? aim.id : null });
  }
  if (!done || (g.kind === "multi" && held < 4500)) return; // give the host's own 4 s count time to finish
  if (g.kind === "solo") { g.solo.heal(40); sfx.heal(); notice(t("f_heal")); }
  g.gun.ability(g.clock - 4000);
  g.helpFrom = 0;
}
async function photo() {
  if (!busy() || g.shooting) return;
  g.shooting = true;
  const gl = $("gl"), v = $("cam"), who = $("who").textContent, zoom = camera.zoom / camera.optical;
  const W = Math.min(1280, gl.clientWidth * 2), H = Math.round(W * gl.clientHeight / gl.clientWidth);
  sfx.photo();
  // Copies are made asynchronously: reading the 3D canvas directly can block a busy phone for seconds.
  draw(0);
  const [scene, real] = await Promise.all([createImageBitmap(gl), camera.on ? createImageBitmap(v) : null]).catch(() => []);
  g.shooting = false;
  if (!scene || !busy()) return;
  const c = el("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d", { willReadFrequently: true });
  if (real) {
    const k = Math.max(W / real.width, H / real.height) * zoom;
    x.drawImage(real, (W - real.width * k) / 2, (H - real.height * k) / 2, real.width * k, real.height * k);
    real.close();
  }
  x.drawImage(scene, 0, 0, W, H);
  scene.close();
  x.strokeStyle = "#fff"; x.lineWidth = 3; x.beginPath(); x.moveTo(W / 2 - 22, H / 2); x.lineTo(W / 2 + 22, H / 2); x.moveTo(W / 2, H / 2 - 22); x.lineTo(W / 2, H / 2 + 22); x.stroke();
  x.fillStyle = "rgba(29,27,38,.75)"; x.fillRect(0, H - 46, W, 46);
  x.fillStyle = "#fff"; x.font = "24px sans-serif";
  x.fillText(`Shooters · ${new Date().toLocaleString(getLang() === "id" ? "id-ID" : "en-GB")} · ${who}`, 14, H - 15, W - 28);
  const b = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
  if (!b || !busy()) return;
  if (g.photos.length >= 12) URL.revokeObjectURL(g.photos.shift());
  g.photos.push(URL.createObjectURL(b));
  notice(t("f_photo"));
}
function pause(on) {
  if (!busy()) return;
  g.paused = on && g.kind === "solo"; // a match with others cannot stop; the panel is then just the way out
  $("pausePane").querySelector("h2").textContent = t(g.kind === "solo" ? "pause" : "leave_q");
  g.firing = false;
  $("pausePane").hidden = !on;
  if (on && document.pointerLockElement) document.exitPointerLock();
}

const radar = $("radar").getContext("2d");
function drawRadar() {
  const dots = [], R = 82;
  let range = 12;
  if (g.kind === "solo") {
    const yaw = look.viewYaw();
    for (const e of g.solo.enemies) { const a = Math.atan2(-e.pos[0], -e.pos[2]) - yaw, d = Math.hypot(e.pos[0], e.pos[2]); dots.push([-Math.sin(a) * d, -Math.cos(a) * d, e.kind === "crate" ? "#67ffb0" : e.charge ? "#ff4a3a" : "#ff8a1f"]); }
  } else {
    const my = me();
    $("radar").hidden = !(save.set.gps && my && my.pos && look.heading != null);
    if ($("radar").hidden) return;
    range = 40;
    const h = look.heading * Math.PI / 180;
    for (const p of g.snap.players) if (p.pos && p !== my) { const o = offsetMeters(my.pos, p.pos); dots.push([o.east * Math.cos(h) - o.north * Math.sin(h), -(o.east * Math.sin(h) + o.north * Math.cos(h)), g.snap.mode === "team" && p.team === my.team ? "#7db4ff" : "#ff8a1f"]); }
  }
  const c = radar;
  c.clearRect(0, 0, 176, 176);
  c.save();
  c.translate(88, 88);
  c.fillStyle = "rgba(29,27,38,.7)"; c.beginPath(); c.arc(0, 0, R + 4, 0, 7); c.fill();
  c.fillStyle = "rgba(243,237,221,.16)"; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); c.fill();
  c.strokeStyle = "rgba(243,237,221,.5)"; c.lineWidth = 2;
  for (const r of [R / 2, R]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); }
  for (const [x, y, color] of dots) {
    const d = Math.hypot(x, y) || 1, k = Math.min(1, d / range) * R / d;
    c.fillStyle = color; c.beginPath(); c.arc(x * k, y * k, 8, 0, 7); c.fill();
  }
  c.fillStyle = "#f3eddd"; c.beginPath(); c.moveTo(0, -9); c.lineTo(7, 7); c.lineTo(-7, 7); c.fill();
  c.restore();
}
function drawArrows() { // threats outside the view
  const box = $("arrows"), list = g.kind === "solo" ? [...g.solo.orbs, ...g.solo.enemies.filter((e) => e.charge)] : [], out = [];
  for (const o of list) {
    const p = world.cam.position.clone().set(...o.pos).applyQuaternion(world.cam.quaternion.clone().invert());
    if (p.z < 0 && Math.abs(p.x / p.z) < 0.5 && Math.abs(p.y / p.z) < 0.5) continue;
    const a = Math.atan2(p.x, p.y), n = el("i", o.kind ? "" : "orb");
    n.style.transform = `rotate(${a}rad) translateY(-96px)`;
    out.push(n);
  }
  if (out.length || box.childElementCount) box.replaceChildren(...out);
}

let lastHud = {};
const set = (id, v) => { if (lastHud[id] !== v) { lastHud[id] = v; $(id).textContent = v; } };
function hud() {
  const gun = g.gun, solo = g.solo, now = g.clock, my = g.kind === "multi" ? me() : null, r = ROLES[gun.role];
  const maxHp = g.kind === "solo" ? solo.maxHp : r.hp, hp = g.kind === "solo" ? solo.hp : my && my.hp != null ? my.hp : maxHp;
  set("hpText", String(hp));
  $("hpFill").style.transform = `scaleX(${hp / maxHp})`;
  const low = hp > 0 && hp <= maxHp * 0.3;
  $("hpFill").parentElement.classList.toggle("low", low);
  $("hurt").classList.toggle("low", low);
  if (low && !g.wasLow) speak(t("say_low"));
  g.wasLow = low;
  set("ammo", gun.reloading(now) ? "···" : `${gun.ammo}/${gun.size[gun.slot]}`);
  $("reloadBtn").classList.toggle("empty", !gun.ammo && !gun.reloading(now));
  const ab = $("abilityBtn"), name = t("a_" + r.ability);
  if (ab.firstElementChild.textContent !== name) ab.firstElementChild.textContent = name;
  const active = now < gun.activeUntil && r.dur > 0, share = g.helpFrom ? (now - g.helpFrom) / 4000 : active ? (gun.activeUntil - now) / r.dur : now < gun.readyAt ? 1 - (gun.readyAt - now) / r.cd : 1;
  ab.style.setProperty("--p", Math.max(0, Math.min(1, share)) * 100 + "%");
  ab.classList.toggle("active", active || g.scoped || !!g.helpFrom);
  $("shieldFx").hidden = !(g.kind === "solo" ? solo.shield > 0 : my && my.alive && my.shield > 0 && g.snap.phase === "live");
  $("cross").style.setProperty("--open", world.recoil * 9 + "px");
  $("fireBtn").hidden = !(g.touch && g.kind === "solo" && !look.gyro);

  if (g.kind === "solo") {
    set("clock", g.run === "level" ? time(solo.time * 1000) : time(solo.time * 1000 - 999));
    set("goal", g.run === "level" ? `${solo.kills}/${solo.total}` : `${t("wave")} ${solo.wave}`);
    set("soloScore", String(solo.score));
    set("who", "");
    center("");
  } else {
    const s = g.snap, a = g.target;
    set("soloScore", my ? `${my.kills} ${t("kills").toLowerCase()}` : "");
    set("clock", g.testing ? "" : time(s.time));
    set("goal", g.testing ? t("test_aim") : s.mode === "team" ? `${t("team0")} ${s.teamKills[0]} : ${s.teamKills[1]} ${t("team1")}` : s.mode === "elim" ? `${s.players.filter((p) => p.alive).length}/${s.players.length}` : "");
    const p = a && a.id && s.players.find((q) => q.id === a.id), mate = p && s.mode === "team" && my && p.team === my.team;
    set("who", !a ? "" : p ? `${p.name} · ${t(mate ? "see_mate" : "see_enemy")}${p.alive ? "" : " ✕"}` : t(a.why === "unknown" || a.why === "color" ? "see_unknown" : "see_nobody"));
    $("cross").className = p ? (mate ? "mate" : "enemy") : "";
    if (!g.testing && s.phase === "countdown") { const n = Math.ceil(s.countdown / 1000); center(t("spread"), n); if (n !== g.lastTick && n <= 5) sfx.tick(); g.lastTick = n; }
    else if (!g.testing && my && !my.alive) center(t("down"), null), set("who", my.respawn ? t("back_in", { n: Math.ceil(my.respawn / 1000) }) : t("out"));
    else center("");
  }
  const left = g.kind === "solo" ? (g.run === "level" ? solo.time : 99) : g.snap.phase === "live" ? g.snap.time / 1000 : 99;
  if (left <= 10 && !g.said10) { g.said10 = true; speak(t("say_10")); }
  if (left > 11) g.said10 = false;
}
function hints() {
  const wall = performance.now();
  if (steps.cadence(wall) > 2.6 && wall - (g.slowAt || 0) > 6000) { g.slowAt = wall; notice(t("slow"), true); speak(t("slow")); return; }
  if (wall < noticeUntil) return;
  let s = "";
  if (g.kind === "multi") s = { loading: t("spot_loading"), tags: t("spot_tags"), failed: t("spot_failed") }[spotter.state] || "";
  else if (g.run === "level" && g.level < 3) {
    if (g.clock < 6000) s = t(look.gyro ? "tip_gyro" : g.touch ? "tip_touch" : "tip_mouse");
    else if (g.solo.orbs.length && !g.tip) { g.tip = 1; notice(t("tip_orb")); return; }
  }
  if ($("notice").textContent !== s) { $("notice").className = ""; $("notice").textContent = s; }
}
function soloEvents() {
  for (const e of g.solo.events.splice(0)) {
    if (e.e === "hurt") { hurt(); }
    else if (e.e === "block") sfx.block();
    else if (e.e === "charge") sfx.charge();
    else if (e.e === "shoot") sfx.orb();
    else if (e.e === "wave") { feed(`${t("wave")} ${e.n}`); speak(`${t("wave")} ${e.n}`); }
    else if (e.e === "crate") { g.gun.refill(); notice(t("f_crate")); sfx.heal(); }
    else if (e.e === "over") return endSolo();
  }
}

// ---------- main loop ----------
const attract = [{ id: -1, kind: "robot", pos: [1.1, -0.65, -4.4], t: 0, hp: 60 }, { id: -2, kind: "drone", pos: [2.1, 0.95, -5.2], t: 1, hp: 40 }, { id: -3, kind: "scout", pos: [-0.1, 1.25, -6], t: 2, hp: 20 }, { id: -4, kind: "robot", pos: [3.9, -0.65, -8], t: 3, hp: 60 }];
const extras = () => (g.solo ? [...g.solo.enemies, ...g.solo.orbs] : []);
function draw(dt) {
  if (!busy()) {
    if ($("home").hidden) return;
    attract.forEach((e) => { e.t += dt; });
    look.allow = false;
    const wide = innerWidth > innerHeight, a = performance.now() / 9000;
    world.cam.rotation.set(wide ? 0.02 : -0.36, (wide ? 0.12 : -0.3) + Math.sin(a) * 0.05, 0, "YXZ");
    world.render(dt, attract);
    return;
  }
  look.allow = true;
  const gun = g.gun, r = gun.reloadUntil > g.clock ? 1 - (gun.reloadUntil - g.clock) / gun.reloadTime() : 0;
  const my = g.kind === "multi" ? me() : null;
  world.render(dt, g.kind === "solo" ? extras() : [], { reload: r, left: save.set.left, hide: !g.testing && my && !my.alive });
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (busy() && !g.paused) {
    g.clock += dt * 1000;
    if (g.gun.tick(g.clock)) { sfx.clipIn(); }
    if (g.kind === "solo") {
      g.solo.scoped = g.scoped;
      // Small fixed steps keep the daily challenge the same on slow and fast phones.
      for (g.owed = Math.min(0.2, (g.owed || 0) + dt); g.owed >= 1 / 60 && !g.solo.over; g.owed -= 1 / 60) g.solo.step(1 / 60);
      soloEvents();
    } else g.target = spotter.target(g.snap.players.filter((p) => p.id !== g.room.id));
  }
  if (busy() && !g.paused) {
    if (g.firing && canAct()) trigger();
    helping();
    hud();
    hints();
    drawRadar();
    drawArrows();
    if (g.feed.length && g.clock - g.feed[0].at > 4500) { g.feed.shift(); drawFeed(); }
  }
  draw(g.paused ? 0 : dt);
}

// ---------- input ----------
const pad = $("touch");
let dragId = null, px = 0, py = 0;
pad.addEventListener("pointerdown", (e) => {
  unlock();
  g.touch = e.pointerType !== "mouse";
  if (!busy() || g.paused) return;
  if (g.kind === "multi" || look.gyro) { g.firing = true; pad.setPointerCapture(e.pointerId); return; }
  if (g.touch) { if (dragId === null) { dragId = e.pointerId; px = e.clientX; py = e.clientY; pad.setPointerCapture(e.pointerId); } return; }
  if (!document.pointerLockElement && pad.requestPointerLock) { const p = pad.requestPointerLock(); if (p && p.catch) p.catch(() => {}); }
  g.firing = true;
});
pad.addEventListener("pointermove", (e) => {
  if (!busy() || g.paused || look.gyro || g.kind !== "solo") return;
  const rad = 1.1 / Math.min(innerWidth, innerHeight) / (g.scoped ? 3 : 1);
  if (e.pointerId === dragId) { look.drag(e.clientX - px, e.clientY - py, rad * 1.6); px = e.clientX; py = e.clientY; }
  else if (e.pointerType === "mouse") look.drag(e.movementX, e.movementY, document.pointerLockElement ? 0.0022 / (g.scoped ? 3 : 1) : rad * 1.6);
});
for (const n of ["pointerup", "pointercancel"]) pad.addEventListener(n, (e) => { if (e.pointerId === dragId) dragId = null; else g.firing = false; });
const hold = (id, fn) => {
  const b = $(id);
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); fn(true); });
  for (const n of ["pointerup", "pointercancel"]) b.addEventListener(n, () => fn(false));
};
hold("fireBtn", (d) => { g.firing = d && canAct(); });
hold("abilityBtn", ability);
hold("scoresBtn", (d) => { $("scorePane").hidden = !d; if (d && g.snap) { const tb = el("table"); $("scorePane").replaceChildren(tb); scoreTable(tb, g.snap); } });
hold("talkBtn", async (d) => {
  if (!g.room) return;
  const r = await g.room.talk(d);
  if (r === false) notice(t("mic_fail"));
  else if (r === "ready") notice(t("mic_ready"));
  $("talkBtn").classList.toggle("on", d && r === true);
});
document.addEventListener("keydown", (e) => {
  if (!busy() || e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === "r") reload(); else if (k === "q") swap(); else if (k === "e") ability(true); else if (k === "p" || e.key === "Escape") pause(!g.paused);
  else if (e.key === " ") { e.preventDefault(); g.firing = canAct(); } else return;
});
document.addEventListener("keyup", (e) => { if (e.key === " ") g.firing = false; if (e.key.toLowerCase() === "e") ability(false); });
document.addEventListener("contextmenu", (e) => { if (busy()) e.preventDefault(); });
window.addEventListener("devicemotion", (e) => { const a = e.accelerationIncludingGravity; if (a && a.x != null && busy()) steps.add(Math.hypot(a.x, a.y, a.z), performance.now()); });
document.addEventListener("visibilitychange", () => { if (document.hidden) { g.firing = false; if (g.kind === "solo") pause(true); } else if (busy()) awake(); });
navigator.geolocation && setInterval(() => {
  if (!save.set.gps || !g.room || g.kind !== "multi" || g.testing || g.geo) return;
  g.geo = navigator.geolocation.watchPosition((p) => {
    if (!save.set.gps || !g.room || g.kind !== "multi") { navigator.geolocation.clearWatch(g.geo); g.geo = 0; return; }
    g.room.send({ t: "pos", lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy });
  }, () => {}, { enableHighAccuracy: true, maximumAge: 1000 });
}, 2000);

const acts = {
  daily() { g.run = "daily"; startSolo(); },
  leave: endRoom,
  share() { const d = { title: "Shooters", url: link() }; if (navigator.share) navigator.share(d).catch(() => {}); else navigator.clipboard.writeText(d.url).then(() => toast(t("copied")), () => toast(d.url)); },
  test() { arena(true); },
  pause() { if (g.testing) { stopPlay(); show("lobby"); } else pause(true); },
  resume() { pause(false); },
  quit() { if (g.kind === "multi") endRoom(); else { home(); show("solo"); } },
  photo, swap, reload
};
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-go],[data-act]");
  if (!b) return;
  unlock();
  if (b.dataset.act) return acts[b.dataset.act]();
  if (pages[b.dataset.go]) return pages[b.dataset.go]();
  show(b.dataset.go);
});
$("bigTag").onclick = () => { $("bigTag").hidden = true; };
$("langBtn").onclick = () => language(getLang() === "id" ? "en" : "id", true);
$("soloGo").onclick = startSolo;
$("marker").onchange = menus;
$("createGo").onclick = () => openRoom((r, who) => r.host({ mode: $("mode").value, marker: $("marker").value, minutes: $("minutes").value }, who));
$("joinForm").onsubmit = (e) => { e.preventDefault(); const code = cleanCode($("joinCode").value); if (code.length === 6) openRoom((r, who) => r.join(code, who)); else toast(t("e_no_room")); };
$("matchGo").onclick = async () => { if (["countdown", "live"].includes(g.phase)) return void arena(false); if (!(await safety())) return; if (g.room.match.start(Date.now())) arenaFromHost(); };
// The host's own tap starts the camera right away instead of waiting for the next state message.
function arenaFromHost() { g.phase = "countdown"; g.snap = g.room.match.snapshot(Date.now(), g.room.id); arena(false); }

function fromLink() {
  const m = /^#r=([A-Za-z0-9]{6})$/.exec(location.hash);
  if (!m || g.room) return;
  $("joinCode").value = m[1].toUpperCase();
  show("multi");
}
window.addEventListener("hashchange", fromLink);

let first = null;
try { first = localStorage.getItem("bayhaqy-games-lang") || (localStorage.getItem("bayhaqy-games-country") === "ID" ? "id" : null); } catch (e) { /* private mode */ }
$("nick").value = save.name;
if (LEVELS[save.stars.length] && save.stars.length) g.level = save.stars.length;
applySettings();
world.arena.visible = true;
show("home");
language(first ? (first === "id" ? "id" : "en") : /^id/i.test(navigator.language) ? "id" : "en");
fromLink();
requestAnimationFrame(frame);

export { g, world, look, camera, spotter, save }; // for the browser test
