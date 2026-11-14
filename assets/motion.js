// Small, smooth animations with GSAP (assets/vendor/gsap.min.js, v3.15.1).
// Everything here is decoration: if GSAP fails to load or the visitor asks
// for reduced motion, the app works exactly the same without it.
(function () {
  "use strict";
  if (!window.gsap) return;
  var gsap = window.gsap;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduce.matches) return;

  // 1. Content slides in softly when it appears (page change, data loaded,
  //    new chat message). Each element animates once.
  var ENTER = ".page-head, .topbar, .card, .session, .list-row, .role, .metric, .note, .voice, .day, .bubble, .tutorial-step";
  var seen = new WeakSet();
  var queue = [];
  var scheduled = false;

  function collect(node) {
    if (node.nodeType !== 1) return;
    if (node.matches(ENTER) && !seen.has(node)) queue.push(node);
    node.querySelectorAll(ENTER).forEach(function (el) {
      if (!seen.has(el)) queue.push(el);
    });
  }

  function flush() {
    scheduled = false;
    var items = queue.filter(function (el) { return el.isConnected && !seen.has(el); });
    queue = [];
    if (!items.length) return;
    items.forEach(function (el) { seen.add(el); });
    gsap.from(items, {
      y: 14,
      opacity: 0,
      duration: 0.5,
      ease: "power3.out",
      stagger: { amount: Math.min(0.35, items.length * 0.035) },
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

  // 2. Sheets keep their CSS rise/pop (centred with a transform on desktop).

  // 3. Done: a quick, springy press.
  document.addEventListener("click", function (event) {
    var button = event.target.closest(".done-btn, .btn-primary, .voice");
    if (!button) return;
    gsap.fromTo(button, { scale: 0.92 }, { scale: 1, duration: 0.5, ease: "back.out(3)", clearProps: "transform" });
  });

  // 4. The streak fire pops when the number goes up, and flickers gently while lit.
  var lastStreak = null;
  function watchFire() {
    var count = document.querySelector(".streak-count");
    var fire = document.querySelector(".streak-pill .fire");
    if (!count || !fire) return;
    var value = parseInt(count.textContent, 10);
    if (lastStreak !== null && value > lastStreak) {
      gsap.fromTo(fire, { scale: 0.6, rotate: -12 }, { scale: 1, rotate: 0, duration: 0.7, ease: "elastic.out(1, 0.4)" });
      gsap.fromTo(count, { y: 8, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: "power2.out" });
    }
    lastStreak = value;
    if (fire.classList.contains("lit") && !fire._flicker) {
      fire._flicker = gsap.to(fire, { scale: 1.08, duration: 0.9, ease: "sine.inOut", yoyo: true, repeat: -1 });
    } else if (!fire.classList.contains("lit") && fire._flicker) {
      fire._flicker.kill();
      fire._flicker = null;
      gsap.set(fire, { clearProps: "transform" });
    }
  }
  new MutationObserver(watchFire).observe(document.documentElement, {
    childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["class"],
  });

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
