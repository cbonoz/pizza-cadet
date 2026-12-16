/**
 * Pizza Cadet audio engine — pure Web Audio, no libraries, and fully optional:
 * every method is a safe no-op on the server, before the first user gesture, or when clips fail to load.
 *
 * Layers: synth SFX (code), pre-rendered Dispatch Donna voice lines (public/assets/audio/voice),
 * and one looping music bed (public/assets/audio/music/pizzeria-loop.mp3).
 */

export type SfxName =
  | 'flipperUp'
  | 'flipperDown'
  | 'launch'
  | 'bumper'
  | 'sling'
  | 'laneH'
  | 'laneO'
  | 'laneT'
  | 'targetDrop'
  | 'bankReset'
  | 'scoopCapture'
  | 'scoopEject'
  | 'missionStart'
  | 'ready'
  | 'delivered'
  | 'missionFailed'
  | 'rankUp'
  | 'ballSaved'
  | 'drain'
  | 'gameOver'
  | 'uiClick'
  | 'radioBlip';

export interface AudioSettings {
  muted: boolean;
  musicOn: boolean;
  voiceOn: boolean;
}

const MUSIC_BASE_GAIN = 0.22;
const MUSIC_DUCK_GAIN = 0.08;
const MUSIC_PAUSE_FACTOR = 0.3;
const VOICE_BASE_GAIN = 0.95;
const SFX_BASE_GAIN = 1.0;
const VOICE_MANIFEST_URL = '/assets/audio/voice/manifest.json';
const MUSIC_URL = '/assets/audio/music/pizzeria-loop.mp3';

interface Manifest {
  voiceId?: string;
  model?: string;
  lines?: Record<string, { file?: string; text?: string }>;
}

interface ActiveVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

function midi(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private voiceBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noise: AudioBuffer | null = null;

  private settings: AudioSettings = { muted: false, musicOn: true, voiceOn: true };
  private paused = false;

  private buffers = new Map<string, AudioBuffer>();
  private musicBuffer: AudioBuffer | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private musicStarted = false;
  private loadPromise: Promise<void> | null = null;

  private activeVoice: ActiveVoice | null = null;
  private duckUntil = 0;

  private chargeOsc: OscillatorNode | null = null;
  private chargeGain: GainNode | null = null;

  /** Whether the AudioContext has been created & unlocked. */
  get ready(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  get voiceClipCount(): number {
    return this.buffers.size;
  }

  get musicLoaded(): boolean {
    return this.musicBuffer !== null;
  }

  /** Create/resume the AudioContext on the first user gesture, then lazily load clips. */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctor: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        const ctx = new Ctor();
        this.ctx = ctx;
        this.master = ctx.createGain();
        this.master.gain.value = this.settings.muted ? 0 : 1;
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -10;
        limiter.knee.value = 12;
        limiter.ratio.value = 8;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.18;
        this.master.connect(limiter);
        limiter.connect(ctx.destination);

        this.sfxBus = ctx.createGain();
        this.sfxBus.gain.value = SFX_BASE_GAIN;
        this.sfxBus.connect(this.master);

        this.voiceBus = ctx.createGain();
        this.voiceBus.gain.value = this.settings.voiceOn ? VOICE_BASE_GAIN : 0;
        this.voiceBus.connect(this.master);

        this.musicBus = ctx.createGain();
        this.musicBus.gain.value = 0;
        this.musicBus.connect(this.master);

        // shared noise buffer (1 second of white noise)
        const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.noise = noise;
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    if (!this.loadPromise) this.loadPromise = this.loadAssets();
    this.scheduleMusic();
  }

  private async loadAssets(): Promise<void> {
    try {
      const res = await fetch(VOICE_MANIFEST_URL);
      if (res.ok) {
        const manifest = (await res.json()) as Manifest;
        const entries = Object.entries(manifest.lines ?? {});
        // decode in small batches to stay friendly to the main thread
        const ids = entries.map(([id]) => id);
        const files = new Map(entries.map(([id, v]) => [id, v.file ?? `/assets/audio/voice/${id}.mp3`]));
        for (let i = 0; i < ids.length; i += 6) {
          const batch = ids.slice(i, i + 6);
          await Promise.all(
            batch.map(async (id) => {
              const file = files.get(id);
              if (!file) return;
              const buf = await this.fetchDecode(file);
              if (buf) this.buffers.set(id, buf);
            }),
          );
        }
      }
    } catch {
      /* missing manifest or network failure → text chatter + synth SFX only */
    }
    try {
      const buf = await this.fetchDecode(MUSIC_URL);
      if (buf) {
        this.musicBuffer = buf;
        this.scheduleMusic();
      }
    } catch {
      /* music is optional */
    }
  }

  private async fetchDecode(url: string): Promise<AudioBuffer | null> {
    const ctx = this.ctx;
    if (!ctx) return null;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      return await new Promise<AudioBuffer>((resolve, reject) => {
        ctx.decodeAudioData(arr, resolve, reject);
      });
    } catch {
      return null;
    }
  }

  // ---------------------------------------------------------------- settings

  setSettings(partial: Partial<AudioSettings>): void {
    this.settings = { ...this.settings, ...partial };
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.master) this.master.gain.setTargetAtTime(this.settings.muted ? 0 : 1, now, 0.015);
    if (this.voiceBus) this.voiceBus.gain.setTargetAtTime(this.settings.voiceOn ? VOICE_BASE_GAIN : 0, now, 0.02);
    if (!this.settings.voiceOn) this.stopVoice(0.02);
    this.scheduleMusic();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.stopVoice(0.05);
      this.stopCharge();
    }
    this.scheduleMusic();
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const now = ctx.currentTime;

    if (!this.musicSource && this.musicBuffer && this.settings.musicOn && !this.musicStarted) {
      const src = ctx.createBufferSource();
      src.buffer = this.musicBuffer;
      src.loop = true;
      src.connect(this.musicBus);
      try {
        src.start(0);
        this.musicSource = src;
        this.musicStarted = true;
      } catch {
        /* ignore */
      }
    }
    let target = 0;
    if (this.settings.musicOn && this.musicSource) {
      target = MUSIC_BASE_GAIN;
      if (this.paused) target = MUSIC_BASE_GAIN * MUSIC_PAUSE_FACTOR;
      else if (now < this.duckUntil) target = MUSIC_DUCK_GAIN;
    }
    this.musicBus.gain.cancelScheduledValues(now);
    this.musicBus.gain.setTargetAtTime(target, now, 0.12);
  }

  /** Duck the music under a voice line or fanfare for `ms` milliseconds. */
  private duckMusic(ms: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.duckUntil = Math.max(this.duckUntil, ctx.currentTime + ms / 1000 + 0.1);
    this.scheduleMusic();
    window.setTimeout(() => this.scheduleMusic(), ms + 250);
  }

  // ---------------------------------------------------------------- synth primitives

  private envGain(start: number, attack: number, peak: number, decay: number): GainNode | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + Math.max(0.002, attack));
    g.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(attack + 0.01, attack + decay));
    return g;
  }

  private connectNoise(start: number, duration: number, peak: number, filterType: BiquadFilterType, freq: number, q = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise || !this.sfxBus) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, start);
    filter.Q.setValueAtTime(q, start);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBus);
    src.start(start, Math.random() * 0.5);
    src.stop(start + duration + 0.05);
  }

  private connectTone(
    type: OscillatorType,
    start: number,
    duration: number,
    peak: number,
    freq: number,
    endFreq?: number,
    bus: GainNode | null = this.sfxBus,
    attack = 0.005,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + attack + duration);
    osc.connect(g);
    g.connect(bus);
    osc.start(start);
    osc.stop(start + attack + duration + 0.03);
  }

  // ---------------------------------------------------------------- SFX

  play(name: SfxName, opts: { combo?: number } = {}): void {
    const ctx = this.ctx;
    if (!ctx || this.settings.muted) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    const t = ctx.currentTime + 0.001;
    switch (name) {
      case 'flipperUp':
        this.connectTone('sine', t, 0.07, 0.42, 185, 70);
        this.connectNoise(t, 0.025, 0.2, 'highpass', 2200);
        break;
      case 'flipperDown':
        this.connectTone('sine', t, 0.05, 0.16, 120, 60);
        this.connectNoise(t, 0.02, 0.08, 'highpass', 1800);
        break;
      case 'launch':
        this.connectTone('sine', t, 0.16, 0.55, 170, 52);
        this.connectTone('sawtooth', t + 0.01, 0.22, 0.12, 330, 150);
        this.connectNoise(t, 0.06, 0.2, 'bandpass', 900, 1.2);
        break;
      case 'bumper': {
        const combo = Math.min(6, opts.combo ?? 0);
        this.connectTone('sine', t, 0.1, 0.5, 420, 170);
        this.connectNoise(t, 0.03, 0.24, 'bandpass', 2500, 1.1);
        this.connectTone('triangle', t + 0.01, 0.09, 0.16, 880 * Math.pow(1.06, combo), 1320 * Math.pow(1.06, combo));
        break;
      }
      case 'sling':
        this.connectNoise(t, 0.07, 0.3, 'bandpass', 1900, 2.2);
        this.connectTone('triangle', t, 0.08, 0.22, 320, 180);
        break;
      case 'laneH':
        this.connectTone('triangle', t, 0.22, 0.26, midi(88));
        this.connectTone('sine', t, 0.18, 0.1, midi(100));
        break;
      case 'laneO':
        this.connectTone('triangle', t, 0.22, 0.26, midi(91));
        this.connectTone('sine', t, 0.18, 0.1, midi(103));
        break;
      case 'laneT':
        this.connectTone('triangle', t, 0.22, 0.26, midi(95));
        this.connectTone('sine', t, 0.18, 0.1, midi(107));
        break;
      case 'targetDrop':
        this.connectNoise(t, 0.04, 0.32, 'lowpass', 900);
        this.connectTone('sine', t, 0.08, 0.36, 150, 70);
        break;
      case 'bankReset':
        [72, 76, 79, 84].forEach((n, i) => this.connectTone('triangle', t + i * 0.055, 0.12, 0.22, midi(n)));
        this.connectNoise(t + 0.2, 0.04, 0.25, 'lowpass', 1000);
        break;
      case 'scoopCapture':
        this.connectTone('sine', t, 0.24, 0.4, 480, 90);
        this.connectNoise(t, 0.12, 0.18, 'lowpass', 500);
        break;
      case 'scoopEject':
        this.connectTone('sine', t, 0.12, 0.42, 100, 250);
        this.connectNoise(t, 0.05, 0.26, 'bandpass', 700, 1.5);
        break;
      case 'missionStart':
        [84, 88, 91].forEach((n, i) => this.connectTone('square', t + i * 0.075, 0.06, 0.13, midi(n)));
        break;
      case 'ready':
        this.connectTone('triangle', t, 0.14, 0.3, midi(88));
        this.connectTone('triangle', t + 0.11, 0.22, 0.32, midi(93));
        break;
      case 'delivered':
      case 'rankUp': {
        const notes = name === 'rankUp' ? [72, 76, 79, 84, 88, 91, 96] : [72, 76, 79, 84, 88, 96];
        notes.forEach((n, i) => {
          this.connectTone('triangle', t + i * 0.105, 0.2, 0.24, midi(n));
          this.connectTone('square', t + i * 0.105, 0.09, 0.06, midi(n));
        });
        this.connectTone('sine', t + notes.length * 0.105, 0.5, 0.16, midi(notes[notes.length - 1]), midi(notes[notes.length - 1] + 12));
        this.duckMusic(name === 'rankUp' ? 1400 : 1000);
        break;
      }
      case 'missionFailed':
        [67, 63, 60, 55].forEach((n, i) => this.connectTone('sawtooth', t + i * 0.14, 0.16, 0.13, midi(n), midi(n - 1)));
        break;
      case 'ballSaved':
        this.connectTone('sine', t, 0.16, 0.28, midi(79));
        this.connectTone('sine', t + 0.13, 0.26, 0.28, midi(84));
        break;
      case 'drain':
        this.connectTone('sawtooth', t, 0.5, 0.2, 300, 70);
        this.connectNoise(t, 0.2, 0.12, 'lowpass', 400);
        break;
      case 'gameOver':
        [67, 62, 59, 52].forEach((n, i) => this.connectTone('triangle', t + i * 0.2, 0.34, 0.22, midi(n)));
        break;
      case 'uiClick':
        this.connectTone('sine', t, 0.03, 0.12, 920, 760);
        break;
      case 'radioBlip':
        this.connectTone('square', t, 0.045, 0.07, 1350, 1500);
        this.connectTone('square', t + 0.06, 0.05, 0.07, 1650, 1500);
        break;
    }
  }

  /** Rising filtered saw while the plunger charges; call setCharge to track power. */
  startCharge(): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || this.settings.muted) return;
    if (this.chargeOsc) return;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 70;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    g.gain.setTargetAtTime(0.07, ctx.currentTime, 0.03);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBus);
    osc.start();
    this.chargeOsc = osc;
    this.chargeGain = g;
  }

  setCharge(level: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.chargeOsc) return;
    const l = Math.max(0, Math.min(1, level));
    this.chargeOsc.frequency.setTargetAtTime(70 + l * 190, ctx.currentTime, 0.03);
  }

  stopCharge(): void {
    const ctx = this.ctx;
    if (!ctx || !this.chargeOsc) return;
    try {
      this.chargeGain?.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.02);
      this.chargeOsc.stop(ctx.currentTime + 0.12);
    } catch {
      /* ignore */
    }
    this.chargeOsc = null;
    this.chargeGain = null;
  }

  // ---------------------------------------------------------------- voice

  hasVoice(lineId: string): boolean {
    return this.buffers.has(lineId);
  }

  /** Play a pre-rendered voice line. Returns its duration in ms, or null if unavailable. */
  speak(lineId: string): number | null {
    const ctx = this.ctx;
    if (!ctx || !this.voiceBus || this.settings.muted || !this.settings.voiceOn || this.paused) return null;
    const buffer = this.buffers.get(lineId);
    if (!buffer) return null;
    this.stopVoice(0.03);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = 1;
    source.connect(gain);
    gain.connect(this.voiceBus);
    source.start();
    const active: ActiveVoice = { source, gain };
    this.activeVoice = active;
    source.onended = () => {
      if (this.activeVoice === active) this.activeVoice = null;
    };
    const ms = buffer.duration * 1000;
    this.duckMusic(ms);
    return ms;
  }

  stopVoice(fade = 0.05): void {
    const ctx = this.ctx;
    const active = this.activeVoice;
    if (!ctx || !active) return;
    this.activeVoice = null;
    try {
      active.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, Math.max(0.005, fade / 3));
      active.source.stop(ctx.currentTime + fade + 0.05);
    } catch {
      /* ignore */
    }
  }

  /** True while a voice clip is playing. */
  get voicePlaying(): boolean {
    return this.activeVoice !== null;
  }

  dispose(): void {
    this.stopCharge();
    this.stopVoice(0.01);
    try {
      this.musicSource?.stop();
    } catch {
      /* ignore */
    }
    this.musicSource = null;
    this.musicStarted = false;
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
    }
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.voiceBus = null;
    this.musicBus = null;
    this.buffers.clear();
    this.musicBuffer = null;
  }
}
