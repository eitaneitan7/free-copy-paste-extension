/*
 * Free Copy/Paste — MAIN-world content script (runs at document_start).
 *
 * Defeats the common ways sites block copy/paste/selection:
 *   0. Neuter preventDefault() for these events (timing-independent: even a
 *      blocker that registered before us can no longer cancel the action).
 *   1. Kill the relevant events in the CAPTURE phase before page handlers run.
 *   2. Drop any new listeners the page tries to register for those events.
 *   3. Null out inline on* handlers (and keep nulling them, since pages reset them).
 *   4. Force user-select via injected CSS.
 *
 * Everything is wrapped defensively so a failure never breaks the page.
 */
(function () {
  "use strict";

  // Events used to block copying / selection / context menu.
  var BLOCKED = [
    "copy",
    "cut",
    "paste",
    "contextmenu",
    "selectstart",
    "dragstart"
  ];
  var BLOCKED_SET = Object.create(null);
  for (var i = 0; i < BLOCKED.length; i++) BLOCKED_SET[BLOCKED[i]] = true;

  function isBlocked(evt) {
    try {
      return !!(evt && typeof evt.type === "string" && BLOCKED_SET[evt.type.toLowerCase()]);
    } catch (_) {
      return false;
    }
  }

  // --- 0. Timing-independent: make preventDefault() a no-op for these events ---
  // This is the key defense against blockers (e.g. Teams web) that registered
  // their paste/copy listeners BEFORE our script ran. Even when their handler
  // fires and calls e.preventDefault(), the browser's default action proceeds.
  try {
    var EP = Event.prototype;
    var origPreventDefault = EP.preventDefault;
    EP.preventDefault = function () {
      if (isBlocked(this)) return; // ignore attempts to cancel clipboard/selection events
      return origPreventDefault.apply(this, arguments);
    };
    try {
      EP.preventDefault.toString = function () { return origPreventDefault.toString(); };
    } catch (_) {}

    // Some blockers use the legacy `event.returnValue = false` instead of preventDefault().
    var rvDesc = Object.getOwnPropertyDescriptor(EP, "returnValue");
    if (rvDesc && rvDesc.set && rvDesc.configurable) {
      var origRvSet = rvDesc.set;
      Object.defineProperty(EP, "returnValue", {
        configurable: true,
        enumerable: rvDesc.enumerable,
        get: rvDesc.get,
        set: function (v) {
          if (v === false && isBlocked(this)) return; // ignore the cancel
          return origRvSet.call(this, v);
        }
      });
    }
  } catch (_) {}

  // --- 1. Capture-phase killers: stop the page's handlers from ever seeing the event ---
  try {
    var stop = function (e) {
      // Capture phase + stopImmediatePropagation means page-level listeners
      // (bubbling or capturing, attached later) never fire. We do NOT
      // preventDefault, so the browser's own copy/paste still works.
      try { e.stopImmediatePropagation(); } catch (_) {}
    };
    for (var j = 0; j < BLOCKED.length; j++) {
      try {
        document.addEventListener(BLOCKED[j], stop, true);
        window.addEventListener(BLOCKED[j], stop, true);
      } catch (_) {}
    }
  } catch (_) {}

  // --- 2. Drop page attempts to register blockers ---
  try {
    var origAdd = EventTarget.prototype.addEventListener;
    if (typeof origAdd === "function") {
      EventTarget.prototype.addEventListener = function (type, listener, options) {
        // Silently ignore listeners for blocked event types; pass everything else through.
        if (typeof type === "string" && BLOCKED_SET[type.toLowerCase()]) {
          return;
        }
        return origAdd.apply(this, arguments);
      };
      // Keep the override hard to undo / detect.
      try {
        EventTarget.prototype.addEventListener.toString = function () {
          return origAdd.toString();
        };
      } catch (_) {}
    }
  } catch (_) {}

  // --- 3. Null out inline handlers, repeatedly ---
  function clearInline() {
    var targets = [document, document.documentElement, document.body];
    for (var k = 0; k < targets.length; k++) {
      var t = targets[k];
      if (!t) continue;
      try {
        t.oncopy = null;
        t.oncut = null;
        t.onpaste = null;
        t.oncontextmenu = null;
        t.onselectstart = null;
        t.ondragstart = null;
        t.onmousedown = t.onmousedown; // leave mousedown alone (don't break UIs)
      } catch (_) {}
    }
  }

  // --- 4. Force selection via CSS ---
  function injectStyle() {
    try {
      var id = "__free_copy_paste_style__";
      if (document.getElementById(id)) return;
      var style = document.createElement("style");
      style.id = id;
      style.textContent =
        "*, *::before, *::after {" +
        "  user-select: text !important;" +
        "  -webkit-user-select: text !important;" +
        "  -moz-user-select: text !important;" +
        "  -ms-user-select: text !important;" +
        "  -webkit-touch-callout: default !important;" +
        "}";
      (document.head || document.documentElement).appendChild(style);
    } catch (_) {}
  }

  function apply() {
    clearInline();
    injectStyle();
  }

  apply();

  try {
    document.addEventListener("DOMContentLoaded", apply, true);
  } catch (_) {}

  // Pages may re-assign inline handlers or strip our style after load.
  // A light recurring pass keeps things unblocked without noticeable cost.
  try {
    var ticks = 0;
    var iv = setInterval(function () {
      apply();
      if (++ticks > 40) clearInterval(iv); // ~20s of guarding is plenty
    }, 500);
  } catch (_) {}
})();
