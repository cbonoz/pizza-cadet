import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import voiceLines from '../voiceLines.json';

const ROOT = process.cwd();
const MANIFEST = path.join(ROOT, 'public/assets/audio/voice/manifest.json');
const VOICE_DIR = path.join(ROOT, 'public/assets/audio/voice');
const MUSIC = path.join(ROOT, 'public/assets/audio/music/pizzeria-loop.mp3');

interface Manifest {
  voiceId: string;
  model: string;
  lines: Record<string, { file: string; text: string }>;
}

describe('committed audio assets', () => {
  it('has a voice manifest covering every line in voiceLines.json', () => {
    expect(fs.existsSync(MANIFEST)).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as Manifest;
    expect(manifest.voiceId).toBeTruthy();
    expect(manifest.model).toBe('eleven_multilingual_v2');
    const lineIds = Object.keys(voiceLines);
    expect(lineIds.length).toBeGreaterThanOrEqual(39);
    for (const id of lineIds) {
      const entry = manifest.lines[id];
      expect(entry, `manifest entry for ${id}`).toBeDefined();
      expect(entry.file).toBe(`/assets/audio/voice/${id}.mp3`);
      const file = path.join(ROOT, 'public', entry.file);
      expect(fs.existsSync(file), file).toBe(true);
      expect(fs.statSync(file).size).toBeGreaterThan(500);
      // manifest text mirrors the single source of truth
      expect(entry.text).toBe((voiceLines as Record<string, { text: string }>)[id].text);
    }
    const manifestIds = Object.keys(manifest.lines).filter((id) => lineIds.includes(id));
    expect(manifestIds.sort()).toEqual([...lineIds].sort());
    // no orphan mp3s without a manifest entry
    const mp3s = fs.readdirSync(VOICE_DIR).filter((f) => f.endsWith('.mp3'));
    expect(mp3s.length).toBe(manifestIds.length);
  });

  it('ships the pizzeria music loop as a real audio file', () => {
    expect(fs.existsSync(MUSIC)).toBe(true);
    const size = fs.statSync(MUSIC).size;
    expect(size).toBeGreaterThan(200_000);
    expect(size).toBeLessThan(2_000_000);
  });

  it('ships the hero art and OG image in public/', () => {
    for (const rel of ['assets/backglass.webp', 'assets/donna.webp', 'og.png']) {
      const file = path.join(ROOT, 'public', rel);
      expect(fs.existsSync(file), rel).toBe(true);
      expect(fs.statSync(file).size).toBeGreaterThan(5_000);
    }
  });
});

describe('voice line contract', () => {
  it('voiceLines.json entries all have non-empty text, tags and sane length', () => {
    for (const [id, line] of Object.entries(voiceLines as Record<string, { text: string; tags: string[] }>)) {
      expect(typeof line.text, id).toBe('string');
      expect(line.text.length, id).toBeGreaterThan(0);
      expect(line.text.length, id).toBeLessThanOrEqual(120);
      expect(Array.isArray(line.tags), id).toBe(true);
      expect(line.tags.length, id).toBeGreaterThan(0);
      expect(line.text, id).not.toMatch(/\{\w+\}/);
    }
  });
});
