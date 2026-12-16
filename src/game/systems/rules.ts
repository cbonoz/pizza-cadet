import type { GameEvent } from '../engine/types';
import {
  MISSION_CYCLE,
  MISSION_DEFS,
  createMission,
  deliveryBonus,
  missionRecordHit,
  missionToView,
  type MissionEventKind,
  type MissionId,
  type MissionState,
  type MissionView,
} from './missions';
import { MAX_RANK_INDEX, multiplierForRank, nextRankAt, rankName } from './ranks';

export const BALL_SAVE_MS = 12000;
export const MISSION_START_DELAY_MS = 3000;

export const BASE_AWARDS = {
  bumper: 100,
  sling: 50,
  lane: 250,
  hotComplete: 2000,
  target: 500,
  bankClear: 5000,
  scoop: 1500,
  delivery: 10000,
} as const;

export type DrawOutcome = 'saved' | 'nextBall' | 'gameOver';

export type RuleEvent =
  | { type: 'award'; base: number; points: number; source: string }
  | { type: 'rankUp'; rankIndex: number }
  | { type: 'ticketStart'; title: string; missionId: MissionId }
  | { type: 'ticketProgress'; title: string }
  | { type: 'ticketReady'; title: string }
  | { type: 'ticketDelivered'; missionId: MissionId; title: string; points: number; base: number; timeBonus: number }
  | { type: 'ticketFailed'; title: string }
  | { type: 'hotComplete' }
  | { type: 'bankClear' }
  | { type: 'ballSaved' }
  | { type: 'ballLost'; ballsLeft: number }
  | { type: 'gameOver'; rankIndex: number }
  | { type: 'chatter'; key: string; vars?: Record<string, string | number> };

/**
 * Pure, headless rule engine for Pizza Cadet. No DOM, no three.js, no timers of its own —
 * PinballGame feeds it engine events and ticks it with dt + whether a ball is in play.
 */
export class Rules {
  score = 0;
  rankIndex = 0;
  ballsLeft = 3;
  ballSaveMs = 0;
  deliveries = 0;
  orderCounter = 101;
  lanesLit: string[] = [];
  targetsDown = 0;
  mission: MissionState | null = null;
  missionIndex = 0;
  missionDelayMs = MISSION_START_DELAY_MS;
  gameOver = false;
  ballSaveArmed = true;
  events: RuleEvent[] = [];
  private rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  get rank(): number {
    return this.rankIndex;
  }

  get multiplier(): number {
    return multiplierForRank(this.rankIndex);
  }

  get rankLabel(): string {
    return rankName(this.rankIndex);
  }

  get nextRankScore(): number | null {
    return nextRankAt(this.rankIndex);
  }

  get missionView(): MissionView | null {
    return this.mission ? missionToView(this.mission) : null;
  }

  startGame(): void {
    this.score = 0;
    this.rankIndex = 0;
    this.ballsLeft = 3;
    this.ballSaveMs = 0;
    this.deliveries = 0;
    this.orderCounter = 101;
    this.lanesLit = [];
    this.targetsDown = 0;
    this.mission = null;
    this.missionIndex = 0;
    this.missionDelayMs = MISSION_START_DELAY_MS;
    this.gameOver = false;
    this.ballSaveArmed = true;
    this.events = [];
  }

  private chatter(key: string, vars?: Record<string, string | number>): void {
    this.events.push({ type: 'chatter', key, vars });
  }

  private push(ev: RuleEvent): void {
    this.events.push(ev);
  }

  /** Award base × multiplier, then promote through any crossed rank thresholds. */
  award(base: number, source: string): number {
    const points = base * this.multiplier;
    this.score += points;
    this.push({ type: 'award', base, points, source });
    while (this.rankIndex < MAX_RANK_INDEX) {
      const nextAt = nextRankAt(this.rankIndex);
      if (nextAt === null || this.score < nextAt) break;
      this.rankIndex += 1;
      this.push({ type: 'rankUp', rankIndex: this.rankIndex });
      this.chatter('rankUp', { rank: this.rankIndex });
    }
    return points;
  }

  /** Engine events that affect scoring/missions. Ball lifecycle is handled via the methods below. */
  handleEngineEvent(ev: GameEvent): void {
    if (this.gameOver) return;
    switch (ev.type) {
      case 'launch': {
        const power = ev.value ?? 0;
        this.chatter(power >= 0.95 ? 'fullLaunch' : 'launch');
        break;
      }
      case 'weakLaunch':
        this.chatter('weakLaunch');
        break;
      case 'enterPlay':
        if (this.ballSaveArmed) this.ballSaveMs = BALL_SAVE_MS;
        break;
      case 'bumper': {
        this.award(BASE_AWARDS.bumper, 'bumper');
        this.progressMission('bumper', ev.id);
        this.chatter('bumper');
        break;
      }
      case 'sling': {
        this.award(BASE_AWARDS.sling, 'sling');
        if (this.rng() < 0.3) this.chatter('sling');
        break;
      }
      case 'lane': {
        this.award(BASE_AWARDS.lane, 'lane');
        if (ev.id && !this.lanesLit.includes(ev.id)) {
          this.lanesLit.push(ev.id);
          if (this.lanesLit.length >= 3) {
            this.lanesLit = [];
            this.award(BASE_AWARDS.hotComplete, 'hotComplete');
            this.push({ type: 'hotComplete' });
            this.chatter('hotComplete');
          }
        }
        this.progressMission('lane', ev.id);
        break;
      }
      case 'target': {
        this.award(BASE_AWARDS.target, 'target');
        this.targetsDown += 1;
        this.progressMission('target', ev.id);
        if (this.targetsDown >= 4) {
          this.targetsDown = 0;
          this.award(BASE_AWARDS.bankClear, 'bankClear');
          this.push({ type: 'bankClear' });
          this.chatter('bankClear');
        }
        break;
      }
      case 'targetBankReset':
        this.targetsDown = 0;
        break;
      case 'scoop': {
        this.award(BASE_AWARDS.scoop, 'scoop');
        if (this.mission) {
          if (this.mission.ready) {
            this.deliverMission();
          } else {
            this.chatter('scoopEarly');
          }
        }
        break;
      }
      default:
        break;
    }
  }

  private progressMission(kind: MissionEventKind, itemId: string | undefined): void {
    if (!this.mission || this.gameOver) return;
    const becameReady = missionRecordHit(this.mission, kind, itemId);
    if (becameReady) {
      this.push({ type: 'ticketReady', title: this.mission.title });
      this.chatter('ticketReady');
    } else if (itemId) {
      this.push({ type: 'ticketProgress', title: this.mission.title });
    }
  }

  private deliverMission(): void {
    const mission = this.mission;
    if (!mission || !mission.ready) return;
    const timeBonus = deliveryBonus(mission.timeLeftMs);
    const base = BASE_AWARDS.delivery + timeBonus;
    const points = this.award(base, 'delivery');
    this.deliveries += 1;
    this.push({
      type: 'ticketDelivered',
      missionId: mission.id,
      title: mission.title,
      points,
      base,
      timeBonus,
    });
    this.chatter('delivered');
    this.finishMission();
  }

  private finishMission(): void {
    this.mission = null;
    this.missionIndex = (this.missionIndex + 1) % MISSION_CYCLE.length;
    this.missionDelayMs = MISSION_START_DELAY_MS;
  }

  private startMission(): void {
    const id = MISSION_CYCLE[this.missionIndex];
    const mission = createMission(id, this.orderCounter);
    this.orderCounter += 1;
    this.mission = mission;
    this.push({ type: 'ticketStart', title: MISSION_DEFS[id].title, missionId: id });
    this.chatter(`ticket.${id}`);
  }

  /** Advance timers. `active` is true when at least one ball is in play (not on the plunger). */
  tick(dtMs: number, active: boolean): void {
    if (!active || this.gameOver) return;
    if (this.ballSaveMs > 0) {
      this.ballSaveMs = Math.max(0, this.ballSaveMs - dtMs);
    }
    if (this.mission) {
      this.mission.timeLeftMs -= dtMs;
      if (this.mission.timeLeftMs <= 0) {
        this.mission.timeLeftMs = 0;
        const title = this.mission.title;
        this.push({ type: 'ticketFailed', title });
        this.chatter('ticketFailed');
        this.finishMission();
      }
      return;
    }
    this.missionDelayMs -= dtMs;
    if (this.missionDelayMs <= 0) {
      this.missionDelayMs = 0;
      this.startMission();
    }
  }

  /** Resolve a drained ball. Updates balls/gameOver and returns what the orchestrator should do. */
  handleDrain(): DrawOutcome {
    if (this.gameOver) return 'gameOver';
    if (this.ballSaveMs > 0) {
      this.ballSaveMs = 0;
      this.ballSaveArmed = false; // one save per serve
      this.push({ type: 'ballSaved' });
      this.chatter('ballSaved');
      return 'saved';
    }
    this.ballSaveMs = 0;
    this.ballsLeft = Math.max(0, this.ballsLeft - 1);
    if (this.ballsLeft <= 0) {
      this.gameOver = true;
      this.push({ type: 'gameOver', rankIndex: this.rankIndex });
      this.chatter('gameOver', { rank: this.rankIndex });
      return 'gameOver';
    }
    this.ballSaveArmed = true;
    this.push({ type: 'ballLost', ballsLeft: this.ballsLeft });
    this.chatter('drained');
    return 'nextBall';
  }

  /** Remove and return queued rule events. */
  drainEvents(): RuleEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }
}
