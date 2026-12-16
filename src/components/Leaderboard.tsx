'use client';

import { RANKS, rankName } from '@/game/systems/ranks';
import type { ScoreEntry } from '@/game/systems/leaderboard';
import type { ScoresSource } from '@/state/hudTypes';
import { TrophyIcon } from './icons';

interface LeaderboardProps {
  scores: ScoreEntry[];
  source: ScoresSource;
  highlightRank?: number | null;
  highlightScore?: number | null;
  compact?: boolean;
}

function formatScore(n: number): string {
  return n.toLocaleString('en-US');
}

function shortDate(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[1]}/${parts[2]}`;
}

export default function Leaderboard({ scores, source, highlightRank = null, highlightScore = null, compact = false }: LeaderboardProps) {
  const sourceLabel =
    source === 'global' ? 'GLOBAL' : source === 'loading' ? 'SYNCING…' : 'OFFLINE — LOCAL TOP 5';
  return (
    <section
      className={`rounded-2xl border border-amber-300/25 bg-[#120b1c]/85 shadow-[0_10px_40px_rgba(0,0,0,0.45)] backdrop-blur-sm ${compact ? 'p-3' : 'p-4 sm:p-5'}`}
      aria-label="Top Slices leaderboard"
    >
      <header className="mb-2 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-lg tracking-wide text-amber-300 sm:text-xl">
          <TrophyIcon className="h-5 w-5" />
          TOP SLICES
        </h2>
        <span
          className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold tracking-widest ${
            source === 'global'
              ? 'border-emerald-300/40 bg-emerald-400/10 text-emerald-200'
              : source === 'loading'
                ? 'border-sky-300/30 bg-sky-400/10 text-sky-200'
                : 'border-orange-300/40 bg-orange-400/10 text-orange-200'
          }`}
        >
          {sourceLabel}
        </span>
      </header>

      {scores.length === 0 ? (
        <p className="py-3 text-sm font-semibold text-amber-100/70">
          {source === 'loading' ? 'Checking the board…' : 'No slices on the board yet. Be the first legend!'}
        </p>
      ) : (
        <ol className="space-y-1">
          {scores.slice(0, 5).map((entry, i) => {
            const highlighted =
              (highlightRank !== null && highlightRank === i) ||
              (highlightRank === null && highlightScore !== null && highlightScore === entry.score && entry.score > 0);
            return (
              <li
                key={`${entry.score}-${entry.rankIndex}-${entry.dateISO}-${i}`}
                className={`grid grid-cols-[1.6rem_1fr_auto] items-center gap-2 rounded-lg px-2 py-1.5 text-sm sm:grid-cols-[1.6rem_1fr_1fr_auto] ${
                  highlighted
                    ? 'bg-amber-400/20 ring-1 ring-amber-300/70 animate-[rowGlow_1.4s_ease-in-out_infinite]'
                    : i === 0
                      ? 'bg-amber-300/10'
                      : 'bg-white/[0.03]'
                }`}
              >
                <span className={`font-display text-base ${i === 0 ? 'text-amber-300' : 'text-amber-200/70'}`}>{i + 1}</span>
                <span className="font-display text-base tabular-nums tracking-wide text-cream sm:text-lg">
                  {formatScore(entry.score)}
                </span>
                <span className="hidden truncate text-xs font-bold uppercase tracking-wider text-pink-200/90 sm:block">
                  {rankName(entry.rankIndex)}
                </span>
                <span className="text-right text-[11px] font-bold tabular-nums text-amber-100/50">{shortDate(entry.dateISO)}</span>
              </li>
            );
          })}
        </ol>
      )}
      <p className="mt-2 text-[10px] font-bold uppercase tracking-widest text-amber-100/40">
        Anonymous slices · rank + date · top 5 of {RANKS.length} ranks
      </p>
    </section>
  );
}
