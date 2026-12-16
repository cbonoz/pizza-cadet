// Headless playtest bot: plays full games through the debug hook with real keyboard flipper input.
// Usage: node scripts/playtest.mjs [baseUrl] [maxIterations]
// Tip: run against a keyless server (KEYVAL_KEY='' npm run start -- -p 3101) so test scores never touch the real board.
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:3101';
const maxIter = Number(process.argv[3] ?? 700);

const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/?debug=1`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => !!window.__PIZZA_CADET__, null, { timeout: 20000 });
await page.waitForTimeout(500);

const state = () => page.evaluate(() => window.__PIZZA_CADET__.getState());
const stepFor = (ms) => page.evaluate((m) => window.__PIZZA_CADET__.stepFor(m), ms);
const hold = async (key, ms) => {
  await page.keyboard.down(key);
  await stepFor(ms);
  await page.keyboard.up(key);
};

await page.evaluate(() => window.__PIZZA_CADET__.startGame());
await page.waitForTimeout(200);

const seen = { missions: new Set(), maxRank: 0, maxScore: 0, maxBalls: 0 };
let lastSummary = '';

for (let i = 0; i < maxIter; i++) {
  const s = await state();
  if (s.screen === 'gameover') {
    console.log('GAME OVER reached');
    break;
  }
  if (s.screen !== 'playing') {
    console.log('unexpected screen', s.screen);
    break;
  }
  seen.maxRank = Math.max(seen.maxRank, s.rankIndex);
  seen.maxScore = Math.max(seen.maxScore, s.score);
  seen.maxBalls = Math.max(seen.maxBalls, s.ballsLeft);
  if (s.missionId) seen.missions.add(s.missionId);

  if (s.ballMode === 'chute') {
    await page.keyboard.down('Space');
    await stepFor(950);
    await page.keyboard.up('Space');
    await stepFor(200);
    continue;
  }
  const pos = s.ballPos;
  if (!pos) {
    await stepFor(300);
    continue;
  }
  // flip when the ball comes down toward a flipper; otherwise let it roll
  if (pos.y < 300) {
    const key = pos.x < 253 ? 'ArrowLeft' : 'ArrowRight';
    await hold(key, 110);
    await stepFor(220);
    // occasional second flipper slap for variety
    if (i % 3 === 0) {
      await hold(key === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft', 90);
      await stepFor(150);
    }
  } else {
    await stepFor(160);
    // nudge both flippers occasionally when the ball is near the slingshot zone
    if (pos.y < 480 && pos.y > 330 && i % 2 === 0) {
      await hold(pos.x < 253 ? 'ArrowLeft' : 'ArrowRight', 90);
      await stepFor(120);
    }
  }
  const summary = `iter=${i} score=${s.score} rank=${s.rankIndex} deliveries=${s.deliveries} balls=${s.ballsLeft} mission=${s.missionId ?? '-'}/${s.missionState} ball=${pos.x.toFixed(0)},${pos.y.toFixed(0)}`;
  if (summary.slice(0, 22) !== lastSummary.slice(0, 22) && s.score !== seen.maxScore) lastSummary = summary;
}

const final = await state();
console.log(JSON.stringify({ final, launches: final.launches, chuteExited: final.chuteExitedCount, seen: { missions: [...seen.missions], maxRank: seen.maxRank, maxScore: seen.maxScore }, pageErrors: errors }, null, 2));
await page.screenshot({ path: '/tmp/pizza-shots/playtest-final.png' });
await browser.close();
