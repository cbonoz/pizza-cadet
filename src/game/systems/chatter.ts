import voiceLines from './voiceLines.json';

export interface VoiceLine {
  text: string;
  tags: string[];
}

export const VOICE_LINES: Record<string, VoiceLine> = voiceLines as Record<string, VoiceLine>;

/**
 * Chatter keys → line ids. Static keys pick one of their line ids at random;
 * `rankUp` and `gameOver` resolve dynamically to `rankUp.N` / `gameOver.N`.
 */
export const CHATTER_KEYS: Record<string, string[]> = {
  start: ['start.0', 'start.1'],
  launch: ['launch.0', 'launch.1'],
  fullLaunch: ['fullLaunch.0'],
  weakLaunch: ['weakLaunch.0'],
  bumper: ['bumper.0', 'bumper.1', 'bumper.2'],
  sling: ['sling.0', 'sling.1'],
  hotComplete: ['hotComplete.0'],
  bankClear: ['bankClear.0'],
  'ticket.lunchRush': ['ticket.lunchRush.0'],
  'ticket.hotBox': ['ticket.hotBox.0'],
  'ticket.fullOrder': ['ticket.fullOrder.0'],
  ticketReady: ['ticketReady.0'],
  scoopEarly: ['scoopEarly.0'],
  delivered: ['delivered.0', 'delivered.1'],
  ticketFailed: ['ticketFailed.0'],
  ballSaved: ['ballSaved.0'],
  drained: ['drained.0', 'drained.1'],
  newHigh: ['newHigh.0'],
};

export const CHATTER_PRIORITY = { flavor: 1, mission: 2, rank: 2 } as const;

export function lineTags(lineId: string): string[] {
  return VOICE_LINES[lineId]?.tags ?? [];
}

export function lineText(lineId: string): string {
  return VOICE_LINES[lineId]?.text ?? '';
}

/** Mission and rank lines jump ahead of flavor chatter. */
export function linePriority(lineId: string): number {
  const tags = lineTags(lineId);
  return tags.includes('mission') || tags.includes('rank') ? CHATTER_PRIORITY.rank : CHATTER_PRIORITY.flavor;
}

/** Resolve a chatter key (+ vars) to a concrete line id, or null if unknown. */
export function resolveLineId(key: string, vars?: Record<string, string | number>, rng: () => number = Math.random): string | null {
  if (key === 'rankUp' || key === 'gameOver') {
    const n = Number(vars?.rank ?? 0);
    const id = `${key}.${Number.isFinite(n) ? Math.trunc(n) : 0}`;
    return VOICE_LINES[id] ? id : null;
  }
  const list = CHATTER_KEYS[key];
  if (!list || list.length === 0) return null;
  const idx = Math.min(list.length - 1, Math.floor(rng() * list.length));
  return VOICE_LINES[list[idx]] ? list[idx] : null;
}

/** True if a chatter key exists (static or dynamic). */
export function hasChatterKey(key: string): boolean {
  return key in CHATTER_KEYS || key === 'rankUp' || key === 'gameOver';
}
