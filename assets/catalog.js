"use strict";
(function () {
const I18N = window.ARCADE_I18N;
const $ = (id) => document.getElementById(id);
const state = { games: [], playlists: [], playlist: "all", genre: "all", q: "", sort: "newest" };
let lang = document.documentElement.getAttribute("lang") || "en";
const t = (k) => (I18N[lang] || I18N.en)[k] || I18N.en[k] || k;
const tr = (o) => (o && (o[lang] || o.en)) || "";

// Only https links or local game folders are ever rendered.
const safeUrl = (u) => (typeof u === "string" && (/^https:\/\//i.test(u) || /^[a-z0-9-]+\/$/.test(u))) ? u : null;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function link(url, text, cls) {
  const safe = safeUrl(url);
  if (!safe) return el("span", null, text);
  const a = el("a", cls, text);
  a.href = safe;
  if (safe.startsWith("https://")) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
  return a;
}

function progressText(g) {
  let p = null;
  try { p = JSON.parse(localStorage.getItem(g.progressKey)); } catch (e) {}
  const base = g.totalLevels + " " + t("level");
  if (!p) return base + " · " + t("fresh");
  const list = Object.values(p.stars || p.levels || {});
  const stars = list.reduce((s, v) => s + (typeof v === "number" ? v : (v && v.stars) || 0), 0);
  return base + " · ★ " + stars + "/" + g.totalLevels * 3;
}

// ---------- Mini preview animations ----------
function drawPreview(canvas, slug) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;
  let t = 0;
  let raf = null;

  function loop() {
    t += 0.016;
    draw(slug, ctx, W, H, t);
    raf = requestAnimationFrame(loop);
  }

  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        if (!raf) loop();
      } else {
        if (raf) {
          cancelAnimationFrame(raf);
          raf = null;
        }
      }
    });
  }, { threshold: 0.1 });
  io.observe(canvas);
}

function draw(slug, ctx, W, H, t) {
  ctx.clearRect(0, 0, W, H);
  switch (slug) {
    case "angry-birds": drawAngryBirds(ctx, W, H, t); break;
    case "tetris": drawTetris(ctx, W, H, t); break;
    case "flappy-bird": drawFlappy(ctx, W, H, t); break;
    case "2048": draw2048(ctx, W, H, t); break;
    case "stack-tower": drawStack(ctx, W, H, t); break;
    case "color-switch": drawColorSwitch(ctx, W, H, t); break;
    case "gravity-flip": drawGravityFlip(ctx, W, H, t); break;
  }
}

function drawAngryBirds(ctx, W, H, t) {
  ctx.fillStyle = "#22C55E";
  ctx.fillRect(0, H * 0.7, W, H * 0.3);
  ctx.strokeStyle = "#78350F";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(60, H * 0.7);
  ctx.lineTo(70, H * 0.5);
  ctx.moveTo(80, H * 0.7);
  ctx.lineTo(70, H * 0.5);
  ctx.stroke();
  const bx = 70 + Math.cos(t * 1.5) * 18;
  const by = H * 0.5 + Math.sin(t * 1.5) * 10 - 8;
  drawBirdMini(ctx, bx, by, 12);
  drawPigMini(ctx, W - 70, H * 0.65, 18);
}
function drawBirdMini(ctx, x, y, r) {
  ctx.fillStyle = "#DC2626";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#FECACA";
  ctx.beginPath();
  ctx.arc(x, y + r * 0.3, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#F59E0B";
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + r * 1.6, y - 3);
  ctx.lineTo(x + r * 1.6, y + 3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(x + r * 0.4, y - r * 0.3, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.arc(x + r * 0.5, y - r * 0.3, r * 0.15, 0, Math.PI * 2);
  ctx.fill();
}
function drawPigMini(ctx, x, y, r) {
  ctx.fillStyle = "#22C55E";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#16A34A";
  ctx.fillRect(x - r * 0.3, y, r * 0.6, r * 0.35);
  ctx.fillStyle = "#064E3B";
  ctx.beginPath();
  ctx.arc(x - r * 0.1, y + r * 0.18, r * 0.06, 0, Math.PI * 2);
  ctx.arc(x + r * 0.1, y + r * 0.18, r * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(x - r * 0.35, y - r * 0.3, r * 0.18, 0, Math.PI * 2);
  ctx.arc(x + r * 0.35, y - r * 0.3, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.arc(x - r * 0.32, y - r * 0.3, r * 0.08, 0, Math.PI * 2);
  ctx.arc(x + r * 0.38, y - r * 0.3, r * 0.08, 0, Math.PI * 2);
  ctx.fill();
}

function drawTetris(ctx, W, H, t) {
  ctx.strokeStyle = "rgba(241, 245, 249, 0.04)";
  ctx.lineWidth = 1;
  const cell = 20;
  for (let x = 0; x < W; x += cell) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let y = 0; y < H; y += cell) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  const pieces = [
    { c: "#00F0F0", shape: [[1,1,1,1]] },
    { c: "#F8B500", shape: [[1,1],[1,1]] },
    { c: "#B91C1C", shape: [[1,1,0],[0,1,1]] },
  ];
  const idx = Math.floor(t * 0.5) % pieces.length;
  const p = pieces[idx];
  const px = W / 2 - p.shape[0].length * cell / 2;
  const py = (t * 30) % (H + 40) - 40;
  ctx.fillStyle = p.c;
  for (let r = 0; r < p.shape.length; r++) {
    for (let c = 0; c < p.shape[r].length; c++) {
      if (p.shape[r][c]) {
        ctx.fillRect(px + c * cell, py + r * cell, cell - 1, cell - 1);
      }
    }
  }
}

function drawFlappy(ctx, W, H, t) {
  const gap = 80;
  const gapY = H / 2 + Math.sin(t * 0.8) * 20;
  ctx.fillStyle = "#22C55E";
  ctx.fillRect(W * 0.6, 0, 50, gapY - gap / 2);
  ctx.fillRect(W * 0.6, gapY + gap / 2, 50, H - (gapY + gap / 2));
  const bx = 60;
  const by = H / 2 + Math.sin(t * 3) * 12;
  ctx.fillStyle = "#F59E0B";
  ctx.beginPath();
  ctx.arc(bx, by, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(bx + 4, by - 3, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.arc(bx + 5, by - 3, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#F59E0B";
  ctx.beginPath();
  ctx.moveTo(bx + 10, by);
  ctx.lineTo(bx + 16, by - 2);
  ctx.lineTo(bx + 16, by + 2);
  ctx.closePath();
  ctx.fill();
}

function draw2048(ctx, W, H, t) {
  const colors = ["#EEE4DA","#EDE0C8","#F2B179","#F59563","#F67C5F","#F65E3B"];
  const cell = 32;
  const ox = W / 2 - cell * 2;
  const oy = H / 2 - cell * 2;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const idx = (Math.floor(t * 2) + r + c) % colors.length;
      ctx.fillStyle = colors[idx];
      ctx.fillRect(ox + c * cell + 2, oy + r * cell + 2, cell - 4, cell - 4);
    }
  }
}

function drawStack(ctx, W, H, t) {
  const colors = ["#EF4444","#F59E0B","#10B981","#3B82F6","#8B5CF6"];
  const baseY = H - 20;
  const blockH = 18;
  for (let i = 0; i < 6; i++) {
    const w = 80 - i * 8;
    const x = W / 2 - w / 2 + Math.sin(t * 2 + i * 0.3) * (i === 5 ? 15 : 0);
    const y = baseY - i * blockH;
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(x, y, w, blockH - 2);
  }
}

function drawColorSwitch(ctx, W, H, t) {
  const colors = ["#EF4444","#F59E0B","#10B981","#3B82F6"];
  const cx = W / 2;
  const cy = H / 2;
  const r = 40;
  ctx.lineWidth = 8;
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = colors[i];
    ctx.beginPath();
    ctx.arc(cx, cy, r - i * 10, t * 2 + i * Math.PI / 2, t * 2 + i * Math.PI / 2 + Math.PI * 1.5);
    ctx.stroke();
  }
  const ballY = cy + Math.sin(t * 4) * 30;
  ctx.fillStyle = colors[Math.floor(t) % 4];
  ctx.beginPath();
  ctx.arc(cx, ballY, 8, 0, Math.PI * 2);
  ctx.fill();
}

function drawGravityFlip(ctx, W, H, t) {
  ctx.fillStyle = "#1E3A8A";
  ctx.fillRect(0, H - 30, W, 30);
  ctx.fillStyle = "#0F172A";
  ctx.fillRect(0, 0, W, 30);
  const ballY = (Math.sin(t * 2) + 1) / 2 * (H - 60) + 30;
  ctx.fillStyle = "#3B82F6";
  ctx.beginPath();
  ctx.arc(40, ballY, 10, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const ox = 100 + i * 80;
    const oh = 30 + Math.sin(t + i) * 10;
    ctx.fillStyle = "#60A5FA";
    ctx.fillRect(ox, H - 30 - oh, 15, oh);
  }
}


function matches(g) {
  if (state.playlist !== "all" && !inPlaylist(g, state.playlist)) return false;
  if (state.genre !== "all" && !g.genres.includes(state.genre)) return false;
  const hay = [g.title, g.developer.name, g.genres.join(" "), tr(g.description)].join(" ").toLowerCase();
  return hay.includes(state.q);
}

const safeImage = (u) => safeUrl(u) || (/^assets\/shots\/[a-z0-9-]+\.png$/.test(u || "") ? u : null);

function media(tag, cls, src) {
  const n = el(tag, cls);
  n.referrerPolicy = "no-referrer";
  if (tag === "img") n.loading = "lazy";
  n.src = src;
  return n;
}

// Video is only downloaded when the visitor hovers or focuses the card.
function addVideo(c, prev, src) {
  let v = null;
  const start = () => {
    if (!v) {
      v = media("video", "shot clip", src);
      v.muted = v.loop = v.playsInline = true;
      v.addEventListener("playing", () => v.classList.add("on"));
      prev.append(v);
    }
    v.play().catch(() => {});
  };
  const stop = () => { if (v) { v.pause(); v.classList.remove("on"); } };
  c.addEventListener("pointerenter", start);
  c.addEventListener("pointerleave", stop);
  c.addEventListener("focusin", start);
  c.addEventListener("focusout", stop);
  prev.append(el("span", "has-video", "▶"));
}

// Release date, else first history entry, else the date it joined the catalog.
const dateOf = (g) => g.releasedAt || (g.history && g.history[0] && g.history[0].date) || g.addedAt || "";
const SORTS = {
  popular: (a, b) => (((state.clicks || {}).all || {})[b.slug] || 0) - (((state.clicks || {}).all || {})[a.slug] || 0) || a.title.localeCompare(b.title),
  newest: (a, b) => dateOf(b).localeCompare(dateOf(a)) || a.title.localeCompare(b.title),
  title: (a, b) => a.title.localeCompare(b.title)
};

// Play counts come from our Worker; without it the curated playlists stay as they are.
const CLICKS = "https://clicks.bayhaqy.my.id";
const RANKED = { "top-week": "week", viral: "all" };
const counts = (id) => {
  const c = state.clicks && state.clicks[RANKED[id]];
  return c && Object.keys(c).length >= 5 ? c : null; // too few games clicked = not a ranking yet
};
const inPlaylist = (g, id) => (counts(id) ? Boolean(counts(id)[g.slug]) : g.playlists.includes(id));

function countPlay(e) {
  const a = e.target.closest("a[data-play]");
  if (!a) return;
  try { navigator.sendBeacon(CLICKS + "/click", a.dataset.play); } catch (err) {}
  if (window.gtag) window.gtag("event", "play_game", { game: a.dataset.play });
}

// Total Play clicks per game, shown to visitors and developers alike.
const playsText = (g) => {
  const all = state.clicks && state.clicks.all;
  return all ? t("plays").replace("{n}", (all[g.slug] || 0).toLocaleString(lang)) : "";
};
const genreName = (x) => (x === "3d" ? "3D" : ((window.ARCADE_GENRES || {})[lang] || {})[x] || x);

// Hero slider: the ten most clicked games, then the latest addition (portals are sites, not games).
function renderFeatured() {
  const games = state.games.filter((g) => !g.genres.includes("portal"));
  const all = (state.clicks && state.clicks.all) || {};
  const top = games.filter((g) => all[g.slug]).sort((a, b) => all[b.slug] - all[a.slug]).slice(0, 10);
  const newest = games.slice().reverse().sort((a, b) => dateOf(b).localeCompare(dateOf(a)))[0];
  const slides = top.map((g, i) => ["#" + (i + 1) + " · " + t("most_played"), g]);
  if (newest && !top.includes(newest)) slides.push([t("newest_game"), newest]);

  const track = el("div", "featured-track");
  track.tabIndex = 0;
  track.append(...slides.map(([label, g], i) => {
    const box = el("article", "featured-card");
    const pic = el("div", "featured-pic");
    pic.style.background = "linear-gradient(135deg, " + g.accent + " 0%, #0F172A 100%)";
    const emoji = () => pic.replaceChildren(el("span", null, g.emoji));
    if (safeImage(g.image)) {
      const img = media("img", "", g.image);
      img.loading = i < 2 ? "eager" : "lazy";
      img.alt = g.title;
      img.addEventListener("error", emoji);
      pic.append(img);
    } else emoji();
    const play = link(g.url, t("play") + (g.type === "external" ? " ↗" : " →"), "btn btn-primary");
    play.dataset.play = g.slug;
    const more = el("button", "btn", t("details"));
    more.type = "button";
    more.addEventListener("click", () => openGame(g.slug));
    const actions = el("div", "featured-actions");
    actions.append(play, more);
    const body = el("div", "featured-body");
    body.append(el("p", "featured-label", label), el("h2", null, g.title),
                el("p", "featured-desc", g.description[lang] || g.description.en),
                el("p", "featured-meta", [t("by").replace("{name}", g.developer.name), playsText(g)].filter(Boolean).join(" · ")),
                actions);
    box.append(pic, body);
    return box;
  }));

  const offset = (s) => s.getBoundingClientRect().left - track.getBoundingClientRect().left;
  const current = () => [...track.children].reduce((best, s, i) => (Math.abs(offset(s)) < Math.abs(offset(track.children[best])) ? i : best), 0);
  const go = (i) => track.scrollBy({ left: offset(track.children[(i + slides.length) % slides.length]), behavior: "smooth" });

  const dots = el("div", "featured-dots");
  dots.append(...slides.map(([label, g], i) => {
    const d = el("button", i ? "" : "on");
    d.type = "button";
    d.setAttribute("aria-label", g.title);
    d.addEventListener("click", () => go(i));
    return d;
  }));
  track.addEventListener("scroll", () => {
    const now = current();
    [...dots.children].forEach((d, i) => d.classList.toggle("on", i === now));
  }, { passive: true });

  const arrows = [["prev", "‹", -1], ["next", "›", 1]].map(([key, glyph, step]) => {
    const b = el("button", "featured-arrow " + key, glyph);
    b.type = "button";
    b.setAttribute("aria-label", t(key));
    b.addEventListener("click", () => go(current() + step));
    return b;
  });
  const stage = el("div", "featured-stage");
  stage.append(track, ...arrows);
  $("featured").replaceChildren(...(slides.length > 1 ? [stage, dots] : [track]));
}

function card(g) {
  const c = el("article", "game-card");
  c.style.setProperty("--card-accent", g.accent);
  c.tabIndex = 0;
  const prev = el("div", "preview");
  prev.style.background = g.previewBg || "linear-gradient(135deg, " + g.accent + " 0%, #0F172A 100%)";
  // Fallback when there is no media (or it fails to load): canvas animation or emoji.
  const fallback = () => {
    if (g.previewBg) {
      const cv = el("canvas", "preview-canvas");
      cv.width = 320; cv.height = 200;
      prev.prepend(cv);
      drawPreview(cv, g.slug);
    } else {
      prev.classList.add("plain");
      prev.prepend(el("span", null, g.emoji));
    }
  };
  if (safeImage(g.image)) {
    // Full picture on top of a blurred copy, so any source ratio fits without cropping.
    const back = media("img", "shot-bg", g.image);
    const img = media("img", "shot", g.image);
    img.alt = g.title;
    img.addEventListener("error", () => { back.remove(); img.remove(); fallback(); });
    prev.append(back, img);
  } else fallback();
  if (safeUrl(g.video)) addVideo(c, prev, g.video);
  prev.append(el("span", "genre-tag", genreName(g.genres[0] || "")));
  const body = el("div", "card-body");
  body.append(el("div", "card-title", g.title),
              el("div", "by", t("by").replace("{name}", g.developer.name)),
              el("div", "card-desc", tr(g.description)));
  const plays = el("div", "plays", playsText(g));
  plays.dataset.plays = g.slug;
  body.append(plays);
  if (g.progressKey) body.append(el("div", "card-progress", progressText(g)));
  const actions = el("div", "card-progress");
  const play = link(g.url, t("play") + (g.type === "external" ? " ↗" : " →"), "play-btn");
  play.dataset.play = g.slug;
  const more = el("button", "filter-chip", t("details"));
  more.type = "button";
  actions.append(play, more);
  body.append(actions);
  c.append(prev, body);
  c.addEventListener("click", (e) => { if (!e.target.closest("a")) openGame(g.slug); });
  c.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target === c) openGame(g.slug); });
  return c;
}

function render() {
  document.querySelectorAll("[data-t]").forEach((n) => {
    // Static strings from our own i18n file; only the title carries markup.
    if (n.dataset.t === "title") n.innerHTML = t("title"); else n.textContent = t(n.dataset.t);
  });
  $("search").placeholder = t("search");
  $("search").setAttribute("aria-label", t("search"));

  const genres = [...new Set(state.games.flatMap((g) => g.genres))].sort();
  $("genre").replaceChildren(new Option(t("all_genres"), "all"), ...genres.map((x) => new Option(genreName(x), x)));
  $("genre").value = state.genre;
  $("genre").setAttribute("aria-label", t("genres"));
  $("sort").replaceChildren(new Option(t("sort_newest"), "newest"), new Option(t("sort_popular"), "popular"), new Option(t("sort_title"), "title"));
  $("sort").value = state.sort;
  $("sort").setAttribute("aria-label", t("sort"));

  $("playlistBar").replaceChildren(...[{ id: "all" }, ...state.playlists].map((p) => {
    const b = el("button", "filter-chip" + (state.playlist === p.id ? " active" : ""),
                 p.id === "all" ? t("all") : tr(p.name));
    b.type = "button";
    b.addEventListener("click", () => { state.playlist = p.id; render(); });
    return b;
  }));
  renderFeatured();
  renderGrid();
}

function renderGrid() {
  const ranked = state.sort === "newest" ? counts(state.playlist) : null;
  const list = state.games.filter(matches).sort(ranked ? (a, b) => (ranked[b.slug] || 0) - (ranked[a.slug] || 0) || a.title.localeCompare(b.title) : SORTS[state.sort]);
  $("gamesGrid").replaceChildren(...(list.length ? list.map(card) : [el("p", null, t("empty"))]));
}

function openGame(slug, push = true) {
  const g = state.games.find((x) => x.slug === slug);
  if (!g) return;
  const d = $("dialog");
  const dl = el("dl");
  const row = (label, value) => { if (value) { const dd = el("dd"); dd.append(value); dl.append(el("dt", null, label), dd); } };
  row(t("developer"), link(g.developer.url, g.developer.name));
  row(t("type"), t(g.type === "external" ? "external" : "hosted"));
  row(t("genres"), g.genres.map(genreName).join(", "));
  if (state.clicks) row(t("plays_label"), (state.clicks.all[g.slug] || 0).toLocaleString(lang));
  row(t("source"), g.source && link(g.source, g.source));
  row(t("license"), g.license && link(g.license, g.license));
  row(t("released"), g.releasedAt);
  row(t("added"), g.addedAt);
  row(t("history"), (g.history || []).map((h) => h.date + " — " + h.note).join("; "));
  const actions = el("div", "dialog-actions");
  const close = el("button", "btn", t("close"));
  close.type = "button";
  close.addEventListener("click", () => d.close());
  const go = link(g.url, t("play"), "btn btn-primary");
  go.dataset.play = g.slug;
  const shareBtn = el("button", "btn", t("share"));
  shareBtn.type = "button";
  shareBtn.addEventListener("click", () => window.arcadeShare(location.origin + "/games/?game=" + encodeURIComponent(g.slug), g.title));
  actions.append(go, shareBtn, close);
  d.replaceChildren(el("h3", null, g.emoji + " " + g.title), el("p", null, tr(g.description)), dl, actions);
  if (!d.open) d.showModal();
  if (push) history.replaceState(null, "", "?game=" + encodeURIComponent(g.slug));
}

document.addEventListener("click", countPlay);
document.addEventListener("auxclick", (e) => { if (e.button === 1) countPlay(e); });
fetch(CLICKS + "/top")
  .then((r) => (r.ok ? r.json() : null))
  .then((c) => { state.clicks = c; if (state.games.length) { renderFeatured(); renderGrid(); } })
  .catch(() => {});

// Hide the floating shortcut once the support block itself is on screen.
if (window.IntersectionObserver) {
  new IntersectionObserver(([e]) => document.querySelectorAll(".support-fab, .share-fab").forEach((b) => b.classList.toggle("away", e.isIntersecting))).observe($("support"));
}

const qris = $("qrisDialog");
$("qrisButton").addEventListener("click", () => qris.showModal());
qris.addEventListener("click", () => qris.close()); // tap anywhere to dismiss

$("dialog").addEventListener("close", () => history.replaceState(null, "", location.pathname));
$("search").addEventListener("input", (e) => { state.q = e.target.value.trim().toLowerCase(); renderGrid(); });
$("sort").addEventListener("change", (e) => { state.sort = e.target.value; renderGrid(); });
$("genre").addEventListener("change", (e) => { state.genre = e.target.value; renderGrid(); });
document.addEventListener("langchange", (e) => {
  lang = e.detail.lang;
  render();
  if ($("dialog").open) openGame(new URLSearchParams(location.search).get("game"), false);
});
window.addEventListener("focus", () => { if (state.games.length) renderGrid(); });

fetch("/games/games.json", { cache: "no-cache" })
  .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
  .then((data) => {
    state.games = data.games;
    state.playlists = data.playlists;
    lang = document.documentElement.getAttribute("lang") || lang;
    render();
    openGame(new URLSearchParams(location.search).get("game"), false);
  })
  .catch(() => { $("gamesGrid").textContent = t("error"); });
})();
