// Small animations with GSAP (assets/vendor/gsap.min.js, v3.15.1).
// Everything here is decoration: if GSAP fails to load or the visitor asks
// for reduced motion, the app works exactly the same without it.
//
// Order on a page change: the page title, then cards top to bottom, each
// 25 ms after the one above (never more than 0.18 s in all), so a page is
// complete in about half a second. The top bar,
// sheets and the celebration are left alone: they stay put or have their
// own CSS choreography (styles.css), so nothing moves twice.
(function () {
  "use strict";
  if (!window.gsap) return;
  var gsap = window.gsap;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  // 1. Content slides in softly when it appears. Each element animates once.
  var ENTER = ".page-head, .profile-hero, .card, .session, .list-row, .role, .metric, .note, .voice, .day";
  var OWN_MOTION = ".sheet, .celebrate, .install, .topbar";
  var seen = new WeakSet();
  var queue = [];
  var scheduled = false;

  function wanted(el) {
    return !seen.has(el) && !el.closest(OWN_MOTION);
  }

  function collect(node) {
    if (node.nodeType !== 1) return;
    if (node.matches(ENTER) && wanted(node)) queue.push(node);
    node.querySelectorAll(ENTER).forEach(function (el) {
      if (wanted(el)) queue.push(el);
    });
  }

  function flush() {
    scheduled = false;
    var items = queue.filter(function (el) { return el.isConnected && !seen.has(el); });
    queue = [];
    if (!items.length) return;
    items.forEach(function (el) { seen.add(el); });
    gsap.from(items, {
      y: 8,
      opacity: 0,
      duration: 0.3,
      ease: "power2.out",
      stagger: { amount: Math.min(0.18, items.length * 0.025) },
      clearProps: "transform,opacity",
    });
  }

  new MutationObserver(function (mutations) {
    mutations.forEach(function (m) { m.addedNodes.forEach(collect); });
    if (queue.length && !scheduled) {
      scheduled = true;
      requestAnimationFrame(flush);
    }
  }).observe(document.documentElement, { childList: true, subtree: true });

  // 2. Buttons that finish something get a quick, springy press.
  //    Marking a session done also throws a small ring of sparks.
  document.addEventListener("click", function (event) {
    var button = event.target.closest(".done-btn, .btn-primary, .voice");
    if (!button) return;
    gsap.fromTo(button, { scale: 0.92 }, { scale: 1, duration: 0.5, ease: "back.out(3)", clearProps: "transform" });
    if (button.classList.contains("done-btn") && !button.classList.contains("is-done")) sparks(button);
  });

  function sparks(button) {
    var box = button.getBoundingClientRect();
    var x = box.left + box.width / 2;
    var y = box.top + box.height / 2;
    var colors = ["#ff5a1f", "#ff9a1f", "#ffd65a"];
    for (var i = 0; i < 10; i++) {
      var dot = document.createElement("span");
      dot.className = "done-spark";
      dot.style.cssText = "position:fixed;z-index:60;pointer-events:none;width:7px;height:7px;border-radius:50%;" +
        "left:" + x + "px;top:" + y + "px;background:" + colors[i % 3];
      document.body.appendChild(dot);
      var angle = (Math.PI * 2 * i) / 10;
      var reach = 34 + (i % 3) * 10;
      gsap.to(dot, {
        x: Math.cos(angle) * reach,
        y: Math.sin(angle) * reach,
        scale: 0.2,
        opacity: 0,
        duration: 0.6,
        ease: "power2.out",
        onComplete: dot.remove.bind(dot),
      });
    }
  }

  // 3. The streak flame in the top bar pops when the number goes up.
  //    (The flicker itself is CSS, on .flame.is-lit.)
  var lastStreak = null;
  function watchStreak() {
    var count = document.querySelector(".streak-count");
    var flame = document.querySelector(".streak-pill .flame");
    if (!count || !flame) return;
    var value = parseInt(count.textContent, 10);
    if (lastStreak !== null && value > lastStreak) {
      gsap.fromTo(flame, { scale: 0.5, rotate: -14 }, { scale: 1, rotate: 0, duration: 0.8, ease: "elastic.out(1, 0.4)" });
      gsap.fromTo(count, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: "power2.out" });
    }
    lastStreak = value;
  }

  // 4. The streak pop-up counts up to the streak as it opens.
  var counted = new WeakSet();
  function countUp() {
    document.querySelectorAll("[data-count-up]").forEach(function (el) {
      if (counted.has(el)) return;
      counted.add(el);
      var end = parseInt(el.textContent, 10);
      if (!(end > 1)) return;
      var state = { n: 0 };
      gsap.to(state, {
        n: end,
        duration: Math.min(0.9, 0.3 + end / 200),
        delay: 0.15,
        ease: "power2.out",
        onUpdate: function () { el.textContent = String(Math.round(state.n)); },
        onComplete: function () { el.textContent = String(end); },
      });
    });
  }

  new MutationObserver(function () {
    watchStreak();
    countUp();
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  // 5. Progress bars fill from the left the first time they appear.
  new MutationObserver(function (mutations) {
    mutations.forEach(function (m) {
      m.addedNodes.forEach(function (node) {
        if (node.nodeType !== 1 || !node.querySelectorAll) return;
        var bars = node.matches(".progress > div") ? [node] : node.querySelectorAll(".progress > div");
        bars.forEach(function (bar) {
          gsap.from(bar, { scaleX: 0, transformOrigin: "left center", duration: 0.9, ease: "power3.out", clearProps: "transform" });
        });
      });
    });
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
