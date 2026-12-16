import * as THREE from 'three';
import { AudioEngine } from './audio/audioEngine';
import { createWorld, serveBall, setFlipper, setPlunger, step, type World } from './engine/physics';
import type { GameEvent } from './engine/types';
import { LANES, PLAYFIELD } from './table/layout';
import { createRenderEnv, type RenderEnv } from './table/scene';
import { buildTable, type TableStatic } from './table/tableMesh';
import { Devices } from './table/devices';
import { Rules, type RuleEvent } from './systems/rules';
import { linePriority, lineText, resolveLineId } from './systems/chatter';
import { bestScore, utcDateISO, type ScoreEntry } from './systems/leaderboard';
import {
  fetchGlobalScores,
  loadLocalScores,
  loadSettings,
  mergeIntoLocalScores,
  saveLocalScore,
  saveSettings,
  submitScoreRemote,
  type Settings,
} from './systems/highScores';
import type { ChatterView, GameBridge, HudPatch, LastGameView, MissionResultView, Screen, ScoresSource } from '@/state/hudTypes';

const STEP = PLAYFIELD.step;

export interface DebugState {
  screen: Screen;
  score: number;
  ballsLeft: number;
  rankIndex: number;
  multiplier: number;
  deliveries: number;
  ballCount: number;
  ballPos: { x: number; y: number } | null;
  ballMode: string | null;
  missionId: string | null;
  missionState: 'idle' | 'active' | 'ready';
  chuteExitedCount: number;
  launches: number;
  orderNo: number;
  scoresSource: ScoresSource;
  soundCount: number;
  audioReady: boolean;
  audioClips: number;
  audioMusic: boolean;
  drawCalls: number;
  triangles: number;
}

export interface DebugApi {
  startGame(): void;
  stepFor(ms: number): void;
  forceDrain(): void;
  getState(): DebugState;
}

declare global {
  interface Window {
    __PIZZA_CADET__?: DebugApi;
  }
}

export class PinballGame {
  private env: RenderEnv;
  private table: TableStatic;
  private devices: Devices;
  private world: World;
  private rules = new Rules();
  private audio = new AudioEngine();
  private bridge: GameBridge;
  private settings: Settings;

  private screen: Screen = 'title';
  private accumulator = 0;
  private lastFrameMs = 0;
  private gameClockMs = 0;
  private serveAtMs: number | null = null;
  private pendingGameOverAt: number | null = null;

  private highScoreDisplayed = 0;
  private bestBeforeGame = 0;
  private scoresSource: ScoresSource = 'local';
  private lastGame: LastGameView | null = null;

  private attractT = 0;
  private bumperCombo = 0;
  private lastBumperAt = -1e9;
  private missionHudAcc = 0;

  private chatterSeq = 1;
  private chatterCurrent: { msg: ChatterView; endsAt: number } | null = null;
  private chatterPending: { msg: ChatterView; at: number } | null = null;
  private flavorLastAt = new Map<string, number>();

  private listeners: { target: EventTarget; type: string; fn: EventListener; opts?: AddEventListenerOptions }[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private running = true;
  private soundCount = 0;

  constructor(canvas: HTMLCanvasElement, bridge: GameBridge, opts: { settings?: Settings; localScores?: ScoreEntry[] } = {}) {
    this.bridge = bridge;
    this.settings = opts.settings ?? loadSettings();

    this.env = createRenderEnv(canvas);
    this.table = buildTable(this.env.scene);
    this.devices = new Devices();
    this.env.scene.add(this.devices.group);

    // generated backglass art (falls back to the procedural backglass if missing)
    new THREE.TextureLoader()
      .loadAsync('/assets/backglass.webp')
      .then((tex) => {
        if (this.running) this.table.setBackglassTexture(tex);
      })
      .catch(() => undefined);

    this.world = createWorld();
    serveBall(this.world); // attract-mode ball resting on the plunger

    // audio + visuals follow persisted settings
    this.audio.setSettings({ muted: this.settings.muted, musicOn: this.settings.musicOn, voiceOn: this.settings.voiceOn });
    this.audio.setPaused(false);
    this.env.setEffects(this.settings.effects === 'low' ? 'low' : 'high');

    const local = opts.localScores ?? loadLocalScores();
    this.highScoreDisplayed = bestScore(local);
    this.bestBeforeGame = this.highScoreDisplayed;

    this.attachInput();
    this.observeResize();
    this.bridge.patch({
      muted: this.settings.muted,
      musicOn: this.settings.musicOn,
      voiceOn: this.settings.voiceOn,
      effects: this.settings.effects,
      scores: local,
      scoresSource: this.scoresSource,
      highScore: this.highScoreDisplayed,
    });
    this.bridge.setScreen('title');
    this.devices.syncFromWorld(this.world);
    this.env.renderer.setAnimationLoop(this.frame);
    void this.refreshLeaderboard();
    this.installDebug();
  }

  // ============================================================ public API (store → engine)

  startGame(): void {
    if (!this.running) return;
    this.audio.unlock();
    this.releaseAllInputs();
    this.audio.stopCharge();
    this.clearChatter();
    this.world = createWorld();
    this.rules = new Rules();
    this.rules.startGame();
    this.rules.drainEvents();
    this.devices.resetAll();
    serveBall(this.world);
    this.accumulator = 0;
    this.lastFrameMs = 0;
    this.gameClockMs = 0;
    this.serveAtMs = null;
    this.pendingGameOverAt = null;
    this.missionHudAcc = 0;
    this.bumperCombo = 0;
    this.bestBeforeGame = this.highScoreDisplayed;
    this.lastGame = null;
    this.flavorLastAt.clear();
    this.screen = 'playing';
    this.env.setDrift(0, 0);
    this.audio.setPaused(false);
    this.bridge.setScreen('playing');
    this.bridge.setMission(null);
    this.bridge.setMissionResult(null);
    this.bridge.patch({ lastGame: null, rankUp: null });
    this.syncHud();
    this.say('start');
    void this.refreshLeaderboard();
  }

  togglePause(): void {
    if (this.screen === 'playing') this.pause();
    else if (this.screen === 'paused') this.resume();
  }

  pause(): void {
    if (this.screen !== 'playing') return;
    this.screen = 'paused';
    this.releaseAllInputs();
    this.audio.stopCharge();
    this.audio.setPaused(true);
    this.clearChatter();
    this.bridge.setScreen('paused');
  }

  resume(): void {
    if (this.screen !== 'paused') return;
    this.screen = 'playing';
    this.accumulator = 0;
    this.lastFrameMs = 0;
    this.env.setDrift(0, 0);
    this.audio.setPaused(false);
    this.bridge.setScreen('playing');
  }

  quitToTitle(): void {
    this.releaseAllInputs();
    this.audio.stopCharge();
    this.audio.setPaused(false);
    this.clearChatter();
    this.world = createWorld();
    serveBall(this.world);
    this.rules = new Rules();
    this.devices.resetAll();
    this.ovensReady(false);
    this.serveAtMs = null;
    this.pendingGameOverAt = null;
    this.lastGame = null;
    this.screen = 'title';
    this.env.setDrift(0, 0);
    this.bridge.setMission(null);
    this.bridge.setMissionResult(null);
    this.bridge.showChatter(null);
    this.bridge.setScreen('title');
    this.syncHud();
    this.bridge.patch({ lastGame: null, rankUp: null });
    void this.refreshLeaderboard();
  }

  restart(): void {
    this.startGame();
  }

  toggleMute(): void {
    this.audio.unlock();
    this.settings = { ...this.settings, muted: !this.settings.muted };
    this.audio.setSettings({ muted: this.settings.muted });
    saveSettings(this.settings);
    this.bridge.patch({ muted: this.settings.muted });
  }

  toggleMusic(): void {
    this.audio.unlock();
    this.settings = { ...this.settings, musicOn: !this.settings.musicOn };
    this.audio.setSettings({ musicOn: this.settings.musicOn });
    saveSettings(this.settings);
    this.bridge.patch({ musicOn: this.settings.musicOn });
  }

  toggleVoice(): void {
    this.audio.unlock();
    this.settings = { ...this.settings, voiceOn: !this.settings.voiceOn };
    this.audio.setSettings({ voiceOn: this.settings.voiceOn });
    saveSettings(this.settings);
    this.bridge.patch({ voiceOn: this.settings.voiceOn });
  }

  toggleEffects(): void {
    this.settings = { ...this.settings, effects: this.settings.effects === 'high' ? 'low' : 'high' };
    this.env.setEffects(this.settings.effects === 'high' ? 'high' : 'low');
    saveSettings(this.settings);
    this.bridge.patch({ effects: this.settings.effects });
  }

  flipperDown(side: 'L' | 'R'): void {
    if (this.screen !== 'playing') return;
    setFlipper(this.world, side, true);
  }

  flipperUp(side: 'L' | 'R'): void {
    if (this.screen !== 'playing') return;
    setFlipper(this.world, side, false);
  }

  plungerDown(): void {
    if (this.screen !== 'playing') return;
    this.audio.unlock();
    if (this.world.plunger.charging) return;
    setPlunger(this.world, true);
    this.audio.startCharge();
  }

  plungerUp(): void {
    if (this.screen !== 'playing') return;
    setPlunger(this.world, false);
    this.audio.stopCharge();
  }

  dispose(): void {
    if (!this.running) return;
    this.running = false;
    this.env.renderer.setAnimationLoop(null);
    for (const l of this.listeners) l.target.removeEventListener(l.type, l.fn, l.opts);
    this.listeners = [];
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.audio.dispose();
    this.devices.dispose();
    this.table.dispose();
    this.env.dispose();
    if (typeof window !== 'undefined' && window.__PIZZA_CADET__) delete window.__PIZZA_CADET__;
  }

  // ============================================================ frame loop

  private frame = (timeMs: number): void => {
    if (!this.running) return;
    const dtMs = this.lastFrameMs ? Math.min(50, Math.max(0, timeMs - this.lastFrameMs)) : 16.7;
    this.lastFrameMs = timeMs;
    const dt = dtMs / 1000;

    if (this.screen === 'playing') {
      this.env.setDrift(0, 0);
      this.accumulator += dt;
      let steps = 0;
      while (this.accumulator >= STEP && steps < PLAYFIELD.maxStepsPerFrame) {
        step(this.world, STEP);
        this.rules.tick(STEP * 1000, this.isBallActive());
        this.gameClockMs += STEP * 1000;
        this.accumulator -= STEP;
        steps += 1;
      }
      if (steps >= PLAYFIELD.maxStepsPerFrame) this.accumulator = 0;
      if (this.world.plunger.charging) this.audio.setCharge(this.world.plunger.charge);

      this.processWorldEvents();
      this.processRuleEvents();
      this.spawnLogic();
      this.updateChatter(performance.now());
      this.missionHudAcc += dtMs;
      if (this.missionHudAcc >= 100) {
        this.missionHudAcc = 0;
        if (this.rules.mission) this.bridge.setMission(this.rules.missionView);
      }
    } else if (this.screen === 'title') {
      this.attractT += dt;
      this.env.setDrift(Math.sin(this.attractT * 0.32) * 16, Math.sin(this.attractT * 0.21) * 5);
    }

    this.devices.setAttract(this.screen === 'title');
    this.devices.syncFromWorld(this.world);
    this.devices.update(dt);
    this.env.render();
  };

  private isBallActive(): boolean {
    for (const b of this.world.balls) if (b.mode === 'play') return true;
    return false;
  }

  // ============================================================ simulation plumbing

  private processWorldEvents(): void {
    const events = this.world.events;
    if (events.length === 0) return;
    const batch = events.splice(0, events.length);
    for (const ev of batch) this.handleWorldEvent(ev);
    this.syncLaneLights();
    this.syncHud();
  }

  private handleWorldEvent(ev: GameEvent): void {
    switch (ev.type) {
      case 'flipperUp':
        this.sfx('flipperUp');
        break;
      case 'flipperDown':
        this.sfx('flipperDown');
        break;
      case 'bumper': {
        const now = performance.now();
        this.bumperCombo = now - this.lastBumperAt < 1400 ? Math.min(6, this.bumperCombo + 1) : 0;
        this.lastBumperAt = now;
        if (ev.id) this.devices.fxBumper(ev.id);
        this.sfx('bumper', { combo: this.bumperCombo });
        break;
      }
      case 'sling':
        if (ev.id) this.devices.fxSling(ev.id);
        this.sfx('sling');
        break;
      case 'lane':
        if (ev.id === 'H') this.sfx('laneH');
        else if (ev.id === 'O') this.sfx('laneO');
        else if (ev.id === 'T') this.sfx('laneT');
        break;
      case 'target':
        this.devices.fxTarget();
        this.sfx('targetDrop');
        break;
      case 'targetBankReset':
        this.sfx('bankReset');
        break;
      case 'scoop':
        this.devices.fxScoopCapture();
        this.sfx('scoopCapture');
        break;
      case 'scoopEject':
        this.devices.fxScoopEject();
        this.sfx('scoopEject');
        break;
      case 'launch':
        this.audio.stopCharge();
        this.sfx('launch');
        break;
      case 'drain':
        this.handleDrain();
        break;
      default:
        break;
    }
    this.rules.handleEngineEvent(ev);
  }

  private handleDrain(): void {
    const outcome = this.rules.handleDrain();
    if (outcome === 'saved') {
      this.sfx('drain');
      serveBall(this.world);
    } else if (outcome === 'nextBall') {
      this.sfx('drain');
      this.serveAtMs = this.gameClockMs + 1000;
    } else {
      this.sfx('drain');
      this.pendingGameOverAt = this.gameClockMs + 1200;
    }
    this.syncHud();
  }

  private spawnLogic(): void {
    if (this.screen !== 'playing') return;
    if (this.serveAtMs !== null && this.gameClockMs >= this.serveAtMs) {
      this.serveAtMs = null;
      if (this.world.balls.length === 0 && !this.rules.gameOver) {
        serveBall(this.world);
      }
    }
    if (this.pendingGameOverAt !== null && this.gameClockMs >= this.pendingGameOverAt) {
      this.finalizeGameOver();
    }
  }

  private processRuleEvents(): void {
    const events = this.rules.drainEvents();
    if (events.length === 0) return;
    let missionDirty = false;
    for (const ev of events) this.handleRuleEvent(ev, () => (missionDirty = true));
    if (missionDirty) this.bridge.setMission(this.rules.missionView);
    this.syncLaneLights();
    this.syncHud();
  }

  private handleRuleEvent(ev: RuleEvent, markMission: () => void): void {
    switch (ev.type) {
      case 'award':
        break;
      case 'rankUp':
        this.bridge.patch({ rankUp: { rankIndex: ev.rankIndex, at: Date.now() } });
        this.sfx('rankUp');
        break;
      case 'ticketStart':
        markMission();
        this.bridge.setMissionResult(null);
        this.ovensReady(false);
        this.sfx('missionStart');
        break;
      case 'ticketProgress':
        markMission();
        break;
      case 'ticketReady':
        markMission();
        this.ovensReady(true);
        this.sfx('ready');
        break;
      case 'ticketDelivered': {
        markMission();
        this.ovensReady(false);
        this.sfx('delivered');
        const result: MissionResultView = { kind: 'delivered', title: ev.title, points: ev.points, at: Date.now() };
        this.bridge.setMissionResult(result);
        break;
      }
      case 'ticketFailed': {
        markMission();
        this.ovensReady(false);
        this.sfx('missionFailed');
        const result: MissionResultView = { kind: 'failed', title: ev.title, points: 0, at: Date.now() };
        this.bridge.setMissionResult(result);
        break;
      }
      case 'hotComplete':
        break;
      case 'bankClear':
        break;
      case 'ballSaved':
        this.sfx('ballSaved');
        break;
      case 'ballLost':
        this.syncHud();
        break;
      case 'gameOver':
        this.syncHud();
        break;
      case 'chatter':
        this.say(ev.key, ev.vars);
        break;
    }
  }

  private finalizeGameOver(): void {
    this.pendingGameOverAt = null;
    const score = this.rules.score;
    const isNewHigh = score > 0 && score > this.bestBeforeGame;
    const entry: ScoreEntry | null =
      score > 0
        ? { score, rankIndex: this.rules.rankIndex, deliveries: this.rules.deliveries, dateISO: utcDateISO() }
        : null;

    let local = loadLocalScores();
    if (entry) local = saveLocalScore(entry);

    this.screen = 'gameover';
    this.env.setDrift(0, 0);
    this.releaseAllInputs();
    this.audio.stopCharge();
    this.scoresSource = 'local';

    let boardRank: number | null = null;
    if (entry) {
      const idx = local.findIndex(
        (e) =>
          e.score === entry.score &&
          e.rankIndex === entry.rankIndex &&
          e.deliveries === entry.deliveries &&
          e.dateISO === entry.dateISO,
      );
      boardRank = idx >= 0 ? idx : null;
    }
    const lastGame: LastGameView = {
      score,
      rankIndex: this.rules.rankIndex,
      deliveries: this.rules.deliveries,
      isNewHigh,
      boardRank,
    };
    this.lastGame = lastGame;
    this.bestBeforeGame = Math.max(this.bestBeforeGame, score);
    this.highScoreDisplayed = Math.max(this.highScoreDisplayed, score);

    this.bridge.patch({
      lastGame,
      scores: local,
      scoresSource: 'local',
      highScore: this.highScoreDisplayed,
    });
    this.bridge.setScreen('gameover');
    this.bridge.setMission(null);

    if (isNewHigh) this.say('newHigh');

    if (entry) {
      void submitScoreRemote({ score: entry.score, rankIndex: entry.rankIndex, deliveries: entry.deliveries }).then((res) => {
        if (!this.running || !entry) return;
        if (res.degraded || res.scores.length === 0) return;
        const mergedLocal = mergeIntoLocalScores(res.scores);
        const high = Math.max(bestScore(res.scores), bestScore(mergedLocal));
        this.highScoreDisplayed = Math.max(this.highScoreDisplayed, high);
        this.scoresSource = 'global';
        const updated: LastGameView | null =
          this.lastGame && this.lastGame.score === entry.score
            ? { ...this.lastGame, boardRank: res.rank }
            : this.lastGame;
        this.lastGame = updated;
        this.bridge.patch({
          scores: res.scores,
          scoresSource: 'global',
          lastGame: updated,
          highScore: Math.max(this.highScoreDisplayed, this.rules.score),
        });
      });
    }
  }

  // ============================================================ leaderboard

  private async refreshLeaderboard(): Promise<void> {
    if (!this.running) return;
    const local = loadLocalScores();
    this.scoresSource = 'loading';
    this.bridge.patch({
      scores: local,
      scoresSource: 'loading',
      highScore: Math.max(this.highScoreDisplayed, bestScore(local), this.rules.score),
    });
    const res = await fetchGlobalScores();
    if (!this.running) return;
    if (res.degraded) {
      this.scoresSource = 'local';
      this.highScoreDisplayed = Math.max(this.highScoreDisplayed, bestScore(local));
      this.bridge.patch({
        scores: local,
        scoresSource: 'local',
        highScore: Math.max(this.highScoreDisplayed, this.rules.score),
      });
      return;
    }
    const mergedLocal = mergeIntoLocalScores(res.scores);
    this.scoresSource = 'global';
    this.highScoreDisplayed = Math.max(this.highScoreDisplayed, bestScore(res.scores), bestScore(mergedLocal));
    this.bridge.patch({
      scores: res.scores,
      scoresSource: 'global',
      highScore: Math.max(this.highScoreDisplayed, this.rules.score),
    });
  }

  // ============================================================ HUD sync

  private syncHud(): void {
    const patch: HudPatch = {
      score: this.rules.score,
      rankIndex: this.rules.rankIndex,
      multiplier: this.rules.multiplier,
      nextRankAt: this.rules.nextRankScore,
      ballsLeft: this.rules.ballsLeft,
      ballSave: this.rules.ballSaveMs > 0 && this.screen === 'playing',
      deliveries: this.rules.deliveries,
      orderNumber: this.rules.orderCounter,
      highScore: Math.max(this.highScoreDisplayed, this.rules.score),
    };
    this.bridge.patch(patch);
  }

  private syncLaneLights(): void {
    for (const lane of LANES) {
      this.devices.setLaneLit(lane.id, this.rules.lanesLit.includes(lane.id));
    }
  }

  private ovensReady(ready: boolean): void {
    this.devices.setOvenReady(ready);
  }

  // ============================================================ chatter + sfx

  private sfx(name: Parameters<AudioEngine['play']>[0], opts?: { combo?: number }): void {
    this.soundCount += 1;
    this.audio.play(name, opts);
  }

  private say(key: string, vars?: Record<string, string | number>): void {
    const lineId = resolveLineId(key, vars);
    if (!lineId) return;
    const now = performance.now();
    const priority = linePriority(lineId);
    if (priority === 1) {
      const minGap =
        key === 'bumper' ? 5200 : key === 'sling' ? 6500 : key === 'launch' || key === 'fullLaunch' || key === 'weakLaunch' ? 1400 : 2200;
      const last = this.flavorLastAt.get(key) ?? -Infinity;
      if (now - last < minGap) return;
      this.flavorLastAt.set(key, now);
      if (this.audio.voicePlaying) return; // don't layer flavor over a voice line
      if (this.chatterCurrent && this.chatterCurrent.msg.priority > priority) {
        // a mission/rank line is already showing — skip flavor rather than queueing noise
        return;
      }
    }
    const msg: ChatterView = {
      id: this.chatterSeq++,
      lineId,
      text: lineText(lineId),
      priority,
      durationMs: priority >= 2 ? 4200 : 3200,
    };
    if (this.chatterCurrent) {
      if (priority > this.chatterCurrent.msg.priority) {
        this.audio.stopVoice(0.03);
        this.presentChatter(msg, now);
        return;
      }
      if (!this.chatterPending || priority >= this.chatterPending.msg.priority) {
        if (!this.audio.voicePlaying) this.chatterPending = { msg, at: now };
      }
      return;
    }
    this.presentChatter(msg, now);
  }

  private presentChatter(msg: ChatterView, now: number): void {
    let clipMs: number | null = null;
    if (this.settings.voiceOn && !this.settings.muted) {
      clipMs = this.audio.speak(msg.lineId);
    }
    if (clipMs === null) this.audio.play('radioBlip');
    const total = Math.max(msg.durationMs, clipMs !== null ? clipMs + 600 : 0);
    msg.durationMs = total;
    this.chatterCurrent = { msg, endsAt: now + total };
    this.bridge.showChatter(msg);
  }

  private updateChatter(now: number): void {
    if (this.chatterCurrent && now >= this.chatterCurrent.endsAt) {
      this.chatterCurrent = null;
      this.bridge.showChatter(null);
    }
    if (!this.chatterCurrent && this.chatterPending) {
      const pending = this.chatterPending;
      this.chatterPending = null;
      if (now - pending.at <= 3500) this.presentChatter(pending.msg, now);
    }
  }

  private clearChatter(): void {
    this.chatterCurrent = null;
    this.chatterPending = null;
    this.audio.stopVoice(0.04);
    this.bridge.showChatter(null);
  }

  // ============================================================ input

  private addListener(target: EventTarget, type: string, fn: EventListener, opts?: AddEventListenerOptions): void {
    target.addEventListener(type, fn, opts);
    this.listeners.push({ target, type, fn, opts });
  }

  private isInteractiveTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return !!target.closest('button, a, input, textarea, select, [contenteditable="true"], [role="button"]');
  }

  private attachInput(): void {
    if (typeof window === 'undefined') return;
    this.addListener(window, 'pointerdown', () => this.audio.unlock(), { passive: true });

    this.addListener(window, 'keydown', ((e: KeyboardEvent) => {
      const ev = e as KeyboardEvent;
      if (ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const interactive = this.isInteractiveTarget(ev.target);
      const code = ev.code;

      if (interactive) {
        // let buttons/links handle their own Space/Enter activation
        if (code === 'Space' || code === 'Enter') return;
      }

      switch (code) {
        case 'Space':
        case 'Enter':
          if (this.screen === 'title' || this.screen === 'gameover') {
            ev.preventDefault();
            this.startGame();
            (document.activeElement as HTMLElement | null)?.blur?.();
          } else if (this.screen === 'playing') {
            ev.preventDefault();
            this.plungerDown();
          }
          return;
        case 'ArrowLeft':
        case 'KeyA':
        case 'KeyZ':
          ev.preventDefault();
          this.audio.unlock();
          this.flipperDown('L');
          return;
        case 'ArrowRight':
        case 'KeyD':
        case 'Slash':
          ev.preventDefault();
          this.audio.unlock();
          this.flipperDown('R');
          return;
        case 'KeyP':
        case 'Escape':
          if (!interactive && (this.screen === 'playing' || this.screen === 'paused')) {
            ev.preventDefault();
            this.togglePause();
          }
          return;
        case 'KeyM':
          if (!interactive) {
            ev.preventDefault();
            this.toggleMute();
          }
          return;
        default:
          return;
      }
    }) as EventListener);

    this.addListener(window, 'keyup', ((e: KeyboardEvent) => {
      const ev = e as KeyboardEvent;
      const code = ev.code;
      if (this.isInteractiveTarget(ev.target) && (code === 'Space' || code === 'Enter')) return;
      switch (code) {
        case 'Space':
        case 'Enter':
          if (this.screen === 'playing') this.plungerUp();
          return;
        case 'ArrowLeft':
        case 'KeyA':
        case 'KeyZ':
          this.flipperUp('L');
          return;
        case 'ArrowRight':
        case 'KeyD':
        case 'Slash':
          this.flipperUp('R');
          return;
        default:
          return;
      }
    }) as EventListener);

    this.addListener(window, 'blur', () => {
      if (this.screen === 'playing') this.pause();
    });
    this.addListener(document, 'visibilitychange', () => {
      if (document.hidden && this.screen === 'playing') this.pause();
    });
  }

  /** Release all held inputs without emitting sounds/events. */
  private releaseAllInputs(): void {
    for (const side of ['L', 'R'] as const) {
      const f = this.world.flippers[side];
      f.raised = false;
      f.omega = 0;
    }
    this.world.plunger.charging = false;
    this.world.plunger.charge = 0;
    this.audio.stopCharge();
  }

  private observeResize(): void {
    if (typeof window === 'undefined') return;
    const canvas = this.env.renderer.domElement;
    const apply = () => {
      if (!this.running) return;
      const parent = canvas.parentElement;
      const w = Math.max(1, Math.round(parent?.clientWidth ?? canvas.clientWidth ?? window.innerWidth));
      const h = Math.max(1, Math.round(parent?.clientHeight ?? canvas.clientHeight ?? window.innerHeight));
      this.env.resize(w, h, window.devicePixelRatio || 1);
    };
    apply();
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(apply);
      this.resizeObserver.observe(canvas.parentElement);
    }
    this.addListener(window, 'resize', apply);
    this.addListener(window, 'orientationchange', apply);
  }

  // ============================================================ debug hook

  private installDebug(): void {
    if (typeof window === 'undefined') return;
    const isDebug = process.env.NODE_ENV !== 'production' || new URLSearchParams(window.location.search).has('debug');
    if (!isDebug) return;
    const api: DebugApi = {
      startGame: () => this.startGame(),
      stepFor: (ms: number) => this.debugStep(ms),
      forceDrain: () => this.debugForceDrain(),
      getState: () => this.debugState(),
    };
    window.__PIZZA_CADET__ = api;
  }

  private debugState(): DebugState {
    const b = this.world.balls[0] ?? null;
    return {
      screen: this.screen,
      score: this.rules.score,
      ballsLeft: this.rules.ballsLeft,
      rankIndex: this.rules.rankIndex,
      multiplier: this.rules.multiplier,
      deliveries: this.rules.deliveries,
      ballCount: this.world.balls.length,
      ballPos: b ? { x: Math.round(b.p.x * 10) / 10, y: Math.round(b.p.y * 10) / 10 } : null,
      ballMode: b ? b.mode : null,
      missionId: this.rules.mission?.id ?? null,
      missionState: this.rules.mission ? (this.rules.mission.ready ? 'ready' : 'active') : 'idle',
      chuteExitedCount: this.world.stats.chuteExited,
      launches: this.world.stats.launches,
      orderNo: this.rules.orderCounter,
      scoresSource: this.scoresSource,
      soundCount: this.soundCount,
      audioReady: this.audio.ready,
      audioClips: this.audio.voiceClipCount,
      audioMusic: this.audio.musicLoaded,
      drawCalls: this.env.rendererInfo().calls,
      triangles: this.env.rendererInfo().triangles,
    };
  }

  private debugStep(ms: number): void {
    if (this.screen !== 'playing') return;
    const steps = Math.max(1, Math.round(ms / 1000 / STEP));
    for (let i = 0; i < steps && this.screen === 'playing'; i++) {
      step(this.world, STEP);
      this.rules.tick(STEP * 1000, this.isBallActive());
      this.gameClockMs += STEP * 1000;
      this.processWorldEvents();
      this.processRuleEvents();
      this.spawnLogic();
    }
    this.updateChatter(performance.now());
    if (this.rules.mission) this.bridge.setMission(this.rules.missionView);
    this.devices.syncFromWorld(this.world);
  }

  private debugForceDrain(): void {
    if (this.screen !== 'playing') return;
    for (const b of this.world.balls) {
      b.mode = 'play';
      b.p.y = 0;
      b.v.x = 0;
      b.v.y = -50;
    }
    this.debugStep(50);
  }
}
