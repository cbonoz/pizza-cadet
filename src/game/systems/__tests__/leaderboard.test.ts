import { describe, expect, it } from 'vitest';
import {
  BOARD_MAX,
  BOARD_VALUE_MAX,
  MAX_SCORE,
  bestScore,
  combineBoards,
  mergeScores,
  parseBoard,
  rankOf,
  sanitizeEntry,
  serializeBoard,
  sortEntries,
  utcDateISO,
  validateSubmission,
  type ScoreEntry,
} from '../leaderboard';

const e = (score: number, rankIndex = 2, deliveries = 1, dateISO = '2026-12-15'): ScoreEntry => ({
  score,
  rankIndex,
  deliveries,
  dateISO,
});

describe('leaderboard: parseBoard', () => {
  it('parses the compact row format and sorts descending', () => {
    const raw = JSON.stringify([
      [92000, 5, 3, '2026-12-14'],
      [140000, 6, 5, '2026-12-15'],
      [6000, 1, 1, '2026-12-13'],
    ]);
    expect(parseBoard(raw)).toEqual([e(140000, 6, 5, '2026-12-15'), e(92000, 5, 3, '2026-12-14'), e(6000, 1, 1, '2026-12-13')]);
  });

  it('accepts an already-parsed array of objects', () => {
    expect(parseBoard([e(5000)])).toEqual([e(5000)]);
  });

  it('returns an empty board for KeyVal missing-key / malformed / oversized values', () => {
    expect(parseBoard('')).toEqual([]);
    expect(parseBoard('-KEY-DOESNT-EXISTS-')).toEqual([]);
    expect(parseBoard('not json')).toEqual([]);
    expect(parseBoard('{"scores": []}')).toEqual([]);
    expect(parseBoard('null')).toEqual([]);
    expect(parseBoard('x'.repeat(BOARD_VALUE_MAX + 1))).toEqual([]);
    expect(parseBoard(42)).toEqual([]);
  });

  it('drops invalid rows and keeps the rest, sorted and capped at 5', () => {
    const raw = JSON.stringify([
      [1000, 0, 0, '2026-12-15'],
      [-5, 0, 0, '2026-12-15'],
      [2000, 99, 0, '2026-12-15'],
      [3000, 1, 0, 'yesterday'],
      [4000, 2, 1.5, '2026-12-15'],
      ['5000', 2, 1, '2026-12-15'],
      [6000, 1, 0, '2026-12-14'],
      [7000, 2, 2, '2026-12-13'],
      [8000, 3, 3, '2026-12-12'],
      [9000, 4, 4, '2026-12-11'],
      [10000, 5, 5, '2026-12-10'],
      [11000, 6, 6, '2026-12-09'],
    ]);
    const board = parseBoard(raw);
    expect(board).toHaveLength(BOARD_MAX);
    expect(board.map((b) => b.score)).toEqual([11000, 10000, 9000, 8000, 7000]);
  });

  it('rejects bad individual entries', () => {
    expect(sanitizeEntry(null)).toBeNull();
    expect(sanitizeEntry({ ...e(100), score: 0 })).toBeNull();
    expect(sanitizeEntry({ ...e(100), score: MAX_SCORE + 1 })).toBeNull();
    expect(sanitizeEntry({ ...e(100), rankIndex: 7 })).toBeNull();
    expect(sanitizeEntry({ ...e(100), deliveries: 100 })).toBeNull();
    expect(sanitizeEntry({ ...e(100), dateISO: '15/12/2026' })).toBeNull();
    expect(sanitizeEntry(e(1, 0, 0))).toEqual(e(1, 0, 0));
  });
});

describe('leaderboard: serializeBoard', () => {
  it('round-trips through parseBoard and always fits in 300 chars', () => {
    const big: ScoreEntry[] = Array.from({ length: 8 }, (_, i) => e(9_000_000 - i, 6, 99, '2026-12-15').score > MAX_SCORE ? e(5_000_000 - i * 1000, 6, 99, '2026-12-15') : e(0));
    const json = serializeBoard(big);
    expect(json.length).toBeLessThanOrEqual(BOARD_VALUE_MAX);
    const parsed = parseBoard(json);
    expect(parsed).toHaveLength(5);
    expect(parsed[0].score).toBe(5_000_000);
    expect(parsed.map((p) => p.score)).toEqual([5_000_000, 4_999_000, 4_998_000, 4_997_000, 4_996_000]);
    // compact format: rows, not objects
    expect(json.startsWith('[[')).toBe(true);
  });

  it('handles the worst-case legal board within 300 characters', () => {
    const worst: ScoreEntry[] = [
      e(5_000_000, 6, 99, '2026-12-15'),
      e(4_999_999, 6, 99, '2026-12-15'),
      e(4_999_998, 6, 99, '2026-12-15'),
      e(4_999_997, 6, 99, '2026-12-15'),
      e(4_999_996, 6, 99, '2026-12-15'),
    ];
    const json = serializeBoard(worst);
    expect(json.length).toBeLessThanOrEqual(300);
    expect(parseBoard(json)).toHaveLength(5);
  });

  it('produces an empty board for junk input', () => {
    expect(parseBoard(serializeBoard([e(0), { ...e(100), rankIndex: 99 }]))).toEqual([]);
  });
});

describe('leaderboard: validateSubmission', () => {
  it('accepts valid submissions', () => {
    const v = validateSubmission({ score: 123450, rankIndex: 5, deliveries: 3 });
    expect(v).toEqual({ ok: true, submission: { score: 123450, rankIndex: 5, deliveries: 3 } });
    expect(validateSubmission({ score: MAX_SCORE, rankIndex: 6, deliveries: 0 }).ok).toBe(true);
  });

  it('rejects zero/negative/non-integer/out-of-range/oversized fields', () => {
    const bad: unknown[] = [
      null,
      'score',
      [],
      {},
      { score: 0, rankIndex: 0, deliveries: 0 },
      { score: -100, rankIndex: 0, deliveries: 0 },
      { score: 100.5, rankIndex: 0, deliveries: 0 },
      { score: MAX_SCORE + 1, rankIndex: 0, deliveries: 0 },
      { score: '1000', rankIndex: 0, deliveries: 0 },
      { score: 1000, rankIndex: -1, deliveries: 0 },
      { score: 1000, rankIndex: 7, deliveries: 0 },
      { score: 1000, rankIndex: 1.5, deliveries: 0 },
      { score: 1000, rankIndex: 0, deliveries: -1 },
      { score: 1000, rankIndex: 0, deliveries: 100 },
      { score: 1000, rankIndex: 0, deliveries: Number.NaN },
    ];
    for (const body of bad) {
      expect(validateSubmission(body).ok, JSON.stringify(body)).toBe(false);
    }
  });
});

describe('leaderboard: merging', () => {
  it('sorts by score desc, breaks ties by newer date, and keeps the top 5', () => {
    const existing = [e(5000, 0, 0, '2026-12-01'), e(9000, 2, 1, '2026-12-10'), e(7000, 1, 1, '2026-12-09'), e(1000, 0, 0, '2026-12-02'), e(3000, 0, 0, '2026-12-03')];
    const entry = e(7000, 3, 2, '2026-12-15');
    const merged = mergeScores(existing, entry);
    expect(merged).toHaveLength(5);
    expect(merged.map((m) => m.score)).toEqual([9000, 7000, 7000, 5000, 3000]);
    // newer 7000 comes before older 7000
    expect(merged[1]).toBe(entry);
    expect(rankOf(merged, entry)).toBe(1);
    // entry falling off the board has no rank
    const low = e(500, 0, 0, '2026-12-15');
    const merged2 = mergeScores(merged, low);
    expect(merged2).toHaveLength(5);
    expect(merged2).not.toContain(low);
    expect(rankOf(merged2, low)).toBeNull();
  });

  it('keeps an equal-score, equal-date newcomer behind the existing entry (stable)', () => {
    const existing = [e(8000, 2, 1, '2026-12-15')];
    const entry = e(8000, 2, 1, '2026-12-15');
    const merged = mergeScores(existing, entry);
    expect(merged).toHaveLength(2);
    expect(rankOf(merged, entry)).toBe(1);
  });

  it('combineBoards dedupes and caps at 5', () => {
    const local = [e(9000, 2, 1, '2026-12-15'), e(4000, 0, 0, '2026-12-14')];
    const remote = [e(9000, 2, 1, '2026-12-15'), e(12000, 4, 2, '2026-12-15'), e(1000, 0, 0, '2026-12-13')];
    const merged = combineBoards(local, remote);
    expect(merged.map((m) => m.score)).toEqual([12000, 9000, 4000, 1000]);
    expect(bestScore(merged)).toBe(12000);
    expect(bestScore([])).toBe(0);
  });

  it('sortEntries does not mutate its input and utcDateISO formats YYYY-MM-DD', () => {
    const list = [e(1), e(3), e(2)];
    const sorted = sortEntries(list);
    expect(sorted.map((s) => s.score)).toEqual([3, 2, 1]);
    expect(list.map((s) => s.score)).toEqual([1, 3, 2]);
    expect(utcDateISO(new Date('2026-12-15T23:59:59Z'))).toBe('2026-12-15');
  });
});
