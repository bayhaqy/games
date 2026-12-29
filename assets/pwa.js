"use strict";
// Install button: native prompt where supported, short instructions elsewhere.
(function () {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/games/sw.js").catch(() => {});
  const btn = document.getElementById("installApp");
  const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if (!btn || installed) return;
  let deferred = null;
  btn.hidden = false;
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; btn.hidden = false; });
  addEventListener("appinstalled", () => { btn.hidden = true; });
  btn.addEventListener("click", async () => {
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice;
      deferred = null;
      return;
    }
    const lang = document.documentElement.getAttribute("lang") || "en";
    const t = window.ARCADE_I18N[lang] || window.ARCADE_I18N.en;
    alert(/iphone|ipad|ipod/i.test(navigator.userAgent) ? t.install_ios : t.install_help);
  });
})();
