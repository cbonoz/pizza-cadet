'use client';

import { useHudStore } from '@/state/hudStore';
import { MusicIcon, PlayIcon, SoundOffIcon, SoundOnIcon, SparkleIcon, VoiceIcon } from '../icons';

interface ToggleProps {
  label: string;
  on: boolean;
  onClick: () => void;
  icon: React.ReactNode;
}

function Toggle({ label, on, onClick, icon }: ToggleProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-xs font-extrabold uppercase tracking-wider transition ${
        on
          ? 'border-amber-300/60 bg-amber-400/15 text-amber-100'
          : 'border-white/10 bg-white/[0.03] text-amber-100/45 hover:bg-white/[0.07]'
      }`}
    >
      <span className="flex items-center gap-2">
        {icon}
        {label}
      </span>
      <span className={`rounded-full px-2 py-0.5 text-[10px] ${on ? 'bg-amber-400 text-[#2a1408]' : 'bg-white/10'}`}>{on ? 'ON' : 'OFF'}</span>
    </button>
  );
}

export default function PauseScreen() {
  const togglePause = useHudStore((s) => s.togglePause);
  const restart = useHudStore((s) => s.restart);
  const quitToTitle = useHudStore((s) => s.quitToTitle);
  const muted = useHudStore((s) => s.muted);
  const musicOn = useHudStore((s) => s.musicOn);
  const voiceOn = useHudStore((s) => s.voiceOn);
  const effects = useHudStore((s) => s.effects);
  const toggleMute = useHudStore((s) => s.toggleMute);
  const toggleMusic = useHudStore((s) => s.toggleMusic);
  const toggleVoice = useHudStore((s) => s.toggleVoice);
  const toggleEffects = useHudStore((s) => s.toggleEffects);

  return (
    <div className="absolute inset-0 z-40 grid place-items-center overflow-y-auto bg-[#080a16]/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-amber-200/25 bg-gradient-to-b from-[#1c1330] to-[#120b1c] p-5 shadow-[0_24px_80px_rgba(0,0,0,0.6)] sm:p-7">
        <div className="text-center">
          <div className="text-[10px] font-black uppercase tracking-[0.3em] text-pink-300/80">Kitchen on hold</div>
          <h2 className="mt-1 font-display text-4xl uppercase tracking-wide text-cream">Paused</h2>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={togglePause}
            className="flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-6 py-3 font-display text-xl uppercase tracking-wider text-[#2a1408] shadow-[0_8px_24px_rgba(255,182,39,0.4)] transition hover:scale-[1.02] active:scale-95"
          >
            <PlayIcon className="h-4 w-4" /> Resume
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={restart}
              className="rounded-full border border-amber-200/30 bg-white/5 px-4 py-2.5 text-xs font-extrabold uppercase tracking-widest text-amber-100 transition hover:bg-white/10"
            >
              Restart game
            </button>
            <button
              type="button"
              onClick={quitToTitle}
              className="rounded-full border border-white/15 bg-white/[0.03] px-4 py-2.5 text-xs font-extrabold uppercase tracking-widest text-amber-100/70 transition hover:bg-white/10"
            >
              Quit to title
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <Toggle label="Music" on={musicOn} onClick={toggleMusic} icon={<MusicIcon className="h-4 w-4" />} />
          <Toggle label="Voice" on={voiceOn} onClick={toggleVoice} icon={<VoiceIcon className="h-4 w-4" />} />
          <Toggle
            label="Effects"
            on={effects === 'high'}
            onClick={toggleEffects}
            icon={<SparkleIcon className="h-4 w-4" />}
          />
          <Toggle label="Sound" on={!muted} onClick={toggleMute} icon={muted ? <SoundOffIcon className="h-4 w-4" /> : <SoundOnIcon className="h-4 w-4" />} />
        </div>
        <p className="mt-2 text-center text-[10px] font-bold uppercase tracking-widest text-amber-100/35">
          Effects High = bloom + glow · Low = max performance
        </p>

        <div className="mt-5 rounded-2xl border border-white/10 bg-black/20 p-3 text-[11px] font-semibold leading-relaxed text-amber-50/65">
          <div className="mb-1 font-display text-xs uppercase tracking-wider text-amber-300/90">Controls</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1">
            <span>← / A / Z — left flipper</span>
            <span>→ / D / / — right flipper</span>
            <span>Hold Space — plunger</span>
            <span>P / Esc — pause · M — mute</span>
          </div>
        </div>
      </div>
    </div>
  );
}
