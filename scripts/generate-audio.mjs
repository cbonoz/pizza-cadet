#!/usr/bin/env node
/**
 * Pizza Cadet audio generator — dev-time only.
 *
 * Generates Dispatch Donna voice lines (ElevenLabs TTS) and the pizzeria music loop (ElevenLabs Music)
 * from src/game/systems/voiceLines.json and writes committed static assets under public/assets/audio/.
 *
 * This script is NEVER invoked by `npm run dev`, `npm run build`, tests, or Vercel.
 * The API key is read from the project-root .env (gitignored), or the process environment, and is never printed.
 *
 * Usage:
 *   npm run audio:generate                       # generate anything missing (voice + music)
 *   npm run audio:generate -- --dry-run          # list what would be generated; no API calls
 *   npm run audio:generate -- --only=launch.0    # regenerate specific line ids
 *   npm run audio:generate -- --force            # regenerate all voice lines
 *   npm run audio:generate -- --voice-only | --music-only | --force-music | --list-voices
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LINES_PATH = path.join(ROOT, 'src/game/systems/voiceLines.json');
const OUT_DIR = path.join(ROOT, 'public/assets/audio');
const VOICE_DIR = path.join(OUT_DIR, 'voice');
const MUSIC_DIR = path.join(OUT_DIR, 'music');
const MANIFEST_PATH = path.join(VOICE_DIR, 'manifest.json');
const MUSIC_PATH = path.join(MUSIC_DIR, 'pizzeria-loop.mp3');

const API = 'https://api.elevenlabs.io';
const DEFAULT_VOICE_ID = 'FGY2WhTYpPnrIDTdsKH5'; // Laura — Enthusiast, Quirky Attitude
const TTS_MODEL = 'eleven_multilingual_v2';
const MUSIC_MODEL = 'music_v1';
const MUSIC_LENGTH_MS = 90000;
const MUSIC_PROMPT =
  'Upbeat, cozy, slightly cheesy late-night pizzeria pinball music. Instrumental only, no vocals. ' +
  'Warm electric bass, brushed drums, playful mandolin and accordion-style synth melody, a little surf-rock twang, ' +
  '112 BPM, major key, looping background groove, never harsh, leaves room for sound effects.';
const VOICE_SETTINGS = { stability: 0.45, similarity_boost: 0.75, style: 0.45, use_speaker_boost: true };

// ---------------------------------------------------------------- args
const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--') && !a.includes('=')));
const onlyArg = args.find((a) => a.startsWith('--only='));
const onlyIds = onlyArg ? onlyArg.slice('--only='.length).split(',').map((s) => s.trim()).filter(Boolean) : null;
const dryRun = flags.has('--dry-run');
const force = flags.has('--force');
const forceMusic = flags.has('--force-music');
const voiceOnly = flags.has('--voice-only');
const musicOnly = flags.has('--music-only');
const listVoices = flags.has('--list-voices');

// ---------------------------------------------------------------- env (.env in repo root; no dotenv dependency)
function loadDotEnv() {
  const file = path.join(ROOT, '.env');
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return;
  }
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const name = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    // explicit environment variables win over .env
    if (process.env[name] === undefined || process.env[name] === '') process.env[name] = value;
  }
}

loadDotEnv();

const KEY = (process.env.ELEVENLABS_API_KEY ?? '').trim();
const VOICE_ID = (process.env.ELEVENLABS_VOICE_ID ?? '').trim() || DEFAULT_VOICE_ID;

function fail(msg) {
  console.error(`\n✖ ${msg}`);
  process.exit(1);
}

if (!listVoices && !dryRun && !KEY) {
  fail('ELEVENLABS_API_KEY not found. Add it to .env (see .env.example).');
}

const headers = () => ({ 'xi-api-key': KEY });

async function requestWithRetry(url, init, tries = 3) {
  let lastError = null;
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const res = await fetch(url, init);
      if (res.status === 429 || res.status >= 500) {
        lastError = new Error(`HTTP ${res.status}`);
        if (attempt < tries) {
          await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
          continue;
        }
        return res;
      }
      return res;
    } catch (err) {
      lastError = err;
      if (attempt < tries) await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
    }
  }
  throw lastError ?? new Error('request failed');
}

async function readError(res) {
  try {
    const text = await res.text();
    try {
      const data = JSON.parse(text);
      return data?.detail?.message ?? data?.detail ?? data?.message ?? text.slice(0, 200);
    } catch {
      return text.slice(0, 200);
    }
  } catch {
    return '';
  }
}

// ---------------------------------------------------------------- list voices
async function runListVoices() {
  if (!KEY) fail('ELEVENLABS_API_KEY not found (check .env).');
  const res = await requestWithRetry(`${API}/v1/voices`, { headers: headers() });
  if (!res.ok) fail(`Could not list voices: HTTP ${res.status} ${await readError(res)}`);
  const data = await res.json();
  const voices = data.voices ?? [];
  console.log(`Voices available: ${voices.length}`);
  for (const v of voices) {
    const labels = v.labels ?? {};
    console.log(`- ${v.name} | ${v.voice_id} | ${labels.gender ?? ''} ${labels.accent ?? ''} ${labels.description ?? ''}`);
  }
}

// ---------------------------------------------------------------- voice
function loadLines() {
  const raw = JSON.parse(fs.readFileSync(LINES_PATH, 'utf8'));
  const ids = Object.keys(raw);
  return { lines: raw, ids };
}

function writeManifest(lines, voiceId) {
  // Keep only entries whose file exists on disk.
  const entries = {};
  for (const [id, line] of Object.entries(lines)) {
    const file = path.join(VOICE_DIR, `${id}.mp3`);
    if (fs.existsSync(file)) {
      entries[id] = { file: `/assets/audio/voice/${id}.mp3`, text: line.text };
    }
  }
  const manifest = {
    voiceId,
    model: TTS_MODEL,
    generatedAt: new Date().toISOString(),
    lines: entries,
  };
  fs.mkdirSync(VOICE_DIR, { recursive: true });
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');
  return Object.keys(entries).length;
}

async function generateVoice() {
  const { lines, ids } = loadLines();
  const selected = onlyIds ? ids.filter((id) => onlyIds.includes(id)) : ids;
  if (onlyIds && selected.length !== onlyIds.length) {
    console.warn(`! Unknown line ids ignored: ${onlyIds.filter((id) => !ids.includes(id)).join(', ')}`);
  }
  fs.mkdirSync(VOICE_DIR, { recursive: true });

  let generated = 0;
  let skipped = 0;
  const failed = [];

  for (const id of selected) {
    const line = lines[id];
    if (!line || typeof line.text !== 'string') continue;
    const outFile = path.join(VOICE_DIR, `${id}.mp3`);
    if (fs.existsSync(outFile) && !force && !onlyIds) {
      skipped += 1;
      continue;
    }
    if (dryRun) {
      console.log(`[dry-run] voice  ${id}.mp3 ← "${line.text}"`);
      skipped += 1;
      continue;
    }
    const url = `${API}/v1/text-to-speech/${VOICE_ID}?output_format=mp3_44100_128`;
    try {
      const res = await requestWithRetry(url, {
        method: 'POST',
        headers: { ...headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: line.text, model_id: TTS_MODEL, voice_settings: VOICE_SETTINGS }),
      });
      if (!res.ok) {
        const detail = await readError(res);
        if (res.status === 401 || res.status === 402) {
          fail(`ElevenLabs rejected the request (HTTP ${res.status}): ${detail}`);
        }
        failed.push(`${id} (HTTP ${res.status}: ${detail})`);
        console.error(`  ✖ ${id}: HTTP ${res.status} ${detail}`);
        continue;
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 500) {
        failed.push(`${id} (empty audio)`);
        continue;
      }
      fs.writeFileSync(outFile, buf);
      generated += 1;
      console.log(`  ✓ voice ${id}.mp3 (${(buf.length / 1024).toFixed(1)} KB)`);
    } catch (err) {
      failed.push(`${id} (${err.message})`);
      console.error(`  ✖ ${id}: ${err.message}`);
    }
  }

  if (!dryRun) {
    const total = writeManifest(lines, VOICE_ID);
    console.log(`\nVoice: ${generated} generated, ${skipped} skipped, ${failed.length} failed · manifest lists ${total}/${ids.length} clips`);
  } else if (!onlyIds) {
    console.log(`\n[dry-run] voice: would check/generate ${selected.length} lines`);
  }
  if (failed.length) console.log(`Failed: ${failed.join('; ')}`);
  return failed.length;
}

// ---------------------------------------------------------------- music
async function generateMusic() {
  fs.mkdirSync(MUSIC_DIR, { recursive: true });
  if (fs.existsSync(MUSIC_PATH) && !forceMusic) {
    console.log(`Music: already exists at public/assets/audio/music/pizzeria-loop.mp3 (${(fs.statSync(MUSIC_PATH).size / 1024).toFixed(0)} KB) — skipping (use --force-music to regenerate)`);
    return 0;
  }
  if (dryRun) {
    console.log(`[dry-run] music  public/assets/audio/music/pizzeria-loop.mp3 ← ${MUSIC_LENGTH_MS / 1000}s instrumental`);
    return 0;
  }
  const url = `${API}/v1/music/detailed?output_format=mp3_44100_128`;
  console.log('Music: composing a 90 s instrumental loop via ElevenLabs Music…');
  const res = await requestWithRetry(url, {
    method: 'POST',
    headers: { ...headers(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: MUSIC_PROMPT, music_length_ms: MUSIC_LENGTH_MS, model_id: MUSIC_MODEL, force_instrumental: true }),
  });
  if (!res.ok) {
    const detail = await readError(res);
    console.error(`  ✖ music: HTTP ${res.status} ${detail}`);
    return 1;
  }
  const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
  let audioBuf = null;
  if (contentType.includes('json')) {
    const data = await res.json();
    const audioUrl = data?.audio_url ?? data?.url ?? data?.audio?.url ?? data?.data?.audio_url;
    if (!audioUrl) {
      console.error('  ✖ music: JSON response did not include an audio URL', JSON.stringify(data).slice(0, 200));
      return 1;
    }
    const audioRes = await requestWithRetry(audioUrl, { method: 'GET' });
    if (!audioRes.ok) {
      console.error(`  ✖ music: download failed HTTP ${audioRes.status}`);
      return 1;
    }
    audioBuf = Buffer.from(await audioRes.arrayBuffer());
  } else {
    audioBuf = Buffer.from(await res.arrayBuffer());
  }
  if (!audioBuf || audioBuf.length < 10_000) {
    console.error(`  ✖ music: audio looks empty (${audioBuf?.length ?? 0} bytes)`);
    return 1;
  }
  fs.writeFileSync(MUSIC_PATH, audioBuf);
  console.log(`  ✓ music public/assets/audio/music/pizzeria-loop.mp3 (${(audioBuf.length / 1024 / 1024).toFixed(2)} MB)`);
  return 0;
}

// ---------------------------------------------------------------- main
async function main() {
  if (listVoices) {
    await runListVoices();
    return;
  }
  let failures = 0;
  if (!musicOnly) failures += await generateVoice();
  if (!voiceOnly) failures += await generateMusic();
  if (!dryRun) console.log('\nDone. Remember: generated audio is committed under public/assets/audio/ and the key is never required to build.');
  if (failures > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(`\n✖ ${err.message}`);
  process.exit(1);
});
