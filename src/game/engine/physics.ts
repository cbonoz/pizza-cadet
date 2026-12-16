import {
  BUMPERS,
  DRAIN_Y,
  FLIPPERS,
  LANES,
  LANE_DEBOUNCE_MS,
  LANE_DIVIDERS,
  PLUNGER,
  PLAYFIELD,
  SCOOP,
  SLINGS,
  TARGETS,
  TARGET_BANK,
  WALLS,
  deg2rad,
} from '../table/layout';
import { mulberry32 } from './rng';
import type {
  Ball,
  BumperState,
  DropTargetState,
  FlipperState,
  GameEvent,
  LaneState,
  SlingFaceState,
  SlingWallState,
  WallState,
} from './types';
import type { Vec2 } from './vec2';

export interface PlungerState {
  charging: boolean;
  charge: number;
}

export interface WorldStats {
  launches: number;
  chuteExited: number;
}

export interface World {
  time: number;
  balls: Ball[];
  nextBallId: number;
  flippers: Record<'L' | 'R', FlipperState>;
  plunger: PlungerState;
  bumpers: BumperState[];
  slingFaces: SlingFaceState[];
  slingWalls: SlingWallState[];
  walls: WallState[];
  targets: DropTargetState[];
  lanes: LaneState[];
  /** sim time at which a fully-down target bank should pop back up, or null */
  targetResetAt: number | null;
  events: GameEvent[];
  rng: () => number;
  stats: WorldStats;
}

const REST_SPEED = 35;
const BUMPER_MIN_APPROACH = 25;
const TARGET_MIN_APPROACH = 20;

export const DEFAULT_SEED = 0x51ce;

export function createWorld(seed: number = DEFAULT_SEED): World {
  const walls: WallState[] = [];
  for (const def of WALLS) {
    for (let i = 0; i < def.points.length - 1; i++) {
      walls.push({
        id: def.id,
        a: { ...def.points[i] },
        b: { ...def.points[i + 1] },
        halfThickness: def.halfThickness,
        restitution: def.restitution,
      });
    }
  }
  for (const d of LANE_DIVIDERS) {
    walls.push({
      id: 'laneDivider',
      a: { x: d.x, y: d.y1 },
      b: { x: d.x, y: d.y2 },
      halfThickness: d.halfThickness,
      restitution: d.restitution,
    });
  }

  const slingFaces: SlingFaceState[] = [];
  const slingWalls: SlingWallState[] = [];
  for (const s of SLINGS) {
    for (const [a, b] of s.active) {
      slingFaces.push({
        slingId: s.id,
        a: { ...a },
        b: { ...b },
        halfThickness: 4,
        restitution: s.restitution,
        kick: s.kick,
        cooldownMs: s.cooldownMs,
        minApproach: s.minApproach,
        lastHitAt: -10,
      });
    }
    for (const [a, b] of s.plain) {
      slingWalls.push({ slingId: s.id, a: { ...a }, b: { ...b }, halfThickness: 4, restitution: 0.3 });
    }
  }

  const bumpers: BumperState[] = BUMPERS.map((b) => ({
    id: b.id,
    c: { x: b.x, y: b.y },
    r: b.r,
    restitution: b.restitution,
    kick: b.kick,
    cooldownMs: b.cooldownMs,
    lastHitAt: -10,
  }));

  const targets: DropTargetState[] = TARGETS.map((t, index) => ({
    id: t.id,
    index,
    a: { x: t.x, y: t.y - t.halfLen },
    b: { x: t.x, y: t.y + t.halfLen },
    halfThickness: t.halfThickness,
    restitution: t.restitution,
    up: true,
    ingredient: t.label,
    downAt: -10,
  }));

  const lanes: LaneState[] = LANES.map((l) => ({ id: l.id, c: { x: l.x, y: l.y }, r: l.r }));

  const makeFlipper = (side: 'L' | 'R'): FlipperState => {
    const def = FLIPPERS[side];
    return {
      side,
      pivot: { ...def.pivot },
      length: def.length,
      radius: def.radius,
      restAngle: def.restAngle,
      upAngle: def.upAngle,
      upSpeed: def.upSpeed,
      downSpeed: def.downSpeed,
      restitution: def.restitution,
      angle: def.restAngle,
      omega: 0,
      raised: false,
    };
  };

  return {
    time: 0,
    balls: [],
    nextBallId: 1,
    flippers: { L: makeFlipper('L'), R: makeFlipper('R') },
    plunger: { charging: false, charge: 0 },
    bumpers,
    slingFaces,
    slingWalls,
    walls,
    targets,
    lanes,
    targetResetAt: null,
    events: [],
    rng: mulberry32(seed),
    stats: { launches: 0, chuteExited: 0 },
  };
}

export function serveBall(world: World): Ball {
  const ball: Ball = {
    id: world.nextBallId++,
    p: { x: PLUNGER.spawn.x, y: PLUNGER.spawn.y },
    v: { x: 0, y: 0 },
    r: PLAYFIELD.ballRadius,
    mode: 'chute',
    capturedUntil: 0,
    scoopImmuneUntil: 0,
    laneDebounce: {},
    launched: false,
    launchedAt: -10,
    trail: [],
  };
  world.balls.push(ball);
  return ball;
}

export function setFlipper(world: World, side: 'L' | 'R', down: boolean): void {
  const f = world.flippers[side];
  if (f.raised === down) return;
  f.raised = down;
  world.events.push({ type: down ? 'flipperUp' : 'flipperDown', id: side });
}

function plungerBall(world: World): Ball | null {
  for (const b of world.balls) {
    if (
      b.mode === 'chute' &&
      b.p.x > PLUNGER.chuteChannelMinX &&
      b.p.y < PLUNGER.launchRestMaxY &&
      Math.hypot(b.v.x, b.v.y) < PLUNGER.launchMaxSpeedForRest
    ) {
      return b;
    }
  }
  return null;
}

export function setPlunger(world: World, down: boolean): void {
  const pl = world.plunger;
  if (down) {
    if (!pl.charging) {
      pl.charging = true;
      pl.charge = 0;
    }
    return;
  }
  if (!pl.charging) return;
  pl.charging = false;
  const charge = pl.charge;
  pl.charge = 0;
  if (charge < PLUNGER.minCharge) return;
  const b = plungerBall(world);
  if (!b) return;
  b.v.x = (world.rng() * 2 - 1) * PLUNGER.jitter;
  b.v.y = PLUNGER.baseSpeed + PLUNGER.chargeSpeed * charge;
  b.launched = true;
  b.launchedAt = world.time;
  world.stats.launches++;
  world.events.push({ type: 'launch', value: charge, ballId: b.id });
}

export function isRecessClear(world: World): boolean {
  for (const b of world.balls) {
    if (b.p.x < TARGET_BANK.recessX && b.p.y > TARGET_BANK.recessY1 && b.p.y < TARGET_BANK.recessY2) {
      return false;
    }
  }
  return true;
}

export function resetTargets(world: World): void {
  for (const t of world.targets) t.up = true;
  world.targetResetAt = null;
}

export function plungerChargeLevel(world: World): number {
  return world.plunger.charging ? world.plunger.charge : 0;
}

interface Hit {
  nx: number;
  ny: number;
  /** incoming normal velocity (negative when approaching) */
  vn: number;
}

function approachSegment(b: Ball, ax: number, ay: number, bx: number, by: number, h: number, restitution: number): Hit | null {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby;
  let t = len2 > 0 ? ((b.p.x - ax) * abx + (b.p.y - ay) * aby) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = ax + abx * t;
  const qy = ay + aby * t;
  const dx = b.p.x - qx;
  const dy = b.p.y - qy;
  let d = Math.hypot(dx, dy);
  const minD = b.r + h;
  if (d >= minD) return null;
  let nx: number;
  let ny: number;
  if (d > 1e-6) {
    nx = dx / d;
    ny = dy / d;
  } else {
    nx = 0;
    ny = 1;
    d = 0;
  }
  b.p.x += nx * (minD - d);
  b.p.y += ny * (minD - d);
  const vn = b.v.x * nx + b.v.y * ny;
  if (vn < 0) {
    const e = vn > -REST_SPEED ? 0 : restitution;
    const j = -(1 + e) * vn;
    b.v.x += j * nx;
    b.v.y += j * ny;
  }
  return { nx, ny, vn };
}

function approachCircle(b: Ball, cx: number, cy: number, cr: number, restitution: number): Hit | null {
  const dx = b.p.x - cx;
  const dy = b.p.y - cy;
  let d = Math.hypot(dx, dy);
  const minD = b.r + cr;
  if (d >= minD) return null;
  let nx: number;
  let ny: number;
  if (d > 1e-6) {
    nx = dx / d;
    ny = dy / d;
  } else {
    nx = 0;
    ny = 1;
    d = 0;
  }
  b.p.x += nx * (minD - d);
  b.p.y += ny * (minD - d);
  const vn = b.v.x * nx + b.v.y * ny;
  if (vn < 0) {
    const e = vn > -REST_SPEED ? 0 : restitution;
    const j = -(1 + e) * vn;
    b.v.x += j * nx;
    b.v.y += j * ny;
  }
  return { nx, ny, vn };
}

function collideFlipper(b: Ball, f: FlipperState): void {
  const cos = Math.cos(f.angle);
  const sin = Math.sin(f.angle);
  const tipx = f.pivot.x + cos * f.length;
  const tipy = f.pivot.y + sin * f.length;
  const abx = tipx - f.pivot.x;
  const aby = tipy - f.pivot.y;
  const len2 = abx * abx + aby * aby;
  let t = len2 > 0 ? ((b.p.x - f.pivot.x) * abx + (b.p.y - f.pivot.y) * aby) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = f.pivot.x + abx * t;
  const qy = f.pivot.y + aby * t;
  const dx = b.p.x - qx;
  const dy = b.p.y - qy;
  let d = Math.hypot(dx, dy);
  const minD = b.r + f.radius;
  if (d >= minD) return;
  let nx: number;
  let ny: number;
  if (d > 1e-6) {
    nx = dx / d;
    ny = dy / d;
  } else {
    // degenerate: push along the flipper's leading normal
    nx = -sin;
    ny = cos;
    d = 0;
  }
  b.p.x += nx * (minD - d);
  b.p.y += ny * (minD - d);

  // surface velocity at the contact point: u = ω · perp(r), perp(x, y) = (−y, x)
  const rx = qx - f.pivot.x;
  const ry = qy - f.pivot.y;
  const ux = -f.omega * ry;
  const uy = f.omega * rx;
  const rvx = b.v.x - ux;
  const rvy = b.v.y - uy;
  const vn = rvx * nx + rvy * ny;
  const movingUp = f.raised && Math.abs(f.omega) > 1e-3;
  const un = ux * nx + uy * ny;

  if (vn < 0) {
    const e = vn > -REST_SPEED ? 0 : f.restitution;
    const j = -(1 + e) * vn;
    b.v.x += j * nx;
    b.v.y += j * ny;
    if (movingUp) {
      const bn = b.v.x * nx + b.v.y * ny;
      if (bn < un) {
        b.v.x += (un - bn) * nx;
        b.v.y += (un - bn) * ny;
      }
    }
  } else if (movingUp) {
    // flipper swinging into a ball that isn't approaching in the flipper's frame
    const bn = b.v.x * nx + b.v.y * ny;
    if (bn < un) {
      b.v.x += (un - bn) * nx;
      b.v.y += (un - bn) * ny;
    }
  }
}

function updateFlippers(world: World, dt: number): void {
  for (const side of ['L', 'R'] as const) {
    const f = world.flippers[side];
    const target = f.raised ? f.upAngle : f.restAngle;
    const old = f.angle;
    const diff = target - f.angle;
    const stepSize = (f.raised ? f.upSpeed : f.downSpeed) * dt;
    if (Math.abs(diff) <= stepSize) {
      f.angle = target;
    } else {
      f.angle += Math.sign(diff) * stepSize;
    }
    f.omega = (f.angle - old) / dt;
  }
}

function clampSpeed(b: Ball): void {
  const sp = Math.hypot(b.v.x, b.v.y);
  if (sp > PLAYFIELD.maxSpeed) {
    const k = PLAYFIELD.maxSpeed / sp;
    b.v.x *= k;
    b.v.y *= k;
  }
}

function ejectFromScoop(world: World, b: Ball): void {
  const a = deg2rad(SCOOP.ejectAngleDeg);
  const cs = Math.cos(a);
  const sn = Math.sin(a);
  b.mode = 'play';
  b.p.x = SCOOP.x + cs * 8;
  b.p.y = SCOOP.y + sn * 8;
  b.v.x = cs * SCOOP.ejectSpeed;
  b.v.y = sn * SCOOP.ejectSpeed;
  b.scoopImmuneUntil = world.time + SCOOP.immunityMs / 1000;
  world.events.push({ type: 'scoopEject', id: SCOOP.id, ballId: b.id });
}

/** Advance the simulation by one fixed step. Returns world.events via reference (never cleared here). */
export function step(world: World, dt: number): void {
  world.time += dt;
  const { time } = world;

  updateFlippers(world, dt);

  const pl = world.plunger;
  if (pl.charging) {
    pl.charge = Math.min(1, pl.charge + dt / (PLUNGER.chargeFullMs / 1000));
  }

  let drained = false;

  for (const b of world.balls) {
    if (b.mode === 'captured') {
      if (time >= b.capturedUntil) ejectFromScoop(world, b);
      continue;
    }

    // integrate
    b.v.y -= PLAYFIELD.gravity * dt;
    const drag = 1 - 0.05 * dt;
    b.v.x *= drag;
    b.v.y *= drag;
    clampSpeed(b);
    b.p.x += b.v.x * dt;
    b.p.y += b.v.y * dt;

    // static walls (two passes keeps corners stable at 240 Hz)
    for (let pass = 0; pass < 2; pass++) {
      for (const w of world.walls) {
        approachSegment(b, w.a.x, w.a.y, w.b.x, w.b.y, w.halfThickness, w.restitution);
      }
    }

    // slingshots: plain backs first, then active faces
    for (const w of world.slingWalls) {
      approachSegment(b, w.a.x, w.a.y, w.b.x, w.b.y, w.halfThickness, w.restitution);
    }
    for (const face of world.slingFaces) {
      const hit = approachSegment(b, face.a.x, face.a.y, face.b.x, face.b.y, face.halfThickness, face.restitution);
      if (!hit) continue;
      if (-hit.vn > face.minApproach && (time - face.lastHitAt) * 1000 >= face.cooldownMs) {
        face.lastHitAt = time;
        b.v.x += hit.nx * face.kick;
        b.v.y += hit.ny * face.kick;
        world.events.push({ type: 'sling', id: face.slingId, x: b.p.x, y: b.p.y });
      }
    }

    // pop bumpers
    for (const bump of world.bumpers) {
      const hit = approachCircle(b, bump.c.x, bump.c.y, bump.r, bump.restitution);
      if (!hit) continue;
      if (-hit.vn > BUMPER_MIN_APPROACH && (time - bump.lastHitAt) * 1000 >= bump.cooldownMs) {
        bump.lastHitAt = time;
        b.v.x += hit.nx * bump.kick;
        b.v.y += hit.ny * bump.kick;
        world.events.push({ type: 'bumper', id: bump.id, x: b.p.x, y: b.p.y });
      }
    }

    // drop targets
    for (const t of world.targets) {
      if (!t.up) continue;
      const hit = approachSegment(b, t.a.x, t.a.y, t.b.x, t.b.y, t.halfThickness, t.restitution);
      if (hit && -hit.vn > TARGET_MIN_APPROACH) {
        t.up = false;
        t.downAt = time;
        world.events.push({ type: 'target', id: t.id, x: b.p.x, y: b.p.y });
      }
    }
    if (world.targets.every((t) => !t.up) && world.targetResetAt === null) {
      world.targetResetAt = time + TARGET_BANK.resetDelayMs / 1000;
    }

    // flippers
    collideFlipper(b, world.flippers.L);
    collideFlipper(b, world.flippers.R);
    clampSpeed(b);

    // chute → play transition (only possible past the top-left arc exit)
    if (b.mode === 'chute' && b.p.x < PLUNGER.playEnterMaxX) {
      b.mode = 'play';
      b.launched = false;
      world.stats.chuteExited++;
      world.events.push({ type: 'enterPlay', ballId: b.id, x: b.p.x, y: b.p.y });
    }

    // weak launch rolled back to the plunger
    if (
      b.mode === 'chute' &&
      b.launched &&
      time - b.launchedAt > PLUNGER.weakMinFlightMs / 1000 &&
      b.p.y < PLUNGER.weakRestMaxY &&
      Math.hypot(b.v.x, b.v.y) < PLUNGER.weakRestMaxSpeed
    ) {
      b.launched = false;
      world.events.push({ type: 'weakLaunch', ballId: b.id });
    }

    // a ball that somehow ends up resting in the chute during play can be re-plunged
    if (
      b.mode === 'play' &&
      b.p.x > PLUNGER.chuteChannelMinX + 6 &&
      b.p.y < 112 &&
      Math.hypot(b.v.x, b.v.y) < 30
    ) {
      b.mode = 'chute';
    }

    // scoop capture
    if (b.mode === 'play' && time >= b.scoopImmuneUntil) {
      const dxs = b.p.x - SCOOP.x;
      const dys = b.p.y - SCOOP.y;
      if (dxs * dxs + dys * dys < SCOOP.captureRadius * SCOOP.captureRadius) {
        b.mode = 'captured';
        b.capturedUntil = time + SCOOP.captureMs / 1000;
        b.p.x = SCOOP.x;
        b.p.y = SCOOP.y;
        b.v.x = 0;
        b.v.y = 0;
        world.events.push({ type: 'scoop', id: SCOOP.id, ballId: b.id, x: SCOOP.x, y: SCOOP.y });
        continue;
      }
    }

    // rollover lane sensors
    if (b.mode === 'play') {
      for (const lane of world.lanes) {
        const dxl = b.p.x - lane.c.x;
        const dyl = b.p.y - lane.c.y;
        if (dxl * dxl + dyl * dyl >= lane.r * lane.r) continue;
        const last = b.laneDebounce[lane.id] ?? -10;
        if ((time - last) * 1000 < LANE_DEBOUNCE_MS) continue;
        b.laneDebounce[lane.id] = time;
        world.events.push({ type: 'lane', id: lane.id, x: b.p.x, y: b.p.y });
      }
    }

    // drain
    if (b.p.y < DRAIN_Y) {
      world.events.push({ type: 'drain', ballId: b.id, x: b.p.x, y: b.p.y });
      drained = true;
    }
  }

  if (drained) {
    world.balls = world.balls.filter((b) => b.p.y >= DRAIN_Y);
  }

  // target bank pops back up after its delay, once the recess is clear
  if (world.targetResetAt !== null && time >= world.targetResetAt && isRecessClear(world)) {
    resetTargets(world);
    world.events.push({ type: 'targetBankReset' });
  }
}

export type { Vec2 };
