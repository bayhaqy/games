// Rooms over WebRTC. PeerJS's free public broker only introduces the phones to each other.
// The host's phone runs the match; everyone else talks to the host.
import { Match } from "./rules.js";

const PREFIX = "bayhaqy-shooters-v1-", ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => ABC[b % ABC.length]).join("");
export const cleanCode = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

// A phone that drops out and comes back keeps its place. Secret: only the host ever sees it.
function ticket() {
  let t = null;
  try { t = sessionStorage.getItem("shooters-ticket"); } catch (e) { /* private mode */ }
  if (!t) {
    t = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
    try { sessionStorage.setItem("shooters-ticket", t); } catch (e) { /* private mode */ }
  }
  return t;
}

export class Room {
  /** on: {state(snapshot), events(list), status(key), voice(stream, id), closed(key)} */
  constructor(on) { this.on = on; this.conns = new Map(); this.calls = new Map(); this.shut = false; this.stream = null; }

  openPeer(id) {
    return new Promise((ok, fail) => {
      const p = this.peer = id ? new Peer(id, { debug: 0 }) : new Peer({ debug: 0 });
      p.on("open", () => ok(p));
      p.on("error", (e) => {
        fail(e);
        if (e.type === "peer-unavailable" && this.noHost) this.noHost();
      });
      p.on("disconnected", () => { if (!this.shut && !p.destroyed) setTimeout(() => { if (!this.shut && !p.destroyed) p.reconnect(); }, 2000); });
      p.on("call", (call) => {
        const from = this.last && this.last.players.find((q) => q.peer === call.peer);
        if (!from) return call.close();
        call.answer();
        call.on("stream", (s) => this.on.voice(s, call.peer));
      });
    });
  }

  async host(options, me) {
    this.code = newCode();
    this.isHost = true;
    const peer = await this.openPeer(PREFIX + this.code);
    this.match = new Match(options);
    this.id = "p0";
    this.match.add(this.id, { ...me, peer: peer.id });
    this.ids = new Map(); // ticket -> public player id
    peer.on("connection", (c) => this.accept(c));
    this.timer = setInterval(() => this.pump(), 100);
  }
  accept(c) {
    let id = null, heard = Date.now();
    const watch = setInterval(() => { if (Date.now() - heard > 9000) c.close(); }, 2000);
    const gone = () => {
      clearInterval(watch);
      if (id && this.conns.get(id) === c) { this.conns.delete(id); this.match.offline(id); }
    };
    c.on("close", gone);
    c.on("error", gone);
    c.on("data", (m) => {
      heard = Date.now();
      if (!m || typeof m !== "object") return;
      if (m.t === "hello" && !id) {
        if (typeof m.ticket !== "string" || m.ticket.length !== 24) return c.close();
        id = this.ids.get(m.ticket) || "p" + (this.ids.size + 1);
        if (this.banned && this.banned.has(m.ticket)) { c.send({ t: "no", why: "kicked" }); id = null; return; }
        const known = this.match.players.get(id);
        if (!this.match.add(id, { name: m.name, role: m.role, peer: c.peer })) {
          c.send({ t: "no", why: this.match.phase === "lobby" ? "full" : "started" });
          id = null;
          return;
        }
        this.ids.set(m.ticket, id);
        const old = this.conns.get(id);
        this.conns.set(id, c);
        if (old && old !== c) old.close();
        c.send({ t: "you", id, back: !!known });
        return;
      }
      if (id && this.conns.get(id) === c) this.match.handle(id, m, Date.now());
    });
  }
  kick(id) {
    for (const [t, pid] of this.ids) if (pid === id) (this.banned = this.banned || new Set()).add(t);
    const c = this.conns.get(id);
    this.conns.delete(id);
    this.match.remove(id);
    if (c) { c.send({ t: "no", why: "kicked" }); setTimeout(() => c.close(), 300); }
  }
  pump() {
    const now = Date.now(), m = this.match;
    m.tick(now);
    const ev = m.drain();
    this.beat = (this.beat || 0) + 1;
    if (ev.length || this.beat % 3 === 0) {
      for (const [id, c] of this.conns) if (c.open) c.send({ t: "s", s: m.snapshot(now, id), ev });
      this.receive(m.snapshot(now, this.id), ev);
    }
  }
  receive(s, ev) {
    if (this.shut) return; // a last message can arrive after leaving
    this.last = s;
    this.on.state(s);
    if (ev && ev.length) this.on.events(ev);
    if (this.stream) this.callAll();
  }

  async join(code, me) {
    this.code = cleanCode(code);
    this.me = me;
    await this.openPeer();
    await this.dial();
    this.timer = setInterval(() => {
      if (this.conn && this.conn.open) this.conn.send({ t: "ping" });
      if (Date.now() - this.heard > 7000 && !this.dialing) this.redial();
    }, 2000);
  }
  dial() {
    return new Promise((ok, fail) => {
      const c = this.conn = this.peer.connect(PREFIX + this.code, { reliable: true });
      const late = setTimeout(() => fail({ type: "timeout" }), 15000);
      const end = (e) => { clearTimeout(late); fail(e); };
      this.noHost = () => end({ type: "no-room" });
      c.on("open", () => c.send({ t: "hello", ticket: ticket(), name: this.me.name, role: this.me.role }));
      c.on("error", end);
      c.on("data", (m) => {
        if (this.conn !== c || !m) return;
        this.heard = Date.now();
        if (m.t === "you") { clearTimeout(late); this.id = m.id; this.noHost = null; this.on.status("ok"); ok(); }
        else if (m.t === "no") { end({ type: m.why }); this.leave(); this.on.closed(m.why); }
        else if (m.t === "s") this.receive(m.s, m.ev);
      });
    });
  }
  async redial() {
    this.dialing = true;
    this.on.status("reconnect");
    for (let i = 0; i < 6 && !this.shut; i++) {
      try {
        if (this.conn) this.conn.close();
        if (this.peer.destroyed) await this.openPeer();
        await this.dial();
        this.dialing = false;
        return;
      } catch (e) { await new Promise((r) => setTimeout(r, 2000)); }
    }
    if (!this.shut) { this.leave(); this.on.closed("lost"); }
  }

  send(m) {
    if (this.isHost) this.match.handle(this.id, m, Date.now());
    else if (this.conn && this.conn.open) this.conn.send(m);
  }

  // Push-to-talk: the microphone is opened on first use and sends silence unless the button is held.
  async talk(down) {
    if (down && !this.stream) {
      try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) { return false; }
      this.stream.getAudioTracks()[0].enabled = false;
      this.callAll();
      return "ready"; // the permission prompt ate this press
    }
    if (this.stream) this.stream.getAudioTracks()[0].enabled = down;
    return true;
  }
  callAll() {
    const s = this.last, me = s && s.players.find((p) => p.id === this.id);
    if (!me) return;
    for (const p of s.players) {
      const may = p.id !== this.id && p.online && p.peer && (s.mode !== "team" || p.team === me.team);
      const call = this.calls.get(p.peer);
      if (may && !call) { const c = this.peer.call(p.peer, this.stream); if (c) this.calls.set(p.peer, c); }
      else if (!may && call) { call.close(); this.calls.delete(p.peer); }
    }
  }
  leave() {
    if (this.shut) return;
    this.shut = true;
    clearInterval(this.timer);
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    if (this.isHost) for (const c of this.conns.values()) if (c.open) c.send({ t: "no", why: "host_left" });
    setTimeout(() => this.peer && this.peer.destroy(), 400);
  }
}
