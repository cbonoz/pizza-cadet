import { BUMPERS, LANES, TARGETS } from '../table/layout';

export type MissionId = 'lunchRush' | 'hotBox' | 'fullOrder';
export type MissionEventKind = 'bumper' | 'lane' | 'target';

export interface MissionDef {
  id: MissionId;
  title: string;
  timeMs: number;
  eventKind: MissionEventKind;
  stepLabel: string;
  items: { id: string; label: string }[];
}

export const MISSION_DEFS: Record<MissionId, MissionDef> = {
  lunchRush: {
    id: 'lunchRush',
    title: 'Lunch Rush',
    timeMs: 30000,
    eventKind: 'bumper',
    stepLabel: 'Pies',
    items: BUMPERS.map((b) => ({
      id: b.id,
      label: b.id === 'bumperL' ? 'Left Pie' : b.id === 'bumperR' ? 'Right Pie' : 'Top Pie',
    })),
  },
  hotBox: {
    id: 'hotBox',
    title: 'Hot Box',
    timeMs: 30000,
    eventKind: 'lane',
    stepLabel: 'H-O-T',
    items: LANES.map((l) => ({ id: l.id, label: l.letter })),
  },
  fullOrder: {
    id: 'fullOrder',
    title: 'Full Order',
    timeMs: 35000,
    eventKind: 'target',
    stepLabel: 'Ingredients',
    items: TARGETS.map((t) => ({ id: t.id, label: t.label })),
  },
};

export const MISSION_CYCLE: MissionId[] = ['lunchRush', 'hotBox', 'fullOrder'];

export interface MissionState {
  id: MissionId;
  title: string;
  orderNo: number;
  timeTotalMs: number;
  timeLeftMs: number;
  /** ids of objective items hit so far */
  hits: string[];
  /** all objectives collected, waiting for the oven scoop */
  ready: boolean;
}

export function createMission(id: MissionId, orderNo: number): MissionState {
  const def = MISSION_DEFS[id];
  return {
    id,
    title: def.title,
    orderNo,
    timeTotalMs: def.timeMs,
    timeLeftMs: def.timeMs,
    hits: [],
    ready: false,
  };
}

/** Record an objective hit. Returns true if the mission just became ready. */
export function missionRecordHit(mission: MissionState, kind: MissionEventKind, itemId: string | undefined): boolean {
  const def = MISSION_DEFS[mission.id];
  if (def.eventKind !== kind || !itemId || mission.ready) return false;
  if (!def.items.some((i) => i.id === itemId)) return false;
  if (mission.hits.includes(itemId)) return false;
  mission.hits.push(itemId);
  if (mission.hits.length >= def.items.length) {
    mission.ready = true;
    return true;
  }
  return false;
}

export interface MissionView {
  id: MissionId;
  title: string;
  orderNo: number;
  timeLeftMs: number;
  timeTotalMs: number;
  ready: boolean;
  stepLabel: string;
  steps: { label: string; count: string; done: boolean }[];
  items: { id: string; label: string; hit: boolean }[];
}

export function missionToView(mission: MissionState): MissionView {
  const def = MISSION_DEFS[mission.id];
  const done = mission.ready;
  return {
    id: mission.id,
    title: mission.title,
    orderNo: mission.orderNo,
    timeLeftMs: Math.max(0, mission.timeLeftMs),
    timeTotalMs: mission.timeTotalMs,
    ready: mission.ready,
    stepLabel: def.stepLabel,
    steps: [
      { label: def.stepLabel, count: `${mission.hits.length}/${def.items.length}`, done },
      { label: 'Oven', count: done ? 'DELIVER' : '—', done: false },
    ],
    items: def.items.map((i) => ({ id: i.id, label: i.label, hit: mission.hits.includes(i.id) })),
  };
}

export const DELIVERY_BASE = 10000;
export const DELIVERY_TIME_BONUS_PER_SEC = 500;
export const DELIVERY_TIME_BONUS_MAX = 15000;

export function deliveryBonus(timeLeftMs: number): number {
  const secs = Math.floor(Math.max(0, timeLeftMs) / 1000);
  return Math.min(DELIVERY_TIME_BONUS_MAX, secs * DELIVERY_TIME_BONUS_PER_SEC);
}
