// Pure game rules: no DOM, no network, no three.js. Tested by scripts/test_shooters.mjs.

export const ROLES = {
  assault: { hp: 100, dmg: 20, mag: 30, interval: 130, reload: 1800, ability: "rapid", dur: 5000, cd: 20000 },
  recon: { hp: 80, dmg: 60, mag: 5, interval: 1100, reload: 2600, ability: "scope", dur: 0, cd: 0 },
  medic: { hp: 90, dmg: 15, mag: 24, interval: 150, reload: 1700, ability: "assist", dur: 4000, cd: 12000 },
  defender: { hp: 140, dmg: 18, mag: 20, interval: 190, reload: 2000, ability: "shield", dur: 3000, cd: 20000 }
};
export const PISTOL = { dmg: 12, mag: 12, interval: 240, reload: 1200 };
export const MODES = ["ffa", "team", "elim"];
export const MARKERS = { tag: 10, color: 5, none: 2 }; // marker type -> most players it can tell apart
export const ZONES = { center: 1.5, body: 1, edge: 0.6 };
export const COLORS = ["red", "blue", "yellow", "green", "pink"]; // player slot -> shirt colour
export const COUNTDOWN = 10000;
const RESPAWN = { ffa: 6000, team: 12000 }, PROTECT = 3000, ASSIST_MS = 4000, ASSIST_GAP = 900, COMBAT_MS = 10000;

export const weaponOf = (role, slot) => (slot === 1 ? PISTOL : ROLES[role]);
export const damage = (role, slot, zone) => Math.round(weaponOf(role, slot).dmg * ZONES[zone]);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** One player's weapons as that player's own phone sees them. */
export class Gun {
  constructor(role, perks = {}) {
    this.role = role;
    this.slot = 0;
    const scale = 1 + 0.2 * (perks.mag || 0);
    this.size = [Math.round(ROLES[role].mag * scale), Math.round(PISTOL.mag * scale)];
    this.reloadScale = 1 - 0.12 * (perks.reload || 0);
    this.refill();
    this.next = 0;
    this.rapidUntil = 0;
    this.activeUntil = 0;
    this.readyAt = 0;
  }
  get spec() { return weaponOf(this.role, this.slot); }
  get ammo() { return this.mags[this.slot]; }
  refill() { this.mags = [...this.size]; this.reloadUntil = 0; }
  reloading(now) { return this.reloadUntil > now; }
  reloadTime() { return this.spec.reload * this.reloadScale; }
  tick(now) {
    if (this.reloadUntil && now >= this.reloadUntil) { this.mags[this.slot] = this.size[this.slot]; this.reloadUntil = 0; return true; }
    return false;
  }
  fire(now) {
    if (this.reloadUntil || now < this.next) return "wait";
    if (!this.ammo) return "empty";
    this.mags[this.slot]--;
    this.next = now + this.spec.interval * (this.slot === 0 && now < this.rapidUntil ? 0.5 : 1);
    return "fire";
  }
  reload(now) {
    if (this.reloadUntil || this.ammo === this.size[this.slot]) return false;
    this.reloadUntil = now + this.reloadTime();
    return true;
  }
  swap(now) { this.slot ^= 1; this.reloadUntil = 0; this.next = now + 250; }
  ability(now) {
    const r = ROLES[this.role];
    if (now < this.readyAt) return false;
    if (r.ability === "rapid") this.rapidUntil = now + r.dur;
    this.activeUntil = now + r.dur;
    this.readyAt = now + r.dur + r.cd;
    return true;
  }
}

const cleanName = (s) => String(s == null ? "" : s).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 14) || "Pemain";

/** The match as run by the host's phone. Every message from a player goes through handle(). */
export class Match {
  constructor(opts = {}) {
    this.mode = MODES.includes(opts.mode) ? opts.mode : "ffa";
    this.marker = MARKERS[opts.marker] ? opts.marker : "tag";
    this.minutes = clamp(Math.round(Number(opts.minutes) || 5), 2, 15);
    this.players = new Map();
    this.phase = "lobby";
    this.events = [];
    this.winner = null;
  }
  emit(e) { this.events.push(e); }
  drain() { const e = this.events; this.events = []; return e; }

  add(id, info = {}) {
    const old = this.players.get(id);
    if (old) { old.online = true; old.peer = info.peer; return old; }
    if (this.phase !== "lobby") return null;
    if (this.players.size >= MARKERS[this.marker]) return null;
    const used = new Set([...this.players.values()].map((p) => p.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    const size = (t) => [...this.players.values()].filter((p) => p.team === t).length;
    const p = { id, name: cleanName(info.name), role: ROLES[info.role] ? info.role : "assault", slot,
      team: size(0) <= size(1) ? 0 : 1, online: true, peer: info.peer, pos: null };
    this.players.set(id, p);
    this.reset(p);
    return p;
  }
  remove(id) { this.players.delete(id); }
  offline(id) {
    const p = this.players.get(id);
    if (!p) return;
    p.online = false;
    if (this.phase === "lobby") this.players.delete(id);
  }
  reset(p) {
    Object.assign(p, { kills: 0, deaths: 0, assists: 0, dealt: 0, shots: 0, hits: 0, centers: 0, firedAt: -1e9, help: null, helpReady: 0, abilityReady: 0 });
    this.revive(p, 1, 0);
  }
  revive(p, share, now) {
    Object.assign(p, { hp: Math.round(ROLES[p.role].hp * share), alive: true, respawnAt: 0, protectedUntil: now ? now + PROTECT : 0,
      shieldUntil: 0, rapidUntil: 0, mags: [ROLES[p.role].mag, PISTOL.mag], reload: null, tokens: 3, tokenAt: now, hurtBy: new Map() });
  }
  startError() {
    const list = [...this.players.values()];
    if (list.length < 2) return "need_two";
    if (list.length > MARKERS[this.marker]) return "too_many";
    if (this.mode === "team" && !(list.some((p) => p.team === 0) && list.some((p) => p.team === 1))) return "need_teams";
    return null;
  }
  start(now) {
    if (this.phase === "countdown" || this.phase === "live" || this.startError()) return false;
    for (const p of [...this.players.values()]) if (!p.online) this.players.delete(p.id);
    if (this.startError()) return false;
    this.phase = "countdown";
    this.winner = null;
    this.liveAt = now + COUNTDOWN;
    this.endAt = this.liveAt + this.minutes * 60000;
    for (const p of this.players.values()) this.reset(p);
    return true;
  }
  toLobby() {
    this.phase = "lobby";
    for (const p of [...this.players.values()]) if (!p.online) this.players.delete(p.id);
  }

  handle(id, m, now) {
    const p = this.players.get(id);
    if (!p || !m || typeof m !== "object") return;
    if (m.t === "role" && ROLES[m.role] && this.phase !== "live" && this.phase !== "countdown") { p.role = m.role; this.revive(p, 1, 0); return; }
    if (m.t === "team" && this.phase === "lobby" && (m.team === 0 || m.team === 1)) { p.team = m.team; return; }
    if (m.t === "pos") {
      const { lat, lon, acc } = m;
      p.pos = [lat, lon, acc].every(Number.isFinite) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon, acc, at: now } : null;
      return;
    }
    if (this.phase !== "live" || !p.alive) return;
    if (m.t === "shot") return this.shot(p, m, now);
    if (m.t === "reload" && (m.slot === 0 || m.slot === 1)) {
      // 15% tolerance: messages do not arrive with the exact spacing they were sent with.
      if (!p.reload) p.reload = { slot: m.slot, at: now + weaponOf(p.role, m.slot).reload * 0.85 };
      return;
    }
    if (m.t === "swap") { p.reload = null; return; }
    if (m.t === "ability") return this.ability(p, now);
    if (m.t === "assist") return this.assist(p, m, now);
  }
  shot(p, m, now) {
    const slot = m.slot === 1 ? 1 : 0;
    if (p.reload && now >= p.reload.at) { p.mags[p.reload.slot] = weaponOf(p.role, p.reload.slot).mag; p.reload = null; }
    if (p.reload || p.mags[slot] <= 0) return;
    // Token bucket: short network bursts are fine, a sustained rate above the weapon's is not.
    const gap = weaponOf(p.role, slot).interval * (slot === 0 && now < p.rapidUntil ? 0.5 : 1) * 0.9;
    p.tokens = Math.min(3, p.tokens + (now - p.tokenAt) / gap);
    p.tokenAt = now;
    if (p.tokens < 1) return;
    p.tokens--;
    p.mags[slot]--;
    p.shots++;
    p.firedAt = now;
    p.protectedUntil = 0; // shooting ends your own spawn protection
    const q = this.players.get(m.target);
    if (!q || q === p || !q.alive || !Object.hasOwn(ZONES, m.zone)) return;
    if (this.mode === "team" && q.team === p.team) return this.emit({ e: "friend", by: p.id, to: q.id });
    if (now < q.shieldUntil || now < q.protectedUntil) return this.emit({ e: "block", by: p.id, to: q.id });
    const dmg = Math.min(q.hp, damage(p.role, slot, m.zone));
    q.hp -= dmg;
    p.hits++;
    p.dealt += dmg;
    if (m.zone === "center") p.centers++;
    q.hurtBy.set(p.id, now);
    this.emit({ e: "hit", by: p.id, to: q.id, dmg, zone: m.zone });
    if (q.hp > 0) return;
    q.alive = false;
    q.deaths++;
    p.kills++;
    const helpers = [...q.hurtBy].filter(([h, at]) => h !== p.id && now - at < COMBAT_MS).map(([h]) => h);
    for (const h of helpers) if (this.players.has(h)) this.players.get(h).assists++;
    q.respawnAt = this.mode === "elim" ? 0 : now + RESPAWN[this.mode];
    this.emit({ e: "down", by: p.id, to: q.id, helpers });
  }
  ability(p, now) {
    const r = ROLES[p.role];
    if (now < p.abilityReady || (r.ability !== "rapid" && r.ability !== "shield")) return;
    p.abilityReady = now + (r.dur + r.cd) * 0.95;
    if (r.ability === "rapid") p.rapidUntil = now + r.dur;
    else p.shieldUntil = now + r.dur;
    this.emit({ e: r.ability, by: p.id });
  }
  // Sent a few times per second while a medic holds the button: target = teammate in view, or none for self.
  assist(p, m, now) {
    if (p.role !== "medic" || now < p.helpReady) return;
    const q = m.target == null ? p : this.players.get(m.target);
    if (!q || (q !== p && (this.mode !== "team" || q.team !== p.team))) return;
    if (q.alive && q.hp >= ROLES[q.role].hp) return;
    if (!p.help || p.help.to !== q.id || now - p.help.last > ASSIST_GAP) p.help = { to: q.id, from: now, last: now };
    p.help.last = now;
    if (now - p.help.from < ASSIST_MS) return;
    p.help = null;
    p.helpReady = now + ROLES.medic.cd;
    if (!q.alive) { this.revive(q, 0.5, now); this.emit({ e: "revive", by: p.id, to: q.id }); }
    else { q.hp = Math.min(ROLES[q.role].hp, q.hp + 40); this.emit({ e: "heal", by: p.id, to: q.id }); }
  }
  tick(now) {
    if (this.phase === "countdown" && now >= this.liveAt) { this.phase = "live"; this.emit({ e: "live" }); }
    if (this.phase !== "live") return;
    for (const p of this.players.values()) {
      if (!p.alive && p.respawnAt && now >= p.respawnAt) { this.revive(p, 1, now); this.emit({ e: "respawn", to: p.id }); }
    }
    const left = [...this.players.values()].filter((p) => p.alive && p.online);
    if (now >= this.endAt || (this.mode === "elim" && left.length <= 1) || [...this.players.values()].filter((p) => p.online).length < 2) this.finish();
  }
  ranking() {
    return [...this.players.values()].sort((a, b) =>
      (this.mode === "elim" ? Number(b.alive) - Number(a.alive) : 0) || b.kills - a.kills || a.deaths - b.deaths || b.dealt - a.dealt);
  }
  teamKills() {
    const k = [0, 0];
    for (const p of this.players.values()) k[p.team] += p.kills;
    return k;
  }
  finish() {
    this.phase = "over";
    const r = this.ranking();
    if (this.mode === "team") {
      const [a, b] = this.teamKills();
      this.winner = a === b ? { draw: true } : { team: a > b ? 0 : 1 };
    } else {
      const tie = r[1] && ["kills", "deaths", "dealt"].every((k) => r[0][k] === r[1][k]) && (this.mode !== "elim" || r[0].alive === r[1].alive);
      this.winner = !r[0] || tie ? { draw: true } : { id: r[0].id };
    }
    this.emit({ e: "end" });
  }
  /** What one player may know. Positions: teammates always, opponents only for 3 s after they fire. */
  snapshot(now, viewer) {
    const me = this.players.get(viewer);
    const left = (t) => Math.max(0, t - now);
    return {
      phase: this.phase, mode: this.mode, marker: this.marker, minutes: this.minutes, winner: this.winner,
      countdown: this.phase === "countdown" ? left(this.liveAt) : 0,
      time: this.phase === "live" ? left(this.endAt) : this.minutes * 60000,
      startError: this.startError(), teamKills: this.teamKills(),
      players: this.ranking().map((p) => {
        const mate = me && this.mode === "team" && p.team === me.team;
        return {
          id: p.id, name: p.name, role: p.role, team: p.team, slot: p.slot, online: p.online, peer: p.peer, alive: p.alive,
          hp: p === me || mate || this.phase === "over" ? p.hp : null,
          respawn: p.alive ? 0 : left(p.respawnAt), shield: left(Math.max(p.shieldUntil, p.protectedUntil)),
          kills: p.kills, deaths: p.deaths, assists: p.assists, shots: p.shots, hits: p.hits, centers: p.centers, dealt: p.dealt,
          pos: p.pos && now - p.pos.at < 15000 && (p === me || mate || now - p.firedAt < 3000) ? p.pos : null
        };
      })
    };
  }
}

/** Metres east and north from a to b: a flat-earth estimate, fine within a park. */
export function offsetMeters(a, b) {
  const k = Math.PI / 180 * 6371000;
  return { east: (b.lon - a.lon) * k * Math.cos(a.lat * Math.PI / 180), north: (b.lat - a.lat) * k };
}

/** Steps from the phone's acceleration magnitude (m/s^2, gravity included). */
export class Steps {
  constructor() { this.count = 0; this.avg = 9.8; this.up = false; this.times = []; }
  add(mag, now) {
    this.avg += (mag - this.avg) * 0.05;
    const d = mag - this.avg;
    if (!this.up && d > 1.6 && (!this.times.length || now - this.times.at(-1) > 260)) {
      this.up = true;
      this.count++;
      this.times.push(now);
      if (this.times.length > 8) this.times.shift();
    } else if (d < 0.3) this.up = false;
  }
  /** Steps per second over the last few steps; about 2.6 and up is running. */
  cadence(now) {
    const t = this.times;
    return t.length < 6 || now - t.at(-1) > 1200 ? 0 : (t.length - 1) / ((t.at(-1) - t[0]) / 1000);
  }
}

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
