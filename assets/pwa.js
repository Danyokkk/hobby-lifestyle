// Browser-side helpers. Loaded once on every page.

// 1. Register the service worker so the app can be installed and opens offline.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("/sw.js").catch(function () {
      // No service worker (private window, http on a LAN address): the app still works.
    });
  });
}

// 2. Speech to text for "Talk to your planner".
// Resolves with what was heard, "" if nothing, null if the browser cannot do it,
// or "error:<reason>" (e.g. microphone permission denied).
window.hlListen = function (lang) {
  return new Promise(function (resolve) {
    var Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      resolve(null);
      return;
    }
    var done = false;
    var finish = function (value) {
      if (!done) {
        done = true;
        resolve(value);
      }
    };
    var rec = new Recognition();
    rec.lang = lang || navigator.language || "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = function (event) {
      finish(event.results[0][0].transcript);
    };
    rec.onerror = function (event) {
      finish("error:" + event.error);
    };
    rec.onend = function () {
      finish("");
    };
    rec.start();
  });
};

// 3. Escape closes the open panel (quick tour, session, Hobby Assistant),
//    the same as tapping its close button.
document.addEventListener("keydown", function (event) {
  if (event.key !== "Escape") return;
  var sheets = document.querySelectorAll(".sheet");
  var top = sheets[sheets.length - 1];
  var close = top && top.querySelector(":scope > .between .icon-btn");
  if (close) close.click();
});

// 4. The Hobby Assistant chat follows the newest message as it streams in.
new MutationObserver(function () {
  var convo = document.querySelector(".sheet .convo");
  if (convo) convo.scrollTop = convo.scrollHeight;
}).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
