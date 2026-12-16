import { MAX_RANK_INDEX } from './ranks';

export interface ScoreEntry {
  score: number;
  rankIndex: number;
  deliveries: number;
  dateISO: string;
}

export interface ScoreSubmission {
  score: number;
  rankIndex: number;
  deliveries: number;
}

export const BOARD_MAX = 5;
export const BOARD_VALUE_MAX = 300;
export const MAX_SCORE = 5_000_000;
export const MAX_DELIVERIES = 99;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function utcDateISO(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Validate a single entry from untrusted storage/network. Returns null if invalid. */
export function sanitizeEntry(input: unknown): ScoreEntry | null {
  if (!isPlainObject(input)) return null;
  const { score, rankIndex, deliveries, dateISO } = input;
  if (typeof score !== 'number' || !Number.isInteger(score) || score < 1 || score > MAX_SCORE) return null;
  if (typeof rankIndex !== 'number' || !Number.isInteger(rankIndex) || rankIndex < 0 || rankIndex > MAX_RANK_INDEX) return null;
  if (typeof deliveries !== 'number' || !Number.isInteger(deliveries) || deliveries < 0 || deliveries > MAX_DELIVERIES) return null;
  if (typeof dateISO !== 'string' || !DATE_RE.test(dateISO)) return null;
  return { score, rankIndex, deliveries, dateISO };
}

export function sortEntries(entries: ScoreEntry[]): ScoreEntry[] {
  return [...entries].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.dateISO !== b.dateISO) return a.dateISO < b.dateISO ? 1 : -1;
    return 0;
  });
}

/** Parse the compact board document `[[score, rankIndex, deliveries, "YYYY-MM-DD"], ...]` (or an array). */
export function parseBoard(raw: unknown): ScoreEntry[] {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.length === 0 || raw.length > BOARD_VALUE_MAX) return [];
    try {
      data = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(data)) return [];
  const out: ScoreEntry[] = [];
  for (const row of data) {
    let candidate: unknown = row;
    if (Array.isArray(row)) {
      if (row.length < 4) continue;
      candidate = { score: row[0], rankIndex: row[1], deliveries: row[2], dateISO: row[3] };
    }
    const entry = sanitizeEntry(candidate);
    if (entry) out.push(entry);
  }
  return sortEntries(out).slice(0, BOARD_MAX);
}

/** Serialize the board to compact JSON guaranteed to fit KeyVal's 300-character value cap. */
export function serializeBoard(entries: ScoreEntry[]): string {
  const rows = sortEntries(entries.filter((e) => sanitizeEntry(e) !== null))
    .slice(0, BOARD_MAX)
    .map((e) => [e.score, e.rankIndex, e.deliveries, e.dateISO]);
  let json = JSON.stringify(rows);
  while (json.length > BOARD_VALUE_MAX && rows.length > 0) {
    rows.pop();
    json = JSON.stringify(rows);
  }
  return json.length > BOARD_VALUE_MAX ? '[]' : json;
}

/** Validate a score submission body (from the browser or a test). */
export function validateSubmission(body: unknown): { ok: true; submission: ScoreSubmission } | { ok: false; error: string } {
  if (!isPlainObject(body)) return { ok: false, error: 'Body must be a JSON object.' };
  const { score, rankIndex, deliveries } = body;
  if (typeof score !== 'number' || !Number.isInteger(score) || score <= 0 || score > MAX_SCORE) {
    return { ok: false, error: `score must be an integer between 1 and ${MAX_SCORE}.` };
  }
  if (typeof rankIndex !== 'number' || !Number.isInteger(rankIndex) || rankIndex < 0 || rankIndex > MAX_RANK_INDEX) {
    return { ok: false, error: `rankIndex must be an integer between 0 and ${MAX_RANK_INDEX}.` };
  }
  if (typeof deliveries !== 'number' || !Number.isInteger(deliveries) || deliveries < 0 || deliveries > MAX_DELIVERIES) {
    return { ok: false, error: `deliveries must be an integer between 0 and ${MAX_DELIVERIES}.` };
  }
  return { ok: true, submission: { score, rankIndex, deliveries } };
}

/** Merge a new entry into the board, sort, and keep the top 5. Returns a new array. */
export function mergeScores(existing: ScoreEntry[], entry: ScoreEntry): ScoreEntry[] {
  const combined = sortEntries([...existing, entry]);
  // stable sort keeps an existing equal entry ahead of the newcomer; that's fine for ties.
  return combined.slice(0, BOARD_MAX);
}

/** Index of a specific entry object inside a merged board (used for highlighting), or null. */
export function rankOf(entries: ScoreEntry[], entry: ScoreEntry): number | null {
  const idx = entries.indexOf(entry);
  return idx >= 0 && idx < BOARD_MAX ? idx : null;
}

/** Combine boards (e.g. local + global) into one deduped top 5. */
export function combineBoards(...lists: ScoreEntry[][]): ScoreEntry[] {
  const seen = new Set<string>();
  const all: ScoreEntry[] = [];
  for (const list of lists) {
    for (const e of list) {
      if (!sanitizeEntry(e)) continue;
      const key = `${e.score}|${e.rankIndex}|${e.deliveries}|${e.dateISO}`;
      if (seen.has(key)) continue;
      seen.add(key);
      all.push(e);
    }
  }
  return sortEntries(all).slice(0, BOARD_MAX);
}

export function bestScore(entries: ScoreEntry[]): number {
  return entries.reduce((max, e) => Math.max(max, e.score), 0);
}
