import path from 'node:path';
import { expect, test, type Page, type Route } from '@playwright/test';

const SHOTS_DIR = path.resolve(__dirname, '..', 'screenshots');
const FIXTURE_BOARD = [
  { score: 168400, rankIndex: 6, deliveries: 4, dateISO: '2026-12-14' },
  { score: 77777, rankIndex: 4, deliveries: 2, dateISO: '2026-12-13' },
  { score: 21500, rankIndex: 2, deliveries: 1, dateISO: '2026-12-12' },
];

/** Stub /api/scores so tests never touch the real KeyVal board. */
async function stubScores(page: Page, mode: 'board' | 'abort' = 'board') {
  await page.route('**/api/scores', async (route: Route) => {
    if (mode === 'abort') {
      await route.abort('failed');
      return;
    }
    const req = route.request();
    if (req.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ scores: FIXTURE_BOARD }) });
      return;
    }
    if (req.method() === 'POST') {
      const body = req.postDataJSON() as { score: number; rankIndex: number; deliveries: number };
      const entry = { score: body.score, rankIndex: body.rankIndex, deliveries: body.deliveries, dateISO: '2026-12-15' };
      const merged = [...FIXTURE_BOARD, entry].sort((a, b) => b.score - a.score).slice(0, 5);
      const rank = merged.indexOf(entry);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ scores: merged, rank: rank >= 0 ? rank : null }),
      });
      return;
    }
    await route.fulfill({ status: 405, body: '' });
  });
}

function attachErrorLog(page: Page): { errors: string[]; audio404s: string[]; pageErrors: string[] } {
  const errors: string[] = [];
  const audio404s: string[] = [];
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (!text.includes('net::ERR_FAILED') && !text.includes('Failed to load resource')) errors.push(text);
    }
  });
  page.on('response', (res) => {
    if (res.url().includes('/assets/audio/') && res.status() >= 400) audio404s.push(`${res.status()} ${res.url()}`);
    if (res.url().includes('/assets/') && res.status() >= 400) audio404s.push(`${res.status()} ${res.url()}`);
  });
  return { errors, audio404s, pageErrors };
}

type DebugApi = {
  startGame(): void;
  stepFor(ms: number): void;
  forceDrain(): void;
  getState(): {
    screen: string;
    score: number;
    ballsLeft: number;
    rankIndex: number;
    ballCount: number;
    ballPos: { x: number; y: number } | null;
    ballMode: string | null;
    missionId: string | null;
    missionState: string;
    chuteExitedCount: number;
    launches: number;
    scoresSource: string;
    audioReady: boolean;
    audioClips: number;
    audioMusic: boolean;
  };
};

async function debugState(page: Page) {
  return page.evaluate(() => (window as unknown as { __PIZZA_CADET__: DebugApi }).__PIZZA_CADET__.getState());
}

test('desktop: title → launch → play → game over → play again', async ({ page }, testInfo) => {
  const log = attachErrorLog(page);
  await stubScores(page, 'board');
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto('/?debug=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!(window as unknown as { __PIZZA_CADET__?: DebugApi }).__PIZZA_CADET__, null, {
    timeout: 20_000,
  });
  await page.waitForTimeout(1500);

  // Title screen: logo, global Top Slices board fixture
  await expect(page.getByRole('heading', { name: /PIZZA\s*CADET/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: /TOP SLICES/i })).toBeVisible();
  await expect(page.getByText('GLOBAL')).toBeVisible();
  await expect(page.getByText('168,400')).toBeVisible();
  await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-title.png') });

  // Start via button
  await page.getByRole('button', { name: /Start Game/i }).click();
  await expect.poll(async () => (await debugState(page)).screen).toBe('playing');
  await expect(page.getByText('DOUGH TRAINEE')).toBeVisible();
  await expect(page.getByText('×1')).toBeVisible();

  // Audio unlocks on the Start click and the 39 voice clips + music loop decode in the background
  await expect.poll(async () => (await debugState(page)).audioClips, { timeout: 15_000 }).toBe(39);
  await expect.poll(async () => (await debugState(page)).audioMusic, { timeout: 15_000 }).toBe(true);
  expect((await debugState(page)).audioReady).toBe(true);

  // Charge with Space for ~1 s, release → launch
  await page.keyboard.down('Space');
  await page.waitForTimeout(1000);
  await page.keyboard.up('Space');
  await page.waitForTimeout(200);
  let state = await debugState(page);
  expect(state.launches).toBe(1);

  // Advance deterministically: full-charge ball clears the top arc into play and Lunch Rush starts (~3 s in)
  await page.evaluate(() => (window as unknown as { __PIZZA_CADET__: DebugApi }).__PIZZA_CADET__.stepFor(3400));
  state = await debugState(page);
  expect(state.chuteExitedCount).toBe(1);
  expect(state.ballMode).toBe('play');
  expect(state.missionId).toBe('lunchRush');
  await expect(page.getByRole('heading', { name: /Lunch Rush/i })).toBeVisible();
  await expect(page.getByText(/Order #101 · Big Cheese/i)).toBeVisible();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-midgame.png') });

  // Flippers respond to keyboard while playing
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(80);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(80);
  await page.keyboard.up('ArrowRight');

  // Pause via P, screenshot, resume via P
  await page.keyboard.press('KeyP');
  await expect.poll(async () => (await debugState(page)).screen).toBe('paused');
  await expect(page.getByRole('heading', { name: /Paused/i })).toBeVisible();
  await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-pause.png') });
  await page.keyboard.press('KeyP');
  await expect.poll(async () => (await debugState(page)).screen).toBe('playing');

  // Ball 1: let the 12 s ball save expire, then drain
  await page.evaluate(() => (window as unknown as { __PIZZA_CADET__: DebugApi }).__PIZZA_CADET__.stepFor(12_600));
  await page.evaluate(() => (window as unknown as { __PIZZA_CADET__: DebugApi }).__PIZZA_CADET__.forceDrain());
  await page.evaluate(() => (window as unknown as { __PIZZA_CADET__: DebugApi }).__PIZZA_CADET__.stepFor(1300));
  state = await debugState(page);
  expect(state.ballsLeft).toBe(2);
  expect(state.ballMode).toBe('chute');

  // Ball 2 (still on the plunger, no ball save armed) → drain
  await page.evaluate(() => (window as unknown as { __PIZZA_CADET__: DebugApi }).__PIZZA_CADET__.forceDrain());
  await page.evaluate(() => (window as unknown as { __PIZZA_CADET__: DebugApi }).__PIZZA_CADET__.stepFor(1300));
  state = await debugState(page);
  expect(state.ballsLeft).toBe(1);
  expect(state.ballMode).toBe('chute');

  // Ball 3 → game over after the 1.2 s drain beat
  await page.evaluate(() => (window as unknown as { __PIZZA_CADET__: DebugApi }).__PIZZA_CADET__.forceDrain());
  await page.evaluate(() => (window as unknown as { __PIZZA_CADET__: DebugApi }).__PIZZA_CADET__.stepFor(1500));
  await expect.poll(async () => (await debugState(page)).screen).toBe('gameover');
  await expect(page.getByRole('heading', { name: /Shift Over/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Play Again/i })).toBeVisible();
  await page.waitForTimeout(1100); // let the score count-up settle
  await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-gameover.png') });

  // Play again resets the score
  await page.getByRole('button', { name: /Play Again/i }).click();
  await expect.poll(async () => (await debugState(page)).screen).toBe('playing');
  state = await debugState(page);
  expect(state.score).toBe(0);
  expect(state.ballsLeft).toBe(3);

  // Pause → quit to title returns to title with the board still showing
  await page.keyboard.press('KeyP');
  await page.getByRole('button', { name: /Quit to title/i }).click();
  await expect.poll(async () => (await debugState(page)).screen).toBe('title');
  await expect(page.getByRole('heading', { name: /TOP SLICES/i })).toBeVisible();

  expect(log.pageErrors).toEqual([]);
  expect(log.audio404s).toEqual([]);
  expect(log.errors).toEqual([]);
  await testInfo.attach('screenshots', { body: 'screenshots/desktop-*.png', contentType: 'text/plain' });
});

test('degraded leaderboard: offline fallback shows local top 5 and the game still plays', async ({ page }) => {
  const log = attachErrorLog(page);
  await stubScores(page, 'abort');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?debug=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!(window as unknown as { __PIZZA_CADET__?: DebugApi }).__PIZZA_CADET__, null, {
    timeout: 20_000,
  });
  await expect(page.getByText(/OFFLINE — LOCAL TOP 5/)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(/No slices on the board yet/i)).toBeVisible();
  expect((await debugState(page)).scoresSource).toBe('local');

  await page.getByRole('button', { name: /Start Game/i }).click();
  await expect.poll(async () => (await debugState(page)).screen).toBe('playing');
  await page.keyboard.down('Space');
  await page.waitForTimeout(950);
  await page.keyboard.up('Space');
  await page.waitForTimeout(200);
  expect((await debugState(page)).launches).toBe(1);
  await page.evaluate(() => (window as unknown as { __PIZZA_CADET__: DebugApi }).__PIZZA_CADET__.stepFor(2600));
  expect((await debugState(page)).chuteExitedCount).toBe(1);

  expect(log.pageErrors).toEqual([]);
  expect(log.audio404s).toEqual([]);
  // The aborted fetch itself is expected here; ignore resource-load console noise.
  expect(log.errors.filter((e) => !e.includes('Failed to fetch') && !e.includes('ERR_FAILED'))).toEqual([]);
});

test('mobile: touch flipper zones, hold-to-launch button, layout screenshots', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const page = await context.newPage();
  const log = attachErrorLog(page);
  await stubScores(page, 'board');

  await page.goto('/?debug=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => !!(window as unknown as { __PIZZA_CADET__?: DebugApi }).__PIZZA_CADET__, null, {
    timeout: 20_000,
  });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(SHOTS_DIR, 'mobile-title.png') });

  await page.getByRole('button', { name: /Start Game/i }).tap();
  await expect.poll(async () => (await debugState(page)).screen).toBe('playing');
  await expect(page.getByRole('button', { name: /Hold to charge/i })).toBeVisible();

  // Hold the LAUNCH button with a real pointer press for ~1 s
  const launch = page.getByRole('button', { name: /Hold to charge/i });
  const box = (await launch.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1000);
  await page.mouse.up();
  await page.waitForTimeout(250);
  expect((await debugState(page)).launches).toBe(1);

  await page.evaluate(() => (window as unknown as { __PIZZA_CADET__: DebugApi }).__PIZZA_CADET__.stepFor(3400));
  const mobileState = await debugState(page);
  expect(mobileState.chuteExitedCount).toBe(1);
  expect(mobileState.missionId).toBe('lunchRush');
  // The mission card must stay clear of the score/rank HUD on a phone
  const missionBox = await page.getByRole('heading', { name: /Lunch Rush/i }).boundingBox();
  const scoreBox = await page.getByLabel(/balls remaining/i).boundingBox();
  expect(missionBox).not.toBeNull();
  expect(scoreBox).not.toBeNull();
  if (missionBox && scoreBox) expect(missionBox.y).toBeGreaterThan(scoreBox.y + scoreBox.height + 20);

  // Tap-hold the left/right flipper zones
  const leftZone = page.getByRole('button', { name: 'Left flipper' });
  const rightZone = page.getByRole('button', { name: 'Right flipper' });
  await expect(leftZone).toBeVisible();
  await expect(rightZone).toBeVisible();
  const lbox = (await leftZone.boundingBox())!;
  await page.mouse.move(lbox.x + lbox.width / 2, lbox.y + lbox.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(120);
  await page.mouse.up();
  await page.waitForTimeout(200);

  await page.screenshot({ path: path.join(SHOTS_DIR, 'mobile-play.png') });

  // Pause overlay fits the phone viewport
  await page.getByRole('button', { name: 'Pause game' }).tap();
  await expect(page.getByRole('heading', { name: /Paused/i })).toBeVisible();
  await page.screenshot({ path: path.join(SHOTS_DIR, 'mobile-pause.png') });

  expect(log.pageErrors).toEqual([]);
  expect(log.audio404s).toEqual([]);
  expect(log.errors).toEqual([]);
  await context.close();
});
