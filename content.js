/*
 * Free Copy/Paste — MAIN-world content script (runs at document_start).
 *
 * Strategy depends on the event type:
 *
 *   CLIPBOARD events (copy / cut / paste): be GENTLE. Rich editors (Teams,
 *   Outlook, etc.) use their OWN copy/paste listeners to move text in and out
 *   of the editor — if we drop or stop those, paste silently does nothing.
 *   So for these we ONLY neuter preventDefault()/returnValue, which defangs a
 *   blocker (it can no longer cancel the action) while leaving the editor's
 *   real handler free to insert the pasted content. This mimics manually
 *   deleting just the *blocking* listener in DevTools.
 *
 *   SELECTION/MENU events (contextmenu / selectstart / dragstart): be
 *   AGGRESSIVE. There is no legitimate "inserter" to protect, so we kill them
 *   in the capture phase and drop any listeners the page tries to register.
 *
 *   Plus: null inline on* blockers, and force user-select via CSS.
 *
 * Everything is wrapped defensively so a failure never breaks the page.
 */
(function () {
  "use strict";

  // All events we touch (preventDefault is neutered for every one of these).
  var BLOCKED = ["copy", "cut", "paste", "contextmenu", "selectstart", "dragstart"];
  // Subset we fully suppress (safe to kill — no editor functionality rides on these).
  var AGGRESSIVE = ["contextmenu", "selectstart", "dragstart"];

  var BLOCKED_SET = Object.create(null);
  for (var i = 0; i < BLOCKED.length; i++) BLOCKED_SET[BLOCKED[i]] = true;
  var AGGRESSIVE_SET = Object.create(null);
  for (var a = 0; a < AGGRESSIVE.length; a++) AGGRESSIVE_SET[AGGRESSIVE[a]] = true;

  function isBlocked(evt) {
    try {
      return !!(evt && typeof evt.type === "string" && BLOCKED_SET[evt.type.toLowerCase()]);
    } catch (_) {
      return false;
    }
  }

  // --- 0. Timing-independent: make preventDefault() a no-op for these events ---
  // This is the core unblock. Even a blocker that registered BEFORE our script
  // ran can no longer cancel the copy/paste — and because we do NOT stop the
  // event, the page's own (editor) handlers still run and insert the content.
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

    // Some blockers use the legacy `event.returnValue = false` instead.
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

  // --- 1. Capture-phase kill, AGGRESSIVE events only ---
  try {
    var stop = function (e) {
      try { e.stopImmediatePropagation(); } catch (_) {}
    };
    for (var j = 0; j < AGGRESSIVE.length; j++) {
      try {
        document.addEventListener(AGGRESSIVE[j], stop, true);
        window.addEventListener(AGGRESSIVE[j], stop, true);
      } catch (_) {}
    }
  } catch (_) {}

  // --- 2. Drop page attempts to register blockers, AGGRESSIVE events only ---
  // NOTE: we deliberately do NOT drop copy/cut/paste listeners — doing so would
  // remove rich editors' own clipboard handlers and break paste.
  try {
    var origAdd = EventTarget.prototype.addEventListener;
    if (typeof origAdd === "function") {
      EventTarget.prototype.addEventListener = function (type, listener, options) {
        if (typeof type === "string" && AGGRESSIVE_SET[type.toLowerCase()]) {
          return; // silently ignore selection/menu blockers
        }
        return origAdd.apply(this, arguments);
      };
      try {
        EventTarget.prototype.addEventListener.toString = function () {
          return origAdd.toString();
        };
      } catch (_) {}
    }
  } catch (_) {}

  // --- 3. Null out inline handlers, repeatedly (cheap-site blockers) ---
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
  try {
    var ticks = 0;
    var iv = setInterval(function () {
      apply();
      if (++ticks > 40) clearInterval(iv); // ~20s of guarding is plenty
    }, 500);
  } catch (_) {}
})();
