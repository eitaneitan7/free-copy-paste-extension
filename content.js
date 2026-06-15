/*
 * Free Copy/Paste — MAIN-world content script (runs at document_start).
 *
 * How it unblocks, by event type:
 *
 *   CLIPBOARD events (copy / cut / paste): blockers attach their handler to
 *   window / document (a page-wide "cancel all pastes"), while rich editors
 *   (Teams, Outlook, etc.) attach their *real* paste handler to the editable
 *   ELEMENT. So we drop clipboard listeners ONLY when they target window or
 *   document — killing the blocker at the source, exactly like deleting it in
 *   DevTools — and we leave element-level listeners alone so paste still
 *   inserts. We never let the blocker run, so there is no "org doesn't allow"
 *   popup.
 *
 *   SELECTION/MENU events (contextmenu / selectstart / dragstart): no editor
 *   functionality rides on these, so we drop them everywhere and also kill any
 *   that slipped in via the capture phase.
 *
 *   Plus: null inline on* blockers, and force user-select via CSS.
 *
 * Everything is wrapped defensively so a failure never breaks the page.
 */
(function () {
  "use strict";

  // Clipboard blockers live on window/document; editor inserters live on the element.
  var CLIPBOARD = ["copy", "cut", "paste"];
  // Fully suppressed everywhere — nothing legitimate depends on these.
  var AGGRESSIVE = ["contextmenu", "selectstart", "dragstart"];

  var CLIPBOARD_SET = Object.create(null);
  for (var c = 0; c < CLIPBOARD.length; c++) CLIPBOARD_SET[CLIPBOARD[c]] = true;
  var AGGRESSIVE_SET = Object.create(null);
  for (var a = 0; a < AGGRESSIVE.length; a++) AGGRESSIVE_SET[AGGRESSIVE[a]] = true;

  // Is this target a "page-wide" object where blockers attach (not an editor element)?
  function isPageWide(target) {
    try {
      return (
        target === window ||
        target === document ||
        target === document.documentElement ||
        (document.body && target === document.body)
      );
    } catch (_) {
      return false;
    }
  }

  // --- 1. Intercept registration: drop blockers, keep editor handlers ---
  try {
    var origAdd = EventTarget.prototype.addEventListener;
    if (typeof origAdd === "function") {
      EventTarget.prototype.addEventListener = function (type, listener, options) {
        try {
          var t = typeof type === "string" ? type.toLowerCase() : "";
          // Selection / menu blockers: drop wherever they attach.
          if (AGGRESSIVE_SET[t]) return;
          // Clipboard blockers: drop ONLY on window/document/html/body.
          // Editor handlers on the editable element pass through untouched.
          if (CLIPBOARD_SET[t] && isPageWide(this)) return;
        } catch (_) {}
        return origAdd.apply(this, arguments);
      };
      try {
        EventTarget.prototype.addEventListener.toString = function () {
          return origAdd.toString();
        };
      } catch (_) {}
    }
  } catch (_) {}

  // --- 2. Capture-phase kill for selection/menu (covers anything pre-registered) ---
  try {
    var stop = function (e) {
      try { e.stopImmediatePropagation(); } catch (_) {}
    };
    for (var j = 0; j < AGGRESSIVE.length; j++) {
      try {
        // Use the original addEventListener so our own listeners aren't dropped.
        (origAdd || EventTarget.prototype.addEventListener).call(document, AGGRESSIVE[j], stop, true);
        (origAdd || EventTarget.prototype.addEventListener).call(window, AGGRESSIVE[j], stop, true);
      } catch (_) {}
    }
  } catch (_) {}

  // --- 3. Null out inline blockers on the page-wide objects, repeatedly ---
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
    (origAdd || EventTarget.prototype.addEventListener).call(document, "DOMContentLoaded", apply, true);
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
