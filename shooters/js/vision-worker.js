// Classic worker, started twice: one reads paper tags, one finds people. Receives square crops of the camera picture, returns only boxes and tag numbers.
// Nothing here sends pictures anywhere; the files below are fetched once and checked against fixed hashes.
importScripts("../vendor/cv.js", "../vendor/aruco.js");
const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/";
const FILES = {
  bundle: [CDN + "vision_bundle.mjs", "text/javascript", "sha256-QPQSPfzXXPpYrdBGkZzG9S/eZvAJ/1gpl8CbpUxronw="],
  loader: [CDN + "wasm/vision_wasm_internal.js", "text/javascript", "sha256-SpfiUgulBsaA7Na6as+xRoiK+g4nRtV/IFNSvG67gus="],
  wasm: [CDN + "wasm/vision_wasm_internal.wasm", "application/wasm", "sha256-8A7Ecx+qI7PnFNAOiNTRDi31wKQn06K0rm41Jv3RTvc="],
  model: ["../models/person-efficientdet-lite0-int8.tflite", "application/octet-stream", "sha256-ByC/JHvXbmWU6ij6nG98UkK+d0gYmX277/xNpGDHI7s="]
};
const realError = console.error;
console.error = (...a) => { if (!String(a[0]).startsWith("INFO:")) realError(...a); }; // the model runtime logs its start-up notes as errors
let detector = null, tags = null, classifyColor = null, canvas = null, ctx = null;

async function grab([url, type, integrity]) {
  const r = await fetch(url, { integrity });
  if (!r.ok) throw new Error(url + " " + r.status);
  return URL.createObjectURL(new Blob([await r.arrayBuffer()], { type }));
}
async function init(job) {
  const aim = await import("./aim.js");
  classifyColor = aim.classifyColor;
  if (job === "tags") {
    AR.DICTIONARIES.SHOOTERS = { nBits: 16, tau: 2, codeList: aim.TAG_CODES };
    tags = new AR.Detector({ dictionaryName: "SHOOTERS" });
    return postMessage({ t: "ready" });
  }
  const [bundle, loader, wasm, model] = await Promise.all(Object.values(FILES).map(grab));
  const { ObjectDetector } = await import(bundle);
  detector = await ObjectDetector.createFromOptions({ wasmLoaderPath: loader, wasmBinaryPath: wasm }, {
    baseOptions: { modelAssetPath: model, delegate: "CPU" }, runningMode: "IMAGE", categoryAllowlist: ["person"], scoreThreshold: 0.35, maxResults: 8
  });
  detector.detect(new ImageData(384, 384)); // the first run is slow: get it over with
  postMessage({ t: "ready" });
}
function look({ bitmap, crop, color }) {
  const n = bitmap.width, k = crop.size / n, persons = [], found = [];
  if (!canvas || canvas.width !== n) { canvas = new OffscreenCanvas(n, n); ctx = canvas.getContext("2d", { willReadFrequently: true }); }
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const image = ctx.getImageData(0, 0, n, n);
  if (tags) {
    for (const m of tags.detectImage(n, n, image.data)) {
      const c = m.corners, side = Math.max(Math.hypot(c[0].x - c[1].x, c[0].y - c[1].y), Math.hypot(c[1].x - c[2].x, c[1].y - c[2].y));
      found.push({ id: m.id, x: crop.x + (c[0].x + c[1].x + c[2].x + c[3].x) / 4 * k, y: crop.y + (c[0].y + c[1].y + c[2].y + c[3].y) / 4 * k, size: side * k });
    }
  }
  if (detector) {
    for (const d of detector.detect(image).detections) {
      const b = d.boundingBox, p = { x: crop.x + b.originX * k, y: crop.y + b.originY * k, w: b.width * k, h: b.height * k, score: d.categories[0].score };
      if (color) { // the chest: middle half of the width, 18-48% of the height
        const x = Math.max(0, Math.round(b.originX + b.width * 0.25)), y = Math.max(0, Math.round(b.originY + b.height * 0.18));
        const w = Math.min(n - x, Math.round(b.width * 0.5)), h = Math.min(n - y, Math.round(b.height * 0.3));
        const c = w > 2 && h > 2 ? classifyColor(ctx.getImageData(x, y, w, h).data) : null;
        p.color = c && c.color;
      }
      persons.push(p);
    }
  }
  postMessage({ t: "seen", persons, tags: found, crop });
}
self.onmessage = (e) => {
  const m = e.data;
  if (m.t === "init") init(m.job).catch((err) => postMessage({ t: "failed", error: String(err && err.message || err) }));
  else if (m.t === "frame") { try { look(m); } catch (err) { postMessage({ t: "seen", persons: [], tags: [], crop: m.crop, error: String(err) }); } }
};
