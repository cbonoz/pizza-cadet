'use client';

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useHudStore } from '@/state/hudStore';

function useTouchLayout(): boolean {
  const [touch, setTouch] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse), (max-width: 820px)');
    const update = () => setTouch(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    window.addEventListener('resize', update);
    return () => {
      mq.removeEventListener?.('change', update);
      window.removeEventListener('resize', update);
    };
  }, []);
  return touch;
}

/** Invisible flipper zones over the lower table + a hold-to-charge LAUNCH button. */
export default function TouchControls() {
  const touch = useTouchLayout();
  const flipperDown = useHudStore((s) => s.flipperDown);
  const flipperUp = useHudStore((s) => s.flipperUp);
  const plungerDown = useHudStore((s) => s.plungerDown);
  const plungerUp = useHudStore((s) => s.plungerUp);
  const [charging, setCharging] = useState(false);
  const launchPointer = useRef<number | null>(null);

  if (!touch) return null;

  const zoneDown = (side: 'L' | 'R') => (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    flipperDown(side);
  };
  const zoneUp = (side: 'L' | 'R') => (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    flipperUp(side);
  };

  const onLaunchDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    launchPointer.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    setCharging(true);
    plungerDown();
  };
  const onLaunchUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (launchPointer.current !== e.pointerId) return;
    launchPointer.current = null;
    setCharging(false);
    plungerUp();
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none">
      {/* left flipper zone */}
      <div
        role="button"
        aria-label="Left flipper"
        className="pointer-events-auto absolute bottom-0 left-0 h-[56%] w-1/2 touch-none"
        onPointerDown={zoneDown('L')}
        onPointerUp={zoneUp('L')}
        onPointerCancel={zoneUp('L')}
        onLostPointerCapture={zoneUp('L')}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className="absolute bottom-3 left-4 rounded-full border border-white/15 bg-black/25 px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-white/55 backdrop-blur-[2px]">
          ◀ Flip
        </span>
      </div>
      {/* right flipper zone */}
      <div
        role="button"
        aria-label="Right flipper"
        className="pointer-events-auto absolute bottom-0 right-0 h-[56%] w-1/2 touch-none"
        onPointerDown={zoneDown('R')}
        onPointerUp={zoneUp('R')}
        onPointerCancel={zoneUp('R')}
        onLostPointerCapture={zoneUp('R')}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className="absolute bottom-3 left-4 rounded-full border border-white/15 bg-black/25 px-2.5 py-1 text-[10px] font-black uppercase tracking-widest text-white/55 backdrop-blur-[2px]">
          Flip ▶
        </span>
      </div>
      {/* launch button sits above the right zone */}
      <button
        type="button"
        aria-label="Hold to charge and release to launch the ball"
        className={`pointer-events-auto absolute bottom-[max(1.1rem,env(safe-area-inset-bottom))] right-4 z-30 grid h-[4.6rem] w-[4.6rem] touch-none place-items-center rounded-full border-2 font-display text-[11px] uppercase tracking-wider text-white shadow-[0_8px_22px_rgba(0,0,0,0.5)] transition-transform active:scale-95 ${
          charging
            ? 'scale-105 border-amber-200 bg-gradient-to-br from-amber-400 to-red-600 shadow-[0_0_30px_rgba(255,182,39,0.8)]'
            : 'border-red-300/70 bg-gradient-to-br from-red-600 to-rose-800'
        }`}
        onPointerDown={onLaunchDown}
        onPointerUp={onLaunchUp}
        onPointerCancel={onLaunchUp}
        onLostPointerCapture={onLaunchUp}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className="pointer-events-none flex flex-col items-center leading-none">
          <span className="text-[15px]">↑</span>
          <span>{charging ? 'FIRE!' : 'Launch'}</span>
        </span>
      </button>
    </div>
  );
}
