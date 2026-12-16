import { connection } from 'next/server';
import {
  mergeScores,
  parseBoard,
  rankOf,
  serializeBoard,
  utcDateISO,
  validateSubmission,
  type ScoreEntry,
} from '@/game/systems/leaderboard';

const KEYVAL_BASE = 'https://api.keyval.org';
const TIMEOUT_MS = 2500;
const MAX_BODY_BYTES = 1024;

/** The board key lives in the gitignored local .env (and Vercel project env). Never expose it to the client. */
function getKey(): string | null {
  const key = process.env.KEYVAL_KEY?.trim();
  if (!key || key.length < 10 || key.length > 100) return null;
  return key;
}

async function keyvalPost(path: string, body: unknown): Promise<Response | null> {
  try {
    return await fetch(`${KEYVAL_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return null;
  }
}

/** Read the board. Returns null when KeyVal is unreachable/invalid; [] for a missing or empty board. */
async function readBoard(key: string): Promise<ScoreEntry[] | null> {
  const res = await keyvalPost('/get', { key });
  if (!res || !res.ok) return null;
  try {
    const data = (await res.json()) as { status?: unknown; val?: unknown } | null;
    if (!data || typeof data.val !== 'string') return null;
    const status = typeof data.status === 'string' ? data.status : '';
    if (data.val === '' || status.includes('KEY-DOESNT-EXIST') || status.includes('KEY-DOESNT-EXISTS')) return [];
    return parseBoard(data.val);
  } catch {
    return null;
  }
}

async function writeBoard(key: string, entries: ScoreEntry[]): Promise<boolean> {
  const res = await keyvalPost('/set', { key, val: serializeBoard(entries) });
  if (!res || !res.ok) return false;
  if (res.status === 413) return false;
  try {
    const data = (await res.json()) as { status?: unknown } | null;
    return !!data && data.status === 'SUCCESS';
  } catch {
    return false;
  }
}

export async function GET(): Promise<Response> {
  await connection(); // always render at request time — never prerender the board at build
  const key = getKey();
  if (!key) return Response.json({ scores: [], degraded: true });
  const board = await readBoard(key);
  if (board === null) return Response.json({ scores: [], degraded: true });
  return Response.json({ scores: board });
}

export async function POST(request: Request): Promise<Response> {
  await connection();
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return Response.json({ error: 'Could not read request body.' }, { status: 400 });
  }
  if (raw.length === 0) return Response.json({ error: 'Empty body.' }, { status: 400 });
  if (raw.length > MAX_BODY_BYTES) return Response.json({ error: 'Body too large.' }, { status: 413 });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
  }
  const validated = validateSubmission(body);
  if (!validated.ok) return Response.json({ error: validated.error }, { status: 400 });

  const entry: ScoreEntry = { ...validated.submission, dateISO: utcDateISO() };
  const key = getKey();
  if (!key) {
    return Response.json({ scores: [entry], rank: 0, degraded: true });
  }
  const existing = await readBoard(key);
  if (existing === null) {
    return Response.json({ scores: [entry], rank: 0, degraded: true });
  }
  const merged = mergeScores(existing, entry);
  const rank = rankOf(merged, entry);
  const wrote = await writeBoard(key, merged);
  return Response.json({ scores: merged, rank, degraded: !wrote });
}
