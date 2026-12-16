'use client';

import { create } from 'zustand';
import type { ScoreEntry } from '@/game/systems/leaderboard';
import type { MissionView } from '@/game/systems/missions';
import type { ChatterView, HudPatch, LastGameView, MissionResultView, RankUpView, Screen, ScoresSource } from './hudTypes';

/** Minimal surface of PinballGame that UI actions call. Keeps React decoupled from three.js. */
export interface GameController {
  startGame(): void;
  togglePause(): void;
  pause(): void;
  resume(): void;
  restart(): void;
  quitToTitle(): void;
  toggleMute(): void;
  toggleMusic(): void;
  toggleVoice(): void;
  toggleEffects(): void;
  flipperDown(side: 'L' | 'R'): void;
  flipperUp(side: 'L' | 'R'): void;
  plungerDown(): void;
  plungerUp(): void;
  dispose(): void;
}

let controller: GameController | null = null;

export function setGameController(next: GameController | null): void {
  controller = next;
}

export interface HudState {
  screen: Screen;
  score: number;
  highScore: number;
  ballsLeft: number;
  rankIndex: number;
  nextRankAt: number | null;
  multiplier: number;
  ballSave: boolean;
  deliveries: number;
  orderNumber: number;
  mission: MissionView | null;
  missionResult: MissionResultView | null;
  rankUp: RankUpView | null;
  chatter: ChatterView | null;
  lastGame: LastGameView | null;
  scores: ScoreEntry[];
  scoresSource: ScoresSource;
  muted: boolean;
  musicOn: boolean;
  voiceOn: boolean;
  effects: 'high' | 'low';

  // bridge (called by PinballGame via callbacks)
  patch(patch: HudPatch): void;
  setScreen(screen: Screen): void;
  setMission(mission: MissionView | null): void;
  setMissionResult(result: MissionResultView | null): void;
  showChatter(chatter: ChatterView | null): void;

  // user actions
  startGame(): void;
  togglePause(): void;
  pause(): void;
  restart(): void;
  quitToTitle(): void;
  toggleMute(): void;
  toggleMusic(): void;
  toggleVoice(): void;
  toggleEffects(): void;
  flipperDown(side: 'L' | 'R'): void;
  flipperUp(side: 'L' | 'R'): void;
  plungerDown(): void;
  plungerUp(): void;
}

export const useHudStore = create<HudState>((set) => ({
  screen: 'title',
  score: 0,
  highScore: 0,
  ballsLeft: 3,
  rankIndex: 0,
  nextRankAt: 6000,
  multiplier: 1,
  ballSave: false,
  deliveries: 0,
  orderNumber: 101,
  mission: null,
  missionResult: null,
  rankUp: null,
  chatter: null,
  lastGame: null,
  scores: [],
  scoresSource: 'loading',
  muted: false,
  musicOn: true,
  voiceOn: true,
  effects: 'high',

  patch: (patch) => set(patch),
  setScreen: (screen) => set({ screen }),
  setMission: (mission) => set({ mission }),
  setMissionResult: (missionResult) => set({ missionResult }),
  showChatter: (chatter) => set({ chatter }),

  startGame: () => controller?.startGame(),
  togglePause: () => controller?.togglePause(),
  pause: () => controller?.pause(),
  restart: () => controller?.restart(),
  quitToTitle: () => controller?.quitToTitle(),
  toggleMute: () => controller?.toggleMute(),
  toggleMusic: () => controller?.toggleMusic(),
  toggleVoice: () => controller?.toggleVoice(),
  toggleEffects: () => controller?.toggleEffects(),
  flipperDown: (side) => controller?.flipperDown(side),
  flipperUp: (side) => controller?.flipperUp(side),
  plungerDown: () => controller?.plungerDown(),
  plungerUp: () => controller?.plungerUp(),
}));

/** Convenience for imperative reads outside React. */
export function hudState(): HudState {
  return useHudStore.getState();
}
