import type { ScoreEntry } from '@/game/systems/leaderboard';
import type { MissionView } from '@/game/systems/missions';

export type Screen = 'title' | 'playing' | 'paused' | 'gameover';

export interface ChatterView {
  id: number;
  lineId: string;
  text: string;
  priority: number;
  durationMs: number;
}

export interface MissionResultView {
  kind: 'delivered' | 'failed';
  title: string;
  points: number;
  at: number;
}

export interface LastGameView {
  score: number;
  rankIndex: number;
  deliveries: number;
  isNewHigh: boolean;
  /** index of the new entry on the displayed board, if it placed */
  boardRank: number | null;
}

export interface RankUpView {
  rankIndex: number;
  at: number;
}

export type ScoresSource = 'loading' | 'global' | 'local';

export interface HudPatch {
  score?: number;
  highScore?: number;
  ballsLeft?: number;
  rankIndex?: number;
  multiplier?: number;
  nextRankAt?: number | null;
  ballSave?: boolean;
  deliveries?: number;
  orderNumber?: number;
  scores?: ScoreEntry[];
  scoresSource?: ScoresSource;
  lastGame?: LastGameView | null;
  rankUp?: RankUpView | null;
  muted?: boolean;
  musicOn?: boolean;
  voiceOn?: boolean;
  effects?: 'high' | 'low';
}

/** Callbacks the game engine uses to push state into the React HUD store. */
export interface GameBridge {
  patch(patch: HudPatch): void;
  setScreen(screen: Screen): void;
  setMission(mission: MissionView | null): void;
  setMissionResult(result: MissionResultView | null): void;
  showChatter(chatter: ChatterView | null): void;
}

export type { MissionView, ScoreEntry };
