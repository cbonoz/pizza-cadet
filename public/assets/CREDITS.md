# Pizza Cadet — Asset Credits & Licenses

All assets in this project are original, procedurally generated in code, or generated specifically for this project with the tools listed below (December 2026). No third-party art, audio, or code assets are bundled.

## Generated with AI image models (original, project-specific)

| File | Description | Source |
|---|---|---|
| `public/assets/backglass.webp` | Pinball backglass / marquee illustration: a cartoon pizza-slice "cadet" mascot in a paper hat in front of a neon corner pizzeria at night | AI-generated hero art for this project (2026-12-15), resized to 1024px wide and converted to WebP (`cwebp`) |
| `public/assets/donna.webp` | Dispatch Donna avatar: pizzeria dispatcher in a red apron with a headset | AI-generated portrait for this project (2026-12-15), resized to 320×320 and converted to WebP |
| `public/og.png` | Open Graph / social preview card (1200×630) | Captured from the live title screen of this app with Playwright |

## Generated with ElevenLabs (original, project-specific)

| Files | Description | Generation details |
|---|---|---|
| `public/assets/audio/voice/*.mp3` + `manifest.json` | Dispatch Donna voice lines (39 clips) | ElevenLabs Text-to-Speech, voice **Laura — "Enthusiast, Quirky Attitude"** (`FGY2WhTYpPnrIDTdsKH5`), model `eleven_multilingual_v2`, `mp3_44100_128`. Generated 2026-12-15 via `scripts/generate-audio.mjs`. |
| `public/assets/audio/music/pizzeria-loop.mp3` | 90-second instrumental music loop (pizzeria pinball groove) | ElevenLabs Music, model `music_v1`, prompt in `scripts/generate-audio.mjs` / SPEC.md §8.3. Generated 2026-12-15. |

Regenerate with `npm run audio:generate` (requires `ELEVENLABS_API_KEY` in the local, gitignored `.env`; never required to build or run the game). Usage of generated audio is governed by the project owner's ElevenLabs plan.

## Procedural / code-generated assets (original)

- **3D geometry** — table cabinet, rails, bumpers (pepperoni pizzas), flippers, slingshots (pizza peels with rubber bands), drop targets, oven scoop, plunger, chrome ball, marquee sign and bulbs: built procedurally with three.js primitives and addons (`RoundedBoxGeometry`, `ExtrudeGeometry`, `RoomEnvironment`).
- **Canvas textures** (`src/game/table/textures.ts`) — checkered gingham tablecloth, oak wood grain, oven brick, pepperoni pizza top, H·O·T rollover letter decals, ingredient target labels, "PIZZA CADET" / "ORDER UP" neon signs, center emblem, radial ember glow, procedural backglass fallback.
- **Sound effects** (`src/game/audio/audioEngine.ts`) — all 22 gameplay sounds are synthesized at runtime with the Web Audio API (oscillators, noise buffers, envelopes). No audio samples.
- **Logo, UI icons, app icon** — hand-authored CSS/SVG (`src/components/icons.tsx`, `src/app/icon.svg`).

## Fonts

- **Bungee** and **Nunito**, served via `next/font/google` (self-hosted at build time). Both are licensed under the **SIL Open Font License 1.1**.

## Third-party services

- **KeyVal** (https://keyval.org) — free public key-value store used for the optional global "Top Slices" leaderboard. Only anonymous score entries (`score, rankIndex, deliveries, date`) are stored; see `SPEC.md` §6.5.
- **ElevenLabs** (https://elevenlabs.io) — used at development time only to generate the committed voice and music files above.

## Libraries

- Next.js, React, three.js, zustand, Tailwind CSS, clsx — MIT licensed.
- Vitest, Playwright, ESLint, Prettier — MIT licensed (dev tooling).
