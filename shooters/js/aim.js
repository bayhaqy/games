// Pure "who is under the crosshair" logic for real-world play. Coordinates are camera pixels.

// 4x4-bit tags, one per player slot. Chosen so any two, in any rotation, differ in at least 6 bits
// (checked in scripts/test_shooters.mjs).
export const TAG_CODES = [
  0x2c9a, 0x5638, 0xb7b5, 0x6f32, 0x416e, 0x87a8, 0x1b8a, 0xab93, 0x223b, 0x8aaf
];

const HUES = { red: [345, 12], yellow: [42, 70], green: [85, 165], blue: [200, 250], pink: [285, 338] };

/** Dominant marker colour in RGBA pixels: {color, share} or null when nothing stands out. */
export function classifyColor(px, minShare = 0.3) {
  const n = {};
  let total = 0;
  for (let i = 0; i + 3 < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo;
    total++;
    if (hi < 60 || d / hi < 0.45) continue; // too dark or too grey to trust
    let h = hi === r ? ((g - b) / d) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    for (const c in HUES) {
      const [a, z] = HUES[c];
      if (a < z ? h >= a && h <= z : h >= a || h <= z) { n[c] = (n[c] || 0) + 1; break; }
    }
  }
  const [best, second] = Object.entries(n).sort((a, b) => b[1] - a[1]);
  if (!best || best[1] / total < minShare || (second && second[1] > best[1] * 0.6)) return null;
  return { color: best[0], share: best[1] / total };
}

const inside = (b, x, y, pad = 0) => x >= b.x - b.w * pad && x <= b.x + b.w * (1 + pad) && y >= b.y - b.h * pad && y <= b.y + b.h * (1 + pad);

/** Centre = chest area. Boxes are upright, so the head is the top 15% or so. */
export function zoneOf(box, x, y) {
  const dx = Math.abs(x - (box.x + box.w / 2)) / (box.w / 2), dy = (y - box.y) / box.h;
  if (dx < 0.4 && dy > 0.14 && dy < 0.5) return "center";
  return dx > 0.75 || dy > 0.85 || dy < 0.03 ? "edge" : "body";
}

/**
 * persons: [{x,y,w,h,color}], tags: [{id,x,y,size}] (centre and side), others: [{id,slot,online}]
 * memory: last tag reading {slot, box}, for frames where the tag is briefly unreadable.
 * Returns {box, zone, id, why}; id is null when a person is seen but not identified.
 */
export function resolveTarget({ marker, persons, tags, others, x, y, memory, colors }) {
  const under = persons.filter((b) => inside(b, x, y, 0.06)).sort((a, b) => b.w * b.h - a.w * a.h)[0] || null;
  const bySlot = (s) => { const o = others.find((p) => p.slot === s); return o ? o.id : null; };
  if (marker === "tag") {
    // A readable tag is enough even if the person model is missing: the body is about 2.5 tags wide, 7 high.
    const tagBox = (t) => ({ x: t.x - t.size * 1.25, y: t.y - t.size * 2, w: t.size * 2.5, h: t.size * 7 });
    const own = under && tags.filter((t) => inside(under, t.x, t.y)).sort((a, b) => b.size - a.size)[0];
    if (own) return { box: under, zone: zoneOf(under, x, y), id: bySlot(own.id), slot: own.id, why: "tag" };
    const near = tags.find((t) => inside(tagBox(t), x, y));
    if (near) return { box: tagBox(near), zone: zoneOf(tagBox(near), x, y), id: bySlot(near.id), slot: near.id, why: "tag" };
    if (!under) return null;
    if (memory && overlap(memory.box, under) > 0.3) return { box: under, zone: zoneOf(under, x, y), id: bySlot(memory.slot), slot: memory.slot, why: "memory" };
    return { box: under, zone: zoneOf(under, x, y), id: null, why: "unknown" };
  }
  if (!under) return null;
  const hit = { box: under, zone: zoneOf(under, x, y) };
  if (marker === "color") {
    const slot = under.color ? colors.indexOf(under.color) : -1;
    return { ...hit, id: slot < 0 ? null : bySlot(slot), why: slot < 0 ? "unknown" : "color" };
  }
  return { ...hit, id: others.length === 1 ? others[0].id : null, why: "only" };
}

export function overlap(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w <= 0 || h <= 0 ? 0 : w * h / (a.w * a.h + b.w * b.h - w * h);
}
