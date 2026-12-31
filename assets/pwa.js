"use strict";
// Install button: native prompt where the browser offers it, clear steps everywhere else.
(function () {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/games/sw.js").catch(() => {});
  const btn = document.getElementById("installApp");
  const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (!btn || installed) return;
  let deferred = window.__installPrompt || null;
  btn.hidden = false;
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; btn.hidden = false; });
  addEventListener("appinstalled", () => { btn.hidden = true; });
  btn.addEventListener("click", async () => {
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice;
      deferred = null;
      window.__installPrompt = null;
      return;
    }
    const lang = document.documentElement.getAttribute("lang") || "en";
    const t = window.ARCADE_I18N[lang] || window.ARCADE_I18N.en;
    const ua = navigator.userAgent;
    const inApp = /FBAN|FBAV|Instagram|Line\/|WhatsApp|Telegram|TikTok|; wv\)/i.test(ua);
    const android = /android/i.test(ua);
    const sheet = document.getElementById("sheet");
    const h = document.createElement("h3");
    h.textContent = t.install;
    const p = document.createElement("p");
    p.textContent = inApp ? t.install_inapp : /iphone|ipad|ipod/i.test(ua) ? t.install_ios : android ? t.install_android : t.install_help;
    const actions = document.createElement("div");
    actions.className = "dialog-actions";
    if (inApp && android) {
      const a = document.createElement("a");
      a.className = "btn btn-primary";
      a.href = "intent://bayhaqy.my.id/games/#Intent;scheme=https;package=com.android.chrome;end";
      a.textContent = t.open_chrome;
      actions.append(a);
    }
    const close = document.createElement("button");
    close.type = "button";
    close.className = "btn";
    close.textContent = t.close;
    close.onclick = () => sheet.close();
    actions.append(close);
    sheet.replaceChildren(h, p, actions);
    sheet.showModal();
  });
})();
