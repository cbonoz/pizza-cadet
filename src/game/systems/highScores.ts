import {
  BOARD_MAX,
  combineBoards,
  parseBoard,
  type ScoreEntry,
  sanitizeEntry,
  sortEntries,
} from './leaderboard';

export const SCORES_STORAGE_KEY = 'pizza-cadet:scores:v1';
export const SETTINGS_STORAGE_KEY = 'pizza-cadet:settings:v1';

export type EffectsQuality = 'high' | 'low';

export interface Settings {
  muted: boolean;
  musicOn: boolean;
  voiceOn: boolean;
  effects: EffectsQuality;
}

export const DEFAULT_SETTINGS: Settings = {
  muted: false,
  musicOn: true,
  voiceOn: true,
  effects: 'high',
};

export interface GlobalScoresResult {
  scores: ScoreEntry[];
  degraded: boolean;
}

export interface SubmitScoreResult {
  scores: ScoreEntry[];
  rank: number | null;
  degraded: boolean;
}

function hasStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function loadLocalScores(): ScoreEntry[] {
  if (!hasStorage()) return [];
  try {
    const raw = window.localStorage.getItem(SCORES_STORAGE_KEY);
    if (!raw) return [];
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return sortEntries(data.map(sanitizeEntry).filter((e): e is ScoreEntry => e !== null)).slice(0, BOARD_MAX);
  } catch {
    return [];
  }
}

/** Merge an entry into the localStorage mirror and return the updated mirror. */
export function saveLocalScore(entry: ScoreEntry): ScoreEntry[] {
  const merged = combineBoards(loadLocalScores(), [entry]);
  if (hasStorage()) {
    try {
      window.localStorage.setItem(SCORES_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      /* ignore quota/private-mode errors */
    }
  }
  return merged;
}

export function mergeIntoLocalScores(remote: ScoreEntry[]): ScoreEntry[] {
  const merged = combineBoards(loadLocalScores(), remote);
  if (hasStorage()) {
    try {
      window.localStorage.setItem(SCORES_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      /* ignore */
    }
  }
  return merged;
}

export function loadSettings(): Settings {
  if (!hasStorage()) return { ...DEFAULT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const data = JSON.parse(raw) as Partial<Settings> | null;
    if (!data || typeof data !== 'object') return { ...DEFAULT_SETTINGS };
    return {
      muted: typeof data.muted === 'boolean' ? data.muted : DEFAULT_SETTINGS.muted,
      musicOn: typeof data.musicOn === 'boolean' ? data.musicOn : DEFAULT_SETTINGS.musicOn,
      voiceOn: typeof data.voiceOn === 'boolean' ? data.voiceOn : DEFAULT_SETTINGS.voiceOn,
      effects: data.effects === 'low' ? 'low' : 'high',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}

function sanitizeList(input: unknown): ScoreEntry[] {
  if (!Array.isArray(input)) return [];
  return sortEntries(input.map(sanitizeEntry).filter((e): e is ScoreEntry => e !== null)).slice(0, BOARD_MAX);
}

/** GET /api/scores. Never throws; returns degraded on any failure. */
export async function fetchGlobalScores(signal?: AbortSignal): Promise<GlobalScoresResult> {
  try {
    const res = await fetch('/api/scores', { cache: 'no-store', signal });
    if (!res.ok) return { scores: [], degraded: true };
    const data: unknown = await res.json();
    const payload = data as { scores?: unknown; degraded?: unknown } | null;
    if (!payload || !Array.isArray(payload.scores)) return { scores: [], degraded: true };
    return { scores: sanitizeList(payload.scores), degraded: payload.degraded === true };
  } catch {
    return { scores: [], degraded: true };
  }
}

/** POST /api/scores. Never throws; returns degraded on any failure. */
export async function submitScoreRemote(submission: { score: number; rankIndex: number; deliveries: number }): Promise<SubmitScoreResult> {
  try {
    const res = await fetch('/api/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(submission),
    });
    if (!res.ok) return { scores: [], rank: null, degraded: true };
    const data: unknown = await res.json();
    const payload = data as { scores?: unknown; rank?: unknown; degraded?: unknown } | null;
    const scores = payload && Array.isArray(payload.scores) ? sanitizeList(payload.scores) : [];
    const rank = payload && typeof payload.rank === 'number' && Number.isInteger(payload.rank) && payload.rank >= 0 && payload.rank < BOARD_MAX ? payload.rank : null;
    return { scores, rank, degraded: !payload || payload.degraded === true };
  } catch {
    return { scores: [], rank: null, degraded: true };
  }
}

export { parseBoard };
