'use client';

import { useEffect, useState } from 'react';
import { rankName } from '@/game/systems/ranks';
import { useHudStore } from '@/state/hudStore';
import Leaderboard from '../Leaderboard';
import { OvenIcon, SliceIcon, SparkleIcon, TrophyIcon } from '../icons';

function useCountUp(target: number, durationMs = 900): number {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);
  return value;
}

export default function GameOverScreen() {
  const lastGame = useHudStore((s) => s.lastGame);
  const scores = useHudStore((s) => s.scores);
  const scoresSource = useHudStore((s) => s.scoresSource);
  const startGame = useHudStore((s) => s.startGame);
  const quitToTitle = useHudStore((s) => s.quitToTitle);
  const score = lastGame?.score ?? 0;
  const shown = useCountUp(score);

  return (
    <div className="absolute inset-0 z-40 overflow-y-auto bg-[radial-gradient(ellipse_at_50%_20%,rgba(255,61,127,0.16)_0%,rgba(13,19,38,0.9)_45%,rgba(8,10,22,0.97)_100%)] backdrop-blur-[3px]">
      <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col items-center justify-center gap-4 p-4 py-8 sm:p-6">
        <div className="text-center">
          <div className="text-[10px] font-black uppercase tracking-[0.34em] text-pink-300/80">That&apos;s a wrap, Cadet</div>
          <h2 className="font-display text-4xl uppercase tracking-wide text-cream drop-shadow-[0_0_24px_rgba(255,61,127,0.45)] sm:text-6xl">
            Shift Over
          </h2>
        </div>

        <div className="grid w-full gap-3 sm:grid-cols-[1.05fr_0.95fr]">
          {/* score card */}
          <div className="rounded-3xl border border-amber-200/25 bg-[#120b1c]/85 p-5 text-center shadow-[0_16px_50px_rgba(0,0,0,0.5)] sm:p-6">
            <div className="text-[10px] font-black uppercase tracking-[0.28em] text-amber-100/50">Final score</div>
            <div className="mt-1 font-display text-5xl leading-none tabular-nums tracking-wide text-amber-300 drop-shadow-[0_0_22px_rgba(255,182,39,0.45)] sm:text-6xl">
              {shown.toLocaleString('en-US')}
            </div>

            {lastGame?.isNewHigh && (
              <div className="mt-3 inline-flex animate-pulse items-center gap-2 rounded-full border border-amber-300/70 bg-gradient-to-r from-amber-500/90 to-orange-500/90 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-[#2a1408]">
                <SparkleIcon className="h-4 w-4" /> New house record!
              </div>
            )}

            <div className="mt-4 flex items-center justify-center gap-3">
              <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-pink-500 to-rose-700 text-white shadow-[0_0_22px_rgba(255,61,127,0.5)]">
                <TrophyIcon className="h-7 w-7" />
              </div>
              <div className="text-left">
                <div className="text-[10px] font-black uppercase tracking-widest text-amber-100/50">Rank achieved</div>
                <div className="font-display text-xl uppercase tracking-wide text-cream sm:text-2xl">
                  {rankName(lastGame?.rankIndex ?? 0)}
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 text-left">
              <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                <div className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-amber-100/45">
                  <OvenIcon className="h-3.5 w-3.5" /> Orders delivered
                </div>
                <div className="font-display text-2xl text-amber-200">{lastGame?.deliveries ?? 0}</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
                <div className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-amber-100/45">
                  <SliceIcon className="h-3.5 w-3.5" /> Best slice
                </div>
                <div className="font-display text-2xl text-amber-200">{(lastGame?.deliveries ?? 0) > 0 ? 'Hot & fresh' : 'Keep flippin\''}</div>
              </div>
            </div>

            <div className="pointer-events-auto mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={startGame}
                className="rounded-full bg-gradient-to-r from-red-600 via-rose-600 to-orange-500 px-6 py-3.5 font-display text-2xl uppercase tracking-wider text-white shadow-[0_10px_30px_rgba(255,61,127,0.45)] ring-2 ring-amber-200/50 transition hover:scale-[1.02] active:scale-95"
              >
                Play Again
              </button>
              <button
                type="button"
                onClick={quitToTitle}
                className="rounded-full border border-amber-200/25 bg-white/5 px-4 py-2 text-xs font-extrabold uppercase tracking-widest text-amber-100/75 transition hover:bg-white/10"
              >
                Back to title
              </button>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-100/40">Press Enter or Space to play again</p>
            </div>
          </div>

          <Leaderboard
            scores={scores}
            source={scoresSource}
            highlightRank={lastGame?.boardRank ?? null}
            highlightScore={lastGame?.score ?? null}
          />
        </div>
      </div>
    </div>
  );
}
