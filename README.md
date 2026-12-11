# Cash App UI Clone

A pixel-close recreation of the Cash App iPhone experience, built as a web app that installs to the
home screen and feels native: real haptics on tap, a non-scrolling keypad, a hard status-bar edge,
and a send animation matched frame by frame to a screen recording of the real app.

**Live demo:** https://cashapp-clone.farhanx64.workers.dev
(best on an iPhone: open in Safari or Chrome → Share → *Add to Home Screen*)

> **Disclaimer.** This is an independent portfolio project for learning UI engineering. It is not
> affiliated with, endorsed by, or connected to Block, Inc. or Cash App. "Cash App" is a trademark
> of Block, Inc. **No real money moves:** balances, payments and history are simulated and stored
> only in your browser. The PIN screen accepts any 4 digits; never enter a real PIN.

<p align="center">
  <img src="docs/screenshots/money-and-pay.jpg" alt="Money tab and Pay keypad" width="420">
</p>
<p align="center">
  <img src="docs/screenshots/sent.jpg" alt="Payment sent screen" width="300">
  <img src="docs/screenshots/activity.jpg" alt="Activity tab" width="300">
</p>

---

## Features

- **Money, Pay and Activity tabs** with a floating pill tab bar.
- **Pay keypad** with comma formatting, digits that grow while pressed, and an amount that scales
  and re-centres as you type. The screen never scrolls; the keypad stretches to fit any phone height.
- **Full send flow:** amount → recipient → PIN → black wipe-up → segmented spinner → crossfade into
  "You sent $X", built from a frame-by-frame breakdown of a real screen recording.
- **Requests, pools, add money, withdraw**, receipts, and a pending → completed payment state.
- **Editable profile:** name and $Cashtag with validation (1–20 letters/numbers, at least one
  letter), profile photo upload (center-cropped and compressed), dark mode.
- **Real $Cashtag profile photos** looked up through a Cloudflare Worker endpoint (see below).
- **All state persists locally** in `localStorage`; reset to sample data or clear history in Settings.

## Engineering highlights

### Haptics on iPhone from a web page
iOS Safari has no `navigator.vibrate`, and the known trick of clicking a hidden
`<input type="checkbox" switch>` from code no longer produces a buzz. Testing on a device showed
that a *real finger tap* on a native switch still does, even when the switch is almost invisible.
So [`src/haptics.js`](src/haptics.js) lays an invisible switch over every `<button>` (kept in sync
with a `MutationObserver`). The tap toggles the switch (haptic) and the click bubbles to the button
as normal. Submit buttons are submitted by hand with `form.requestSubmit()` in a capture-phase
listener, because the switch, not the button, receives the activation. Scrolling lists opt out so
scrolling is never interrupted. Android uses a plain 10 ms vibration.

### Native feel as a home-screen app
- iOS 26 blurs content that scrolls under the status bar in home-screen web apps. A fixed strip in
  the current screen's colour sits behind the status bar so content gets a hard edge, like the
  native app.
- The keypad screen uses `overflow: hidden`, `overscroll-behavior: none` and a flex layout whose rows
  shrink or grow (`clamp()` + `dvh`) so the Pay button always sits just above the tab bar.

### Exact money math
[`src/money.js`](src/money.js) does all arithmetic in integer cents, so 1,000 additions of $0.10
land on exactly $100.00 with no floating-point drift. Covered by unit tests.

### $Cashtag photo lookups
```
App ──► /api/avatar/<tag> ──► Cloudflare Worker ──► avatar resolver (Node + headless Chrome)
                              (24 h edge cache)          │
                                                         └──► public cash.app profile → image
```
- The Worker validates the tag, serves cached images, and only accepts images from Cash App's
  public avatar CDN. Redirects are followed manually and checked against an allowlist.
- Fetching cash.app directly from a Worker is refused (403), so lookups go to a small resolver
  service ([`services/avatar-resolver`](services/avatar-resolver)) built on
  [`@unavatar/core`](https://github.com/microlinkhq/unavatar). It requires a bearer token, uses a
  constant-time token comparison, caps image size at 2 MiB and caches results.
- Sample contacts are flagged `demo: true` so the demo never looks up real people's photos.
- Lookup limits (added 2026-12-07, PR #1): the browser skips tags that failed in the last 24 h and
  caps new lookups at 15 a day; the Worker allows 10 uncached lookups a minute per IP, counted
  exactly with a Durable Object (Cloudflare's rate-limit binding never denied a request in testing).
  Cache hits are never counted.

## Tech stack

| Layer | Tools |
|---|---|
| UI | React 18, Vite 5, plain CSS (no UI framework) |
| Hosting | Cloudflare Workers (static assets + one API route) |
| Avatar resolver | Node 24, `@unavatar/core`, headless Chrome |
| Tests | Node's built-in test runner (`node --test`) |

## Getting started

```bash
git clone https://github.com/Farhanx64/cashapp-clone.git
cd cashapp-clone
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run build      # production build in dist/
```

Add `?hx=1` to the URL to force the iPhone haptics code path on a desktop browser.

## Deploying your own copy

1. Log in to Cloudflare: `npx wrangler login`.
2. Create a `.env` (git-ignored) if your login has more than one Cloudflare account:
   ```
   CLOUDFLARE_ACCOUNT_ID=<your account id>
   AVATAR_RESOLVER_URL=<https URL of your resolver, optional>
   ```
3. Deploy: `npm run deploy` (builds, runs the tests, then `wrangler deploy`).

### $Cashtag photos need your own resolver

This repo does **not** use the author's photo service. The live demo's resolver is private and
token-protected, and its address is not in this repository. To get real $Cashtag photos in your
copy, run your own instance of the unavatar-based resolver:

1. Set it up on a machine you control: [services/avatar-resolver](services/avatar-resolver/README.md)
   (Node 24 + Chrome, `npm ci`, choose your own random `AVATAR_RESOLVER_TOKEN`, `npm start`).
2. Expose it over HTTPS (for example a Cloudflare Tunnel) and put that URL in your `.env` as
   `AVATAR_RESOLVER_URL`.
3. Store the same token as a Worker secret: `npx wrangler secret put AVATAR_RESOLVER_TOKEN`.
4. Redeploy with `npm run deploy`.

Without a resolver the app still works: the Worker tries Cash App directly (usually refused) and
profile pictures fall back to initials.

## Project structure

```
src/
  App.jsx           all screens: money, pay, send flow, activity, settings
  styles.css        styles for every screen, light and dark
  money.js          integer-cent money helpers
  profile.js        name / $Cashtag rules and defaults
  haptics.js        iPhone + Android tap haptics
worker.js           Cloudflare Worker: static assets + /api/avatar
cashapp-avatar.js   parses the avatar URL out of a public profile page
services/avatar-resolver/   token-protected Node lookup service
tests/              unit tests (money, profile, avatar parsing)
```

## Credits

- Cash App profile parsing is adapted from
  [microlinkhq/unavatar](https://github.com/microlinkhq/unavatar) (MIT); see
  [`licenses/unavatar-MIT.txt`](licenses/unavatar-MIT.txt).
- Design reference: the Cash App iOS app. All artwork in this repo is drawn in CSS/SVG; no Cash App
  assets are included.

## License

© 2026 Farhanx64. **All rights reserved.** This code is shared for viewing only; no license is
granted to copy, modify, deploy, or redistribute it. See [LICENSE](LICENSE). The adapted
unavatar code in `cashapp-avatar.js` keeps its original MIT license.
