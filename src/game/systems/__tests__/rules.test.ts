import { describe, expect, it } from 'vitest';
import { RANKS, RANK_THRESHOLDS, multiplierForRank, nextRankAt, rankForScore, rankName } from '../ranks';
import { Rules, BALL_SAVE_MS, MISSION_START_DELAY_MS, type RuleEvent } from '../rules';
import { MISSION_DEFS, deliveryBonus, missionToView } from '../missions';
import { CHATTER_KEYS, VOICE_LINES, hasChatterKey, linePriority, resolveLineId } from '../chatter';

function makeRules(seed = 1): Rules {
  let s = seed >>> 0;
  return new Rules(() => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  });
}

function chatterKeys(events: RuleEvent[]): string[] {
  return events.filter((e): e is Extract<RuleEvent, { type: 'chatter' }> => e.type === 'chatter').map((e) => (e.vars?.rank !== undefined ? `${e.key}:${e.vars.rank}` : e.key));
}

describe('ranks', () => {
  it('maps scores to ranks at the specified thresholds', () => {
    expect(Array.from(RANK_THRESHOLDS)).toEqual([0, 6000, 15000, 30000, 55000, 90000, 140000]);
    expect(rankForScore(0)).toBe(0);
    expect(rankForScore(5999)).toBe(0);
    expect(rankForScore(6000)).toBe(1);
    expect(rankForScore(14999)).toBe(1);
    expect(rankForScore(15000)).toBe(2);
    expect(rankForScore(30000)).toBe(3);
    expect(rankForScore(55000)).toBe(4);
    expect(rankForScore(90000)).toBe(5);
    expect(rankForScore(140000)).toBe(6);
    expect(rankForScore(9_999_999)).toBe(6);
    expect(rankName(0)).toBe('Dough Trainee');
    expect(rankName(6)).toBe('Slice Legend');
    expect(RANKS).toHaveLength(7);
  });

  it('exposes next-rank thresholds and multipliers', () => {
    expect(nextRankAt(0)).toBe(6000);
    expect(nextRankAt(5)).toBe(140000);
    expect(nextRankAt(6)).toBeNull();
    expect(multiplierForRank(0)).toBe(1);
    expect(multiplierForRank(3)).toBe(4);
    expect(multiplierForRank(6)).toBe(7);
  });
});

describe('rules: scoring', () => {
  it('starts a game with 3 balls, 0 score, Dough Trainee', () => {
    const r = makeRules();
    r.startGame();
    expect(r.ballsLeft).toBe(3);
    expect(r.score).toBe(0);
    expect(r.rankIndex).toBe(0);
    expect(r.multiplier).toBe(1);
    expect(r.deliveries).toBe(0);
    expect(r.orderCounter).toBe(101);
    expect(r.mission).toBeNull();
    expect(r.gameOver).toBe(false);
  });

  it('awards bumper, sling, lane, target and scoop base points × multiplier', () => {
    const r = makeRules();
    r.startGame();
    r.handleEngineEvent({ type: 'bumper', id: 'bumperL' });
    expect(r.score).toBe(100);
    r.handleEngineEvent({ type: 'sling', id: 'slingL' });
    expect(r.score).toBe(150);
    r.handleEngineEvent({ type: 'lane', id: 'H' });
    expect(r.score).toBe(400);
    r.handleEngineEvent({ type: 'target', id: 'basil' });
    expect(r.score).toBe(900);
    r.handleEngineEvent({ type: 'scoop', id: 'oven' });
    expect(r.score).toBe(2400);
  });

  it('pays the H-O-T completion bonus (+2,000) once all three lanes light, then clears them', () => {
    const r = makeRules();
    r.startGame();
    r.handleEngineEvent({ type: 'lane', id: 'H' });
    r.handleEngineEvent({ type: 'lane', id: 'O' });
    expect(r.lanesLit).toEqual(['H', 'O']);
    r.handleEngineEvent({ type: 'lane', id: 'T' });
    // 3 × 250 + 2,000 = 2,750
    expect(r.score).toBe(2750);
    expect(r.lanesLit).toEqual([]);
    expect(r.events.some((e) => e.type === 'hotComplete')).toBe(true);
    // crossing H again just pays 250
    r.handleEngineEvent({ type: 'lane', id: 'H' });
    expect(r.score).toBe(3000);
  });

  it('pays 500 per target and +5,000 for clearing the bank, resetting the count', () => {
    const r = makeRules();
    r.startGame();
    for (const id of ['pepperoni', 'mushroom', 'olive']) r.handleEngineEvent({ type: 'target', id });
    expect(r.score).toBe(1500);
    expect(r.targetsDown).toBe(3);
    r.handleEngineEvent({ type: 'target', id: 'basil' });
    expect(r.score).toBe(1500 + 500 + 5000);
    expect(r.events.some((e) => e.type === 'bankClear')).toBe(true);
    // on bank reset the counter resets (already zero)
    r.handleEngineEvent({ type: 'targetBankReset' });
    expect(r.targetsDown).toBe(0);
    // the 7000 score ranked up to ×2, so 4 more targets pay (4×500 + 5000) × 2 = 14,000 more
    expect(r.rankIndex).toBe(1);
    for (const id of ['pepperoni', 'mushroom', 'olive', 'basil']) r.handleEngineEvent({ type: 'target', id });
    expect(r.score).toBe(7000 + 14000);
  });

  it('rank-up raises the multiplier and emits rankUp + chatter events', () => {
    const r = makeRules();
    r.startGame();
    const pts = r.award(6000, 'test');
    expect(pts).toBe(6000);
    expect(r.rankIndex).toBe(1);
    expect(r.multiplier).toBe(2);
    const keys = chatterKeys(r.events);
    expect(keys).toContain('rankUp:1');
    expect(r.events.some((e) => e.type === 'rankUp' && e.rankIndex === 1)).toBe(true);
    r.events = [];
    // next awards are doubled: bumper 100 → 200
    r.handleEngineEvent({ type: 'bumper', id: 'bumperL' });
    expect(r.score).toBe(6200);
  });

  it('can cross multiple ranks in one award', () => {
    const r = makeRules();
    r.startGame();
    r.score = 5500;
    // 6000 base × 1 = 6000 → 11500 → crosses 6000 and 15000? no, 11500 is only rank 1
    r.award(6000, 'test');
    expect(r.rankIndex).toBe(1);
    expect(r.score).toBe(11500);
    // big delivery-style award at ×2: 25,000 × 2 = 50,000 → 61,500 crosses 15000, 30000, 55000
    r.award(25000, 'test');
    expect(r.score).toBe(61500);
    expect(r.rankIndex).toBe(4);
    const rankUps = r.events.filter((e) => e.type === 'rankUp').map((e) => (e as Extract<RuleEvent, { type: 'rankUp' }>).rankIndex);
    expect(rankUps).toEqual([1, 2, 3, 4]);
    expect(r.multiplier).toBe(1 + r.rankIndex);
  });
});

describe('rules: missions', () => {
  it('auto-starts Lunch Rush 3 s into play with order #101 and only ticks while active', () => {
    const r = makeRules();
    r.startGame();
    r.tick(1000, false);
    expect(r.mission).toBeNull();
    expect(r.missionDelayMs).toBe(MISSION_START_DELAY_MS);
    r.tick(2999, true);
    expect(r.mission).toBeNull();
    r.tick(2, true);
    expect(r.mission).not.toBeNull();
    expect(r.mission?.id).toBe('lunchRush');
    expect(r.mission?.orderNo).toBe(101);
    expect(r.orderCounter).toBe(102);
    const keys = chatterKeys(r.events);
    expect(keys).toContain('ticket.lunchRush');
    expect(r.mission?.timeLeftMs).toBe(30000);
  });

  it('delivers Lunch Rush: 3 pies + oven scoop, with time bonus, then schedules the next ticket', () => {
    const r = makeRules();
    r.startGame();
    r.tick(3001, true);
    r.tick(5000, true); // 25 s remaining
    r.handleEngineEvent({ type: 'bumper', id: 'bumperL' });
    r.handleEngineEvent({ type: 'bumper', id: 'bumperL' }); // duplicate doesn't count
    r.handleEngineEvent({ type: 'bumper', id: 'bumperR' });
    expect(r.mission?.hits).toEqual(['bumperL', 'bumperR']);
    expect(r.mission?.ready).toBe(false);
    // early scoop: base 1500 only, mission continues
    r.events = [];
    r.handleEngineEvent({ type: 'scoop', id: 'oven' });
    expect(r.deliveries).toBe(0);
    expect(chatterKeys(r.events)).toContain('scoopEarly');
    expect(r.mission?.id).toBe('lunchRush');
    // finish the pies
    r.events = [];
    r.handleEngineEvent({ type: 'bumper', id: 'bumperTop' });
    expect(r.mission?.ready).toBe(true);
    expect(r.events.some((e) => e.type === 'ticketReady')).toBe(true);
    expect(chatterKeys(r.events)).toContain('ticketReady');

    const scoreBefore = r.score;
    r.events = [];
    r.handleEngineEvent({ type: 'scoop', id: 'oven' });
    // delivery base 10,000 + 500 × 25 s = 22,500, plus 1,500 scoop = 24,000 at ×1
    const delivered = r.events.find((e) => e.type === 'ticketDelivered') as Extract<RuleEvent, { type: 'ticketDelivered' }>;
    expect(delivered).toBeDefined();
    expect(delivered.timeBonus).toBe(12500);
    expect(delivered.base).toBe(22500);
    expect(delivered.points).toBe(22500);
    expect(r.score).toBe(scoreBefore + 1500 + 22500);
    expect(r.deliveries).toBe(1);
    expect(r.mission).toBeNull();
    expect(r.missionIndex).toBe(1);
    expect(chatterKeys(r.events)).toContain('delivered');
    // next ticket after 3 s in play
    r.tick(2999, true);
    expect(r.mission).toBeNull();
    r.tick(2, true);
    expect(r.mission?.id).toBe('hotBox');
    expect(r.mission?.orderNo).toBe(102);
  });

  it('caps the delivery time bonus at 15,000', () => {
    expect(deliveryBonus(35000)).toBe(15000);
    expect(deliveryBonus(30000)).toBe(15000);
    expect(deliveryBonus(29999)).toBe(14500);
    expect(deliveryBonus(0)).toBe(0);
    expect(deliveryBonus(-500)).toBe(0);
    const r = makeRules();
    r.startGame();
    r.tick(3001, true); // lunchRush 30 s
    r.handleEngineEvent({ type: 'bumper', id: 'bumperL' });
    r.handleEngineEvent({ type: 'bumper', id: 'bumperR' });
    r.handleEngineEvent({ type: 'bumper', id: 'bumperTop' });
    const bonus = deliveryBonus(r.mission!.timeLeftMs);
    expect(bonus).toBeLessThanOrEqual(15000);
  });

  it('Hot Box completes on H, O, T lane rollovers', () => {
    const r = makeRules();
    r.startGame();
    r.tick(3001, true); // Lunch Rush starts
    r.tick(30000, true); // …and times out
    r.tick(3001, true); // Hot Box starts
    expect(r.mission?.id).toBe('hotBox');
    r.handleEngineEvent({ type: 'lane', id: 'H' });
    r.handleEngineEvent({ type: 'lane', id: 'O' });
    expect(r.mission?.ready).toBe(false);
    expect(r.mission?.hits).toEqual(['H', 'O']);
    r.handleEngineEvent({ type: 'lane', id: 'T' });
    // 3 lanes (750) + H-O-T bonus (2000) + the mission becomes ready
    expect(r.mission?.ready).toBe(true);
    expect(r.score).toBe(2750);
    const view = missionToView(r.mission!);
    expect(view.id).toBe('hotBox');
    expect(view.steps[0]).toEqual({ label: 'H-O-T', count: '3/3', done: true });
    r.events = [];
    r.handleEngineEvent({ type: 'scoop', id: 'oven' });
    expect(r.deliveries).toBe(1);
    expect(r.missionIndex).toBe(2);
  });

  it('failed ticket when the timer expires: no penalty, next ticket scheduled', () => {
    const r = makeRules();
    r.startGame();
    r.tick(3001, true);
    expect(r.mission?.id).toBe('lunchRush');
    const scoreBefore = r.score;
    r.events = [];
    r.tick(30000, true);
    expect(r.score).toBe(scoreBefore);
    expect(r.mission).toBeNull();
    expect(r.missionIndex).toBe(1);
    expect(r.events.some((e) => e.type === 'ticketFailed')).toBe(true);
    expect(chatterKeys(r.events)).toContain('ticketFailed');
    r.tick(3001, true);
    expect(r.mission?.id).toBe('hotBox');
    // fail Hot Box too → Full Order next
    r.tick(30000, true);
    r.tick(3001, true);
    expect(r.mission?.id).toBe('fullOrder');
    expect(r.mission?.orderNo).toBe(103);
    expect(MISSION_DEFS.fullOrder.timeMs).toBe(35000);
    // targets complete it
    for (const id of ['pepperoni', 'mushroom', 'olive', 'basil']) r.handleEngineEvent({ type: 'target', id });
    expect(r.mission?.ready).toBe(true);
    r.events = [];
    r.handleEngineEvent({ type: 'scoop', id: 'oven' });
    expect(r.deliveries).toBe(1);
    expect(r.missionIndex).toBe(0); // cycle wraps to Lunch Rush
    r.tick(3001, true);
    expect(r.mission?.id).toBe('lunchRush');
    expect(r.mission?.orderNo).toBe(104);
  });

  it('ticket progress displays via missionToView', () => {
    const r = makeRules();
    r.startGame();
    r.tick(3001, true);
    r.handleEngineEvent({ type: 'bumper', id: 'bumperL' });
    const view = r.missionView!;
    expect(view.title).toBe('Lunch Rush');
    expect(view.steps[0]).toEqual({ label: 'Pies', count: '1/3', done: false });
    expect(view.steps[1]).toEqual({ label: 'Oven', count: '—', done: false });
    expect(view.items.filter((i) => i.hit).map((i) => i.id)).toEqual(['bumperL']);
    r.handleEngineEvent({ type: 'bumper', id: 'bumperR' });
    r.handleEngineEvent({ type: 'bumper', id: 'bumperTop' });
    const ready = r.missionView!;
    expect(ready.ready).toBe(true);
    expect(ready.steps[1]).toEqual({ label: 'Oven', count: 'DELIVER', done: false });
  });
});

describe('rules: ball lifecycle, save, game over', () => {
  it('arms a 12 s ball save on entering play and saves exactly one drain per serve', () => {
    const r = makeRules();
    r.startGame();
    r.handleEngineEvent({ type: 'enterPlay' });
    expect(r.ballSaveMs).toBe(BALL_SAVE_MS);
    // ball save ticks only while active
    r.tick(2000, false);
    expect(r.ballSaveMs).toBe(BALL_SAVE_MS);
    r.tick(2000, true);
    expect(r.ballSaveMs).toBe(BALL_SAVE_MS - 2000);

    r.events = [];
    const out1 = r.handleDrain();
    expect(out1).toBe('saved');
    expect(r.ballsLeft).toBe(3);
    expect(r.ballSaveMs).toBe(0);
    expect(r.events.some((e) => e.type === 'ballSaved')).toBe(true);

    // re-served ball does not get another save (one save per serve)
    r.handleEngineEvent({ type: 'enterPlay' });
    expect(r.ballSaveMs).toBe(0);
    r.events = [];
    const out2 = r.handleDrain();
    expect(out2).toBe('nextBall');
    expect(r.ballsLeft).toBe(2);
    expect(r.events.some((e) => e.type === 'ballLost' && e.ballsLeft === 2)).toBe(true);

    // fresh serve is armed again
    r.handleEngineEvent({ type: 'enterPlay' });
    expect(r.ballSaveMs).toBe(BALL_SAVE_MS);
    // let the ball save expire, then drain loses the ball
    r.tick(12001, true);
    expect(r.ballSaveMs).toBe(0);
    expect(r.handleDrain()).toBe('nextBall');
    expect(r.ballsLeft).toBe(1);

    r.handleEngineEvent({ type: 'enterPlay' });
    r.tick(12001, true);
    r.events = [];
    const out = r.handleDrain();
    expect(out).toBe('gameOver');
    expect(r.ballsLeft).toBe(0);
    expect(r.gameOver).toBe(true);
    expect(r.events.some((e) => e.type === 'gameOver')).toBe(true);
    expect(chatterKeys(r.events)).toContain('gameOver:0');
    // ticks after game over do nothing
    const delayBefore = r.missionDelayMs;
    r.tick(5000, true);
    expect(r.missionDelayMs).toBe(delayBefore);
  });

  it('does not count a game-over chatter as the wrong rank', () => {
    const r = makeRules();
    r.startGame();
    r.rankIndex = 4;
    r.score = 60000;
    r.ballsLeft = 1;
    r.ballSaveMs = 0;
    r.events = [];
    r.handleDrain();
    expect(chatterKeys(r.events)).toContain('gameOver:4');
  });
});

describe('chatter + voice lines', () => {
  it('every static chatter key resolves to an existing voice line', () => {
    for (const [key, ids] of Object.entries(CHATTER_KEYS)) {
      expect(ids.length, key).toBeGreaterThan(0);
      for (const id of ids) {
        expect(VOICE_LINES[id], `${key} → ${id}`).toBeDefined();
        expect(VOICE_LINES[id].text.length).toBeGreaterThan(0);
        expect(VOICE_LINES[id].text.length).toBeLessThanOrEqual(120);
      }
      expect(resolveLineId(key)).toBeTruthy();
      expect(hasChatterKey(key)).toBe(true);
    }
  });

  it('rank-up and game-over resolve per rank (7 variants each) with rank names in the text', () => {
    for (let i = 0; i < 7; i++) {
      const up = resolveLineId('rankUp', { rank: i });
      const over = resolveLineId('gameOver', { rank: i });
      expect(up).toBe(`rankUp.${i}`);
      expect(over).toBe(`gameOver.${i}`);
      expect(VOICE_LINES[up!].text).toContain(RANKS[i]);
      expect(VOICE_LINES[over!].text).toContain(RANKS[i]);
    }
    expect(resolveLineId('rankUp', { rank: 99 })).toBeNull();
  });

  it('gives mission and rank lines higher priority than flavor', () => {
    expect(linePriority('bumper.0')).toBe(1);
    expect(linePriority('ticket.lunchRush.0')).toBe(2);
    expect(linePriority('rankUp.3')).toBe(2);
    expect(linePriority('gameOver.6')).toBe(2);
  });

  it('has every line under 120 characters and no runtime numbers in voiced text', () => {
    for (const [id, line] of Object.entries(VOICE_LINES)) {
      expect(line.text.length, id).toBeLessThanOrEqual(120);
      expect(line.text, id).not.toMatch(/\{\w+\}/);
    }
    const ids = Object.keys(VOICE_LINES);
    expect(ids.length).toBeGreaterThanOrEqual(39);
  });
});
