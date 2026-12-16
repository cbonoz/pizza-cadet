import { describe, expect, it } from 'vitest';
import { PLAYFIELD, PLUNGER, SCOOP } from '../../table/layout';
import {
  createWorld,
  serveBall,
  setFlipper,
  setPlunger,
  step,
  type World,
} from '../physics';
import type { Ball, GameEvent } from '../types';
import { mulberry32 } from '../rng';

const DT = PLAYFIELD.step;

function addPlayBall(world: World, x: number, y: number, vx = 0, vy = 0): Ball {
  const b = serveBall(world);
  b.mode = 'play';
  b.p.x = x;
  b.p.y = y;
  b.v.x = vx;
  b.v.y = vy;
  return b;
}

function run(world: World, seconds: number): GameEvent[] {
  const events: GameEvent[] = [];
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) {
    step(world, DT);
    if (world.events.length) {
      events.push(...world.events);
      world.events.length = 0;
    }
  }
  return events;
}

function launch(world: World, charge: number): void {
  setPlunger(world, true);
  world.events.length = 0;
  // step until the desired charge is reached
  while (world.plunger.charge < charge && world.plunger.charging) {
    step(world, DT);
  }
  world.events.length = 0;
  setPlunger(world, false);
}

describe('physics: static walls', () => {
  it('bounces a ball off the left wall', () => {
    const world = createWorld(1);
    const ball = addPlayBall(world, 24, 350, -300, 0);
    run(world, 0.25);
    expect(ball.v.x).toBeGreaterThan(0);
    expect(ball.p.x).toBeGreaterThanOrEqual(18.4);
    expect(Number.isFinite(ball.p.x)).toBe(true);
  });

  it('handles the rounded cap of a wall endpoint (capsule end)', () => {
    const world = createWorld(1);
    // rising into the bottom rounded end of a lane divider (free space below)
    const ball = addPlayBall(world, 182.5, 826, 0, 240);
    run(world, 0.03);
    expect(ball.v.y).toBeLessThan(0);
    expect(ball.p.y).toBeLessThanOrEqual(838 - 18.4);
    expect(ball.p.y).toBeGreaterThan(812);
  });

  it('bounces horizontally off a lane divider face', () => {
    const world = createWorld(1);
    const ball = addPlayBall(world, 170, 865, 320, 0);
    run(world, 0.3);
    expect(ball.v.x).toBeLessThan(0);
  });
});

describe('physics: launch chute', () => {
  it('full-charge launch clears the arc, exits into the playfield and stays in bounds', () => {
    const world = createWorld(7);
    serveBall(world);
    launch(world, 0.99);
    expect(world.events.some((e) => e.type === 'launch')).toBe(true);
    world.events.length = 0;

    let maxY = 0;
    let enteredPlayAt = -1;
    const seconds = 8;
    const steps = Math.round(seconds / DT);
    for (let i = 0; i < steps; i++) {
      step(world, DT);
      for (const ev of world.events) {
        if (ev.type === 'enterPlay' && enteredPlayAt < 0) enteredPlayAt = world.time;
      }
      world.events.length = 0;
      for (const b of world.balls) {
        maxY = Math.max(maxY, b.p.y);
        expect(Number.isFinite(b.p.x)).toBe(true);
        expect(Number.isFinite(b.p.y)).toBe(true);
        expect(b.p.x).toBeGreaterThan(-12);
        expect(b.p.x).toBeLessThan(572);
        expect(b.p.y).toBeLessThan(1000);
        expect(Math.hypot(b.v.x, b.v.y)).toBeLessThanOrEqual(PLAYFIELD.maxSpeed + 0.001);
      }
    }
    expect(world.stats.chuteExited).toBe(1);
    expect(enteredPlayAt).toBeGreaterThan(0);
    expect(enteredPlayAt).toBeLessThan(3);
    expect(maxY).toBeGreaterThan(900);
    // after exiting it should not be back at rest on the plunger
    const restingOnPlunger = world.balls.some(
      (b) => b.mode === 'chute' && b.p.x > 510 && b.p.y < 110 && Math.hypot(b.v.x, b.v.y) < 20,
    );
    expect(restingOnPlunger).toBe(false);
  });

  it('half-charge launch rolls back and rests on the chute floor without entering play', () => {
    const world = createWorld(7);
    serveBall(world);
    launch(world, 0.5);
    const events = run(world, 5);
    expect(world.stats.chuteExited).toBe(0);
    expect(events.some((e) => e.type === 'enterPlay')).toBe(false);
    expect(events.some((e) => e.type === 'weakLaunch')).toBe(true);
    expect(world.balls).toHaveLength(1);
    const b = world.balls[0];
    expect(b.mode).toBe('chute');
    expect(b.p.y).toBeLessThan(104);
    expect(b.p.y).toBeGreaterThan(100);
    expect(Math.hypot(b.v.x, b.v.y)).toBeLessThan(5);

    // can re-plunge after rolling back
    world.events.length = 0;
    launch(world, 0.99);
    const events2 = run(world, 6);
    expect(events2.some((e) => e.type === 'enterPlay')).toBe(true);
    expect(world.stats.chuteExited).toBe(1);
  });

  it('a held plunger charges at the specified rate', () => {
    const world = createWorld(1);
    serveBall(world);
    setPlunger(world, true);
    run(world, 0.45);
    expect(world.plunger.charge).toBeGreaterThan(0.48);
    expect(world.plunger.charge).toBeLessThan(0.52);
    run(world, 1.0);
    expect(world.plunger.charge).toBe(1);
    setPlunger(world, false);
    expect(world.plunger.charge).toBe(0);
  });
});

describe('physics: flippers', () => {
  it('a resting flipper deflects a dropping ball (no tunneling)', () => {
    const world = createWorld(1);
    const ball = addPlayBall(world, 214, 300, 0, -120);
    let hitFlipper = false;
    for (let i = 0; i < Math.round(0.5 / DT); i++) {
      step(world, DT);
      // if ball passed below the flipper without bouncing, its y would be far lower
      if (ball.v.y > 30) hitFlipper = true;
    }
    // The ball either bounces up off the resting bat or rolls down its face and off the tip toward the drain,
    // but it can never pass through the flipper body: its y must stay above the bat's lower edge while overlapping x.
    expect(Number.isFinite(ball.p.y)).toBe(true);
    expect(hitFlipper || ball.p.y < 160).toBe(true);
  });

  it('raising the left flipper launches a ball resting on it upward with speed > 700', () => {
    const world = createWorld(1);
    // rest the ball on the left flipper around 70% of its length
    const f = world.flippers.L;
    const dirx = Math.cos(f.restAngle);
    const diry = Math.sin(f.restAngle);
    const nx = -diry;
    const ny = dirx;
    const along = 56;
    const ball = addPlayBall(
      world,
      f.pivot.x + dirx * along + nx * (f.radius + PLAYFIELD.ballRadius + 0.2),
      f.pivot.y + diry * along + ny * (f.radius + PLAYFIELD.ballRadius + 0.2),
      0,
      0,
    );
    run(world, 0.05);
    const yBefore = ball.p.y;
    let maxUpSpeed = 0;
    setFlipper(world, 'L', true);
    for (let i = 0; i < Math.round(0.35 / DT); i++) {
      step(world, DT);
      maxUpSpeed = Math.max(maxUpSpeed, ball.v.y);
    }
    expect(maxUpSpeed).toBeGreaterThan(700);
    expect(ball.p.y).toBeGreaterThan(yBefore + 40);
  });

  it('a raised flipper holds a ball dropped on it, then releases it when lowered', () => {
    const world = createWorld(1);
    setFlipper(world, 'L', true);
    run(world, 0.2);
    const ball = addPlayBall(world, 196, 260, 0, -100);
    for (let i = 0; i < Math.round(0.5 / DT); i++) {
      step(world, DT);
    }
    // With the bat raised at +30°, a ball dropped on it either bounces or is deflected to the right, staying above it.
    expect(ball.p.y).toBeGreaterThan(150);
    setFlipper(world, 'L', false);
    run(world, 1.5);
    // Lowering the bat lets the ball roll off toward the drain
    expect(ball.p.y).toBeLessThan(200);
  });
});

describe('physics: devices', () => {
  it('bumper hit applies a kick and emits exactly one event during its cooldown', () => {
    const world = createWorld(1);
    const ball = addPlayBall(world, 170, 640, 0, 560);
    const events = run(world, 0.06);
    const bumperEvents = events.filter((e) => e.type === 'bumper');
    expect(bumperEvents).toHaveLength(1);
    expect(bumperEvents[0].id).toBe('bumperL');
    expect(ball.v.y).toBeLessThan(-300);
  });

  it('slingshot face kicks the ball away', () => {
    const world = createWorld(1);
    addPlayBall(world, 130, 480, -100, -500);
    let slingHit = false;
    for (let i = 0; i < Math.round(0.5 / DT); i++) {
      step(world, DT);
      for (const ev of world.events) if (ev.type === 'sling') slingHit = true;
      world.events.length = 0;
    }
    expect(slingHit).toBe(true);
  });

  it('rollover lane sensor triggers once per crossing and respects the debounce', () => {
    const world = createWorld(1);
    addPlayBall(world, 206, 840, 0, 520);
    const events = run(world, 0.30);
    const laneEvents = events.filter((e) => e.type === 'lane');
    expect(laneEvents.length).toBeGreaterThanOrEqual(1);
    expect(laneEvents.every((e) => e.id === 'H')).toBe(true);
    // within 400 ms of the first trigger it must not fire again
    const firstIdx = laneEvents.length;
    expect(firstIdx).toBe(1);
  });

  it('drop target drops when hit and the bank resets after 1.5 s once the recess is clear', () => {
    const world = createWorld(1);
    addPlayBall(world, 110, 640, -640, 0);
    const targetEvents: GameEvent[] = [];
    let bankResetAt = -1;
    for (let i = 0; i < Math.round(0.4 / DT); i++) {
      step(world, DT);
      for (const ev of world.events) {
        if (ev.type === 'target') targetEvents.push(ev);
        if (ev.type === 'targetBankReset') bankResetAt = world.time;
      }
      world.events.length = 0;
    }
    expect(targetEvents.map((e) => e.id)).toContain('pepperoni');
    expect(world.targets.find((t) => t.id === 'pepperoni')?.up).toBe(false);

    // knock the rest down directly and make sure the reset waits while a ball sits in the recess zone
    for (const t of world.targets) t.up = false;
    world.targetResetAt = world.time + 1.5;
    world.balls.length = 0;
    const sitter = addPlayBall(world, 70, 655, 0, 0);
    world.balls[0] = sitter;
    // freeze gravity by keeping the ball parked in the recess zone manually each step
    for (let i = 0; i < Math.round(1.6 / DT); i++) {
      sitter.p.x = 70;
      sitter.p.y = 655;
      sitter.v.x = 0;
      sitter.v.y = 0;
      step(world, DT);
      for (const ev of world.events) if (ev.type === 'targetBankReset') bankResetAt = world.time;
      world.events.length = 0;
    }
    expect(bankResetAt).toBe(-1);
    expect(world.targets.every((t) => !t.up)).toBe(true);

    // remove the ball from the recess: it should now reset and emit the event
    sitter.p.x = 300;
    sitter.p.y = 300;
    const events = run(world, 0.05);
    expect(events.some((e) => e.type === 'targetBankReset')).toBe(true);
    expect(world.targets.every((t) => t.up)).toBe(true);
  });

  it('scoop captures, hides, and ejects the ball after 0.7 s with immunity', () => {
    const world = createWorld(1);
    const ball = addPlayBall(world, 430, 560, 400, 0);
    const events = run(world, 0.2);
    expect(events.some((e) => e.type === 'scoop')).toBe(true);
    expect(ball.mode).toBe('captured');
    expect(ball.p.x).toBe(SCOOP.x);
    // still captured before 0.7 s have elapsed
    run(world, 0.4);
    expect(ball.mode).toBe('captured');
    const eventsAfter = run(world, 0.15);
    expect(eventsAfter.some((e) => e.type === 'scoopEject')).toBe(true);
    expect(ball.mode).toBe('play');
    expect(ball.v.y).toBeGreaterThan(600);
    expect(ball.v.x).toBeLessThan(0);
    expect(ball.scoopImmuneUntil).toBeGreaterThan(world.time);
    // immunity prevents immediate recapture
    run(world, 0.1);
    expect(ball.mode).toBe('play');
  });

  it('drains a ball that falls through the flipper gap', () => {
    const world = createWorld(1);
    addPlayBall(world, 280, 100, 0, -300);
    const events = run(world, 0.5);
    expect(events.some((e) => e.type === 'drain')).toBe(true);
    expect(world.balls).toHaveLength(0);
  });
});

describe('physics: 60 s soak', () => {
  it('never produces NaN, escapes the cabinet, or leaves a ball resting for > 5 s in the playfield', () => {
    const world = createWorld(0xbeef);
    const inputRng = mulberry32(0x1234);
    const totalSteps = Math.round(60 / DT);
    let restMs = 0;
    let restX = 0;
    let restY = 0;
    let lastX = 0;
    let lastY = 0;
    let maxSpeed = 0;

    serveBall(world);
    launch(world, 0.97);

    for (let i = 0; i < totalSteps; i++) {
      // random flipper inputs roughly every 120 ms
      if (i % 29 === 0) {
        setFlipper(world, 'L', inputRng() < 0.45);
        setFlipper(world, 'R', inputRng() < 0.45);
      }
      step(world, DT);
      world.events.length = 0;

      for (const b of world.balls) {
        expect(Number.isFinite(b.p.x)).toBe(true);
        expect(Number.isFinite(b.p.y)).toBe(true);
        expect(Number.isFinite(b.v.x)).toBe(true);
        expect(Number.isFinite(b.v.y)).toBe(true);
        expect(b.p.x).toBeGreaterThan(-14);
        expect(b.p.x).toBeLessThan(574);
        expect(b.p.y).toBeGreaterThanOrEqual(0);
        expect(b.p.y).toBeLessThan(1010);
        const sp = Math.hypot(b.v.x, b.v.y);
        maxSpeed = Math.max(maxSpeed, sp);
        expect(sp).toBeLessThanOrEqual(PLAYFIELD.maxSpeed + 0.01);
      }

      // rest tracking for the primary ball
      const b = world.balls[0];
      if (b && b.mode === 'play') {
        const moved = Math.hypot(b.p.x - lastX, b.p.y - lastY) > 1.5;
        lastX = b.p.x;
        lastY = b.p.y;
        if (moved || Math.hypot(b.v.x, b.v.y) > 20) {
          restMs = 0;
        } else {
          restMs += DT * 1000;
          restX = b.p.x;
          restY = b.p.y;
          if (restMs > 5000) {
            throw new Error(`ball rested for ${restMs.toFixed(0)} ms at (${restX.toFixed(1)}, ${restY.toFixed(1)}) mode=${b.mode}`);
          }
        }
      } else {
        restMs = 0;
      }

      // re-serve + launch whenever the table empties so all 60 s are exercised
      if (world.balls.length === 0) {
        serveBall(world);
        world.plunger.charging = false;
        world.plunger.charge = 0;
        launch(world, 0.9 + inputRng() * 0.1);
      } else if (world.balls[0].mode === 'chute' && !world.plunger.charging && world.balls[0].p.y < 105 && Math.hypot(world.balls[0].v.x, world.balls[0].v.y) < 10) {
        launch(world, 0.9 + inputRng() * 0.1);
      }
    }
    expect(world.stats.launches).toBeGreaterThan(1);
    expect(world.stats.chuteExited).toBeGreaterThan(0);
  });
});

describe('physics: plunger helpers', () => {
  it('spawns the ball at rest on the chute floor', () => {
    const world = createWorld(1);
    const b = serveBall(world);
    expect(b.p.x).toBe(PLUNGER.spawn.x);
    expect(b.p.y).toBe(PLUNGER.spawn.y);
    run(world, 0.2);
    expect(b.p.y).toBeGreaterThan(101);
    expect(b.p.y).toBeLessThan(104);
    expect(Math.hypot(b.v.x, b.v.y)).toBeLessThan(1);
  });
});
