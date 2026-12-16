# Pizza Cadet — 3D Pinball

> **Hot slices. Hot flippers.** A neon-pizzeria pinball game in the spirit of *3D Pinball: Space Cadet*, built with Next.js and three.js.

## ▶ [Play Pizza Cadet → https://pizza-cadet.vercel.app/](https://pizza-cadet.vercel.app/)

Three balls, two flippers, and one very opinionated dispatcher. Work Big Cheese's lunch-rush tickets before the timer runs out, climb from **Dough Trainee** to **Slice Legend**, and put a score on the shared **Top Slices** board.

![Pizza Cadet mid-game](screenshots/desktop-midgame.png)

| Title | Game over |
| --- | --- |
| ![Title screen](screenshots/desktop-title.png) | ![Game over screen](screenshots/desktop-gameover.png) |

| Phone — title | Phone — playing |
| --- | --- |
| <img src="screenshots/mobile-title.png" width="300" alt="Mobile title screen" /> | <img src="screenshots/mobile-play.png" width="300" alt="Mobile gameplay" /> |

---

## Features

- **Real pinball feel** — custom 240 Hz 2D physics with surface-velocity flippers (catch, cradle, rip), a charge-and-release plunger whose weak shots roll back, pop bumpers, slingshots, rollover lanes, drop targets and a scoop. Deterministic, seeded, unit-tested.
- **Space Cadet DNA, pizzeria skin** — 7-rank ladder with multipliers (×1 → ×7), order-ticket missions with countdowns and time bonuses, Dispatch Donna's chatter, ball saves, and a 3-ball game.
- **A 3D table, not a sprite sheet** — tilted perspective camera that auto-fits every viewport, checkered tablecloth, pepperoni-pizza bumpers, pizza-peel slingshots, glowing neon, bloom at high quality with a one-click low-effects mode.
- **Voiced and scored** — 39 pre-rendered ElevenLabs voice lines for Donna, a 90-second ElevenLabs Music pizzeria loop with ducking, and 22 Web Audio synthesized sound effects.
- **Shared Top Slices leaderboard** — top 5 scores stored in [KeyVal](https://keyval.org) via a server route, with a `localStorage` mirror and zero-error offline fallback.
- **Desktop + mobile** — keyboard controls and invisible touch flipper zones with a hold-to-charge LAUNCH button.

---

## Quick start

Requires **Node.js ≥ 20.9** (developed on Node 26) and npm.

```bash
npm install
npm run dev
# open http://localhost:3000
```

The game runs fully without any environment variables: audio and leaderboard automatically fall back to text chatter + local top 5 if `KEYVAL_KEY` is absent. To enable the real leaderboard locally, add the key to `.env` (see [Environment](#environment-variables)).

---

## Controls

| Action | Desktop | Mobile / touch |
| --- | --- | --- |
| Left flipper | `←` · `A` · `Z` | Touch & hold the left half of the table |
| Right flipper | `→` · `D` · `/` | Touch & hold the right half of the table |
| Plunger | Hold `Space` or `Enter`, release to launch | Hold the round **LAUNCH** button, release |
| Pause | `P` or `Esc` | Pause button (top-right) |
| Mute everything | `M` | Sound button (top-right) |
| Music / Voice / Effects toggles | Pause menu | Pause menu |
| Start / Play again | `Enter` or `Space` | Tap the button |

Losing a game or tab focus auto-pauses. `Space` and the arrow keys never scroll the page.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server at http://localhost:3000 |
| `npm run build` | Production build (no env vars required; never calls ElevenLabs or KeyVal at build) |
| `npm run start` | Serve the production build (`-- -p 3100` to pick a port) |
| `npm run lint` | ESLint (Next core-web-vitals + TypeScript) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test` | Vitest unit tests (physics, rules, leaderboard, assets) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run e2e` | Builds + starts a keyless server, runs the Playwright suite (stubs `/api/scores`) and refreshes `screenshots/` |
| `npm run audio:generate` | Regenerate Donna's voice lines and the music loop with ElevenLabs (dev-time only; see below) |
| `node scripts/playtest.mjs` | Optional headless bot that plays real games through the debug hook (point it at a keyless server, e.g. `KEYVAL_KEY='' npm run start -- -p 3101`) |
| `node scripts/verify.mjs` | Optional probe: audio load counts, FPS sample, network health, and `public/og.png` refresh |

Playwright's Chromium is needed once for e2e: `npx playwright install chromium`.

---

## Environment variables

All variables live in a **gitignored** `.env` at the repo root (see `.env.example` for names). None are `NEXT_PUBLIC_*`; the client bundle never contains a key.

| Variable | Used by | Required? | Notes |
| --- | --- | --- | --- |
| `KEYVAL_KEY` | `src/app/api/scores/route.ts` (server only) | Optional | Unique KeyVal board key, 10–100 chars (e.g. `pizza-cadet-lb-<24 hex>`). Without it `/api/scores` returns `{ scores: [], degraded: true }` and the UI shows “OFFLINE — LOCAL TOP 5”. Set it in Vercel project env to enable the global board in production. |
| `ELEVENLABS_API_KEY` | `scripts/generate-audio.mjs` (dev-time only) | Optional | Only needed to regenerate audio. Never read by app code or build. |
| `ELEVENLABS_VOICE_ID` | `scripts/generate-audio.mjs` | Optional | Overrides the default voice (Laura, `FGY2WhTYpPnrIDTdsKH5`). |
| `NEXT_PUBLIC_SITE_URL` | `src/app/layout.tsx` metadata | Optional | Sets `metadataBase` for Open Graph URLs; defaults to the Vercel placeholder. |

---

## Audio

- **SFX** are synthesized in code (`src/game/audio/audioEngine.ts`): flippers, plunger charge loop, bumper pops (pitch rises with combo), slingshot twang, lane bells, target clacks, bank reset arpeggio, scoop whoomp/thoomp, mission chimes, delivery/rank fanfares, drain, game-over and UI click.
- **Donna's voice** (39 clips) and the **music loop** were generated with ElevenLabs and are committed under `public/assets/audio/`. The 90 s loop plays quietly (gain ≈ 0.22) and ducks under voice lines and fanfares. `M` mutes everything; Music and Voice have separate switches in the pause menu. Settings persist in `localStorage`.
- The manifest (`public/assets/audio/voice/manifest.json`) and `src/game/systems/voiceLines.json` share the same line IDs. The bubble text always shows, and its lifetime expands to the clip duration + 0.6 s. If any audio file is missing or fails to decode, the game falls back to text chatter + radio blips with no errors.

### Regenerating audio

```bash
npm run audio:generate                 # generate anything missing (idempotent, skips existing files)
npm run audio:generate -- --dry-run    # show what would be generated; no API calls, no key needed
npm run audio:generate -- --only=launch.0,ticketReady.0
npm run audio:generate -- --force      # regenerate all voice lines
npm run audio:generate -- --force-music
npm run audio:generate -- --list-voices
```

- The script reads `ELEVENLABS_API_KEY` from `.env` itself (or the process env; explicit env wins). It never logs or writes the key.
- TTS uses `POST /v1/text-to-speech/{voice_id}?output_format=mp3_44100_128` (`eleven_multilingual_v2`, voice Laura). Music uses `POST /v1/music/detailed` (`music_v1`, 90 s instrumental, prompt in the script). Failures on single lines are reported and skipped; 429/5xx are retried with backoff.
- `npm run build`, tests and Vercel never invoke ElevenLabs. Credits: `public/assets/CREDITS.md`.

---

## Top Slices leaderboard (KeyVal)

- **Service:** [keyval.org](https://keyval.org) — a free public key-value store. One document (≤ 300 chars) holds up to five rows: `[[score, rankIndex, deliveries, "YYYY-MM-DD"], ...]`.
- **API route:** `src/app/api/scores/route.ts` (Node runtime, rendered per request via `connection()`):
  - `GET /api/scores` → `{ scores: ScoreEntry[] }` or `{ scores: [], degraded: true }` when the key is missing or KeyVal fails/times out (2.5 s). Never returns 500.
  - `POST /api/scores` with `{ score, rankIndex, deliveries }` → validates (integers; `1 ≤ score ≤ 5,000,000`; `0 ≤ rankIndex ≤ 6`; `0 ≤ deliveries ≤ 99`; body ≤ 1 KB → 400/413 otherwise), stamps the UTC date server-side, merges into the top 5 (higher score first, newer first on ties), writes it to KeyVal, and returns `{ scores, rank, degraded }`.
  - Reads/writes use `POST /get` and `POST /set` with the key in the JSON body, so it never lands in URLs or logs.
- **Client:** `src/game/systems/highScores.ts` mirrors the top 5 in `localStorage` (`pizza-cadet:scores:v1`), syncs on the title screen and submits on game over without delaying the overlay. The board is labelled **GLOBAL** or **OFFLINE — LOCAL TOP 5**.
- **Reset the board:**
  ```bash
  source .env 2>/dev/null || true
  curl -s -X POST https://api.keyval.org/set -H 'Content-Type: application/json' \
    -d "{\"key\":\"$KEYVAL_KEY\",\"val\":\"[]\"}"
  ```
  (or `set -a; source .env; set +a` first).
- **Accepted limitations:** read-modify-write has no compare-and-swap (two simultaneous submissions can drop one), scores are client-reported and trivially spoofable, and KeyVal has no SLA — every path degrades to the local mirror. No names or initials are stored; entries are anonymous (rank + date).

---

## Architecture

```
src/
├─ app/
│  ├─ layout.tsx              Bungee + Nunito via next/font, metadata/OG, viewport
│  ├─ page.tsx                Server component → <GameShell />
│  ├─ globals.css             Tailwind v4 tokens (@theme) + HUD keyframes
│  ├─ icon.svg                Pizza-slice app icon
│  └─ api/scores/route.ts     KeyVal-backed GET/POST leaderboard (server-only key)
├─ components/
│  ├─ GameShell.tsx           Client shell: canvas + HUD + screens driven by the store
│  ├─ GameCanvas.tsx          dynamic(import(..., { ssr: false })) wrapper
│  ├─ GameCanvasInner.tsx     Creates/disposes PinballGame, wires the bridge, auto low-effects
│  ├─ Leaderboard.tsx         Shared TOP SLICES card (global/local/loading states)
│  ├─ icons.tsx               Inline SVG icons
│  ├─ hud/                    TopBar · MissionCard · ChatterBox · RankUpToast · TouchControls
│  └─ screens/                TitleScreen · PauseScreen · GameOverScreen
├─ state/
│  ├─ hudStore.ts             zustand store + controller actions
│  └─ hudTypes.ts             Shared HUD/bridge types
└─ game/
   ├─ PinballGame.ts          Orchestrator: rAF loop, input, chatter, leaderboard sync, debug hook
   ├─ engine/                 Pure TS 240 Hz physics (no three/DOM) + unit tests
   ├─ table/
   │  ├─ layout.ts            Single source of truth for coordinates, devices, camera box
   │  ├─ textures.ts          Procedural CanvasTextures (gingham, wood, brick, pizza, neon…)
   │  ├─ scene.ts             Renderer, lights, environment, bloom composer, camera fit, drift
   │  ├─ tableMesh.ts         Static cabinet, rails, cloth, backboard/marquee, lockdown bar
   │  └─ devices.ts           Flippers, bumpers, slings, targets, lanes, oven, plunger, ball + FX
   ├─ systems/                rules.ts · missions.ts · ranks.ts · chatter.ts · voiceLines.json
   │                          leaderboard.ts (pure board helpers) · highScores.ts (local mirror + fetch)
   └─ audio/audioEngine.ts    Synth SFX + voice/music buffers, buses, ducking, limiter
```

Key boundaries: the physics engine and rules/missions are pure TypeScript with no three.js or DOM imports (fully unit-testable in Node); `PinballGame` is the only place that touches both the engine and the renderer; React only renders HUD/overlays and never re-renders the game loop.

### Game rules at a glance

- **3 balls**, 12 s **ball save** per serve (once per serve), no outlanes — the ball drains only between the flippers.
- **Ranks:** Dough Trainee (0) → Sauce Slinger (6k) → Cheese Puller (15k) → Crust Crusher (30k) → Topping Titan (55k) → Route Runner (90k) → Slice Legend (140k). Each rank adds +1 to the multiplier (×1…×7).
- **Scoring (base × multiplier):** bumper 100, slingshot 50, lane 250, H-O-T completion +2,000, drop target 500, bank clear +5,000, oven scoop 1,500, delivery 10,000 + 500/sec left (bonus capped at 15,000).
- **Tickets** cycle Lunch Rush → Hot Box → Full Order. Each auto-starts 3 s into play (and 3 s after the previous resolves), runs 30/30/35 s, pauses when no ball is in play, and asks you to finish the objective list and sink the **Oven** scoop. Early scoops pay 1,500 and get a quip.
- Full spec with all decisions and acceptance criteria: [`SPEC.md`](SPEC.md).

### Tuning notes

| What | Where |
| --- | --- |
| Table geometry, colliders, device positions, flipper/plunger physics, camera fit box | `src/game/table/layout.ts` |
| Rank names, thresholds, multipliers | `src/game/systems/ranks.ts` |
| Ticket timers, objectives, delivery bonus | `src/game/systems/missions.ts` |
| Base awards, ball save, ticket cycle, timers | `src/game/systems/rules.ts` |
| Chatter copy (and regenerated voice clips) | `src/game/systems/voiceLines.json` + chatter keys in `src/game/systems/chatter.ts` |
| Lighting, bloom, camera fitting, shadow map | `src/game/table/scene.ts` |
| Meshes, materials, FX timing | `src/game/table/tableMesh.ts`, `devices.ts`, `textures.ts` |
| Audio mix, synth recipes | `src/game/audio/audioEngine.ts` |

Implementation notes vs. the original layout sketch in SPEC.md §4: the chute floor rests the ball at y = 102.5 (floor half-thickness included), and the target-bank cap was sloped from `(0, 714)` to `(44, 688)` so a ball landing there rolls off instead of resting on a flat ledge. Lane letter decals sit at y = 806.

---

## Testing & verification

```bash
npm run lint && npm run typecheck && npm run test && npm run build && npm run e2e
```

- **Unit tests (Vitest, 55 tests):** launch physics (full-charge clears the arc; half-charge rolls back and re-plunges), walls & rounded caps, flipper deflection/launch/hold, bumper & slingshot kicks, lane debounce, drop targets + recess-guarded reset, scoop capture/eject/immunity, 60 s soak (no NaN, no escapes, no ball resting > 5 s, max speed cap), scoring, multi-rank awards, ticket cycle (deliver, early scoop, expiry, 3-ticket wrap), ball-save once-per-serve + game over, leaderboard parse/serialize/validate/merge/rank helpers, voice-line coverage, and committed audio/art asset manifest checks.
- **Playwright e2e (3 tests, self-contained production build on a keyless server, `/api/scores` stubbed):**
  1. Desktop: title + GLOBAL board → Start → Space charge/launch → ball clears the arc → Lunch Rush card visible → keyboard flippers → pause/resume → three drains → Shift Over overlay → Play Again resets score → Quit to title. Asserts zero failed `/assets/*` requests, zero console errors, and that all 39 voice clips + music decode after the Start gesture.
  2. Degraded leaderboard: `/api/scores` aborted → “OFFLINE — LOCAL TOP 5”, game still launches and plays.
  3. Mobile (390×844, touch): LAUNCH hold-to-charge, flipper zones, mission card clear of the score HUD, pause overlay, screenshots.
- **Manual QA performed on the production build (local):** `next start` on port 3100 with `.env` (real KeyVal GET/POST, validation 400/413, board reset to `[]`) and port 3101 with `KEYVAL_KEY=''` (`degraded: true`); headless playtest bot played a full session reaching Slice Legend ×7 with all three ticket types seen, 2 deliveries and zero page errors.
- **Measured on this machine (Apple M3 Pro, Chromium via ANGLE Metal, 1440×900, high effects):** 60.1 fps average, 95th-percentile frame 16.7 ms while launching and flipping; 41 audio requests all HTTP 200; audio context ready with 39 clips + music decoded.
- **Debug hook:** `?debug=1` (or any dev build) exposes `window.__PIZZA_CADET__` with `startGame()`, `stepFor(ms)`, `forceDrain()`, `getState()` for deterministic tests.

---

## Deploying to Vercel

**Live:** https://pizza-cadet.vercel.app/

The app deploys as a standard Next.js app (do **not** add `output: 'export'` — `/api/scores` is a serverless function).

1. Import the GitHub repo `cbonoz/pizza-cadet` in Vercel (framework preset: Next.js; build `npm run build`; Node ≥ 20.9).
2. Optionally add `KEYVAL_KEY` in Project → Settings → Environment Variables (use the same board key as local, or a fresh one; initialize it to `[]` via the KeyVal API). Without it, the leaderboard runs in offline/local mode.
3. Optionally set `NEXT_PUBLIC_SITE_URL` to your production URL for Open Graph links.
4. Deploy. No other env vars, build steps or external calls are needed — voice lines, music and art are committed under `public/`.

---

## License

This project's source code is released under the **MIT License** — see [`LICENSE`](LICENSE). Bundled third-party and generated assets are listed in [`public/assets/CREDITS.md`](public/assets/CREDITS.md) (e.g. Bungee and Nunito fonts under the SIL Open Font License 1.1; AI-generated art and ElevenLabs voice/music generated for this project).

## Credits

See [`public/assets/CREDITS.md`](public/assets/CREDITS.md): AI-generated backglass + Donna portrait, committed ElevenLabs voice (Laura, `eleven_multilingual_v2`) and music (`music_v1`), procedural three.js geometry and canvas textures, code-synthesized SFX, Bungee + Nunito fonts (SIL OFL 1.1), and the KeyVal leaderboard service.

## Known limitations (v1)

- **Hot Bag Multiball**, nudge/tilt, and ElevenLabs SFX replacements are stretch items and not included (see SPEC.md §16 backlog).
- One table, single-ball play, anonymous leaderboard (no names/initials, no anti-cheat), KeyVal has no CAS/SLA — accepted v1 trade-offs (§6.5, §15).
- Effects default to Low on devices with ≤ 4 logical cores or `prefers-reduced-motion`; toggle any time in the pause menu.
- `screenshots/` and `public/og.png` are generated from the Playwright Chromium renderer, so font antialiasing may differ slightly from other browsers.
