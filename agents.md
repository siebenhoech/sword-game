# agents.md

## The Game

A browser-based pixel art sword toy. A shiny sword sprite follows your mouse cursor
continuously — no clicking required. As you move the mouse, the sword swings left and
right like a skilled swordsman wielding it, pivoting naturally around the grip.

### How it works

- **Rendering** — An HTML5 `<canvas>` fills the entire viewport. A 12×50 pixel sword
  sprite is drawn procedurally onto a tiny offscreen canvas, then scaled up 3× with
  `imageSmoothingEnabled = false` to keep crisp, pixelated edges.

- **Sword anatomy** (sprite rows at 1× scale):

  ```
  rows  0– 3   tip      — tapered white/silver diamond
  rows  4–36   blade    — 2 px silver with 1 px highlight edge
  rows 37–40   guard    — 10 px gold crossguard
  rows 41–47   grip     — dark brown leather with alternating wrap pixels
  rows 48–49   pommel   — rounded gold cap
  ```

- **Shimmer** — A near-white streak cycles from tip to guard every 1.5 s, drawn on the
  offscreen canvas each frame before the 3× blit.

- **Mouse tracking** — Raw `mousemove` events update `mouseX / mouseY` each frame. No
  click, no drag API needed.

- **Swing physics** — Horizontal mouse velocity is computed per frame, smoothed with an
  exponential moving average (75/25), then mapped to a target rotation angle. A
  spring-damper system (`SPRING_K = 0.012`, `DAMPING = 0.78`) drives `currentAngle`
  toward the target, producing natural overshoot and settle. At rest the sword returns to
  a 15° (~0.25 rad) resting tilt.

- **Pivot point** — The rotation origin is the grip center (sprite row 44, = 132 px at
  3× scale). `PIVOT_Y = 44 * SCALE` is subtracted from the drawImage Y-offset so the
  grip sits at the cursor while the blade arcs above and the pommel hangs just below.

- **Background** — 80 stars at deterministic fractional positions (LCG seed 42), scaled
  proportionally with the window.

### File structure

```
sword-game/
├── index.html             # Full-viewport canvas, cursor: none, pixelated CSS
├── game.js                # All game logic — sprite, physics, render loop
├── package.json           # Dev dependency: @playwright/test
├── playwright.config.js   # Chromium headless, serve on :3000, 1280×720 viewport
└── tests/
    └── sword.test.js      # 6 automated Playwright tests
```

### Running the game

```bash
cd sword-game
npx serve . -p 3000
# open http://localhost:3000
```

---

## Two-Agent Development Setup

This project was built and maintained by two specialised AI agents working in sequence.

### Agent 1 — Developer

**Role:** Implements all game logic and rendering code.

**Responsibilities:**
- Scaffold `index.html` and `game.js` from scratch
- Design and draw the pixel art sword procedurally (no image files)
- Implement the `requestAnimationFrame` render loop, shimmer animation, and star field
- Implement swing physics: velocity tracking → EMA smoothing → spring/damper angle
- Fix the pivot point by computing `PIVOT_Y` from the sprite's grip row
- Verify each change with `node --check game.js` (parse-level syntax check)

**Constraints the developer respects:**
- Zero external runtime dependencies — pure HTML5 Canvas, vanilla JS
- `imageSmoothingEnabled = false` always, to preserve pixel art crispness
- `dt` capped at 50 ms per frame to prevent physics jumps on tab switch
- Sprite drawn at 1× then scaled, never drawn at display resolution directly

---

### Agent 2 — UI Tester

**Role:** Writes and runs automated browser tests using Playwright.

**Responsibilities:**
- Configure Playwright (`playwright.config.js`): Chromium headless, `npx serve` web
  server, fixed 1280×720 viewport for deterministic pixel coordinates
- Write `tests/sword.test.js` with these 6 tests:

  | # | Test | What it checks |
  |---|------|----------------|
  | 1 | canvas renders and is not blank | Canvas has non-background pixels after load |
  | 2 | sword follows the mouse | Pixel regions at two cursor positions differ |
  | 3 | screenshot diff — sword moves with mouse | Full-page screenshots before/after move differ |
  | 4 | page has no JS errors on load | Zero `pageerror` events after 500 ms |
  | 5 | sword angle changes when mouse moves horizontally | Screenshots after rightward vs leftward sweeps differ |
  | 6 | sword pivots at grip — blade extends above cursor | Blade pixels present above cursor; background below pommel |

- Fix any config issues (e.g. ESM → CJS conversion for `playwright.config.js`)
- Iterate on timing and sample coordinates until all tests pass reliably
- Save before/after screenshots to `tests/screenshots/` as debug artifacts

**Key testing techniques used:**
- `page.evaluate(() => canvas.getImageData(...))` — read raw pixel data from the canvas
  to verify non-background content at specific coordinates
- `page.mouse.move()` in timed steps to build up velocity for physics tests
- `buf1.equals(buf2)` on screenshot `Buffer` objects to assert visual change
- `allBlack()` helper that recognises both pure black and `#1a1a2e` as background

---

### How the agents collaborate

The developer agent writes or modifies game code; the tester agent reads the result,
writes tests that encode the expected behaviour, runs them, and iterates until green.
Neither agent modifies the other's primary files — `game.js` is the developer's domain,
`tests/sword.test.js` is the tester's. Config files (`playwright.config.js`,
`package.json`) are owned by whoever needs them first and respected by both.

When a bug is found (e.g. wrong pivot point), the developer agent receives a precise
description of the geometry — which sprite rows are involved, what the expected screen
coordinates are — and fixes exactly that. The tester then adds a regression test that
would catch the same class of bug if it reappeared.
