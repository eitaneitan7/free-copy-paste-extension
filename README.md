# Free Copy/Paste

A tiny Manifest V3 browser extension that stops websites from blocking **copy, cut, paste, text selection, and right-click**. For personal use.

## What it does

Many sites disable copying by attaching handlers to `copy` / `cut` / `paste` / `contextmenu` / `selectstart` / `dragstart`, or by setting CSS `user-select: none`. This extension neutralizes all of those:

1. **Capture-phase kill** — intercepts those events before the page's own handlers run (without calling `preventDefault`, so the browser's real copy/paste still works).
2. **Listener drop** — overrides `addEventListener` so the page can't register new blockers for those events.
3. **Inline handler wipe** — repeatedly nulls `oncopy`, `oncut`, `onpaste`, `oncontextmenu`, `onselectstart`, `ondragstart`.
4. **CSS override** — forces `user-select: text` on every element.

It runs in the page's **MAIN world** at `document_start`, so it wins the race against scripts that try to block early. The code is wrapped defensively and never calls `preventDefault`, so it shouldn't break normal site behavior.

## Install (Brave / Chrome / Edge)

1. Open `brave://extensions` (or `chrome://extensions`, `edge://extensions`).
2. Turn on **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select this folder (`free-copy-paste-extension`).

That's it — it applies to all sites automatically. To update after editing files, click the **reload** icon on the extension card.

## Files

- `manifest.json` — MV3 manifest, registers the content script in the MAIN world for all URLs.
- `content.js` — the unblocking logic.

## Notes

- No special permissions are requested (no clipboard permission needed — we only unblock the page's own events).
- This is for legitimate personal use (e.g. copying text you can already read). Respect site terms and copyright.
