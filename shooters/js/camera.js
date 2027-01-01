// Rear camera, zoom and the on-device "who is that" loop.
import { resolveTarget, overlap } from "./aim.js";
import { COLORS } from "./rules.js";

export class Camera {
  constructor(video) {
    this.video = video;
    this.on = false;
    this.zoom = 1;       // what the player asked for
    this.optical = 1;    // the part the camera itself delivers; the rest is enlarged on screen
  }
  async open() {
    if (this.on) return true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } } });
      this.video.srcObject = s;
      await this.video.play();
      this.track = s.getVideoTracks()[0];
      this.caps = this.track.getCapabilities ? this.track.getCapabilities() : {};
      this.on = true;
      this.video.hidden = false;
      return true;
    } catch (e) { this.error = e; return false; }
  }
  close() {
    if (this.video.srcObject) for (const t of this.video.srcObject.getTracks()) t.stop();
    this.video.srcObject = null;
    this.video.hidden = true;
    this.on = false;
    this.setZoom(1);
  }
  setZoom(z) {
    this.zoom = z;
    const range = this.caps && this.caps.zoom;
    this.optical = 1;
    if (this.on && range) {
      const base = Math.max(1, range.min || 1);
      const want = Math.min(range.max, base * z);
      this.optical = want / base;
      this.track.applyConstraints({ advanced: [{ zoom: want }] }).catch(() => { this.optical = 1; this.style(); });
    }
    this.style();
  }
  style() { this.video.style.transform = this.zoom === this.optical ? "" : `scale(${this.zoom / this.optical})`; }
}

const MEMORY_MS = 1200;

/** One worker and its own loop, so the quick tag reader never waits for the slower person finder. */
class Eye {
  constructor(camera, job, size, color, say) {
    Object.assign(this, { camera, size, color, say, seen: [], turn: 0, period: 400, running: true });
    const w = this.worker = new Worker(new URL("./vision-worker.js", import.meta.url));
    w.onerror = () => this.say("failed");
    w.onmessage = ({ data: m }) => {
      if (!this.running) return;
      if (m.t === "ready") { this.say("ready"); this.frame(); }
      else if (m.t === "failed") this.say("failed", m.error);
      else if (m.t === "seen") this.take(m);
    };
    w.postMessage({ t: "init", job });
  }
  stop() { this.running = false; this.worker.terminate(); }
  take(m) {
    this.period += (Math.min(2000, performance.now() - this.sentAt) - this.period) * 0.3;
    this.seen = [...this.seen.filter((s) => s.crop.tight !== m.crop.tight), { ...m, at: this.sentAt }];
    setTimeout(() => this.frame(), 15); // leave the phone some air
  }
  async frame() {
    const v = this.camera.video;
    if (!this.running) return;
    if (!this.camera.on || !v.videoWidth || document.hidden) return void setTimeout(() => this.frame(), 200);
    // The crosshair is always the middle of the picture, so look there: one wide view, then one enlarged view for range.
    const short = Math.min(v.videoWidth, v.videoHeight), digital = this.camera.zoom / this.camera.optical;
    const tight = this.turn++ % 2 === 1, size = Math.round(short / digital * (tight ? 1 / 3 : 1));
    const crop = { x: Math.round((v.videoWidth - size) / 2), y: Math.round((v.videoHeight - size) / 2), size, tight };
    try {
      const bitmap = await createImageBitmap(v, crop.x, crop.y, size, size, { resizeWidth: this.size, resizeHeight: this.size, resizeQuality: "medium" });
      this.sentAt = performance.now();
      if (this.running) this.worker.postMessage({ t: "frame", bitmap, crop, color: this.color }, [bitmap]);
    } catch (e) { setTimeout(() => this.frame(), 200); }
  }
  /** Looks recent enough to trust. A slow phone may use older ones, but never beyond 1.6 s. */
  fresh(now) { const limit = Math.min(1600, Math.max(500, this.period * 3)); return this.seen.filter((s) => now - s.at < limit); }
}

export class Spotter {
  constructor(camera) { this.camera = camera; this.state = "off"; } // off, loading, tags (tags only), ready, failed
  start(marker) {
    this.stop();
    this.marker = marker;
    this.memory = null;
    if (!window.Worker || !window.OffscreenCanvas || !window.createImageBitmap) { this.state = "failed"; return; }
    this.state = "loading";
    let tagsOk = false, people = "loading";
    const update = () => { this.state = people === "ready" ? "ready" : tagsOk ? "tags" : people; };
    if (marker === "tag") this.tagEye = new Eye(this.camera, "tags", 640, false, (s) => { tagsOk = s === "ready"; update(); });
    this.bodyEye = new Eye(this.camera, "people", 384, marker === "color", (s, error) => { people = s; this.error = error; update(); });
  }
  stop() {
    for (const k of ["tagEye", "bodyEye"]) { if (this[k]) this[k].stop(); this[k] = null; }
    this.state = "off";
  }
  /** Who is under the crosshair right now? See resolveTarget. */
  target(others) {
    const now = performance.now(), v = this.camera.video;
    const looks = (eye) => (eye ? eye.fresh(now) : []), persons = [];
    const tags = looks(this.tagEye).flatMap((s) => s.tags);
    for (const p of looks(this.bodyEye).flatMap((s) => s.persons)) if (!persons.some((q) => overlap(p, q) > 0.5)) persons.push(p);
    const memory = this.memory && now - this.memory.at < MEMORY_MS ? this.memory : null;
    const r = resolveTarget({ marker: this.marker, persons, tags, others, x: v.videoWidth / 2, y: v.videoHeight / 2, memory, colors: COLORS });
    if (r && r.why === "tag") this.memory = { slot: r.slot, box: r.box, at: now };
    else if (r && r.why === "memory") this.memory = { ...this.memory, box: r.box };
    return r;
  }
}
