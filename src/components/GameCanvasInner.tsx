'use client';

import { useEffect, useRef, useState } from 'react';
import { PinballGame } from '@/game/PinballGame';
import { loadSettings, saveSettings } from '@/game/systems/highScores';
import { setGameController, useHudStore } from '@/state/hudStore';
import type { GameBridge } from '@/state/hudTypes';

export default function GameCanvasInner() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const bridge: GameBridge = {
      patch: (p) => useHudStore.getState().patch(p),
      setScreen: (s) => useHudStore.getState().setScreen(s),
      setMission: (m) => useHudStore.getState().setMission(m),
      setMissionResult: (r) => useHudStore.getState().setMissionResult(r),
      showChatter: (c) => useHudStore.getState().showChatter(c),
    };

    let game: PinballGame | null = null;
    let cancelled = false;
    try {
      const settings = loadSettings();
      // Auto-pick low effects for reduced-motion users or low-core devices (persisted).
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      const lowCpu = (navigator.hardwareConcurrency ?? 8) <= 4;
      if (settings.effects === 'high' && (reduceMotion || lowCpu)) {
        settings.effects = 'low';
        saveSettings(settings);
      }
      game = new PinballGame(canvas, bridge, { settings });
      setGameController(game);
    } catch (err) {
      console.error('[pizza-cadet] failed to start 3D table', err);
      window.setTimeout(() => {
        if (!cancelled) setError('The 3D table could not start in this browser. Try enabling WebGL or a different browser.');
      }, 0);
    }

    return () => {
      cancelled = true;
      setGameController(null);
      game?.dispose();
    };
  }, []);

  return (
    <div className="absolute inset-0">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Pizza Cadet 3D pinball table"
        className="block h-full w-full touch-none outline-none"
      />
      {error && (
        <div className="absolute inset-0 z-50 grid place-items-center bg-[#0d1326]/95 p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-rose-400/40 bg-rose-950/60 p-5">
            <h1 className="font-display text-2xl uppercase tracking-wide text-rose-100">Oven trouble</h1>
            <p className="mt-2 text-sm font-semibold text-rose-100/80">{error}</p>
          </div>
        </div>
      )}
    </div>
  );
}
