'use client';

import { useEffect, useState } from 'react';
import { rankName } from '@/game/systems/ranks';
import { useHudStore } from '@/state/hudStore';
import { SparkleIcon } from '../icons';

export default function RankUpToast() {
  const rankUp = useHudStore((s) => s.rankUp);
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);

  useEffect(() => {
    if (!rankUp) return;
    const at = rankUp.at;
    const t = window.setTimeout(() => setDismissedAt(at), 2600);
    return () => window.clearTimeout(t);
  }, [rankUp]);

  if (!rankUp || dismissedAt === rankUp.at) return null;

  return (
    <div className="pointer-events-none absolute left-1/2 top-[22.5rem] z-20 -translate-x-1/2 sm:top-[16rem]">
      <div
        key={rankUp.at}
        className="animate-[rankToast_2.6s_ease-out_both] flex items-center gap-2 rounded-full border border-amber-300/70 bg-gradient-to-r from-amber-500/95 via-orange-500/95 to-pink-600/95 px-4 py-1.5 font-display text-sm uppercase tracking-wide text-white shadow-[0_0_28px_rgba(255,182,39,0.6)] sm:text-base"
      >
        <SparkleIcon className="h-4 w-4 text-amber-100" />
        Rank up · {rankName(rankUp.rankIndex)}
        <SparkleIcon className="h-4 w-4 text-amber-100" />
      </div>
    </div>
  );
}
