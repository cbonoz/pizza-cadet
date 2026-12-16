/**
 * Single source of truth for Pizza Cadet's table geometry, in 2D table units.
 * Origin bottom-left, x → right, y → up-table. Playfield cabinet: x ∈ [0, 560], y ∈ [0, 980].
 * No three.js or DOM imports here — the physics engine and the mesh builders both read this.
 */

export interface Pt {
  x: number;
  y: number;
}

export const PLAYFIELD = {
  width: 560,
  height: 980,
  ballRadius: 14.5,
  gravity: 1250,
  maxSpeed: 2000,
  step: 1 / 240,
  maxStepsPerFrame: 8,
} as const;

export const WORLD = {
  /** physics x → world x − 280 */
  centerX: 280,
  /** physics y → world z = 490 − y */
  z0: 490,
} as const;

export function deg2rad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Points along a circular arc (inclusive of both ends), counter-clockwise, angles in degrees. */
export function arcPoints(cx: number, cy: number, r: number, startDeg: number, endDeg: number, segments: number): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = deg2rad(startDeg + ((endDeg - startDeg) * i) / segments);
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return pts;
}

export type WallMaterial = 'chrome' | 'wood' | 'rubber' | 'divider' | 'rail';

export interface WallDef {
  id: string;
  points: Pt[];
  halfThickness: number;
  restitution: number;
  material: WallMaterial;
  height?: number;
}

const ARC_C = { x: 280, y: 700 };

export const WALLS: WallDef[] = [
  { id: 'leftWall', points: [{ x: 0, y: 20 }, { x: 0, y: 700 }], halfThickness: 4, restitution: 0.25, material: 'rail' },
  { id: 'chuteOuter', points: [{ x: 560, y: 84 }, { x: 560, y: 700 }], halfThickness: 4, restitution: 0.25, material: 'rail' },
  { id: 'chuteFloor', points: [{ x: 506, y: 84 }, { x: 560, y: 84 }], halfThickness: 4, restitution: 0.2, material: 'chrome' },
  {
    id: 'outerArc',
    points: arcPoints(ARC_C.x, ARC_C.y, 280, 0, 180, 48),
    halfThickness: 4,
    restitution: 0.15,
    material: 'rail',
  },
  { id: 'chuteSeparator', points: [{ x: 506, y: 84 }, { x: 506, y: 700 }], halfThickness: 4, restitution: 0.2, material: 'chrome' },
  {
    id: 'chuteRailArc',
    points: arcPoints(ARC_C.x, ARC_C.y, 226, 0, 140, 36),
    halfThickness: 4,
    restitution: 0.15,
    material: 'chrome',
  },
  { id: 'targetBankBack', points: [{ x: 40, y: 420 }, { x: 40, y: 700 }], halfThickness: 4, restitution: 0.25, material: 'wood', height: 26 },
  // Sloped roof on the target bank so a ball landing there rolls off to the right instead of resting on a ledge.
  { id: 'targetBankCap', points: [{ x: 0, y: 714 }, { x: 44, y: 688 }], halfThickness: 4, restitution: 0.25, material: 'wood', height: 26 },
  { id: 'leftRamp', points: [{ x: 0, y: 290 }, { x: 150, y: 160 }], halfThickness: 4, restitution: 0.08, material: 'rail' },
  { id: 'rightRamp', points: [{ x: 506, y: 290 }, { x: 356, y: 160 }], halfThickness: 4, restitution: 0.08, material: 'rail' },
];

/** Vertical dividers between the H · O · T top lanes (built into the wall list by the physics world). */
export const LANE_DIVIDERS: { x: number; y1: number; y2: number; halfThickness: number; restitution: number }[] = [
  182.5, 229.5, 276.5, 323.5,
].map((x) => ({ x, y1: 838, y2: 888, halfThickness: 4, restitution: 0.25 }));

export interface SlingDef {
  id: 'slingL' | 'slingR';
  a: Pt;
  b: Pt;
  c: Pt;
  /** active kicking faces: a→c (upper) and b→c (lower) */
  active: [Pt, Pt][];
  plain: [Pt, Pt][];
  restitution: number;
  kick: number;
  cooldownMs: number;
  minApproach: number;
}

export const SLINGS: SlingDef[] = [
  {
    id: 'slingL',
    a: { x: 72, y: 452 },
    b: { x: 72, y: 342 },
    c: { x: 162, y: 398 },
    active: [
      [{ x: 72, y: 452 }, { x: 162, y: 398 }],
      [{ x: 72, y: 342 }, { x: 162, y: 398 }],
    ],
    plain: [[{ x: 72, y: 342 }, { x: 72, y: 452 }]],
    restitution: 0.9,
    kick: 420,
    cooldownMs: 90,
    minApproach: 60,
  },
  {
    id: 'slingR',
    a: { x: 434, y: 452 },
    b: { x: 434, y: 342 },
    c: { x: 344, y: 398 },
    active: [
      [{ x: 434, y: 452 }, { x: 344, y: 398 }],
      [{ x: 434, y: 342 }, { x: 344, y: 398 }],
    ],
    plain: [[{ x: 434, y: 342 }, { x: 434, y: 452 }]],
    restitution: 0.9,
    kick: 420,
    cooldownMs: 90,
    minApproach: 60,
  },
];

export interface BumperDef {
  id: 'bumperL' | 'bumperR' | 'bumperTop';
  x: number;
  y: number;
  r: number;
  visualR: number;
  restitution: number;
  kick: number;
  cooldownMs: number;
}

export const BUMPERS: BumperDef[] = [
  { id: 'bumperL', x: 170, y: 682, r: 30, visualR: 42, restitution: 0.55, kick: 560, cooldownMs: 80 },
  { id: 'bumperR', x: 336, y: 682, r: 30, visualR: 42, restitution: 0.55, kick: 560, cooldownMs: 80 },
  { id: 'bumperTop', x: 253, y: 762, r: 30, visualR: 42, restitution: 0.55, kick: 560, cooldownMs: 80 },
];

export interface TargetDef {
  id: 'pepperoni' | 'mushroom' | 'olive' | 'basil';
  label: string;
  color: string;
  x: number;
  y: number;
  halfLen: number;
  halfThickness: number;
  restitution: number;
}

export const TARGETS: TargetDef[] = [
  { id: 'pepperoni', label: 'Pepperoni', color: '#c8102e', x: 56, y: 640, halfLen: 16, halfThickness: 4, restitution: 0.4 },
  { id: 'mushroom', label: 'Mushroom', color: '#b08968', x: 56, y: 588, halfLen: 16, halfThickness: 4, restitution: 0.4 },
  { id: 'olive', label: 'Olive', color: '#4f6d3a', x: 56, y: 536, halfLen: 16, halfThickness: 4, restitution: 0.4 },
  { id: 'basil', label: 'Basil', color: '#3fa34d', x: 56, y: 484, halfLen: 16, halfThickness: 4, restitution: 0.4 },
];

export const TARGET_BANK = { resetDelayMs: 1500, recessX: 82, recessY1: 438, recessY2: 686 } as const;

export interface LaneDef {
  id: 'H' | 'O' | 'T';
  letter: string;
  x: number;
  y: number;
  r: number;
  /** where the glowing letter decal sits on the tablecloth */
  decalY: number;
}

export const LANES: LaneDef[] = [
  { id: 'H', letter: 'H', x: 206, y: 876, r: 22, decalY: 806 },
  { id: 'O', letter: 'O', x: 253, y: 876, r: 22, decalY: 806 },
  { id: 'T', letter: 'T', x: 300, y: 876, r: 22, decalY: 806 },
];

export const LANE_DEBOUNCE_MS = 400;

export const SCOOP = {
  id: 'oven',
  x: 462,
  y: 560,
  captureRadius: 28,
  captureMs: 700,
  ejectAngleDeg: 118,
  ejectSpeed: 900,
  immunityMs: 500,
} as const;

export interface FlipperDef {
  side: 'L' | 'R';
  pivot: Pt;
  length: number;
  radius: number;
  restAngle: number;
  upAngle: number;
  upSpeed: number;
  downSpeed: number;
  restitution: number;
}

export const FLIPPERS: Record<'L' | 'R', FlipperDef> = {
  L: {
    side: 'L',
    pivot: { x: 156, y: 158 },
    length: 81,
    radius: 13,
    restAngle: deg2rad(-30),
    upAngle: deg2rad(30),
    upSpeed: 26,
    downSpeed: 16,
    restitution: 0.3,
  },
  R: {
    side: 'R',
    pivot: { x: 350, y: 158 },
    length: 81,
    radius: 13,
    restAngle: deg2rad(210),
    upAngle: deg2rad(150),
    upSpeed: 26,
    downSpeed: 16,
    restitution: 0.3,
  },
};

export const PLUNGER = {
  /** ball center at rest on the chute floor (floor y=84 + halfThickness 4 + radius 14.5) */
  spawn: { x: 533, y: 102.5 },
  chuteChannelMinX: 506,
  playEnterMaxX: 480,
  chargeFullMs: 900,
  baseSpeed: 900,
  chargeSpeed: 900,
  minCharge: 0.05,
  launchMaxSpeedForRest: 40,
  launchRestMaxY: 115,
  weakRestMaxY: 108,
  weakRestMaxSpeed: 30,
  weakMinFlightMs: 400,
  jitter: 8,
} as const;

export const DRAIN_Y = 20;

/** Bang-bang guide points for an inlane arrow decal (visual only). */
export const CAMERA = {
  fov: 40,
  target: { x: 0, y: 30, z: 20 },
  /** direction from target toward the camera (unit-ish) */
  dir: { x: 0, y: 0.68, z: 1.0 },
  /** bounding box of everything that should stay in frame */
  box: { minX: -318, maxX: 318, minY: 0, maxY: 300, minZ: -575, maxZ: 540 },
  ndcX: 0.93,
  ndcY: 0.86,
} as const;

/** Device colors shared by 3D views and UI. */
export const PALETTE = {
  red: '#c8102e',
  cream: '#fff4e6',
  dough: '#f6d58b',
  crust: '#b5651d',
  sauce: '#d7263d',
  basil: '#3fa34d',
  mozzarella: '#fff8e7',
  chrome: '#e8eef5',
  neonPink: '#ff3d7f',
  neonAmber: '#ffb627',
  navy0: '#0d1326',
  navy1: '#1b2140',
  oak: '#6b3f1d',
} as const;
