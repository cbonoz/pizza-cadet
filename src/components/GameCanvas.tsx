'use client';

import dynamic from 'next/dynamic';

const GameCanvasInner = dynamic(() => import('./GameCanvasInner'), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 grid place-items-center">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-amber-300/30 border-t-amber-300" aria-hidden="true" />
        <p className="font-display text-sm uppercase tracking-[0.25em] text-amber-200/70">Firing up the oven…</p>
      </div>
    </div>
  ),
});

/** Client-only wrapper: three.js + browser APIs must never render on the server. */
export default function GameCanvas() {
  return <GameCanvasInner />;
}
