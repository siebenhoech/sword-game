(function () {
  'use strict';

  // ── Canvas setup ──────────────────────────────────────────────────────────
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  // ── Mouse tracking ────────────────────────────────────────────────────────
  let mouseX = window.innerWidth / 2;
  let mouseY = window.innerHeight / 2;

  let accumulatedDX = 0;

  document.addEventListener('mousemove', function (e) {
    mouseX = e.clientX;
    mouseY = e.clientY;
    accumulatedDX += e.movementX;
  });

  // ── Star field (fixed decorative background dots) ─────────────────────────
  const STAR_COUNT = 80;
  const stars = [];
  (function initStars() {
    // We seed a deterministic set so they don't jump on resize
    const pseudoRand = (function () {
      let s = 42;
      return function () {
        s = (s * 1664525 + 1013904223) & 0xffffffff;
        return (s >>> 0) / 0xffffffff;
      };
    }());
    for (let i = 0; i < STAR_COUNT; i++) {
      stars.push({
        xFrac: pseudoRand(),   // fraction of canvas width
        yFrac: pseudoRand(),   // fraction of canvas height
        r: pseudoRand() < 0.3 ? 1.5 : 1,
        alpha: 0.4 + pseudoRand() * 0.6,
      });
    }
  }());

  function drawStars() {
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      ctx.save();
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(
        s.xFrac * canvas.width,
        s.yFrac * canvas.height,
        s.r, 0, Math.PI * 2
      );
      ctx.fill();
      ctx.restore();
    }
  }

  // ── Offscreen sword canvas ─────────────────────────────────────────────────
  // Sword is 12 px wide × 50 px tall at 1:1, rendered at 3× on screen.
  const SW = 12;   // sprite width
  const SH = 50;   // sprite height
  const SCALE = 3;
  const PIVOT_Y = 44 * SCALE; // grip centre in screen pixels from sprite top

  const offscreen = document.createElement('canvas');
  offscreen.width = SW;
  offscreen.height = SH;
  const oCtx = offscreen.getContext('2d');

  // Palette
  const C_SILVER      = '#c0c0c0';
  const C_HIGHLIGHT   = '#e8e8e8';
  const C_WHITE       = '#ffffff';
  const C_GOLD        = '#d4af37';
  const C_GOLD_DARK   = '#a8860f';
  const C_GRIP        = '#4a2c0a';
  const C_GRIP_WRAP   = '#6b3d1e';

  // Shimmer state
  let shimmerPos = 0;          // 0 → 1, fraction along blade (top=0, guard=1)
  const SHIMMER_DURATION = 1500; // ms for one full pass

  /**
   * Draw the static sword structure (without shimmer) onto oCtx.
   * Tip points upward (row 0 = top).
   *
   * Layout in the 12×50 grid (centre column = col 5 & 6 for 2-px blade):
   *   rows  0– 3  tip
   *   rows  4–36  blade
   *   rows 37–40  guard
   *   rows 41–47  grip
   *   rows 48–49  pommel
   */
  function drawSwordBase() {
    oCtx.clearRect(0, 0, SW, SH);

    // ── Tip (rows 0–3) ───────────────────────────────────────────────────
    //  row 0: 1 px at col 5
    //  row 1: 2 px at col 5–6 (lighter)
    //  row 2: 2 px at col 5–6 silver
    //  row 3: 3 px at col 4–6 silver
    const tipPixels = [
      // [row, col, color]
      [0, 5,  C_WHITE],
      [1, 5,  C_HIGHLIGHT], [1, 6,  C_WHITE],
      [2, 4,  C_HIGHLIGHT], [2, 5,  C_SILVER], [2, 6,  C_HIGHLIGHT],
      [3, 4,  C_SILVER],    [3, 5,  C_SILVER], [3, 6,  C_SILVER],
    ];
    for (const [r, c, color] of tipPixels) {
      oCtx.fillStyle = color;
      oCtx.fillRect(c, r, 1, 1);
    }

    // ── Blade (rows 4–36) ────────────────────────────────────────────────
    // 2-px wide at cols 5–6; highlight strip at col 4 (left edge)
    for (let r = 4; r <= 36; r++) {
      oCtx.fillStyle = C_HIGHLIGHT;
      oCtx.fillRect(4, r, 1, 1);
      oCtx.fillStyle = C_SILVER;
      oCtx.fillRect(5, r, 2, 1);
    }

    // ── Guard (rows 37–40) ────────────────────────────────────────────────
    // Full 10-px bar at cols 1–10, 4 rows
    for (let r = 37; r <= 40; r++) {
      // Base gold
      oCtx.fillStyle = C_GOLD;
      oCtx.fillRect(1, r, 10, 1);
      // Top edge lighter
      if (r === 37) {
        oCtx.fillStyle = '#f0d060';
        oCtx.fillRect(1, r, 10, 1);
      }
      // Bottom edge darker
      if (r === 40) {
        oCtx.fillStyle = C_GOLD_DARK;
        oCtx.fillRect(1, r, 10, 1);
      }
    }
    // Small notch detail at guard centre
    oCtx.fillStyle = '#f0d060';
    oCtx.fillRect(5, 37, 2, 1);

    // ── Grip (rows 41–47) ────────────────────────────────────────────────
    // 2-px wide at cols 5–6, dark brown with wrap detail
    for (let r = 41; r <= 47; r++) {
      oCtx.fillStyle = C_GRIP;
      oCtx.fillRect(5, r, 2, 1);
      // Alternating wrap pixel on left/right
      const wrap = (r % 2 === 0) ? 4 : 7;
      oCtx.fillStyle = C_GRIP_WRAP;
      oCtx.fillRect(wrap, r, 1, 1);
    }

    // ── Pommel (rows 48–49) ──────────────────────────────────────────────
    oCtx.fillStyle = C_GOLD;
    oCtx.fillRect(4, 48, 4, 1);
    oCtx.fillRect(3, 49, 6, 1);
    oCtx.fillStyle = C_GOLD_DARK;
    oCtx.fillRect(3, 49, 6, 1); // darken bottom row
    oCtx.fillStyle = '#f0d060';
    oCtx.fillRect(5, 48, 1, 1); // highlight spot
  }

  /**
   * Draw the shimmer streak on top of the blade.
   * @param {number} t  shimmer position 0–1 (0=tip, 1=guard start)
   */
  function drawShimmer(t) {
    // Blade occupies rows 1–36 (including tip rows 0-3)
    const BLADE_TOP = 0;
    const BLADE_BOT = 36;
    const row = Math.round(BLADE_TOP + t * (BLADE_BOT - BLADE_TOP));

    // Draw a 3-row bright streak centred on `row`
    for (let dr = -1; dr <= 2; dr++) {
      const r = row + dr;
      if (r < 0 || r > 36) continue;
      const alpha = dr === 0 || dr === 1 ? 0.85 : 0.35;
      oCtx.save();
      oCtx.globalAlpha = alpha;
      oCtx.fillStyle = '#fffff0';
      // Shimmer spans the blade columns (4–6) plus highlight
      oCtx.fillRect(4, r, 3, 1);
      oCtx.restore();
    }
  }

  // ── Physics-based swing state ─────────────────────────────────────────────
  const SPRING_K        = 0.012; // stronger snap-back to target
  const DAMPING_PER_SEC = 0.0001; // velocity decays to ~0 in ~300ms
  const REST_ANGLE      = 0.25;
  const VEL_DEAD_ZONE   = 0.05;  // px/ms — ignore jitter below this

  let currentAngle = REST_ANGLE;
  let angleVel     = 0;
  let smoothVelX   = 0;

  // ── Main render loop ──────────────────────────────────────────────────────
  let lastTime = 0;

  function render(timestamp) {
    const dt = Math.min(timestamp - lastTime, 50);
    lastTime = timestamp;

    // ── Mouse velocity → target angle ─────────────────────────────────────
    const rawVelX = accumulatedDX / Math.max(dt, 1);
    accumulatedDX = 0;
    const TC = 80; // smoothing time-constant in ms
    const alpha = 1 - Math.exp(-dt / TC);
    smoothVelX = smoothVelX + alpha * (rawVelX - smoothVelX);

    // Apply dead zone: treat tiny jitter as zero
    const effectiveVelX = Math.abs(smoothVelX) < VEL_DEAD_ZONE ? 0 : smoothVelX;

    let targetAngle = Math.max(-1.2, Math.min(1.2, effectiveVelX * 0.3));

    // Blend toward rest angle only when clearly still
    const restBlend = Math.max(0, 1 - Math.abs(effectiveVelX) / 0.15);
    targetAngle = targetAngle * (1 - restBlend) + REST_ANGLE * restBlend;

    // ── Spring physics (frame-rate independent damping) ───────────────────
    angleVel += (targetAngle - currentAngle) * SPRING_K * dt;
    angleVel *= Math.pow(DAMPING_PER_SEC, dt / 1000);
    currentAngle += angleVel * dt;
    currentAngle = Math.max(-1.4, Math.min(1.4, currentAngle));

    // Advance shimmer
    shimmerPos = (shimmerPos + dt / SHIMMER_DURATION) % 1;

    // Rebuild offscreen sword each frame (cheap at 12×50)
    drawSwordBase();
    drawShimmer(shimmerPos);

    // ── Main canvas ───────────────────────────────────────────────────────
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Background
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Stars
    drawStars();

    // ── Draw scaled sword centred on mouse ────────────────────────────────
    ctx.save();
    ctx.translate(mouseX, mouseY);
    ctx.rotate(currentAngle);

    // Disable smoothing so pixels stay crisp at 3×
    ctx.imageSmoothingEnabled = false;

    const drawW = SW * SCALE;
    const drawH = SH * SCALE;

    // Centre the sprite on the cursor
    ctx.drawImage(
      offscreen,
      0, 0, SW, SH,
      -drawW / 2, -PIVOT_Y,
      drawW, drawH
    );

    ctx.restore();

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
}());
