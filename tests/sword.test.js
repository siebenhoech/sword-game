// @ts-check
const { test, expect } = require('@playwright/test');

// Helper: read a square region of pixel data from the canvas via evaluate.
// Returns a flat Uint8ClampedArray-like plain array [r,g,b,a, r,g,b,a, ...].
async function getCanvasPixels(page, cx, cy, size) {
  return page.evaluate(
    ({ cx, cy, size }) => {
      const canvas = document.getElementById('gameCanvas');
      if (!canvas) return null;
      const ctx = canvas.getContext('2d');
      const half = Math.floor(size / 2);
      const x = Math.max(0, cx - half);
      const y = Math.max(0, cy - half);
      const w = Math.min(size, canvas.width - x);
      const h = Math.min(size, canvas.height - y);
      if (w <= 0 || h <= 0) return null;
      const imageData = ctx.getImageData(x, y, w, h);
      // Convert Uint8ClampedArray → plain array so Playwright can serialise it
      return Array.from(imageData.data);
    },
    { cx, cy, size }
  );
}

// Helper: true if every pixel in the data array is solid-black (background).
function allBlack(pixels) {
  if (!pixels || pixels.length === 0) return true;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    // The background is #1a1a2e (26, 26, 46).  Anything that isn't that
    // background colour (or fully transparent) counts as "not blank".
    const isBackground =
      (r === 0   && g === 0   && b === 0)   || // pure black / transparent
      (r === 26  && g === 26  && b === 46);     // #1a1a2e
    if (!isBackground) return false;
  }
  return true;
}

// Helper: compare two pixel arrays for equality.
function pixelsEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────

test.describe('Pixel Sword Game', () => {

  // ── Test 1: canvas renders and is not blank ────────────────────────────────
  test('canvas renders and is not blank', async ({ page }) => {
    await page.goto('/');

    // Wait for the canvas element to appear in the DOM
    const canvas = page.locator('#gameCanvas');
    await expect(canvas).toBeVisible();

    // Wait for at least one rAF frame to have rendered
    await page.waitForFunction(() => {
      const c = document.getElementById('gameCanvas');
      return c && c.width > 0 && c.height > 0;
    });

    // Give the animation loop time to paint
    await page.waitForTimeout(300);

    // Sample the canvas centre
    const { width, height } = await page.evaluate(() => ({
      width: document.getElementById('gameCanvas').width,
      height: document.getElementById('gameCanvas').height,
    }));

    const cx = Math.floor(width / 2);
    const cy = Math.floor(height / 2);

    // Sample a 20×20 region at the canvas centre (where the sword starts)
    const pixels = await getCanvasPixels(page, cx, cy, 20);

    expect(pixels).not.toBeNull();
    expect(pixels.length).toBeGreaterThan(0);
    // The canvas must contain something other than the background colour
    expect(allBlack(pixels)).toBe(false);
  });

  // ── Test 2: sword follows the mouse ───────────────────────────────────────
  test('sword follows the mouse', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(200);

    // Move mouse to first position and wait for render
    await page.mouse.move(200, 200);
    await page.waitForTimeout(300);

    // Sample a 60×60 region – large enough to catch the 36×150 scaled sprite
    // even with the 15° tilt offset
    const pixelsAt200 = await getCanvasPixels(page, 200, 200, 60);

    // Move mouse to second position and wait for render
    await page.mouse.move(600, 400);
    await page.waitForTimeout(300);

    const pixelsAt600 = await getCanvasPixels(page, 600, 400, 60);

    // Both regions must have been painted (not purely background)
    expect(allBlack(pixelsAt200)).toBe(false);
    expect(allBlack(pixelsAt600)).toBe(false);

    // The pixel data at (200,200) after moving away must differ from data
    // collected at (600,400) — the sword is in different places.
    expect(pixelsEqual(pixelsAt200, pixelsAt600)).toBe(false);
  });

  // ── Test 3: screenshot diff — sword moves with mouse ─────────────────────
  test('screenshot diff — sword moves with mouse', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(200);

    // Top-left position
    await page.mouse.move(150, 150);
    await page.waitForTimeout(300);
    const buf1 = await page.screenshot();

    // Bottom-right position
    await page.mouse.move(700, 500);
    await page.waitForTimeout(300);
    const buf2 = await page.screenshot();

    // Optionally persist screenshots for debugging
    const fs = require('fs');
    const path = require('path');
    const dir = path.join(__dirname, 'screenshots');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'sword-topleft.png'), buf1);
    fs.writeFileSync(path.join(dir, 'sword-bottomright.png'), buf2);

    // The two full-page screenshots must differ because the sword moved
    expect(buf1.equals(buf2)).toBe(false);
  });

  // ── Test 4: no JS errors on load ──────────────────────────────────────────
  test('page has no JS errors on load', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');

    // Wait long enough for the animation loop to have run several frames
    await page.waitForTimeout(500);

    expect(errors).toHaveLength(0);
  });

});
