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

// 5. "Add to Home Screen" on phones (components/install.py). Works out the
//    platform, shows the matching steps once the app has been open a moment,
//    and stays away for two weeks after "Not now". Never inside the installed app.
(function () {
  var KEY = "hl_install_later";
  var WAIT_DAYS = 14;
  var ua = navigator.userAgent;
  var android = /Android/.test(ua);
  // iPadOS Safari says "Macintosh"; a touch screen gives it away.
  var ios = !android && (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
  var installed = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  var prompt = null;

  function later() {
    try {
      var at = parseInt(localStorage.getItem(KEY) || "0", 10);
      return Date.now() - at < WAIT_DAYS * 86400000;
    } catch (e) {
      return true;
    }
  }

  function platform() {
    if (ios) return /CriOS|FxiOS|EdgiOS/.test(ua) ? "ios-other" : "ios";
    if (android) return prompt ? "android-native" : "android";
    return "";
  }

  function show() {
    var kind = platform();
    if (!kind || installed || later() || !document.querySelector(".shell")) return;
    document.documentElement.setAttribute("data-install", kind);
  }

  function hide() {
    document.documentElement.removeAttribute("data-install");
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch (e) {}
  }

  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    prompt = event;
    if (document.documentElement.getAttribute("data-install") === "android") {
      document.documentElement.setAttribute("data-install", "android-native");
    }
  });
  window.addEventListener("appinstalled", function () {
    installed = true;
    document.documentElement.removeAttribute("data-install");
  });

  document.addEventListener("click", function (event) {
    if (event.target.closest("[data-install-close]")) {
      hide();
    } else if (event.target.closest("[data-install-go]") && prompt) {
      prompt.prompt();
      prompt.userChoice.finally(function () {
        prompt = null;
        hide();
      });
    }
  });

  window.addEventListener("load", function () {
    setTimeout(show, 6000); // after the page has settled, not over the first look
  });
})();

// 6. Google Calendar sync while the app is open: every few seconds the hidden
//    #hl-tick button asks the server to push the plan's changes and, now and
//    then, to pull changes made in Google Calendar (AppState.calendar_tick).
setInterval(function () {
  var shell = document.querySelector(".shell");
  if (document.hidden || !shell || shell.getAttribute("data-gcal") !== "true") return;
  var tick = document.getElementById("hl-tick");
  if (tick) tick.click();
}, 8000);
