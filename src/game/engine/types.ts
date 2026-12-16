import type { Vec2 } from './vec2';

export type BallMode = 'chute' | 'play' | 'captured';

export type EngineEventType =
  | 'bumper'
  | 'sling'
  | 'lane'
  | 'target'
  | 'targetBankReset'
  | 'scoop'
  | 'scoopEject'
  | 'enterPlay'
  | 'launch'
  | 'weakLaunch'
  | 'drain'
  | 'flipperUp'
  | 'flipperDown';

export interface GameEvent {
  type: EngineEventType;
  /** device id, lane letter, flipper side, etc. */
  id?: string;
  /** launch power, ball id, lane info … */
  value?: number;
  ballId?: number;
  x?: number;
  y?: number;
}

export interface Ball {
  id: number;
  p: Vec2;
  v: Vec2;
  r: number;
  mode: BallMode;
  /** sim time (seconds) at which a captured ball is ejected */
  capturedUntil: number;
  /** sim time until which the scoop ignores this ball */
  scoopImmuneUntil: number;
  /** per-lane debounce timestamp (sim seconds) */
  laneDebounce: Record<string, number>;
  /** true after a launch until it either enters play or rolls back to rest */
  launched: boolean;
  launchedAt: number;
  /** optional recent positions for the renderer trail (not used by physics) */
  trail: Vec2[];
}

export interface FlipperState {
  side: 'L' | 'R';
  pivot: Vec2;
  length: number;
  radius: number;
  restAngle: number;
  upAngle: number;
  upSpeed: number;
  downSpeed: number;
  restitution: number;
  angle: number;
  omega: number;
  raised: boolean;
}

export interface DropTargetState {
  id: string;
  index: number;
  a: Vec2;
  b: Vec2;
  halfThickness: number;
  restitution: number;
  up: boolean;
  ingredient: string;
  downAt: number;
}

export interface BumperState {
  id: string;
  c: Vec2;
  r: number;
  restitution: number;
  kick: number;
  cooldownMs: number;
  lastHitAt: number;
}

export interface SlingFaceState {
  slingId: string;
  a: Vec2;
  b: Vec2;
  halfThickness: number;
  restitution: number;
  kick: number;
  cooldownMs: number;
  minApproach: number;
  lastHitAt: number;
}

export interface SlingWallState {
  slingId: string;
  a: Vec2;
  b: Vec2;
  halfThickness: number;
  restitution: number;
}

export interface WallState {
  id: string;
  a: Vec2;
  b: Vec2;
  halfThickness: number;
  restitution: number;
}

export interface LaneState {
  id: string;
  c: Vec2;
  r: number;
}
