// The streak clock, in the user's own time zone.
// Today ends at local midnight. In the last few hours (data-risk-hours, set
// by the admin) while nothing is done yet, the page gets .streak-risk: the
// fire freezes over and every [data-countdown] shows the time left.
(function () {
  "use strict";

  function shell() {
    return document.querySelector(".shell");
  }

  function left() {
    var now = new Date();
    var midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return Math.max(0, midnight - now);
  }

  function format(ms, lang, long) {
    var minutes = Math.ceil(ms / 60000);
    var h = Math.floor(minutes / 60);
    var m = minutes % 60;
    var ru = lang === "ru";
    if (!long) return h + (ru ? "ч " : "h ") + m + (ru ? "м" : "m");
    return h + (ru ? " ч " : " h ") + m + (ru ? " мин" : " min");
  }

  var lastDay = new Date().toDateString();

  function tick() {
    var root = shell();
    if (!root) return;
    var ms = left();
    var done = root.getAttribute("data-today-done") === "true";
    var hours = parseFloat(root.getAttribute("data-risk-hours") || "4");
    var lang = root.getAttribute("data-lang") || "en";
    root.classList.toggle("streak-risk", !done && ms <= hours * 3600000);
    document.querySelectorAll("[data-countdown]").forEach(function (el) {
      var text = format(ms, lang, el.getAttribute("data-countdown") === "long");
      if (el.textContent !== text) el.textContent = text;
    });
    // A new day began while the app was open: reload so the streak rolls over.
    var today = new Date().toDateString();
    if (today !== lastDay) {
      lastDay = today;
      window.location.reload();
    }
  }

  setInterval(tick, 15000);
  new MutationObserver(function () {
    clearTimeout(tick._t);
    tick._t = setTimeout(tick, 50);
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true,
    attributeFilter: ["data-today-done", "data-lang"] });
  document.addEventListener("visibilitychange", tick);
  tick();
})();
