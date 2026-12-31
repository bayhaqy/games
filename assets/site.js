"use strict";
// Visit counter, visitors online now, visitor country (for the language) and sharing.
(function () {
  const API = "https://clicks.bayhaqy.my.id";
  const $ = (id) => document.getElementById(id);
  const lang = () => document.documentElement.getAttribute("lang") || "en";
  const t = (k) => (window.ARCADE_I18N[lang()] || window.ARCADE_I18N.en)[k] || window.ARCADE_I18N.en[k];
  const store = (k, v) => {
    try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch (e) { return null; }
  };
  let visits = null, since = null, online = 0;

  function paint() {
    const parts = [];
    if (visits) {
      const day = new Date(since + "T00:00:00Z").toLocaleDateString(lang(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
      parts.push("👥 " + t("visits").replace("{n}", visits.toLocaleString(lang())).replace("{d}", day));
    }
    if (online) parts.push("🟢 " + t("online").replace("{n}", online.toLocaleString(lang())));
    $("siteStats").textContent = parts.join("  ·  ");
    $("siteStats").hidden = !parts.length;
  }

  // One visit per browser per day; no cookie, and the server stores only a daily total.
  const today = new Date().toISOString().slice(0, 10);
  const first = store("bayhaqy-games-visit") !== today;
  fetch(API + "/visit", { method: "POST", body: first ? "1" : "0" })
    .then((r) => (r.ok ? r.json() : null))
    .then((v) => {
      if (!v) return;
      store("bayhaqy-games-visit", today);
      visits = v.total;
      since = v.since;
      if (v.country) {
        store("bayhaqy-games-country", v.country);
        document.dispatchEvent(new CustomEvent("country", { detail: v.country }));
      }
      paint();
    })
    .catch(() => {});

  // "Online now": a socket that is open only while this tab is visible.
  let id = store("bayhaqy-games-visitor");
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
    store("bayhaqy-games-visitor", id);
  }
  let socket = null, retry = 0;
  function connect() {
    clearTimeout(retry);
    if (socket || document.hidden || !window.WebSocket) return;
    const ws = new WebSocket(API.replace("https", "wss") + "/live?id=" + id);
    socket = ws;
    ws.onmessage = (e) => { online = Number(e.data) || 0; paint(); };
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null;
      online = 0;
      paint();
      retry = setTimeout(connect, 30000);
    };
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) return connect();
    clearTimeout(retry);
    if (socket) { const ws = socket; socket = null; ws.close(); }
  });
  connect();
  document.addEventListener("langchange", paint);

  // Phone share sheet where available, otherwise links plus copy.
  function share(url, title) {
    if (navigator.share) return void navigator.share({ title, url }).catch(() => {});
    const u = encodeURIComponent(url), x = encodeURIComponent(title);
    const sheet = $("sheet");
    const h = document.createElement("h3");
    h.textContent = t("share");
    const actions = document.createElement("div");
    actions.className = "dialog-actions";
    [["WhatsApp", "https://wa.me/?text=" + x + "%20" + u], ["Telegram", "https://t.me/share/url?url=" + u + "&text=" + x],
     ["Facebook", "https://www.facebook.com/sharer/sharer.php?u=" + u], ["X", "https://twitter.com/intent/tweet?url=" + u + "&text=" + x]]
      .forEach(([name, href]) => {
        const a = document.createElement("a");
        a.className = "btn";
        a.href = href;
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = name;
        actions.append(a);
      });
    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "btn btn-primary";
    copy.textContent = t("copy_link");
    copy.onclick = () => navigator.clipboard.writeText(url).then(() => { copy.textContent = t("copied"); });
    const close = document.createElement("button");
    close.type = "button";
    close.className = "btn";
    close.textContent = t("close");
    close.onclick = () => sheet.close();
    actions.append(copy, close);
    sheet.replaceChildren(h, actions);
    sheet.showModal();
  }
  window.arcadeShare = share;
  document.querySelectorAll("[data-share]").forEach((b) => b.addEventListener("click", () => share(location.origin + "/games/", "Bayhaqy Games")));
})();
