'use client';

import { useEffect, useState } from 'react';
import { useHudStore } from '@/state/hudStore';
import { ClockIcon, OvenIcon } from '../icons';

export default function MissionCard() {
  const mission = useHudStore((s) => s.mission);
  const missionResult = useHudStore((s) => s.missionResult);
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);

  useEffect(() => {
    if (!missionResult) return;
    const at = missionResult.at;
    const t = window.setTimeout(() => setDismissedAt(at), 2400);
    return () => window.clearTimeout(t);
  }, [missionResult]);

  const showStamp = !!missionResult && dismissedAt !== missionResult.at;
  if (!showStamp && !mission) return null;

  if (showStamp && missionResult) {
    const delivered = missionResult.kind === 'delivered';
    return (
      <div className="pointer-events-none absolute left-1/2 top-[11.5rem] z-20 w-[min(92vw,26rem)] -translate-x-1/2 sm:top-24">
        <div
          key={missionResult.at}
          className={`animate-[stampIn_0.35s_cubic-bezier(0.2,1.5,0.4,1)_both] rounded-xl border-2 px-4 py-3 text-center shadow-2xl backdrop-blur-sm ${
            delivered
              ? 'border-emerald-300/80 bg-emerald-950/85 text-emerald-100'
              : 'border-rose-400/80 bg-rose-950/85 text-rose-100'
          }`}
        >
          <div className="font-display text-2xl uppercase tracking-wider sm:text-3xl">{delivered ? 'DELIVERED!' : 'WALKED OUT'}</div>
          <div className="mt-0.5 text-xs font-extrabold uppercase tracking-widest opacity-80">
            {missionResult.title}
            {delivered ? ` · +${missionResult.points.toLocaleString('en-US')}` : ' · ticket timed out'}
          </div>
        </div>
      </div>
    );
  }

  if (!mission) return null;

  const timePct = Math.max(0, Math.min(1, mission.timeLeftMs / Math.max(1, mission.timeTotalMs)));
  const secs = Math.ceil(mission.timeLeftMs / 1000);
  const urgent = mission.timeLeftMs < 8000;

  return (
    <div className="pointer-events-none absolute left-1/2 top-[11.5rem] z-10 w-[min(92vw,25rem)] -translate-x-1/2 sm:top-24">
      <div
        className={`relative overflow-hidden rounded-xl border bg-[#fff4e6] px-3.5 pb-2.5 pt-2 text-[#3a1d10] shadow-[0_8px_28px_rgba(0,0,0,0.45)] transition-shadow sm:px-4 ${
          mission.ready ? 'border-amber-400 ring-2 ring-amber-300/70 shadow-[0_0_26px_rgba(255,182,39,0.45)]' : 'border-amber-900/20'
        }`}
      >
        {/* ticket perforation dots */}
        <div className="pointer-events-none absolute inset-y-0 left-2 flex flex-col justify-between py-1 opacity-30">
          {Array.from({ length: 7 }).map((_, i) => (
            <span key={i} className="h-1 w-1 rounded-full bg-[#3a1d10]" />
          ))}
        </div>
        <div className="flex items-center justify-between gap-2 pl-3">
          <span className="text-[9px] font-black uppercase tracking-[0.2em] text-red-800/80">
            Order #{mission.orderNo} · Big Cheese
          </span>
          <span
            className={`flex items-center gap-1 text-[10px] font-black tabular-nums ${urgent ? 'text-red-600' : 'text-[#3a1d10]/70'}`}
          >
            <ClockIcon className="h-3.5 w-3.5" />
            {secs}s
          </span>
        </div>
        <div className="mt-0.5 flex items-center gap-2 pl-3">
          <h2 className="font-display text-xl leading-none tracking-wide text-red-800 sm:text-2xl">{mission.title}</h2>
          {mission.ready && (
            <span className="animate-pulse rounded-full bg-red-700 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-amber-100">
              Deliver → Oven
            </span>
          )}
        </div>

        {/* objective chips */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-3">
          {mission.items.map((item) => (
            <span
              key={item.id}
              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide transition-colors ${
                item.hit
                  ? 'border-emerald-700/40 bg-emerald-600 text-white'
                  : 'border-[#3a1d10]/25 bg-white/50 text-[#3a1d10]/70'
              }`}
            >
              {item.label}
            </span>
          ))}
          <span className="mx-0.5 text-[#3a1d10]/35">→</span>
          <span
            className={`flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
              mission.ready
                ? 'border-amber-600 bg-amber-400 text-[#3a1d10] shadow-[0_0_12px_rgba(255,182,39,0.7)]'
                : 'border-[#3a1d10]/25 bg-white/50 text-[#3a1d10]/60'
            }`}
          >
            <OvenIcon className="h-3 w-3" /> Oven
          </span>
        </div>

        {/* timer bar */}
        <div className="mt-2 ml-3 h-1.5 overflow-hidden rounded-full bg-[#3a1d10]/15">
          <div
            className={`h-full rounded-full transition-[width] duration-100 ease-linear ${urgent ? 'bg-red-600' : 'bg-gradient-to-r from-red-700 to-amber-500'}`}
            style={{ width: `${Math.round(timePct * 100)}%` }}
          />
        </div>
      </div>
    </div>
  );
}
