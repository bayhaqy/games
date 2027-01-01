// Logic tests for shooters/. Run: node scripts/test_shooters.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { ROLES, PISTOL, COUNTDOWN, COLORS, Gun, Match, Steps, damage, offsetMeters, seeded } from "../shooters/js/rules.js";
import { Solo, LEVELS, rayZone, buyPerk } from "../shooters/js/solo.js";
import { TAG_CODES, classifyColor, resolveTarget, zoneOf } from "../shooters/js/aim.js";

const game = (opts, ...players) => {
  const m = new Match(opts);
  players.forEach(([id, role, team]) => { m.add(id, { name: id, role }); if (team != null) m.handle(id, { t: "team", team }, 0); });
  assert.equal(m.start(1000), true);
  m.tick(1000 + COUNTDOWN);
  assert.equal(m.phase, "live");
  m.drain();
  return m;
};
const T0 = 1000 + COUNTDOWN;
const shoot = (m, by, target, now, zone = "body", slot = 0) => { m.handle(by, { t: "shot", slot, target, zone }, now); return m.drain().map((e) => e.e); };

test("role numbers", () => {
  assert.deepEqual(Object.values(ROLES).map((r) => [r.hp, r.dmg, r.mag]), [[100, 20, 30], [80, 60, 5], [90, 15, 24], [140, 18, 20]]);
  assert.equal(PISTOL.mag, 12);
  assert.ok(damage("assault", 0, "center") > damage("assault", 0, "body") && damage("assault", 0, "body") > damage("assault", 0, "edge"));
});

test("gun: magazine, reload, rapid fire, pistol", () => {
  const g = new Gun("recon");
  let now = 0;
  for (let i = 0; i < 5; i++) { assert.equal(g.fire(now), "fire"); assert.equal(g.fire(now + 1), "wait"); now += 1100; }
  assert.equal(g.fire(now), "empty");
  g.swap(now); assert.equal(g.fire(now + 300), "fire"); g.swap(now + 400);
  assert.equal(g.reload(now + 400), true);
  assert.equal(g.fire(now + 500), "wait");
  g.tick(now + 400 + 2600); assert.equal(g.ammo, 5);
  const a = new Gun("assault");
  assert.equal(a.ability(0), true); assert.equal(a.ability(10), false);
  a.fire(0); assert.equal(a.fire(66), "fire");
});

test("match: hit, down, kill, respawn, protection", () => {
  const m = game({ mode: "ffa" }, ["a", "recon"], ["b", "assault"]);
  assert.deepEqual(shoot(m, "a", "b", T0 + 100), ["hit"]);
  assert.deepEqual(shoot(m, "a", "b", T0 + 1300), ["hit", "down"]);
  const [a, b] = ["a", "b"].map((i) => m.players.get(i));
  assert.equal(a.kills, 1); assert.equal(b.alive, false);
  assert.deepEqual(shoot(m, "b", "a", T0 + 1400), [], "a downed player cannot shoot");
  m.tick(T0 + 7400); assert.equal(b.alive, true); m.drain();
  assert.deepEqual(shoot(m, "a", "b", T0 + 7500), ["block"]);
  assert.deepEqual(shoot(m, "b", "a", T0 + 7600), ["hit"]);
  assert.deepEqual(shoot(m, "a", "b", T0 + 8800), ["hit"], "shooting ends protection");
});

test("match: no friendly fire, no self hit, junk ignored", () => {
  const m = game({ mode: "team" }, ["a", "assault", 0], ["b", "assault", 0], ["c", "assault", 1]);
  assert.deepEqual(shoot(m, "a", "b", T0), ["friend"]);
  assert.deepEqual(shoot(m, "a", "a", T0 + 200), []);
  assert.deepEqual(shoot(m, "a", "c", T0 + 400, "constructor"), []);
  assert.deepEqual(shoot(m, "zz", "c", T0 + 400), []);
  for (const junk of [null, 5, {}, { t: "pos", lat: "x" }, { t: "team", team: 7 }]) m.handle("a", junk, T0);
  assert.equal(m.players.get("c").hp, 100);
});

test("match: host limits fire rate and magazine", () => {
  const m = game({ mode: "ffa", minutes: 5 }, ["a", "recon"], ["b", "defender"]);
  let hits = 0;
  for (let i = 0; i < 50; i++) hits += shoot(m, "a", "b", T0 + i, "edge").filter((e) => e === "hit").length;
  assert.ok(hits <= 3);
  const n = game({ mode: "ffa" }, ["a", "assault"], ["b", "assault"]);
  for (let i = 0; i < 60; i++) n.handle("a", { t: "shot", slot: 0, target: null }, T0 + i * 200);
  assert.equal(n.players.get("a").shots, 30);
  n.handle("a", { t: "reload", slot: 0 }, T0 + 13000);
  n.handle("a", { t: "shot", slot: 0 }, T0 + 14900);
  assert.equal(n.players.get("a").shots, 31);
});

test("match: defender shield blocks for 3 s, medic revives in 4 s", () => {
  const m = game({ mode: "team" }, ["d", "defender", 0], ["m", "medic", 0], ["r", "recon", 1]);
  m.handle("d", { t: "ability" }, T0); m.drain();
  assert.deepEqual(shoot(m, "r", "d", T0 + 2900), ["block"]);
  for (const t of [4100, 5300, 6500]) shoot(m, "r", "d", T0 + t);
  assert.equal(m.players.get("d").alive, false);
  const t = T0 + 7000;
  for (let i = 0; i <= 3900; i += 300) m.handle("m", { t: "assist", target: "d" }, t + i);
  assert.equal(m.players.get("d").alive, false);
  m.handle("m", { t: "assist", target: "d" }, t + 4050);
  assert.equal(m.players.get("d").alive, true);
  assert.equal(m.players.get("d").hp, 70);
});

test("match: elimination ends with the last one standing; team score decides team mode", () => {
  const m = game({ mode: "elim" }, ["a", "recon"], ["b", "recon"], ["c", "recon"]);
  shoot(m, "a", "b", T0, "center"); shoot(m, "a", "c", T0 + 1200, "center");
  m.tick(T0 + 1300);
  assert.equal(m.phase, "over"); assert.deepEqual(m.winner, { id: "a" });
  const n = game({ mode: "team", minutes: 2 }, ["a", "recon", 0], ["b", "recon", 1]);
  shoot(n, "b", "a", T0, "center"); n.tick(T0 + 120000);
  assert.deepEqual(n.winner, { team: 1 });
});

test("match: room limits per marker type, rejoin keeps the score", () => {
  const none = new Match({ marker: "none" });
  assert.equal(none.startError(), "need_two");
  ["a", "b"].forEach((i) => assert.ok(none.add(i)));
  assert.equal(none.add("c"), null);
  const tag = new Match({ marker: "tag" });
  for (let i = 0; i < 10; i++) assert.equal(tag.add("p" + i).slot, i);
  assert.equal(tag.add("p10"), null);
  const m = game({}, ["a", "recon"], ["b", "recon"], ["c", "recon"]);
  shoot(m, "a", "b", T0);
  m.offline("a"); m.add("a", { name: "other" });
  assert.equal(m.players.get("a").hits, 1);
  assert.equal(m.add("late"), null);
});

test("snapshot hides opponents' health and position", () => {
  const m = game({ mode: "ffa" }, ["a", "recon"], ["b", "recon"]);
  m.handle("b", { t: "pos", lat: -6.2, lon: 106.8, acc: 5 }, T0);
  const see = (now) => m.snapshot(now, "a").players.find((p) => p.id === "b");
  assert.equal(see(T0).hp, null); assert.equal(see(T0).pos, null);
  m.handle("b", { t: "shot", slot: 0 }, T0 + 100);
  assert.ok(see(T0 + 200).pos); assert.equal(see(T0 + 4000).pos, null);
});

test("geo and steps", () => {
  const o = offsetMeters({ lat: -6.2, lon: 106.8 }, { lat: -6.1991, lon: 106.8009 });
  assert.ok(Math.abs(o.north - 100) < 1 && Math.abs(o.east - 99.5) < 1);
  const s = new Steps();
  for (let t = 0; t < 10000; t += 20) s.add(9.8 + 3.5 * Math.sin(t / 1000 * 2 * Math.PI * 2), t);
  assert.ok(Math.abs(s.count - 20) <= 1, String(s.count));
  assert.ok(Math.abs(s.cadence(9990) - 2) < 0.2);
  const still = new Steps();
  for (let t = 0; t < 10000; t += 20) still.add(9.8 + 0.2 * Math.sin(t), t);
  assert.equal(still.count, 0);
});

test("ray zones", () => {
  assert.equal(rayZone([0, 0, -1], [0, 0, -8], 0.5, 0.8), "center");
  assert.equal(rayZone([0, 0, -1], [0.45, 0, -8], 0.5, 0.8), "edge");
  assert.equal(rayZone([0, 0, -1], [0.6, 0, -8], 0.5, 0.8), null);
  assert.equal(rayZone([0, 0, -1], [0, 0, 8], 0.5, 0.8), null);
});

const play = (s, role, skill) => { // a simple player: orbs first, pistol for small targets when the rifle is slow
  let t = 0, next = 0, healAt = 0;
  const g = new Gun(role);
  while (!s.over && t < 400) {
    s.step(0.05); t += 0.05;
    g.tick(t * 1000);
    s.scoped = role === "recon" && g.slot === 0;
    if (role === "medic" && s.hp < 50 && t > healAt) { s.heal(40); healAt = t + 16; }
    const aimAt = s.orbs[0] || s.enemies.find((e) => e.kind !== "crate");
    if (!aimAt || t < next) continue;
    next = t + skill.pause;
    const slot = role === "recon" && (!aimAt.kind || aimAt.hp <= 20 || !g.mags[0]) && g.mags[1] ? 1 : 0;
    if (g.slot !== slot) { g.swap(t * 1000); continue; }
    const r = g.fire(t * 1000);
    if (r === "empty") g.reload(t * 1000);
    if (r !== "fire") continue;
    const p = aimAt.pos.map((v) => v + (s.rnd() - 0.5) * skill.wobble), l = Math.hypot(...p);
    s.shoot(p.map((v) => v / l), role, slot);
  }
  return s;
};
test("solo: every level can be cleared by a decent player with every role, and is lost when idle", () => {
  LEVELS.forEach((_, level) => {
    for (const role in ROLES) {
      let wins = 0;
      for (let k = 0; k < 10; k++) wins += play(new Solo({ level, role, hp: ROLES[role].hp, rnd: seeded(k * 99 + level) }), role, { pause: 0.35, wobble: 0.7 }).over === "clear";
      assert.ok(wins >= 4, `level ${level + 1} ${role}: ${wins}/10`);
    }
    const idle = new Solo({ level, rnd: seeded(5) });
    for (let i = 0; i < 4000 && !idle.over; i++) idle.step(0.05);
    assert.ok(["time", "down"].includes(idle.over)); assert.equal(idle.stars, 0);
  });
});
test("solo: spawn arc, endless, daily seed, perks", () => {
  const s = new Solo({ level: 7, arcLimit: 90, rnd: seeded(1) });
  for (let i = 0; i < 300; i++) { s.spawn("drone"); const e = s.enemies.at(-1); assert.ok(Math.abs(Math.atan2(-e.pos[0], -e.pos[2])) <= Math.PI / 4 + 1e-9); }
  const run = (seed) => play(new Solo({ endless: true, hp: 100, rnd: seeded(seed) }), "assault", { pause: 0.3, wobble: 0.5 });
  assert.ok(run(3).wave > 2); assert.equal(run(3).score, run(3).score);
  const save = { coins: 100, perks: {} };
  assert.equal(buyPerk(save, "mag"), true); assert.equal(save.coins, 20); assert.equal(buyPerk(save, "mag"), false);
  assert.equal(buyPerk(save, "toString"), false);
});

// ---- markers ----
const pop = (n) => { let c = 0; while (n) { n &= n - 1; c++; } return c; };
const rot = (c) => { let r = 0; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((c >> (15 - (y * 4 + x))) & 1) r |= 1 << (15 - (x * 4 + 3 - y)); return r; };
test("tags stay distinct in every rotation", () => {
  assert.equal(TAG_CODES.length, 10);
  TAG_CODES.forEach((a, i) => {
    let r = a;
    for (let k = 0; k < 4; k++) {
      TAG_CODES.forEach((b, j) => { if (i !== j || k) assert.ok(pop(r ^ b) >= 6); });
      r = rot(r);
    }
  });
});

const { CV } = createRequire(import.meta.url)("./../shooters/vendor/cv.js");
const AR = (() => { const o = { CV }; new Function("require", readFileSync(new URL("../shooters/vendor/aruco.js", import.meta.url), "utf8")).call(o); return o.AR; })();
AR.DICTIONARIES.SHOOTERS = { nBits: 16, tau: 2, codeList: TAG_CODES };
function picture(id, side, angle, noise, rnd) { // a tag with its white margin on mid-grey cloth, rotated, blurred by area sampling
  const W = 320, H = 240, data = new Uint8ClampedArray(W * H * 4), c = Math.cos(angle), s = Math.sin(angle), cell = side / 6;
  const at = (x, y) => {
    const u = ((x - 160) * c + (y - 120) * s) / cell + 4, v = (-(x - 160) * s + (y - 120) * c) / cell + 4; // 8 cells incl. margin
    if (u < 0 || v < 0 || u >= 8 || v >= 8) return 110;
    const i = Math.floor(u) - 2, j = Math.floor(v) - 2;
    if (i < -1 || j < -1 || i > 4 || j > 4) return 235;
    return i < 0 || j < 0 || i > 3 || j > 3 ? 25 : (TAG_CODES[id] >> (15 - (j * 4 + i))) & 1 ? 235 : 25;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = 0;
    for (const a of [0.25, 0.75]) for (const b of [0.25, 0.75]) v += at(x + a, y + b) / 4;
    v += (rnd() - 0.5) * noise;
    data.set([v, v, v, 255], (y * W + x) * 4);
  }
  return [W, H, data];
}
test("tag reader: all ten tags, turned and noisy, down to 42 px", () => {
  const det = new AR.Detector({ dictionaryName: "SHOOTERS" }), rnd = seeded(7);
  for (const side of [42, 64, 110]) for (let id = 0; id < 10; id++) {
    let ok = 0;
    for (const a of [0, 0.3, 1.8, 3.3]) { const f = det.detectImage(...picture(id, side, a, 24, rnd)); ok += f.length === 1 && f[0].id === id; }
    assert.ok(ok >= 3, `tag ${id} at ${side}px: ${ok}/4`);
  }
  let wrong = 0;
  for (let k = 0; k < 20; k++) { const p = picture(0, 60, 0, 250, rnd); for (let i = 0; i < p[2].length; i++) p[2][i] = rnd() * 255; wrong += det.detectImage(...p).length; }
  assert.equal(wrong, 0);
});

test("shirt colours", () => {
  const patch = (r, g, b, k = 400) => { const o = []; for (let i = 0; i < k; i++) o.push(r, g, b, 255); return o; };
  const got = (...p) => classifyColor(p.flat())?.color ?? null;
  assert.deepEqual([got(patch(205, 30, 35)), got(patch(30, 70, 190)), got(patch(235, 200, 30)), got(patch(30, 140, 60)), got(patch(225, 50, 140))], COLORS);
  assert.equal(got(patch(240, 240, 240)), null);
  assert.equal(got(patch(25, 25, 28)), null);
  assert.equal(got(patch(200, 150, 120)), null, "skin is not a marker");
  assert.equal(got(patch(205, 30, 35), patch(30, 70, 190)), null, "two people at once is ambiguous");
});

test("target resolution", () => {
  const box = { x: 100, y: 100, w: 100, h: 300 }, others = [{ id: "b", slot: 1 }, { id: "c", slot: 2 }];
  const q = (o) => resolveTarget({ marker: "tag", persons: [box], tags: [], others, x: 150, y: 200, memory: null, colors: COLORS, ...o });
  assert.equal(q({ tags: [{ id: 2, x: 150, y: 190, size: 30 }] }).id, "c");
  assert.equal(q({}).id, null); assert.equal(q({}).why, "unknown");
  assert.equal(q({ memory: { slot: 1, box: { ...box, x: 110 } } }).id, "b");
  assert.equal(q({ persons: [], tags: [{ id: 1, x: 150, y: 190, size: 40 }] }).id, "b", "works without the person model");
  assert.equal(q({ x: 400 }), null);
  assert.equal(q({ tags: [{ id: 7, x: 150, y: 190, size: 30 }] }).id, null, "a tag that belongs to nobody");
  assert.equal(q({ marker: "color", persons: [{ ...box, color: "yellow" }] }).id, "c");
  assert.equal(q({ marker: "color" }).id, null);
  assert.equal(q({ marker: "none" }).id, null, "no marker only works with one opponent");
  assert.equal(q({ marker: "none", others: [others[0]] }).id, "b");
  assert.equal(zoneOf(box, 150, 200), "center"); assert.equal(zoneOf(box, 105, 200), "edge"); assert.equal(zoneOf(box, 150, 300), "body");
});
