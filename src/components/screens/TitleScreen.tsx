'use client';

import { useHudStore } from '@/state/hudStore';
import Leaderboard from '../Leaderboard';
import { SliceIcon, SparkleIcon } from '../icons';

const CONTROLS: { keys: string[]; label: string }[] = [
  { keys: ['←', 'A', 'Z'], label: 'Left flipper' },
  { keys: ['→', 'D', '/'], label: 'Right flipper' },
  { keys: ['Space'], label: 'Hold to charge, release to launch' },
  { keys: ['P', 'Esc'], label: 'Pause' },
  { keys: ['M'], label: 'Mute' },
];

export default function TitleScreen() {
  const startGame = useHudStore((s) => s.startGame);
  const scores = useHudStore((s) => s.scores);
  const scoresSource = useHudStore((s) => s.scoresSource);
  const muted = useHudStore((s) => s.muted);
  const toggleMute = useHudStore((s) => s.toggleMute);

  return (
    <div className="absolute inset-0 z-30 overflow-y-auto">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_38%,rgba(13,19,38,0.2)_0%,rgba(13,19,38,0.72)_62%,rgba(8,10,22,0.95)_100%)]" />
      <div className="relative mx-auto flex min-h-full w-full max-w-6xl flex-col justify-center gap-6 p-5 pb-8 pt-[max(1.25rem,env(safe-area-inset-top))] sm:p-8 lg:grid lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-10">
        {/* left: logo + start */}
        <div className="text-center lg:text-left">
          <div className="inline-flex items-center gap-2 rounded-full border border-pink-400/40 bg-pink-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.28em] text-pink-200">
            <SparkleIcon className="h-3.5 w-3.5" />
            Dispatch Donna presents
          </div>

          <h1 className="mt-4 font-display text-[clamp(3rem,12vw,6.4rem)] leading-[0.86] tracking-tight">
            <span className="block bg-gradient-to-b from-amber-100 via-amber-300 to-orange-500 bg-clip-text text-transparent drop-shadow-[0_0_28px_rgba(255,61,127,0.55)]">
              PIZZA
            </span>
            <span className="block bg-gradient-to-b from-pink-200 via-pink-400 to-rose-600 bg-clip-text text-transparent drop-shadow-[0_0_32px_rgba(255,61,127,0.65)]">
              CADET
            </span>
          </h1>

          <p className="mt-3 font-display text-base uppercase tracking-[0.22em] text-amber-200/95 sm:text-lg">
            Hot slices. Hot flippers.
          </p>
          <p className="mx-auto mt-3 max-w-md text-sm font-semibold leading-relaxed text-amber-50/75 sm:text-base lg:mx-0">
            Three balls, two flippers, and one very opinionated dispatcher. Work the lunch-rush tickets, climb from Dough
            Trainee to Slice Legend, and get your name on the Top Slices board.
          </p>

          <div className="pointer-events-auto mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
            <button
              type="button"
              onClick={startGame}
              className="group relative inline-flex items-center gap-3 rounded-full bg-gradient-to-r from-red-600 via-rose-600 to-orange-500 px-8 py-4 font-display text-2xl uppercase tracking-wider text-white shadow-[0_10px_36px_rgba(255,61,127,0.5)] ring-2 ring-amber-200/50 transition hover:scale-[1.03] hover:shadow-[0_12px_44px_rgba(255,182,39,0.6)] active:scale-95 sm:text-3xl"
            >
              <SliceIcon className="h-7 w-7 text-amber-200 transition-transform group-hover:-rotate-12" />
              Start Game
            </button>
            <button
              type="button"
              onClick={toggleMute}
              aria-pressed={muted}
              className="rounded-full border border-amber-200/30 bg-white/5 px-4 py-2 text-xs font-extrabold uppercase tracking-widest text-amber-100/80 transition hover:bg-white/10"
            >
              {muted ? 'Sound: off' : 'Sound: on'}
            </button>
          </div>
          <p className="mt-2 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-100/45">
            or press Enter / Space
          </p>

          {/* controls */}
          <div className="mt-6 hidden flex-wrap items-center justify-center gap-x-4 gap-y-2 sm:flex lg:justify-start">
            {CONTROLS.map((c) => (
              <div key={c.label} className="flex items-center gap-1.5 text-[11px] font-bold text-amber-50/70">
                <span className="flex gap-1">
                  {c.keys.map((k) => (
                    <kbd
                      key={k}
                      className="rounded-md border border-amber-200/30 bg-[#1b1430] px-1.5 py-0.5 font-sans text-[10px] font-extrabold text-amber-100 shadow-[0_2px_0_rgba(0,0,0,0.4)]"
                    >
                      {k}
                    </kbd>
                  ))}
                </span>
                <span>{c.label}</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[11px] font-semibold text-amber-100/55 sm:mt-2">
            On a phone? Tap the left or right half of the table to flip, and hold <span className="font-extrabold text-amber-200/80">LAUNCH</span> to charge.
          </p>
        </div>

        {/* right: leaderboard + quick rules */}
        <div className="pointer-events-auto flex flex-col gap-3">
          <Leaderboard scores={scores} source={scoresSource} />
          <div className="rounded-2xl border border-amber-200/15 bg-[#120b1c]/70 p-4 text-xs font-semibold leading-relaxed text-amber-50/70 backdrop-blur-sm">
            <div className="mb-1.5 font-display text-sm uppercase tracking-wider text-amber-300">How the shift works</div>
            <ul className="space-y-1">
              <li>• Donna calls the orders: hit the targets, then sink the <span className="text-amber-200">Oven</span> scoop to deliver.</li>
              <li>• Deliver before the ticket timer runs out for big points and a time bonus.</li>
              <li>• Points level up your rank and multiplier: <span className="text-pink-200">×1 → ×7</span>.</li>
              <li>• Hot Bag: drain in the first 12 seconds and the ball comes right back.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
