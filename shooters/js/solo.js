// Single-player simulation. Pure: world positions in metres, player's eye at the origin, -z is "ahead at start".
import { damage, clamp } from "./rules.js";

export const KINDS = {
  scout: { hp: 20, hw: 0.32, hh: 0.26, fly: true, speed: 1.5, charge: 0, dmg: 0, points: 60 },
  drone: { hp: 40, hw: 0.5, hh: 0.4, fly: true, speed: 0.9, charge: 1.5, dmg: 8, points: 100 },
  robot: { hp: 60, hw: 0.5, hh: 0.85, fly: false, speed: 0.6, charge: 1.9, dmg: 12, points: 140 },
  heavy: { hp: 200, hw: 0.85, hh: 1.4, fly: false, speed: 0.35, charge: 1.5, dmg: 20, points: 500 },
  crate: { hp: 10, hw: 0.35, hh: 0.35, fly: true, speed: 0, charge: 0, dmg: 0, points: 0 }
};
// arc: degrees around the starting direction in which enemies may appear.
export const LEVELS = [
  { time: 45, max: 2, arc: 50, mix: { scout: 6 } },
  { time: 55, max: 3, arc: 90, mix: { scout: 4, drone: 4 } },
  { time: 60, max: 3, arc: 120, mix: { drone: 6, robot: 3 } },
  { time: 65, max: 4, arc: 180, mix: { scout: 4, drone: 5, robot: 4 } },
  { time: 75, max: 3, arc: 180, mix: { drone: 5, heavy: 1 } },
  { time: 75, max: 4, arc: 240, mix: { scout: 5, drone: 6, robot: 5 } },
  { time: 80, max: 5, arc: 300, mix: { scout: 6, drone: 7, robot: 6 } },
  { time: 85, max: 5, arc: 360, mix: { drone: 8, robot: 8 } },
  { time: 90, max: 5, arc: 360, mix: { scout: 6, drone: 8, robot: 6, heavy: 1 } },
  { time: 110, max: 4, arc: 360, mix: { drone: 8, robot: 8, heavy: 2 } }
];
export const PERKS = { mag: [80, 200, 420], reload: [80, 200, 420], vital: [80, 200, 420] };
export const EYE = 1.5; // eye height above the floor

const len = (v) => Math.hypot(v[0], v[1], v[2]);

/** Where a ray from the eye passes a target of half-size hw x hh. Returns the zone or null. */
export function rayZone(aim, pos, hw, hh, assist = 1) {
  const along = pos[0] * aim[0] + pos[1] * aim[1] + pos[2] * aim[2];
  if (along <= 0) return null;
  const miss = [pos[0] - aim[0] * along, pos[1] - aim[1] * along, pos[2] - aim[2] * along];
  const side = Math.hypot(aim[0], aim[2]) || 1e-6;
  const right = [-aim[2] / side, 0, aim[0] / side];
  const x = miss[0] * right[0] + miss[2] * right[2];
  const r = Math.hypot(x / (hw * assist), Math.sqrt(Math.max(0, len(miss) ** 2 - x * x)) / (hh * assist));
  return r > 1 ? null : r < 0.4 ? "center" : r < 0.8 ? "body" : "edge";
}

export class Solo {
  constructor({ level = 0, endless = false, role = "assault", hp = 100, rnd = Math.random, yaw = 0, arcLimit = 360, assist = 1 }) {
    Object.assign(this, { level, endless, role, rnd, yaw, arcLimit, assist, maxHp: hp, hp });
    this.def = endless ? null : LEVELS[level];
    this.queue = endless ? [] : this.shuffle(Object.entries(this.def.mix).flatMap(([k, n]) => Array(n).fill(k)));
    this.total = this.queue.length;
    this.time = endless ? 0 : this.def.time;
    this.enemies = [];
    this.orbs = [];
    this.events = [];
    this.wave = 0;
    this.nextSpawn = 0.6;
    this.uid = 0;
    Object.assign(this, { score: 0, kills: 0, shots: 0, hits: 0, centers: 0, combo: 0, bestCombo: 0, comboLeft: 0, crateIn: 20, shield: 0, scoped: false, over: null });
  }
  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  arc() { return Math.min(this.arcLimit, this.endless ? Math.min(360, 90 + this.wave * 45) : this.def.arc); }
  nextWave() {
    this.wave++;
    const w = this.wave, q = [];
    const add = (k, n) => { for (let i = 0; i < n; i++) q.push(k); };
    add("scout", 2 + (w % 3));
    add("drone", 1 + Math.floor(w * 0.9));
    add("robot", Math.floor(w * 0.7));
    if (w % 4 === 0) add("heavy", Math.ceil(w / 8));
    this.queue = this.shuffle(q);
    this.hp = Math.min(this.maxHp, this.hp + 15);
    this.events.push({ e: "wave", n: w });
  }
  spawn(kind) {
    const k = KINDS[kind], a = this.yaw + (this.rnd() - 0.5) * this.arc() * Math.PI / 180;
    const d = kind === "heavy" ? 9 : 6 + this.rnd() * 4;
    const y = k.fly ? 0.1 + this.rnd() * 1.7 : k.hh - EYE;
    this.enemies.push({ id: ++this.uid, kind, hp: k.hp, pos: [-Math.sin(a) * d, y, -Math.cos(a) * d], baseY: y, t: this.rnd() * 6,
      dir: this.rnd() < 0.5 ? -1 : 1, born: 0, cool: 2 + this.rnd() * 3, charge: 0, flash: 0, life: kind === "crate" ? 9 : 0 });
  }
  step(dt) {
    if (this.over) return;
    if (this.endless) {
      this.time += dt;
      if (!this.queue.length && !this.enemies.some((e) => e.kind !== "crate")) this.nextWave();
    } else if ((this.time -= dt) <= 0) { this.time = 0; return this.end("time"); }
    this.shield = Math.max(0, this.shield - dt);
    if (this.comboLeft > 0 && (this.comboLeft -= dt) <= 0) this.combo = 0;
    const max = this.endless ? Math.min(6, 2 + Math.floor(this.wave / 2)) : this.def.max;
    this.nextSpawn -= dt;
    if (this.nextSpawn <= 0 && this.queue.length && this.enemies.filter((e) => e.kind !== "crate").length < max) {
      this.spawn(this.queue.pop());
      this.nextSpawn = 0.7;
    }
    if ((this.crateIn -= dt) <= 0) { this.crateIn = 22; this.spawn("crate"); }
    // Looking through the scope slows the robots: a steady shot for the slowest weapon.
    const pace = (this.scoped ? 0.5 : 1) * (this.endless ? Math.min(1.8, 1 + this.wave * 0.05) : 1 + this.level * 0.025);
    const attackers = 1 + Math.floor((this.endless ? this.wave : this.level) / 5); // how many may aim at the player at once
    for (const e of this.enemies) this.move(e, KINDS[e.kind], dt, pace, attackers);
    this.enemies = this.enemies.filter((e) => e.kind !== "crate" || e.life > 0);
    for (const o of this.orbs) {
      const d = len(o.pos), go = Math.min(d, 3.4 * pace * dt);
      o.pos = o.pos.map((v) => v - v / d * go);
      if (d - go < 0.5) { o.dead = true; this.hurt(o.dmg, o.from); if (this.over) return; }
    }
    this.orbs = this.orbs.filter((o) => !o.dead);
    if (!this.endless && !this.queue.length && !this.enemies.some((e) => e.kind !== "crate")) this.end("clear");
  }
  move(e, k, dt, pace, attackers) {
    e.born += dt;
    e.t += dt;
    e.flash = Math.max(0, e.flash - dt);
    if (e.life) e.life -= dt;
    let a = Math.atan2(-e.pos[0], -e.pos[2]), d = Math.hypot(e.pos[0], e.pos[2]);
    if (e.charge) {
      // Standing still while charging is the player's cue to shoot it or the orb.
      if ((e.charge -= dt * pace) <= 0) {
        e.charge = 0;
        e.cool = 3 + this.rnd() * 3;
        this.orbs.push({ id: ++this.uid, pos: [e.pos[0], e.pos[1] + (k.fly ? 0 : 0.2), e.pos[2]], dmg: k.dmg, from: [...e.pos] });
        this.events.push({ e: "shoot", pos: e.pos });
      }
      return;
    }
    if (k.charge && e.born > 1 && (e.cool -= dt * pace) <= 0 && this.enemies.filter((o) => o.charge).length < attackers) { e.charge = k.charge; this.events.push({ e: "charge", pos: e.pos }); return; }
    if (this.rnd() < dt * 0.25) e.dir *= -1;
    a += e.dir * k.speed * pace * dt / Math.max(d, 1) * (0.6 + 0.4 * Math.sin(e.t));
    const near = e.kind === "heavy" ? 5 : 3.5;
    if (d > near) d -= k.speed * 0.35 * pace * dt;
    e.pos = [-Math.sin(a) * d, k.fly ? e.baseY + Math.sin(e.t * 1.7) * 0.25 : e.baseY, -Math.cos(a) * d];
  }
  hurt(dmg, from) {
    if (this.shield > 0) return void this.events.push({ e: "block" });
    this.hp = Math.max(0, this.hp - dmg);
    this.combo = 0;
    this.events.push({ e: "hurt", dmg, from });
    if (!this.hp) this.end("down");
  }
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }
  /** aim: unit vector. Returns what was hit: {zone, e|orb, killed} or null. */
  shoot(aim, role, slot) {
    if (this.over) return null;
    this.shots++;
    let best = null;
    for (const o of this.orbs) {
      const d = len(o.pos);
      if ((!best || d < best.d) && rayZone(aim, o.pos, 0.28, 0.28, this.assist)) best = { d, orb: o, zone: "body" };
    }
    for (const e of this.enemies) {
      const d = len(e.pos), k = KINDS[e.kind];
      if (best && d >= best.d) continue;
      const zone = rayZone(aim, e.pos, k.hw, k.hh, this.assist);
      if (zone) best = { d, e, zone };
    }
    if (!best) return null;
    this.hits++;
    if (best.orb) { best.orb.dead = true; this.orbs = this.orbs.filter((o) => !o.dead); this.score += 25; return { ...best, killed: true }; }
    const e = best.e, k = KINDS[e.kind];
    if (best.zone === "center") this.centers++;
    e.hp -= damage(role, slot, best.zone);
    e.flash = 0.12;
    if (e.hp > 0) return { ...best, killed: false };
    this.enemies.splice(this.enemies.indexOf(e), 1);
    if (e.kind === "crate") { this.heal(25); this.events.push({ e: "crate" }); return { ...best, killed: true }; }
    this.kills++;
    this.combo++;
    this.comboLeft = 5;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.score += Math.round(k.points * (1 + 0.1 * Math.min(10, this.combo - 1)) * (best.zone === "center" ? 1.25 : 1));
    return { ...best, killed: true };
  }
  end(why) {
    this.over = why;
    const accuracy = this.shots ? this.hits / this.shots : 0;
    if (why === "clear") this.score += Math.round(this.time * 10);
    this.stars = why !== "clear" ? 0 : 1 + Number(accuracy >= 0.5) + Number(this.hp >= this.maxHp * 0.6);
    this.coins = Math.floor(this.score / 60) + this.stars * 10;
    this.events.push({ e: "over", why });
  }
}

export function buyPerk(save, id) {
  const lv = save.perks[id] || 0, cost = PERKS[id] && PERKS[id][lv];
  if (!cost || save.coins < cost) return false;
  save.coins -= cost;
  save.perks[id] = clamp(lv + 1, 0, PERKS[id].length);
  return true;
}
export const dailySeed = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
