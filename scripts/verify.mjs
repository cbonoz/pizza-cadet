// Dev verification: audio loading, FPS sample, OG image capture, network health.
// Usage: node scripts/verify.mjs [baseUrl]
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:3100';
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist'] });

// ---- 1) audio + fps on the main page
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const audioRes = [];
  const bad = [];
  page.on('response', (r) => {
    if (r.url().includes('/assets/audio/')) audioRes.push(`${r.status()} ${r.url().split('/assets/audio/')[1]}`);
    if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`);
  });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  await page.goto(`${base}/?debug=1`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!window.__PIZZA_CADET__, null, { timeout: 20000 });
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: /Start Game/i }).click();
  await page.waitForTimeout(2500);
  const audio = await page.evaluate(() => {
    const s = window.__PIZZA_CADET__.getState();
    return { audioReady: s.audioReady, clips: s.audioClips, music: s.audioMusic };
  });

  // FPS sample while playing (3 s with live rendering + some keyboard input)
  const fpsPromise = page.evaluate(
    () =>
      new Promise((resolve) => {
        const frames = [];
        let last = performance.now();
        const start = last;
        const tick = (now) => {
          frames.push(now - last);
          last = now;
          if (now - start < 3000) requestAnimationFrame(tick);
          else {
            const total = now - start;
            const avg = (frames.length / total) * 1000;
            const sorted = [...frames].sort((a, b) => a - b);
            const p95 = sorted[Math.floor(sorted.length * 0.95)];
            resolve({ frames: frames.length, fps: Number(avg.toFixed(1)), p95FrameMs: Number(p95.toFixed(1)) });
          }
        };
        requestAnimationFrame(tick);
      }),
  );
  // launch while sampling
  await page.waitForTimeout(150);
  await page.keyboard.down('Space');
  await page.waitForTimeout(950);
  await page.keyboard.up('Space');
  for (let i = 0; i < 8; i++) {
    const k = i % 2 === 0 ? 'ArrowLeft' : 'ArrowRight';
    await page.keyboard.down(k);
    await page.waitForTimeout(110);
    await page.keyboard.up(k);
    await page.waitForTimeout(240);
  }
  const fps = await fpsPromise;

  const gl = await page.evaluate(() => {
    const c = document.querySelector('canvas');
    const g = c?.getContext('webgl2');
    if (!g) return null;
    const dbg = g.getExtension('WEBGL_debug_renderer_info');
    return dbg ? g.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'webgl2';
  });

  console.log(JSON.stringify({ audio, fps, renderer: gl, audioFilesLoaded: audioRes.length, sampleAudio: audioRes.slice(0, 3), badResponses: bad, pageErrors }, null, 2));
  await page.close();
}

// ---- 2) OG image (1200×630) composed from the live title screen in a compact layout
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.route('**/api/scores', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ scores: [] }) }));
  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(2200);
  await page.addStyleTag({
    content: `
      body main > div:nth-of-type(2) { padding: 14px 28px !important; gap: 12px !important; }
      body main > div:nth-of-type(2) p { font-size: 12px !important; line-height: 1.35 !important; margin-top: 6px !important; }
      body main > div:nth-of-type(2) h1 { font-size: 84px !important; margin-top: 8px !important; }
      body main > div:nth-of-type(2) > div > div:first-child > p:nth-of-type(2),
      body main > div:nth-of-type(2) > div > div:first-child > p:nth-of-type(4),
      body main > div:nth-of-type(2) > div > div:first-child > div:nth-of-type(1) { margin-top: 10px !important; }
      body main > div:nth-of-type(2) kbd { display: none; }
      body main > div:nth-of-type(2) [class*="max-w-6xl"] { max-width: 1150px !important; }
    `,
  });
  await page.waitForTimeout(300);
  fs.mkdirSync('public', { recursive: true });
  await page.screenshot({ path: 'public/og.png' });
  console.log('og.png written', fs.statSync('public/og.png').size);
  await page.close();
}

await browser.close();
