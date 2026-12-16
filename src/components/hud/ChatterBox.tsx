'use client';

import { useState } from 'react';
import { useHudStore } from '@/state/hudStore';

export default function ChatterBox() {
  const chatter = useHudStore((s) => s.chatter);
  const [imgOk, setImgOk] = useState(true);

  if (!chatter) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none absolute bottom-[10.5rem] left-3 z-20 flex max-w-[min(88vw,23rem)] items-end gap-2 sm:bottom-5 sm:left-5 sm:gap-3"
    >
      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border-2 border-amber-300/80 bg-gradient-to-br from-red-700 to-amber-500 shadow-[0_0_18px_rgba(255,61,127,0.45)] sm:h-14 sm:w-14">
        {imgOk ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src="/assets/donna.webp"
            alt="Dispatch Donna"
            width={112}
            height={112}
            className="h-full w-full object-cover"
            onError={() => setImgOk(false)}
          />
        ) : (
          <span className="grid h-full w-full place-items-center text-2xl" aria-hidden="true">
            🍕
          </span>
        )}
      </div>
      <div key={chatter.id} className="animate-[chatterIn_0.28s_ease-out_both]">
        <div className="mb-0.5 pl-1 text-[9px] font-black uppercase tracking-[0.2em] text-amber-300/90 drop-shadow">Dispatch Donna</div>
        <div className="rounded-2xl rounded-bl-sm border border-amber-200/25 bg-[#fff4e6] px-3 py-2 text-[13px] font-bold leading-snug text-[#3a1d10] shadow-[0_8px_24px_rgba(0,0,0,0.45)] sm:text-sm">
          {chatter.text}
        </div>
      </div>
    </div>
  );
}
