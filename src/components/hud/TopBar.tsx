'use client';

import { useEffect, useRef, useState } from 'react';
import { RANK_THRESHOLDS, rankName } from '@/game/systems/ranks';
import { useHudStore } from '@/state/hudStore';
import { PauseIcon, SliceIcon, SoundOffIcon, SoundOnIcon } from '../icons';

/** Smoothly counts a number toward its target (fast for scores). */
function useCountUp(value: number, durationMs = 420): number {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const from = fromRef.current;
    if (from === value) return;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (value - from) * eased);
      fromRef.current = next;
      setShown(next);
      if (t < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      fromRef.current = value;
    };
  }, [value, durationMs]);

  return shown;
}

function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

export default function TopBar() {
  const score = useHudStore((s) => s.score);
  const highScore = useHudStore((s) => s.highScore);
  const rankIndex = useHudStore((s) => s.rankIndex);
  const nextRankAt = useHudStore((s) => s.nextRankAt);
  const multiplier = useHudStore((s) => s.multiplier);
  const ballsLeft = useHudStore((s) => s.ballsLeft);
  const deliveries = useHudStore((s) => s.deliveries);
  const ballSave = useHudStore((s) => s.ballSave);
  const muted = useHudStore((s) => s.muted);
  const togglePause = useHudStore((s) => s.togglePause);
  const toggleMute = useHudStore((s) => s.toggleMute);

  const shownScore = useCountUp(score);

  const curThreshold = RANK_THRESHOLDS[rankIndex] ?? 0;
  const next = nextRankAt;
  const progress = next === null ? 1 : Math.max(0, Math.min(1, (score - curThreshold) / Math.max(1, next - curThreshold)));

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:gap-4 sm:p-4">
      {/* score block */}
      <div className="rounded-2xl border border-amber-200/20 bg-[#120b1c]/80 px-3 py-2 shadow-lg backdrop-blur-sm sm:px-4 sm:py-2.5">
        <div className="flex items-baseline gap-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-100/55">
          <span>High</span>
          <span className="tabular-nums text-amber-200/85">{formatNumber(Math.max(highScore, score))}</span>
        </div>
        <div className="font-display text-3xl leading-none tabular-nums tracking-wide text-cream drop-shadow-[0_0_12px_rgba(255,182,39,0.35)] sm:text-5xl">
          {formatNumber(shownScore)}
        </div>
        <div className="mt-1 flex items-center gap-2">
          <div className="flex items-center gap-1" aria-label={`${ballsLeft} balls remaining`}>
            {[0, 1, 2].map((i) => (
              <SliceIcon
                key={i}
                className={`h-4 w-4 transition-all duration-300 sm:h-[18px] sm:w-[18px] ${
                  i < ballsLeft ? 'text-amber-300 drop-shadow-[0_0_6px_rgba(255,182,39,0.7)]' : 'text-amber-100/15'
                }`}
              />
            ))}
          </div>
          {ballSave && (
            <span className="animate-pulse rounded-full bg-orange-400/25 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-orange-200 ring-1 ring-orange-300/50">
              Hot bag saved
            </span>
          )}
        </div>
      </div>

      {/* rank + controls */}
      <div className="flex flex-col items-end gap-1.5 sm:gap-2">
        <div className="rounded-2xl border border-amber-200/20 bg-[#120b1c]/80 px-3 py-2 text-right shadow-lg backdrop-blur-sm sm:px-4 sm:py-2.5">
          <div className="flex items-center justify-end gap-2">
            <span className="rounded-md bg-gradient-to-br from-pink-500 to-rose-600 px-1.5 py-0.5 font-display text-sm leading-none text-white shadow-[0_0_14px_rgba(255,61,127,0.55)] sm:text-base">
              ×{multiplier}
            </span>
            <span className="font-display text-sm uppercase leading-none tracking-wide text-amber-300 sm:text-lg">
              {rankName(rankIndex)}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-32 overflow-hidden rounded-full bg-white/10 sm:w-44">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-300 via-orange-400 to-pink-500 transition-[width] duration-500 ease-out"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between gap-3 text-[9px] font-extrabold uppercase tracking-widest text-amber-100/50">
            <span className="hidden sm:inline">
              {next === null ? 'Max rank reached' : `${formatNumber(Math.max(0, next - score))} to next`}
            </span>
            <span className="text-pink-200/80">
              Orders delivered: <span className="tabular-nums text-cream">{deliveries}</span>
            </span>
          </div>
        </div>
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={muted}
            className="grid h-9 w-9 place-items-center rounded-full border border-amber-200/25 bg-[#120b1c]/80 text-amber-100 shadow backdrop-blur-sm transition hover:bg-white/10 active:scale-95 sm:h-10 sm:w-10"
          >
            {muted ? <SoundOffIcon className="h-4 w-4 sm:h-5 sm:w-5" /> : <SoundOnIcon className="h-4 w-4 sm:h-5 sm:w-5" />}
          </button>
          <button
            type="button"
            onClick={togglePause}
            aria-label="Pause game"
            className="grid h-9 w-9 place-items-center rounded-full border border-amber-200/25 bg-[#120b1c]/80 text-amber-100 shadow backdrop-blur-sm transition hover:bg-white/10 active:scale-95 sm:h-10 sm:w-10"
          >
            <PauseIcon className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
