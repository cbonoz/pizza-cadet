'use client';

import { useHudStore } from '@/state/hudStore';
import GameCanvas from './GameCanvas';
import ChatterBox from './hud/ChatterBox';
import MissionCard from './hud/MissionCard';
import RankUpToast from './hud/RankUpToast';
import TopBar from './hud/TopBar';
import TouchControls from './hud/TouchControls';
import GameOverScreen from './screens/GameOverScreen';
import PauseScreen from './screens/PauseScreen';
import TitleScreen from './screens/TitleScreen';

export default function GameShell() {
  const screen = useHudStore((s) => s.screen);
  const inGame = screen === 'playing' || screen === 'paused';

  return (
    <main className="relative h-dvh w-full select-none overflow-hidden bg-[#0d1326] text-cream">
      <GameCanvas />
      {inGame && (
        <>
          <TopBar />
          <MissionCard />
          <RankUpToast />
          <ChatterBox />
          {screen === 'playing' && <TouchControls />}
        </>
      )}
      {screen === 'title' && <TitleScreen />}
      {screen === 'paused' && <PauseScreen />}
      {screen === 'gameover' && <GameOverScreen />}
    </main>
  );
}
