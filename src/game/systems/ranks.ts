export const RANKS = [
  'Dough Trainee',
  'Sauce Slinger',
  'Cheese Puller',
  'Crust Crusher',
  'Topping Titan',
  'Route Runner',
  'Slice Legend',
] as const;

/** Cumulative score thresholds within a single game. */
export const RANK_THRESHOLDS = [0, 6000, 15000, 30000, 55000, 90000, 140000] as const;

export const MAX_RANK_INDEX = RANKS.length - 1;

export function rankForScore(score: number): number {
  let rank = 0;
  for (let i = 1; i < RANK_THRESHOLDS.length; i++) {
    if (score >= RANK_THRESHOLDS[i]) rank = i;
    else break;
  }
  return rank;
}

export function rankName(rankIndex: number): string {
  return RANKS[Math.max(0, Math.min(MAX_RANK_INDEX, rankIndex))];
}

/** Score needed to reach the next rank, or null at the top rank. */
export function nextRankAt(rankIndex: number): number | null {
  if (rankIndex < 0 || rankIndex >= MAX_RANK_INDEX) return null;
  return RANK_THRESHOLDS[rankIndex + 1];
}

/** Award multiplier = 1 + rankIndex. */
export function multiplierForRank(rankIndex: number): number {
  return 1 + Math.max(0, Math.min(MAX_RANK_INDEX, rankIndex));
}
