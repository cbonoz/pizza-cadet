# Pizza Cadet — Product Spec (v1)

> A three.js pinball game in the spirit of *3D Pinball: Space Cadet*, re-themed as a neon pizzeria where you climb the ranks from **Dough Trainee** to **Slice Legend**.
>
> **Status:** Approved for implementation — decisions locked 2026-12-15, rev 2 (global KeyVal leaderboard added) (§15) · **Owner:** Chris · **Last updated:** 2026-12-15
>
> **Implementation status (2026-12-15):** v1 implemented in this repo — Phases 0–9 must-items and the Definition of Done are complete; optional `[stretch]` items (Hot Bag Multiball, nudge/tilt, ElevenLabs SFX replacements) were intentionally not built. See `README.md` for verification evidence and tuning notes.
>
> **How to use this doc:** The **contract** is §1–§3, §4 (table geometry/rules), §6, §12, §15 — build to those. Sections marked **Guidance** (§5, §7–§9, §11 sub-steps) describe a proven approach: follow them where useful, deviate where you find something simpler or better that reaches the same outcome and passes the checks in §12–§13. Phases in §11 are scope gates in order, each with a **Done when** check. Decisions in §15 are settled — don't re-litigate them. **[stretch]** items are optional. ElevenLabs voice + music (§8) and the KeyVal top-5 leaderboard (§6.5) are **in scope for v1**.

---

## 1. One-liner

Three balls, two flippers, one very opinionated dispatcher. Bounce a chrome pinball around a glowing pizzeria table, finish lunch-rush orders before the timer runs out, and get promoted from Dough Trainee to Slice Legend.

**Why this theme works for a Space Cadet clone:** Space Cadet's real magic is the *rank ladder*, *mid-ball missions*, and *mission-control chatter*. "Pizza Cadet" maps 1:1 — ranks, order tickets, and Dispatch Donna in your ear.

---

## 2. Goals & non-goals

### Goals (v1)
1. **Feels like pinball.** Flappers that actually catch and fire the ball, a plunger you charge, pop bumpers, slingshots, lanes, drop targets, a scoop. Tuned "arcade bouncy," not a physics thesis.
2. **Has a personality.** Ranks, order-ticket missions, a chef backglass, juicy sound effects, an original music loop, and **Dispatch Donna with a real voice** (pre-rendered ElevenLabs lines).
3. **Looks great in a browser.** Tilted 3D perspective, glossy toy-plastic materials, neon glow, chrome ball, responsive HUD that doesn't cover the flippers.
4. **Runs on Next.js, deploys to Vercel.** One tiny server route (`/api/scores`) for the shared top-5 "Top Slices" leaderboard; everything else is client-side. No database, no accounts.
5. **Playable on desktop keyboard and mobile touch.**
6. **Maintainable and testable.** Pure-TS physics core with unit tests, a Playwright smoke test, and a debug hook so an agent can verify it.

### Non-goals (v1)
- No multiplayer, accounts, or database. The leaderboard is one shared top-5 document in KeyVal (§6.5), proxied by a server route, with a local mirror/fallback — no names, no profiles, no history beyond 5 rows.
- No anti-cheat for the leaderboard. Scores are client-reported; it's a toy board, not a tournament.
- No runtime or build-time calls to ElevenLabs. Voice and music are generated locally by a dev script and committed as static files — the API key never reaches the browser, the repo, or Vercel.
- No multiple tables or table editor.
- No 3D orbit/free camera during play, no VR, no gamepad API.
- No real-money anything, no ads, no analytics beyond what Vercel gives for free.
- No photorealistic physics simulation or Pro Pinball-level table rules. Depth comes from theme and feel.
- Not copying Space Cadet's art, names, sounds, or table layout. Inspired-by only.

---

## 3. Player experience

### 3.1 Core loop
```
Title screen ▶ Start ▶ Ball in chute ▶ Hold & release plunger ▶ Ball arcs over the top into play
   ▲                                                                              │
   │                                         flippers + bumpers + lanes + targets + oven scoop
   │                                                                              │
   └── Game over (3 balls) ◀── drain / ball save ◀── rank-ups, delivered orders, points
```

### 3.2 Controls

| Action | Desktop | Mobile / touch |
|---|---|---|
| Left flipper | `←` or `A` or `Z` | Touch/hold **left half** of the table area |
| Right flipper | `→` or `D` or `/` | Touch/hold **right half** of the table area |
| Plunger | Hold `Space` (or `Enter`), release to launch | Hold **LAUNCH** button, release |
| Pause | `P` or `Esc` | Pause button (top bar) |
| Mute everything | `M` | Sound button (top bar) |
| Music / voice toggles | Pause menu (`P`/`Esc`) | Pause button → toggles |
| Start / Play again | `Enter` / `Space` on overlay | Tap the button |

- Keys must not auto-repeat (ignore `event.repeat`).
- Window blur / `visibilitychange` auto-pauses if a game is in progress.
- `Space` / arrow keys must not scroll the page (`preventDefault`).
- Touch zones: pointer events with `setPointerCapture`; support simultaneous left + right touches. Ignore touches that start on HUD buttons.

### 3.3 Session shape
- 3 balls per game. Typical game 3–6 minutes.
- **Ball save:** 12 s after each launch. Draining during ball save returns the ball to the chute and does not consume a ball ("Hot bag saved!").
- Game ends when the last ball drains after ball save expires → Game Over overlay with score, final rank, orders delivered, and new-high-score flag.
- **Top 5 "Top Slices" leaderboard is global** (KeyVal via `/api/scores`, §6.5). Finished games with score > 0 are submitted; the board appears on the Title and Game Over screens. The same top 5 is mirrored in `localStorage` (`pizza-cadet:scores:v1`, `{ score, rankIndex, deliveries, dateISO }`) so bests show instantly and the game still works offline — if `/api/scores` is unavailable, the UI shows the local list with an "OFFLINE — LOCAL TOP 5" note.

### 3.4 The world
- **Name:** PIZZA CADET
- **Tagline:** "Hot slices. Hot flippers."
- **Setting:** A late-night corner pizzeria. Warm tungsten light, red-and-white checkered tablecloth playfield, oak rails, chrome, pink-and-amber neon. A marquee/backglass above the table shows a stylized pizza-cadet mascot and the words PIZZA CADET.
- **Dispatcher:** **Dispatch Donna** — warm, fast-talking, lightly sarcastic, never mean. She's the "mission control": her lines show in the chatter box as text **and play as a real voice** (pre-rendered ElevenLabs, voice "Laura"; §8.3).
- **The boss:** **Big Cheese** — unseen. Sends the order tickets (missions).
- **Tone:** Goofy, food-pun-forward, PG. Lines under ~70 characters so they fit on mobile.

### 3.5 Ranks & multiplier

Cumulative score thresholds within a single game. On rank-up: fanfare, toast, chatter line, and the score multiplier increases immediately.

| # | Rank | Threshold | Multiplier |
|---|---|---|---|
| 0 | Dough Trainee | 0 | ×1 |
| 1 | Sauce Slinger | 6,000 | ×2 |
| 2 | Cheese Puller | 15,000 | ×3 |
| 3 | Crust Crusher | 30,000 | ×4 |
| 4 | Topping Titan | 55,000 | ×5 |
| 5 | Route Runner | 90,000 | ×6 |
| 6 | Slice Legend | 140,000 | ×7 |

`award(base) = base × (1 + rankIndex)`. The HUD shows a progress bar toward the next rank.

### 3.6 Scoring table (base values, before multiplier)

| Action | Base | Notes |
|---|---|---|
| Pop bumper | 100 | each hit, 80 ms per-bumper cooldown |
| Slingshot | 50 | each kick, 90 ms per-sling cooldown |
| Rollover lane | 250 | per lane per crossing; 0.4 s per-lane debounce per ball |
| H-O-T lanes complete | +2,000 | bonus when all three have been hit since last completion; resets lane lights |
| Drop target | 500 | target drops, bank resets when all 4 are down |
| Drop target bank clear | +5,000 | paid with the 4th target; bank pops back up after 1.5 s |
| Oven scoop | 1,500 | every capture; plus mission delivery when the ticket is "ready" |
| Order delivered | 10,000 + 500/sec remaining | remaining mission time, rounded down; max +15,000 |
| Ball save (on drain) | 0 | returns ball, no ball lost |

### 3.7 Missions — "order tickets"

Tickets repeat in a fixed cycle: **Lunch Rush → Hot Box → Full Order → Lunch Rush → …**

- When no ticket is active and at least one ball is in play (not on the plunger), wait 3.0 s, then auto-start the next ticket with a ticket pop-up and a chatter line.
- Each ticket has: title, order number (`ORDER #101`, incrementing), 30–35 s timer, checklist of steps, and a final step: **shoot the Oven scoop to deliver**.
- **Deliver** (scoop captured while all objective steps are done): pay the award, play fanfare, chatter, mark ticket success. Next ticket starts 3.0 s later.
- **Expire:** timer hits 0 → ticket failed (no penalty), chatter, next ticket starts 3.0 s later.
- On drain that ends a ball, the active ticket **pauses** its timer until the next ball launches (keep progress).
- The scoop is always worth 1,500 and capturing it early doesn't complete anything (Donna: "Not ready yet, hon."). The HUD shows the scoop as "LIT" once objectives are done.
- Ticket numbers start at #101 each game.

| Ticket | Timer | Objectives (in any order) | Final step | Award base |
|---|---|---|---|---|
| **Lunch Rush** | 30 s | Hit each of the 3 pepperoni bumpers (0/3) | Oven scoop | 10,000 + time bonus |
| **Hot Box** | 30 s | Roll over H, O, and T lanes (0/3) | Oven scoop | 10,000 + time bonus |
| **Full Order** | 35 s | Knock down all 4 ingredient targets (0/4) | Oven scoop | 10,000 + time bonus |

**[stretch] Hot Bag Multiball:** delivering a Full Order launches a second ball from the chute 0.8 s later (auto-launched at 80% power) and plays a "HOT BAG!" banner. Ball save restarts. Mission timers keep running during multiball.

### 3.8 Chatter (Dispatch Donna)

- One chatter message visible at a time, with a small "Donna" avatar, speaker label, and slide-in animation; auto-dismiss after `max(3.2 s, clipDuration + 0.6 s)` (or 4.2 s for mission lines when unvoiced). Priority queue: mission/rank lines jump ahead of flavor lines; drop messages older than 3 s in a busy queue instead of stacking endlessly.
- Typewriter effect optional (≤ 25 ms/char) and disabled under `prefers-reduced-motion`.
- The bubble text is always shown (accessible source of truth). When a voice clip exists for the line, play it and skip the radio blip; otherwise play the synth radio blip. Mixing/ducking rules are in §8.1.

Starter lines (feel free to add more in the same voice):

| Event | Lines |
|---|---|
| Game start | "Welcome to the kitchen, rookie. Three balls. No crying over spilled marinara." · "Apron on, Cadet. Big Cheese is watching." |
| Launched | "Hot bag's out the door!" · "Order up — go go go!" |
| Full-power launch | "Right over the top! Show-off." |
| Weak launch (rolled back) | "Put some elbow into it, Cadet." |
| Bumper | "Extra pepperoni!" · "Ooh, crispy!" · "That one's well done!" |
| Slingshot | "Zip!" · "Watch your fingers!" |
| H-O-T complete | "H! O! T! Hot box is humming!" |
| Target bank cleared | "Mise en place! Beautiful." |
| Ticket start — Lunch Rush | "Lunch rush! Hit all three pies, then slide it in the oven!" |
| Ticket start — Hot Box | "Big Cheese wants a Hot Box. Spell it out — H, O, T!" |
| Ticket start — Full Order | "Full order! Knock down all four ingredients, then bake it!" |
| Objective complete | "Ticket's ready — into the oven!" |
| Early scoop | "Not ready yet, hon. Finish the ticket first." |
| Order delivered | "Order delivered! Hot and fresh!" · "Out the door! Big Cheese says thanks." |
| Ticket failed | "Timer's up — that order walked. Shake it off." |
| Rank up | "Look at you! You're a {rank} now — multiplier's up." (one voiced clip per rank) |
| Ball saved | "Hot bag saved! No charge." |
| Ball drained | "Five-second rule?" · "That one's on the floor. Grab a fresh dough ball." |
| Game over | "Shift's over, {rank}. Clock out — you earned a slice." (one voiced clip per rank) |
| New high score | "New house record! Somebody frame that ticket." |

> Voice-friendly rule: every line in this table maps to a static voice clip (§8.3). Don't put numbers or runtime-only variables into voiced text; HUD elements show exact scores. Lines may have an `any`-type variant and rank-indexed variants (`rankUp.0` … `rankUp.6`, `gameOver.0` … `gameOver.6`).

---

## 4. Table layout

### 4.1 Physics space
- 2D coordinates in **table units**: origin bottom-left, **x → right**, **y → up-table**. Playfield cabinet spans **x ∈ [0, 560]**, **y ∈ [0, 980]**.
- The launch chute lives on the far right (`x ∈ [506, 560]`) below `y = 700`, so the *playfield interior* is `x ∈ [0, 506]`, centered on **x = 253**.
- Ball radius **R = 14.5** (diameter 29). Minimum channel width ≥ 47 (≈1.6 ball diameters); every listed channel already satisfies this or is closed off.
- Gravity **1250 u/s²** toward −y. Max ball speed **2000 u/s**. Fixed timestep **1/240 s**, accumulator, max 8 steps per frame (drop excess to avoid spiral of death).
- World mapping: `world = (x − 280, height, 490 − y)` — i.e. physics +y points toward world −z (away from camera), +x stays +x. Table surface at world y = 0; ball center rests at y = R.

### 4.2 Top-down diagram (not to scale; `y` = 0 bottom, `y` = 980 top)

```
 y=980            ╭────────────── outer arc (c 280,700 · r 280) ──────────────╮
                  │        launch chute: inner arc rail (r 226) + outer arc    │
 y≈845   exit ◀───┤  (107,845)   ┌──── inner arc rail ────┐                    │
                  │           ┌──┴──┐   H   O   T   lanes (x 206 · 253 · 300)  │
 y≈888            │           │ pad │  │   │   │   │  dividers x 182.5/229.5/  │
                  │           └──┬──┘  276.5/323.5        │                    │
                  │             ( ) top bumper (253,762)   │                    │
 y≈682            │   ( ) bumper             ( ) bumper    │      ║ chute      │
                  │   (170,682)              (336,682)     │      ║ x=533      │
                  │  ▣ ← target wall (x=40)               ╭─╮    ║            │
                  │  ▣  ingredient drop targets            │O│ scoop (462,560)
                  │  ▣  at x=56, y=484,536,588,640         ╰─╯    ║            │
                  │  ▣                                     │      ║            │
 y≈452            │  ▂▂ slingshot (72,452)(72,342)(162,398) │  mirrored sling  │
                  │ ╱                                       │  at x=434..344   │
 y=290            ├╱ ramp (0,290)→(150,160)                  ╲ ramp (506,290)→ │
                  │      ╲__ left flipper                      (356,160) __╱  │
 y=158            │          pivot (156,158)      pivot (350,158)              │
 y=20             │  left wall (0,20→700)          separator x=506 (84→700)     │
                  │                     ▼▼ DRAIN ▼▼ (y < 20)                    │
                  ╰──────────────────────────────────────────────────────────────╯
```

### 4.3 Static colliders

All walls are line segments with **half-thickness 4**, default restitution **0.25**. Arcs are polylines.

| ID | Geometry | Notes |
|---|---|---|
| `leftWall` | (0, 20) → (0, 700) | straight |
| `chuteOuter` | (560, 84) → (560, 700) | straight |
| `chuteFloor` | (506, 84) → (560, 84) | ball rests at (533, 98.5) |
| `outerArc` | c (280, 700), r 280, θ 0°→180°, 48 segments | connects `chuteOuter` top to `leftWall` top |
| `chuteRail` | (506, 84) → (506, 700), then inner arc c (280, 700), r 226, θ 0°→140°, 36 segments | forms the 54-wide launch chute; open exit at (106.9, 845.3) |
| `targetBankBack` | (40, 420) → (40, 700) | backplate behind drop targets |
| `targetBankCap` | (0, 700) → (40, 700) | seals the cavity left of the backplate |
| `leftRamp` | (0, 290) → (150, 160) | inlane ramp feeding the left flipper |
| `rightRamp` | (506, 290) → (356, 160) | inlane ramp feeding the right flipper |
| `slingL` | active: (72, 452)→(162, 398) and (72, 342)→(162, 398); plain: (72, 342)→(72, 452) | active faces: restitution 0.9 + kick along outward normal |
| `slingR` | active: (434, 452)→(344, 398) and (434, 342)→(344, 398); plain: (434, 342)→(434, 452) | mirror of `slingL` about x = 253 |
| `laneDivider` ×4 | x = 182.5, 229.5, 276.5, 323.5; y 838 → 888 | top lanes H · O · T at x = 206, 253, 300 |

**There are no outlanes in v1.** Balls only drain through the flipper gap (`y < 20`). This is intentional — keep the game forgiving.

### 4.4 Dynamic / interactive devices

| Device | Geometry | Behavior |
|---|---|---|
| **Flippers** | Left: pivot (156, 158), length 81 from pivot to tip, radius 13, rest −30°, up +30°. Right: pivot (350, 158), rest 210°, up 150°. | Capsule collider (pivot→tip). Angle slews toward target: up at 26 rad/s, down at 16 rad/s. See §5.4. |
| **Pop bumpers** ×3 | Circles at (170, 682), (336, 682), (253, 762). Collision r 30; visual pizza r ≈ 42. | Restitution 0.55 + kick 560 u/s along contact normal. 80 ms per-bumper cooldown. Emits `bumper` event. |
| **Slingshots** ×2 | See `slingL` / `slingR`. | When hit with normal speed > 60: restitution 0.9 + kick 420 u/s along outward normal. 90 ms per-sling cooldown. Emits `sling`. |
| **Drop targets** ×4 | Segments at x = 56, y ∈ {640, 588, 536, 484}, each spanning y ± 16, half-thickness 4, restitution 0.4. Ingredient names top→bottom: **Pepperoni, Mushroom, Olive, Basil**. | Hit → target drops (collider disabled, mesh animates down), emits `target`. After all 4 are down: +5,000 bonus, bank resets 1.5 s later **only if no ball center is in the recess zone** (`x < 82` and within bank y-range ± 30) — otherwise wait until clear. |
| **Rollover lanes** ×3 | Sensor circles r 22 at (206, 876), (253, 876), (300, 876) → letters **H, O, T**. | Trigger on ball center entering, 0.4 s per-lane debounce per ball. Once all three have been triggered since last completion: payout bonus and clear the lane lights. Emits `lane`. |
| **Oven scoop** | Sensor/capture zone: center (462, 560), radius 28. Visual: glowing brick oven mouth with neon sign. | Any ball center within 28 is captured (ball becomes inactive, hidden inside the oven) for 0.7 s, then ejected from the scoop center at speed 900 u/s, angle 118°, with 0.5 s capture immunity on that ball. Emits `scoop`. Score + mission delivery logic in rules. |
| **Plunger & chute** | Spawn point (533, 98.5). Charge 0→1 while held (rate: full in 0.9 s, cap at 1; releasing before 0.05 = no launch). | On release: `vy = 900 + 900 × charge`, `vx = 0`, plus tiny ±8 random jitter. < ~0.72 charge won't clear the arc and rolls back to the plunger for another try. Hold at rest re-charges. Visual plunger compresses/scales with charge and snaps on release. |
| **Ball** | Radius 14.5, mass irrelevant (unit). | Chrome metallic sphere, `castShadow`. Drain when `y < 20`: remove ball, emit `drain`. |

### 4.5 Launch physics sanity
- Chute clearance: center-path radius 253 in a 54-wide channel (inner 226 / outer 280). Arc walls use low restitution (0.15) so the ball hugs the curve.
- Energy needed to clear the arc from rest: `v ≈ √(2·1250·868) ≈ 1500 u/s`, so 0.72+ charge clears; 1.0 charge (1800) exits with pace. Tune `900 + 900×charge` if needed, but keep the "weak shots roll back" behavior.

---

## 5. Physics core — *Guidance* (pure TypeScript, no three.js imports)

Lives in `src/game/engine/`. Take a mutable `World` and an `outEvents` array — avoid allocations in the hot loop (reuse scratch vectors).

### 5.1 World model (illustrative — type it however you like)
- A `World` owns: balls, flippers, plunger state, static walls, active sling faces, bumpers, drop targets, lane and scoop sensors, sim clock, seeded RNG, and the event buffer.
- Each ball needs at least: id, position, velocity, radius, lifecycle mode (`chute` until it clears the arc, `play`, `captured` in the scoop), and per-device debounce/immunity timestamps (lanes, scoop).
- Engine events passed to the rules layer: `bumper`, `sling`, `lane`, `target`, `targetBankReset`, `scoop`, `drain`, `launch`. Composites (H-O-T complete, bank clear, mission progress) are derived in the rules layer, not the engine.

### 5.2 Collision primitives
- **Circle vs segment (with half-thickness `h`):** closest point `q` on `[a,b]` to `p`; `d = p − q`; if `|d| < r + h` → push out along `n = normalize(d)` by penetration, and if `v·n < 0`: `v −= (1 + e)(v·n)n`. Segment endpoints are rounded (capsule), which is what we want for posts/walls.
- **Circle vs circle:** same idea with `n = normalize(p − c)`.
- **Circle vs boundary arc (inside):** for each polyline segment, generic segment collision handles it; no special case needed.
- Resolve **static** colliders 3 iterations per step (or once per step with 240 Hz — either is fine, but be consistent), then devices. Each collision emits an event the rules layer consumes.

### 5.3 Fixed step
```
accumulator += min(realDt, 0.05)
while (accumulator >= STEP && steps < 8) { step(STEP); accumulator -= STEP; steps++ }
if (steps === 8) accumulator = 0
```
Per step: update flipper angles (and `omega = Δangle / STEP`) → plunger force → integrate balls (`v.y += −g·dt`, light drag `v *= 1 − 0.05·dt`, clamp speed to 2000) → collide → device triggers → drain check.

### 5.4 Flipper collision (important — this is what makes it feel good)
- Flipper capsule segment from `pivot` to `tip = pivot + length·(cos θ, sin θ)`.
- For the contact point `q` on the capsule: `r = q − pivot`; surface velocity `u = ω · perp(r)` where `perp(x,y) = (−y, x)`.
- Penetration: push ball out along `n` to distance `radius + ball.r` from the capsule.
- Relative normal speed `vn = (v − u)·n`. If `vn < 0`:
  - `v −= (1 + e) · vn · n` with `e = 0.3`.
  - When the flipper is **moving up** (`raised` and `ω` toward `upAngle`), ensure `v·n ≥ u·n` (the ball can't pass through the swinging bat) — this is what launches the ball at tip speeds up to `ω·L ≈ 2100 u/s`. Tune `ω_up` down to ~22–26 rad/s if shots are too violent.
  - Optional tiny tangential assist (≤ 3% of tip speed) toward the tip for satisfying "cradle-and-shoot."
- No ball–ball collisions needed in v1 (even with multiball).

### 5.5 Determinism & testability
- `step()` must be deterministic given the same inputs and timestamps. Use a seeded PRNG (e.g. mulberry32) for the plunge jitter.
- Unit tests construct a `World` directly and step it without DOM/three:
  - wall bounce normal/reflection; corner (capsule end) collision
  - ball launched at full charge exits the chute arc and ends up in playfield bounds (x < 450, y < 900, moving)
  - ball at ~0.5 charge rolls back and comes to rest on the chute floor
  - flipper at rest deflects a falling ball; raising flipper launches a ball resting on it upward with speed > 700
  - bumper hit applies kick and triggers exactly one event during cooldown
  - scoop captures, hides, and ejects after 0.7 s with immunity
  - 60 s soak test: random flipper inputs, 1–3 balls, no NaN, no ball outside the cabinet envelope, no ball resting for > 5 s in a non-chute area (use a generous displacement check)

---

## 6. Rules, state machine & persistence

### 6.1 Game state machine
```
title ──start──▶ playing ⇄ paused
playing ──last ball drained (no save)──▶ gameover ──start──▶ playing
any state ──quit/title──▶ title (confirm if mid-game? no — pause menu "Quit to title")
```

- **title:** live 3D attract scene behind the overlay: slow camera drift, ball-on-plunger idle, bumpers gently pulsing. No physics scoring. `Enter`/`Space` starts.
- **playing:** full simulation. React HUD visible.
- **paused:** loop still renders but sim frozen; overlay with Resume / Restart / Quit to title; `P`/`Esc` resumes.
- **gameover:** simulation stops after a short 1.2 s "drain" beat; overlay shows results. Persist high score first.

### 6.2 Serve / launch / drain rules
- `serveBall()` in chute: ball created at (533, 98.5), `mode = 'chute'`. Plunger only accepts input while a ball is in `chute` mode at rest.
- A ball stays in `chute` mode until it exits the chute wrap at the top-left arc exit into the playfield. Detect that as **`x < 480` (ball has left the x ≥ 506 chute channel)** — do **not** use a y-threshold alone, since a weak launch rises well past mid-table inside the chute before rolling back. On entering `play`, start the 12 s ball-save timer (unless already in multiball).
- During `chute` mode the ball is still fully simulated (rolls back if weak, can be re-plunged).
- On `drain`: remove ball.
  - If ball save > 0 and this was the only ball → respawn ball in chute, restart ball save to 0 (one save per serve), chatter "Hot bag saved!", no ball lost.
  - Else if balls remain in play → continue (multiball).
  - Else `ballsLeft--`; if `ballsLeft > 0` → after 1.0 s, serve next ball; else → game over.
- Validating full-charge launch: a full-charge launch must never fail to clear the arc. A failed launch must always roll back and stop on the chute floor within 4 s.

### 6.3 Rule engine
- Owns: `score`, `rankIndex`, `ballsLeft`, `ballSaveMs`, `awardTotals`, `deliveries`, mission state, H-O-T progress, target bank state.
- Consumes engine events: `bumper`, `sling`, `lane`, `target`, `targetBankReset`, `scoop`, `rankUp` (derived), `drain`, `launch`, `ticketStart`, `ticketProgress`, `ticketReady`, `ticketDelivered`, `ticketFailed`, `rankUp`, `ballSaved`, `gameOver`, `newHighScore`.
- **Timer semantics:** `paused` freezes everything. Mission timers and ball-save only count down while at least one ball is in `play` mode (so they pause automatically between balls and while a ball sits on the plunger).

### 6.4 Persistence
- `localStorage` keys: `pizza-cadet:scores:v1` (local mirror of the top 5, §6.5), `pizza-cadet:settings:v1` (`{ muted, musicOn, voiceOn, effects }`).
- Wrap all storage access in try/catch (private mode / SSR). Read after mount only.

### 6.5 Global leaderboard — "Top Slices" (KeyVal)

**Service:** [keyval.org](https://keyval.org) — a free, public, unauthenticated key-value store. Behavior verified 2026-12-15 against the live API:
- **Read:** `GET https://api.keyval.org/get/{KEY}` (or `POST /get` with JSON `{ "key": KEY }`) → `{ status, key, val }`. A missing key returns HTTP 200 with `status: "-KEY-DOESNT-EXISTS-"` and `val: ""` — treat that as an empty board.
- **Write:** `POST https://api.keyval.org/set` with JSON `{ "key": KEY, "val": VALUE }` → `{ status: "SUCCESS", ... }`. Use POST (not the GET `/set/{KEY}/{VALUE}` form) so key and value never appear in URLs or logs.
- **Limits:** key 10–100 chars, value ≤ 300 chars. No auth — anyone who knows the key can read or overwrite it, so treat it as an unguessable token, not a real secret. It still stays server-side only (never in the browser bundle).

**Key:** `KEYVAL_KEY` in the local, gitignored `.env` — a unique namespaced key `pizza-cadet-lb-<24 hex chars>` (already generated; the board is initialized to `[]` in Chris's `.env`; `.env.example` lists `KEYVAL_KEY=` with no value). For a Vercel deploy, set the same `KEYVAL_KEY` in project env settings (document in README; don't deploy).

**Stored value (single document, ≤ 300 chars):** compact JSON array, max 5 rows, sorted by score descending: `[[score, rankIndex, deliveries, "YYYY-MM-DD"], ...]` — e.g. `[[140000,6,5,"2026-12-15"],[92000,5,3,"2026-12-14"]]` (~120–170 chars for 5 rows). Parse defensively: missing, malformed, or oversized → empty board; drop invalid rows; never throw to the client.

**Route handler — `src/app/api/scores/route.ts`** (Node runtime, `export const dynamic = 'force-dynamic'`, fetch with `cache: 'no-store'`):
- `GET /api/scores` → reads the board and returns `{ scores: ScoreEntry[], degraded?: true }` where `ScoreEntry = { score, rankIndex, deliveries, dateISO }`. If `KEYVAL_KEY` is unset, or KeyVal errors/times out (~2.5 s via `AbortSignal.timeout`), return `200 { scores: [], degraded: true }` — never a 500.
- `POST /api/scores` with JSON body `{ score, rankIndex, deliveries }` → validate (body ≤ 1 KB; integers; `0 < score ≤ 5_000_000`; `0 ≤ rankIndex ≤ 6`; `0 ≤ deliveries ≤ 99`; bad input → 400), stamp `dateISO` server-side (UTC `YYYY-MM-DD`), read the board, merge with the pure helper `mergeScores()` in `src/game/systems/leaderboard.ts` (sort by score desc, ties → newer first, keep top 5), write it back, and return `{ scores, rank: placedIndex | null, degraded?: true }`. If the write fails, still return the merged list with `degraded: true` and status 200 so the client can keep its local copy.
- Only the route handler reads `process.env.KEYVAL_KEY`. Nothing under `NEXT_PUBLIC_*`; the key must never appear in client components, `public/`, or the client JS bundle.

**Accepted v1 limitations (don't over-engineer):**
- Read-modify-write has no compare-and-swap, so two simultaneous submissions can drop one. Fine for a toy board.
- Scores are client-reported and trivially spoofable via curl. No anti-cheat, no accounts. An optional best-effort in-memory per-IP rate limit (e.g. 20 POSTs/min) is welcome but not required.
- KeyVal is a free third-party service with no SLA — every read and write path degrades gracefully to the local mirror.

**Client behavior:**
- `systems/highScores.ts` owns both layers: the `localStorage` mirror (updated immediately) and remote sync via `fetch('/api/scores')`.
  - On mount (Title): `GET /api/scores`. While loading, show cached local scores without blocking play. If the global board responds, show it and merge it into the local mirror; on failure, show the local list plus the small "OFFLINE — LOCAL TOP 5" note.
  - HUD `highScore` = best of (global board, local mirror).
  - On game over: save locally first, then if `score > 0` POST the final score. When the response arrives, update the board and highlight the new row when `rank !== null`. `isNewHigh` is computed against the best known *before* this game. Never delay the Game Over overlay for the network.
- Board UI: heading **"TOP SLICES"**, columns `#`, `SCORE`, `RANK`, `DATE` — no names or initials (decision #9). Five rows; on narrow phones compress to `# / score / rank`.
- With no key, or KeyVal down: the game is fully playable and shows local top 5 with the offline tag.

**Testing:** pure helpers (`parseBoard`, `serializeBoard`, `validateSubmission`, `mergeScores`) get Vitest coverage. Playwright intercepts `/api/scores` with `page.route` (never hits real KeyVal) and includes one degraded case (route aborts → local fallback visible, no console errors). Optional manual integration check: with `npm run dev` running, `curl http://localhost:3000/api/scores`, POST a sample score, GET again, then reset the board to `[]` if you left junk in it.

---

## 7. Presentation

### 7.1 Visual direction — "Neon Pizzeria at Night"
- **Palette:** checkered `#c8102e` / `#fff4e6` tablecloth, dough `#f6d58b`, crust `#b5651d`, sauce `#d7263d`, basil `#3fa34d`, mozzarella `#fff8e7`, chrome `#e8eef5`, neon pink `#ff3d7f` and amber `#ffb627`, deep navy backdrop `#0d1326` → `#1b2140` with warm bokeh light pools.
- **Look:** glossy toy-plastic (toy-like proportions, rounded edges, `roughness` 0.25–0.5, clearcoat-ish highlights), warm key light + pink/amber neon practicals, strong specular on chrome ball and steel rails.
- **Table:** checker-tablecloth playfield on a thick oak cabinet with mitered rails, chrome corner castings, a backboard/marquee standing at the far end with the generated backglass art and glowing "PIZZA CADET" sign. A chrome lockdown bar crosses the front edge.
- **Devices as food:**
  - Bumpers = **pepperoni pizzas** (crust torus, cheese disk, pepperoni cylinders, emissive glow ring that flashes on hit + squash-and-stretch pop).
  - Slingshots = **wooden pizza-peel triangles** with glowing red rubber bands along the active faces; they flex/flash on kick.
  - Drop targets = **ingredient tiles** (Pepperoni, Mushroom, Olive, Basil) in a little wooden rack; they sink into the rack when hit and pop back up.
  - Lanes = chalk-menu "H · O · T" letters cut into a neon header; each lane light glows amber when hit; all three → marquee flash.
  - Oven scoop = **brick oven mouth** carved into the right rail with an ember-glow interior and an "ORDER UP" neon sign that lights when a ticket is ready; ball visibly disappears inside and is launched back out.
  - Launch = spring-loaded plunger with a red knob; ball sits in a glassy chute with a "PULL" arrow.
  - Flippers = classic red bats with white rubber, slightly tapered box geometry with capsule collision.
- **Ball:** metallic sphere, environment reflections via `PMREMGenerator` + `RoomEnvironment`, small contact shadow.
- **Motion:** subtle camera parallax with pointer on title screen only; in play the camera is steady. Screen shake is *not* used; instead bumper hit = light pulse + local scale pop.

### 7.2 Camera
- `PerspectiveCamera`, FOV ~38–42°, positioned above and in front of the table's bottom edge, looking slightly up-table at the table center so the whole playfield reads like a real tilted cabinet.
- Suggested start: camera at `(0, 760, 1120)`, target `(0, 0, 20)` in world coords; **must be fitted per aspect ratio** (portrait phones, 16:9, ultrawide) so the full table from plunger bottom to backglass top fits inside a `fitBox` that leaves room for HUD (top ~10%, bottom ~14% on mobile). Implement `fitCamera(aspect)` with a binary search on distance (project the 8 corners of the table's bounding box, NDC must stay within ±0.93 x and ±0.86 y around the fit center) — verify at 1440×900, 1280×720, 2560×1080, 820×1180 (tablet), 390×844 and 360×740.
- `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`, antialias on, `ACESFilmicToneMapping` (exposure ~1.05), `outputColorSpace = SRGBColorSpace`, shadows on (one shadow-casting spot/directional light, 1024–2048 map).

### 7.3 Post-processing & effects
- **High quality (default on capable devices):** `EffectComposer` → `RenderPass` → `UnrealBloomPass` (threshold ~0.75, strength ~0.55, radius ~0.5; only emissive neon/materials bloom) → `OutputPass`.
- **Low quality / reduced motion:** renderer directly, no bloom, no camera drift, no typewriter.
- Auto-pick low quality if `prefers-reduced-motion: reduce`, `navigator.hardwareConcurrency <= 4`, or WebGL context reports a software renderer; let the player toggle "Effects: High/Low" in the pause menu (persist setting).
- If bloom + resize causes blurriness, clamp composer size to DPR 1.5.

### 7.4 HUD (DOM overlay, React + Tailwind, `pointer-events: none` except buttons)
- **Top bar:** left — high score (small; best of global + local) above current **score** (large, tabular numerals, rolls up quickly); right — **rank badge** with next-rank progress bar and current multiplier (`×3`); **ball count** as three pizza-slice icons (spent slices dim); **orders delivered** count; icon buttons for pause and sound.
- **Mission ticket card** (top-center on desktop, under top bar on mobile): paper-ticket look, "ORDER #104 · BIG CHEESE", title, checklist with live counts (`Pies 2/3`, `Oven`), and a horizontal timer bar that turns red under 8 s. When ready, the "DELIVER → OVEN" chip glows. Success/fail stamp animation ("DELIVERED!" / "WALKED OUT").
- **Chatter box:** bottom-left on desktop / above touch controls on mobile: circular Donna avatar, name, speech bubble; slide in from bottom, fade out.
- **Ball-save indicator:** thin warm bar under the score or a small "HOT BAG SAVED" pill while active.
- **Floating score pops (optional but nice):** DOM or 3D-sprite "+500" numbers that rise and fade at the world position of the hit (canvas-to-screen projection). Cap at 12 concurrent.
- **Touch controls (mobile/coarse pointer only):** invisible left/right flipper zones over the lower table area, plus a visible round **LAUNCH** button bottom-right (pointer hold/release, shows charge ring). Buttons must sit above the canvas, below HUD cards.
- HUD text must never overlap the ball/plunger at any supported viewport.

### 7.5 Screens
- **Title:** dimmed attract scene, big neon logo "PIZZA CADET" (hand-built SVG/CSS with glow), tagline, primary **START GAME** button, "How to play" row of control chips, **TOP SLICES** leaderboard (global top 5 with local/offline fallback note, §6.5), mute toggle. Enter/Space starts.
- **Pause:** centered card — Resume, Restart game, Quit to title, toggles for **Music**, **Voice**, **Effects** (High/Low), and **Sound** (master mute), plus a control reference.
- **Game over:** "SHIFT OVER" — final score (count-up), rank achieved with badge, orders delivered, new-high-score callout when applicable, **TOP SLICES** leaderboard (global top 5 with the new entry highlighted; local/offline fallback note if degraded), **PLAY AGAIN** (Enter/Space) and "Back to title".
- All overlays are real DOM (focusable buttons, visible focus rings), layered above the canvas; game input keys are disabled while overlays are open (except Enter/Space on title/gameover).

### 7.6 Fonts & UI system
- `next/font/google`: **Bungee** (display: logo, headings, rank names) and **Nunito** (UI: scores use `font-variant-numeric: tabular-nums`; heavily weighted 800/900 for numbers).
- Tailwind v4 tokens in `globals.css` `@theme` (colors, radii, shadows). No UI component library.

---

## 8. Audio — synth SFX + ElevenLabs voice & music

Three layers, one mixer. **No ElevenLabs API calls happen at runtime or on Vercel** — clips are generated locally at dev time by a script (§8.3) and committed as static files under `public/assets/audio/`. The API key lives in a gitignored local `.env` at the project root, never in the repo and never in the browser.

### 8.1 Layers, files & mixer

| Layer | Source | Files | Default |
|---|---|---|---|
| **SFX** | Web Audio synth recipes in code (zero-latency) | none | on |
| **Voice (Dispatch Donna)** | ElevenLabs TTS, pre-rendered | `public/assets/audio/voice/<lineId>.mp3` + `manifest.json` | on |
| **Music** | ElevenLabs Music, one original instrumental loop | `public/assets/audio/music/pizzeria-loop.mp3` | on, low volume |

- Single `AudioEngine` class, lazily created/resumed on the first user gesture (Start click or first key). Graph: buses → master gain → `DynamicsCompressorNode` limiter → destination. Buses: `sfxBus` (1.0), `voiceBus` (0.95), `musicBus` (~0.22, ducked to ~0.08 while a voice line or fanfare plays, 150 ms ramps). No audio libraries — native Web Audio only.
- After unlock, preload + `decodeAudioData` the voice clips and music in the background. Any missing/404/undecodable file is skipped silently: the game must still run on synth SFX + text chatter. Music failing to load is not an error.
- Settings persisted in `pizza-cadet:settings:v1`: `{ muted, musicOn, voiceOn, effects }`. `M` = master mute; pause menu has Music, Voice, Effects toggles (and Restart / Quit).
- Voice line selection: `chatter.say(key, vars)` resolves a `lineId`: plain keys (`bumper.0`, `launch.1`, `ranks.3`, …) and rank-indexed keys (`rankUp.0` … `rankUp.6`, `gameOver.0` … `gameOver.6`). If a decoded clip exists for that `lineId`, play it and keep the bubble up for `max(3.2 s, clipDuration + 0.6 s)`; otherwise show the text for the normal duration and play a short synth radio blip (2–3 band-passed noise chirps) instead. Don't layer voice over voice: a higher-priority line interrupts (fast fade) and low-priority flavor lines are skipped while a voice clip is playing. Voice text never contains runtime numbers — exact scores live in the HUD.
- Music loops via `AudioBufferSourceNode.loop = true` with a gentle crossfade if the seam clicks (or pre-trimmed with ffmpeg). While paused, fade music to ~30% and suppress chatter/voice.

### 8.2 SFX synth recipes (each distinct and satisfying, ~40–450 ms unless noted)

| Sound | Recipe sketch |
|---|---|
| Flipper up / down | short low thump + high click (down is softer) |
| Plunger charge / launch | rising filtered saw while charging (loopable, pitch tracks charge); launch = thump + spring twang |
| Bumper pop | punchy sine drop 400→180 Hz + noise click + bright blip that rises in pitch with combo |
| Slingshot twang | band-passed noise burst + detuned triangle pluck |
| Rollover ding | triangle bell (E6/G6/B6 per lane, quick decay) |
| Target drop | woodblock clack + low thunk |
| Target bank reset | quick ascending 4-note arpeggio + clack |
| Scoop capture | falling "whoomp" + muffled thud; eject = "thoomp" |
| Mission start | 3-note ticket-printer beep |
| Objective complete | two-note "ready!" chime |
| Order delivered | 5–7 note major fanfare (~0.9 s), bell + square lead |
| Ticket failed | descending "womp womp" (~0.6 s) |
| Rank up | bigger fanfare (~1.2 s) + shimmer |
| Ball save | warm two-note "saved" blip |
| Drain | descending filtered tone (~0.5 s) |
| Game over | gentle 4-note sign-off |
| UI click | soft tick |

Keep SFX peak around −6 dBFS; rapid bumper hits must not clip.

### 8.3 ElevenLabs generation pipeline (voice + music)

**Script:** `scripts/generate-audio.mjs` — plain Node ≥ 20, native `fetch` + `fs`, no SDK dependency required. Add `"audio:generate": "node scripts/generate-audio.mjs"` to `package.json`. **Never** run it from `npm run build`, `postinstall`, `dev`, or any Vercel step.

**Key handling (non-negotiable):**
- **Key source (primary): project-root `.env`.** Chris has already created `.env` locally with `ELEVENLABS_API_KEY=…` and added it to `.gitignore`. The script loads it itself — `process.loadEnvFile('.env')` in a try/catch (Node ≥ 20.12; local Node is 26) or a tiny manual `KEY=VALUE` parser (strip optional surrounding quotes) — so plain `npm run audio:generate` works from any shell with no `dotenv` dependency. Don't override a key that's already set in the environment.
- **Precedence:** explicit env var (`ELEVENLABS_API_KEY=… npm run audio:generate`) → `.env` in the repo root → key exported from `~/.zshrc` if someone runs `zsh -ic 'npm run audio:generate'`. If none is found, fail with a readable message: `ELEVENLABS_API_KEY not found. Add it to .env (see .env.example).`
- **Scope:** only `scripts/generate-audio.mjs` reads `ELEVENLABS_API_KEY`. App code, `next.config.ts`, and any build step must never read it — it is a local generation secret, not a Next.js runtime env var. (The one other `.env` variable, `KEYVAL_KEY`, is read only by the server route in §6.5.)
- Never print, log, or write the key; never prefix it with `NEXT_PUBLIC_`; never commit `.env`. `.gitignore` must cover `.env`, `.env.local`, and `.env.*` with `!.env.example`; `.env.example` lists only empty `ELEVENLABS_API_KEY=` and optional `ELEVENLABS_VOICE_ID=`.
- Key verified working on 2026-12-15 (voices endpoint 200, TTS 200). The subscription endpoint returned 401 — don't depend on it; handle 401/402/429 from generation calls as fatal/quota errors with a readable message.

**Line source of truth:** `src/game/systems/voiceLines.json` — `{ "<lineId>": { "text": "…", "tags": ["flavor"|"mission"|"rank"|…] } }` for every line in §3.8 (including 7 `rankUp.N` and 7 `gameOver.N` variants with the rank name spelled out). `chatter.ts` imports the same JSON, so IDs can't drift. Text must match what's spoken; keep each line < 120 characters.

**TTS generation:**
- Validate: `GET https://api.elevenlabs.io/v1/voices` with header `xi-api-key: <key>`.
- Generate: `POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=mp3_44100_128` with headers `xi-api-key`, `Content-Type: application/json`, body:
  ```json
  { "text": "Hot bag's out the door!", "model_id": "eleven_multilingual_v2",
    "voice_settings": { "stability": 0.45, "similarity_boost": 0.75, "style": 0.45, "use_speaker_boost": true } }
  ```
- **Voice:** default **Laura — "Enthusiast, Quirky Attitude"** (`voice_id = FGY2WhTYpPnrIDTdsKH5`; verified with Chris's key: "Hot bag out the door!" → 24.7 KB mono 44.1 kHz 128 kbps mp3). Optional override via `ELEVENLABS_VOICE_ID`; backup candidate Jessica — "Playful, Bright, Warm" (`cgSgspJ2msm6clMCkdW9`). Use a single voice for all clips.
- **Caching / idempotency:** skip any `lineId` whose `public/assets/audio/voice/<lineId>.mp3` already exists, unless `--force` or `--only=<id[,id]>` is passed. On 429/5xx retry with exponential backoff (3 tries) and continue; print a summary (generated / skipped / failed). Always rewrite `manifest.json`:
  ```json
  { "voiceId": "FGY2WhTYpPnrIDTdsKH5", "model": "eleven_multilingual_v2", "generatedAt": "2026-12-15T…Z",
    "lines": { "launch.0": { "file": "/assets/audio/voice/launch.0.mp3", "text": "Hot bag's out the door!" } } }
  ```
- **Size:** 128 kbps mono ≈ 16 KB/s; ~45 lines ≈ 1.0–2.0 MB total. Optional: re-encode to 64 kbps mono with `ffmpeg` (installed locally) to halve it.

**Music generation (ElevenLabs Music):**
- `POST https://api.elevenlabs.io/v1/music/detailed?output_format=mp3_44100_128` with `xi-api-key`, body:
  ```json
  { "prompt": "Upbeat, cozy, slightly cheesy late-night pizzeria pinball music. Instrumental only, no vocals. Warm electric bass, brushed drums, playful mandolin/accordion-style synth melody, a little surf-rock twang, 112 BPM, major key, looping background groove, never harsh, leaves room for sound effects.",
    "music_length_ms": 90000, "model_id": "music_v1", "force_instrumental": true }
  ```
- The endpoint may return raw audio bytes **or** a JSON body with a URL — accept both (if `content-type` is JSON, read the audio URL from it and fetch that).
- **Ship file:** `public/assets/audio/music/pizzeria-loop.mp3` (60–90 s, target ≤ 1.8 MB). Keep any raw master outside `public/` (or in a gitignored `assets-src/`). Loop cleanly in the browser; if the seam clicks, fix with a ~30 ms equal-power crossfade at build time or trim leading/trailing silence with ffmpeg. Generate once and commit — regenerating requires `--force-music`.
- **One track in v1.** Helpful script conveniences (name the flags however you like): dry-run (no API calls), regenerate-only-these-line-ids, force-all, regenerate-music-only, list voices.

**SFX via ElevenLabs [stretch/P1]:** `POST https://api.elevenlabs.io/v1/sound-generation` (`{ "text": "…", "duration_seconds": 0.5–2, "prompt_influence": 0.4 }`) could replace selected synth SFX if they disappoint. Not required — synth SFX remain default and fallback.

**Terms & credits:** usage follows Chris's ElevenLabs plan. Add to `public/assets/CREDITS.md`: "Dispatch Donna voice — ElevenLabs TTS, voice 'Laura', model eleven_multilingual_v2, generated 2026-12-15. Music — ElevenLabs Music, model music_v1, generated 2026-12-15."

**Verification without spending credits:** default script run skips existing files; `npm run build` never calls ElevenLabs. A unit test asserts every `voiceLines.json` key resolves to an existing file listed in `manifest.json` (or explicitly marks it unvoiced), and Playwright fails the smoke test on any 404 for `/assets/audio/*`. `README.md` documents how to regenerate (`npm run audio:generate`, key in local `.env`).

---

## 9. Technical architecture — *Guidance*

> The stack below is chosen; the file/module layout is a **suggested** shape, not a mandate. Rename, merge, or split modules freely as long as these boundaries hold: physics is pure TS with no three/DOM imports; rules/missions are headless and unit-testable; one orchestrator owns the three.js scene + loop; React only renders HUD/overlays and never re-renders the game.

### 9.1 Stack (pin versions at scaffold time)

| Layer | Choice | Version at spec time | Why |
|---|---|---|---|
| Framework | **Next.js** (App Router, TypeScript, `src/` dir) + **React** | 16.5.x / 19.3.x | Requested deploy target; static-friendly |
| 3D | **three** (+ `@types/three`, addons) | 0.187.x | Renderer, geometry, postprocessing, `RoomEnvironment` |
| UI state bridge | **zustand** | 5.1.x | Tiny store; engine pushes discrete HUD updates outside React |
| Styling | **Tailwind CSS v4** (+ `globals.css` tokens) | 4.3.x | Fast HUD/overlay styling |
| Unit tests | **Vitest** | 5.x | Pure-TS physics/rules tests, no DOM |
| E2E | **Playwright** (`@playwright/test`) | 1.6x | Smoke test + screenshots |
| Lint | ESLint (Next config) + Prettier | latest | Standard |
| Deploy | **Vercel** | — | Zero-config for Next.js; `/api/scores` runs as a serverless function; Node ≥ 20.9 |
| Leaderboard store | **KeyVal** (keyval.org) via plain `fetch` in a route handler | REST (verified 2026-12-15) | Shared top-5 document; no SDK, no database, no signup (§6.5) |

**Explicitly NOT used (don't rabbit-hole):** `@react-three/fiber`/`drei` (game loop lives outside React; R3F adds friction for zero benefit here), a physics engine like `matter-js`/`rapier` (custom 2D physics is ~350 lines and gives precise flipper control + determinism), `howler` (native WebAudio is enough), `framer-motion` (CSS animations suffice), any audio/image files beyond §10 assets.

### 9.2 Repo layout (suggested)
```
pinball/
├─ SPEC.md                      ← this file
├─ README.md                    ← setup, scripts, controls, deploy notes, credits
├─ next.config.ts · tsconfig.json · eslint.config.mjs · postcss.config.mjs
├─ vitest.config.ts · playwright.config.ts · package.json · .gitignore · .env.example
├─ scripts/
│  └─ generate-audio.mjs      ← ElevenLabs TTS + Music generator (dev-time only; never in build)
├─ public/
│  ├─ assets/
│  │  ├─ backglass.webp · donna.webp · (optional pizza-top.webp) · CREDITS.md
│  │  └─ audio/
│  │     ├─ voice/<lineId>.mp3 + manifest.json   ← generated by scripts/generate-audio.mjs
│  │     └─ music/pizzeria-loop.mp3              ← generated by scripts/generate-audio.mjs
│  └─ (icons via app/icon.svg)
├─ e2e/ smoke.spec.ts
└─ src/
   ├─ app/
   │  ├─ layout.tsx        ← fonts, metadata (title/description/themeColor), OG image
   │  ├─ globals.css       ← Tailwind import + @theme tokens + keyframes
   │  ├─ page.tsx          ← server component rendering <GameShell/>
   │  ├─ api/scores/route.ts ← GET/POST "Top Slices" board via KeyVal (server-only; reads KEYVAL_KEY)
   │  └─ icon.svg
   ├─ components/
   │  ├─ GameShell.tsx     ← 'use client'; title/HUD/overlays + lazily mounted canvas
   │  ├─ GameCanvas.tsx    ← 'use client'; dynamic(() => import('./GameCanvasInner'), { ssr:false })
   │  ├─ GameCanvasInner.tsx ← creates PinballGame on mount, disposes on unmount
   │  ├─ hud/  TopBar · ScoreDisplay · RankBadge · BallCount · MissionCard · ChatterBox · BallSaveBar · TouchControls · ScorePops
   │  └─ screens/  TitleScreen · PauseScreen · GameOverScreen · HowToPlay
   ├─ state/ hudStore.ts   ← zustand; see §9.4
   ├─ game/
   │  ├─ types.ts          ← shared types/events
   │  ├─ engine/  vec2.ts · rng.ts · physics.ts (World, step, collisions)
   │  ├─ table/   layout.ts (all coordinates/colliders/devices as data) · textures.ts (CanvasTexture generators: gingham, wood, labels, neon) · scene.ts (three scene, materials, lights, camera fit) · tableMesh.ts (cabinet, walls, tablecloth) · devices.ts (bumper/sling/target/lane/scoop/flipper/plunger meshes + update(fx)) · ballMesh.ts
   │  ├─ systems/ rules.ts · ranks.ts · missions.ts · chatter.ts · voiceLines.json · leaderboard.ts (pure board helpers) · highScores.ts (local mirror + /api/scores sync)
   │  ├─ audio/   audioEngine.ts (synth SFX + clip/music playback + buses)
   │  └─ PinballGame.ts    ← orchestrator: owns World + scene + Rules; public API start(), pause(), resume(), restart(), setMuted(), setMusic(), setVoice(), setEffects(), dispose(), debug
   └─ game/engine/__tests__/ + systems/__tests__/
```

### 9.3 Module contracts (the parts worth keeping)
- **`engine/`**: zero imports from three/React/DOM. Exports `createWorld(tableSpec)`, `step(world, dt, input, events)`, `setFlipper(world, side, down)`, `setPlunger(world, down)`, `serveBall(world)`. `events` is a preallocated array cleared each frame (typed `{type, id?, value?, pos?}`).
- **`table/layout.ts`**: single source of truth for coordinates. Both the physics `World` and three.js meshes are built from it (`walls`, `bumpers`, `targets`, `lanes`, `scoop`, `flippers`, `slings`, `plunger`, `spawn`, `camera`). Adding a wall = one entry here.
- **`systems/rules.ts`**: pure-ish class: `new Rules(opts)`; methods `startGame()`, `onEvent(ev, ctx)`, `tick(dtMs, ctx)`; emits rule events via callback; holds no DOM/three. Unit-testable headlessly.
- **`systems/missions.ts`**: ticket definitions + state machine (`idle → active → ready → delivered | failed → idle`), tick(ms) only while a ball is in `play`.
- **`systems/chatter.ts`**: imports `voiceLines.json`; priority queue + `say(key, vars)` resolving a `lineId` (e.g. `rankUp.3`) and returning `{ id, lineId, text }` for the HUD/audio.
- **`audio/audioEngine.ts`**: `unlock()`, `play(name, opts?)`, `startCharge()`, `stopCharge()`, `speak(lineId)` (plays voice clip if loaded; returns duration or null), `setMuted()`, `setMusic(on)`, `setVoice(on)`, `setPaused(bool)`, `setEffectsQuality()` — all no-op safely before unlock / when muted / on the server. Loads `/assets/audio/voice/manifest.json`, preloads clips + music after unlock; 404/decode failures are swallowed.
- **`PinballGame.ts`**: the only class that touches both engine and three. Constructor `(canvas, { onHud, onChatter, onScreen })`. Owns the rAF via `renderer.setAnimationLoop`. On dispose: cancel loop, remove listeners, dispose geometries/materials/textures/renderer, disconnect audio.
- **React ↔ engine bridge:** zustand `hudStore` holds view state; `GameShell` renders HUD/screens from the store; `GameCanvasInner` wires `onHud` → `store.getState().applyHud(patch)` (messages batched per frame; HUD never re-renders the engine). Buttons call store actions that call into a ref'd `PinballGame`. Keyboard input is attached by `PinballGame` on `window`; React overlays stop propagation on buttons.
- **Debug hook (required for tests):** in dev/test and when `?debug=1`, expose `window.__PIZZA_CADET__` with at least `startGame()`, `stepFor(ms)` (advance sim deterministically without waiting for rAF), `forceDrain()` (test helper) and `getState()` returning `{ screen, score, ballsLeft, rankIndex, ballCount, missionId, missionState, ballPos, chuteExitedCount }` (exact extra fields are up to you).

### 9.4 HUD store shape (illustrative starting point — adapt as needed)
```ts
type Screen = 'title' | 'playing' | 'paused' | 'gameover';
interface HudState {
  screen: Screen;
  score: number; highScore: number; ballsLeft: number;
  rankIndex: number; nextRankAt: number | null; multiplier: number;
  ballSave: boolean; deliveries: number; orderNumber: number;
  mission: { id: MissionId; title: string; orderNo: number; steps: { label: string; count: string; done: boolean }[]; ready: boolean; timeLeftMs: number; timeTotalMs: number } | null;
  missionResult: { kind: 'delivered' | 'failed'; title: string; points: number } | null;
  rankUp: { rankIndex: number; at: number } | null;      // for toast animation
  chatter: { id: number; text: string } | null;
  lastGame: { score: number; rankIndex: number; deliveries: number; isNewHigh: boolean } | null;
  scores: ScoreEntry[]; scoresSource: 'loading' | 'global' | 'local'; // local = offline fallback
  muted: boolean; musicOn: boolean; voiceOn: boolean; effects: 'high' | 'low';
  // actions: startGame, togglePause, restart, quitToTitle, toggleMute, toggleMusic, toggleVoice, toggleEffects, plungerDown, plungerUp, flipperDown(side), flipperUp(side)
}
```
Score/time displays animate in CSS/JS from these values; throttle `timeLeftMs` updates to ~10 Hz. For smooth score count-up, render from the store value with a short CSS/rAF tween inside `ScoreDisplay` only.

### 9.5 Input handling
- `PinballGame.attachInput()`: keydown/keyup on `window` with `preventDefault` for game keys; ignore when `event.target` is an input/button; handle `blur` → release all inputs + auto-pause; `visibilitychange` hidden → auto-pause.
- `TouchControls`: pointer events on two large zones (left/right) over the playfield and the LAUNCH button; `touch-action: none`; pointercancel releases; multi-touch supported.
- Key handling for start (Enter/Space) and pause toggle lives in `GameShell`/store so overlays can use it.

### 9.6 Next.js specifics & gotchas
- `page.tsx` is a Server Component that renders `<GameShell />`. All browser/three code sits behind `'use client'` + `next/dynamic(..., { ssr: false })` imported from a Client Component (Next 15+ forbids `ssr:false` in Server Components). Never import `three` in a Server Component.
- `window`/`document`/`localStorage` only inside `useEffect`/handlers/game code.
- Don't use `output: 'export'` — the app deploys as a normal Next.js app on Vercel so the `/api/scores` route handler works as a serverless function. **One server env var in v1: `KEYVAL_KEY`**, read only inside `app/api/scores/route.ts` (never `NEXT_PUBLIC_`, never imported into client code). `ELEVENLABS_API_KEY` is read only by the local `scripts/generate-audio.mjs`; committed audio files under `public/` (and assets) are served as static assets. Both vars live in the developer's gitignored `.env`. Set `metadataBase` or keep OG image via `app/opengraph-image.tsx` or a static `public/og.png` referenced in metadata.
- Fonts via `next/font/google` in `layout.tsx`, exposed as CSS variables (`--font-display`, `--font-ui`).

---

## 10. Libraries, utilities & assets

### 10.1 npm packages

| Package | Use |
|---|---|
| `next`, `react`, `react-dom` | App shell |
| `three` + `@types/three` (dev) | Rendering; addons: `RoundedBoxGeometry`, `RoomEnvironment`, `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `OutputPass` |
| `zustand` | HUD store |
| `tailwindcss`, `@tailwindcss/postcss` | Styling |
| `clsx` | Conditional class names (tiny) |
| dev: `typescript`, `eslint`, `eslint-config-next`, `prettier`, `vitest`, `@playwright/test` | Tooling |

No ElevenLabs SDK is required — `scripts/generate-audio.mjs` uses Node's native `fetch` against the REST endpoints in §8.3 (the official `@elevenlabs/elevenlabs-js` package is an acceptable optional substitute if you prefer typed helpers, but it must stay a devDependency and never be imported by app code).

### 10.2 Asset plan — what's generated, procedural, or hand-made

| Asset | How | Notes / destination |
|---|---|---|
| **Backglass / marquee art** (pizza-cadet mascot, neon pizzeria, retro-pinball energy, *no small text* — text goes in DOM/SVG) | **Generate image** (AI image model) → convert/resize to webp (≈1024×512 or 3:2) | `public/assets/backglass.webp`; also reused (cropped) for OG image |
| **Dispatch Donna avatar** (friendly chef with headset, head-and-shoulders, circular-crop friendly, simple warm background) | **Generate image** → square webp ~256px | `public/assets/donna.webp` |
| **Pepperoni pizza top texture** for bumpers (optional — procedural is fine too) | **Generate image** or procedural three.js materials | If generated: `public/assets/pizza-top.webp` 512² |
| **Checkered tablecloth** gingham, **wood grain**, **chalk/menu label** backgrounds, **oven brick/ember** | **Procedural `CanvasTexture`** in `table/textures.ts` (crisp, tiny, themeable) | No files |
| **Logo "PIZZA CADET"** (neon marquee) | **Hand-authored SVG + CSS** (glow via text-shadow/drop-shadow; accessible real text) | `components/hud/Logo.tsx` |
| **Icons** (slice, oven, timer, sound, pause, trophy, flipper hints) | **Hand-authored inline SVG** components | `components/icons.tsx` |
| **Favicon / app icon** | Hand-authored `app/icon.svg` (pizza slice) or generated PNG | `src/app/icon.svg` |
| **OG image** | Generated 1200×630 or `app/opengraph-image.tsx` composing logo on backglass | `public/og.png` |
| **3D geometry** (table, cabinet, bumpers, flippers, plunger, ball, oven) | **100% procedural three.js** primitives/addons (`RoundedBoxGeometry`, `ExtrudeGeometry`, `LatheGeometry`, `TorusGeometry`, `Shape` from the physics polylines) | code |
| **Env reflections** for chrome/metallic | `RoomEnvironment` + `PMREMGenerator` | code |
| **SFX** | **Web Audio synth** (see §8.2) | code |
| **Donna voice lines** (~45 clips, all §3.8 lines incl. rank variants) | **ElevenLabs TTS** via `scripts/generate-audio.mjs` (voice "Laura", `eleven_multilingual_v2`, `mp3_44100_128`) | `public/assets/audio/voice/<lineId>.mp3` + `manifest.json`; committed |
| **Music loop** (one 60–90 s instrumental) | **ElevenLabs Music** via the same script (`music_v1`, prompt in §8.3) | `public/assets/audio/music/pizzeria-loop.mp3`; committed |
| **Fonts** | Google Fonts via `next/font`: **Bungee**, **Nunito** (self-hosted at build) | `layout.tsx` |

**Asset rules**
- Prefer procedural + SVG first; generate raster images only for hero art (backglass, Donna avatar). Avoid baked-in text in AI art (misspellings) — all typography is DOM/SVG.
- Convert generated PNG/JPG to webp (macOS `sips`/`cwebp`/`sharp` or ffmpeg), target ≤ 300 KB for backglass, ≤ 60 KB for avatar.
- Everything must be original or CC0/public-domain. Record source + license in `public/assets/CREDITS.md` (e.g., "backglass.webp — AI-generated for this project, 2026-12-15").
- If a generated asset looks off, regenerate with a tighter prompt (specify "retro 1950s pizzeria neon sign illustration, cartoon pizza slice mascot wearing a paper cadet hat, no text, no letters, warm reds and cream, clean shapes") rather than blocking the build; procedural fallback is always acceptable.
- Optional CC0 audio packs (Kenney.nl "UI Audio" / "Impact Sounds") only if synth SFX disappoint; not expected.
- **Secrets:** both vars live only in the developer's local, gitignored `.env` (never committed, never in logs/screenshots): `ELEVENLABS_API_KEY` (read only by the local audio script) and `KEYVAL_KEY` (read only by `app/api/scores/route.ts`). Neither is ever `NEXT_PUBLIC_*`. `.env.example` documents names only: `ELEVENLABS_API_KEY=`, `ELEVENLABS_VOICE_ID=`, `KEYVAL_KEY=`. `.gitignore` includes `.env`, `.env.local`, `.env.*`, `!.env.example`, `.next/`, `node_modules/`, `assets-src/`, Playwright artifacts. (Chris's `.env` already contains `ELEVENLABS_API_KEY` and `KEYVAL_KEY`, and `.gitignore` exists at the repo root — keep/merge them when scaffolding; never overwrite `.env`.)
- **Audio credits:** add the ElevenLabs voice + music lines from §8.3 to `CREDITS.md`.

### 10.3 Useful utilities
- three addons: `RoomEnvironment`, `RoundedBoxGeometry`, `EffectComposer`/`RenderPass`/`UnrealBloomPass`/`OutputPass`.
- `renderer.info` (draw calls) and a simple FPS meter behind `?debug=1`.
- `three` built-in `CanvasTexture`, `ShapeGeometry`, `ExtrudeGeometry`, `LatheGeometry`, `InstancedMesh` (for pepperoni slices if desired).
- Node ≥ 20.9 (Next 16 requirement). Local machine has Node 26 + npm 11.
- KeyVal: no SDK — `fetch('https://api.keyval.org/get/' + key)` / `POST /set` inside the route handler (`AbortSignal.timeout(2500)`, `cache: 'no-store'`). `next/server` route handlers for `GET`/`POST`; test the helpers directly, not the network.

---

## 11. Task checklist (execution order)

> **How to work:** Phases are scope gates in order, not a literal file plan — pick the simplest approach that satisfies each **Done when** check and §12. Tick boxes in this file as phases land. Don't stop to ask questions the spec already answers; if genuinely blocked, pick the option closest to §15 and note it in your report.
>
> **Git:** `origin` is already set up (`git@github.com:cbonoz/pizza-cadet.git`, branch `main`) and pushing is authorized. Commit at each phase checkpoint and push to `origin main` (at minimum by the end of Phase 9). Never commit `.env`, `.next/`, `node_modules/`, or Playwright artifacts. Do **not** deploy to Vercel (or create Vercel projects) without Chris's go-ahead.

### Phase 0 — Scaffold & plumbing
- [x] Scaffold Next.js 16 (TS, App Router, `src/`, Tailwind v4, ESLint, `@/*` alias, npm). The repo root already has `SPEC.md`, `.git`, `.gitignore`, and `.env`, so `create-next-app` will likely refuse to scaffold in place — scaffold into a temp dir (e.g. `npx create-next-app@latest /tmp/pizza-cadet-scaffold --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --yes --disable-git`, dropping any flag the CLI rejects), copy the files into the repo root, and keep `package.json` name `pizza-cadet`.
- [x] Install Playwright's browser once: `npx playwright install chromium`.
- [x] Install `three`, `@types/three` (dev), `zustand`, `clsx`; dev deps `vitest`, `@playwright/test`, `prettier`.
- [x] `layout.tsx` with Bungee + Nunito via `next/font`, metadata ("Pizza Cadet — 3D Pinball"), theme color, viewport (`viewport-fit=cover`, no user scaling lock needed).
- [x] `globals.css`: Tailwind import, `@theme` color tokens, base styles (`overscroll-behavior: none`, `touch-action` handling, full-viewport app shell, safe-area padding).
- [x] `page.tsx` → `GameShell` → lazily loaded `GameCanvasInner` mounting a placeholder canvas; `PinballGame` stub creating renderer/scene/camera/resize loop with a test cube.
- [x] Scripts: `dev`, `build`, `start`, `lint`, `test` (vitest run), `test:watch`, `e2e`, `typecheck`, `audio:generate` (`node scripts/generate-audio.mjs`).
- [x] `.gitignore` (`.next/`, `node_modules/`, `.env`, `.env.local`, `.env.*`, `!.env.example`, `assets-src/`, `test-results/`, `playwright-report/`), `.env.example` (names only: `ELEVENLABS_API_KEY=`, `ELEVENLABS_VOICE_ID=`, `KEYVAL_KEY=`), `.gitattributes` optional. **Keep the existing local `.env` (already has `ELEVENLABS_API_KEY` + `KEYVAL_KEY`) and merge the existing `.gitignore` — never overwrite `.env`.**
- [x] If `create-next-app` writes its own `.gitignore`, merge rather than replace so `.env` stays ignored; verify before the first commit.
- **Done when:** `npm run dev` shows a full-window three.js canvas with a spinning/blue placeholder, no console errors, `npm run build` and `npm run lint` pass.

### Phase 1 — Physics core (headless)
- [x] `vec2.ts`, `rng.ts` (mulberry32), `types.ts` (colliders, ball, events).
- [x] `physics.ts`: circle-vs-segment/capsule, circle-vs-circle, static wall resolution, device collisions (bumpers, active sling faces, drop targets, flippers with surface velocity), fixed-step `step()`, drain detection, plunger charge/launch, scoop capture/eject state, lane sensor triggers with debounce.
- [x] `table/layout.ts` with all §4 coordinates exported as typed data (walls, sling faces, bumpers, targets, lanes, scoop, flippers, spawn, camera constants).
- [x] Vitest suite per §5.5 (10–15 tests incl. 60 s soak).
- **Done when:** `npm run test` is green; a ballistic trace test proves full-charge launch clears the arc and returns into playfield bounds, and a 0.5-charge launch rolls back and rests in the chute.

### Phase 2 — 3D table (static scene)
- [x] `table/scene.ts`: scene, background/fog, `RoomEnvironment` PMREM, lights (warm key with shadow, pink + amber neon practicals, rim), camera + `fitCamera(aspect)`, resize handling.
- [x] `table/textures.ts`: procedural gingham tablecloth, wood, target labels (Pepperoni/Mushroom/Olive/Basil), H·O·T lane letters, "ORDER UP" sign, crumb/decal helpers.
- [x] `table/tableMesh.ts`: cabinet + rails from the wall polylines (`Shape` + `ExtrudeGeometry`, RoundedBox rails, chrome corner castings), tablecloth playfield plane, launch chute, backboard with generated backglass + 3D "PIZZA CADET" sign, front lockdown bar.
- [x] `table/devices.ts`: flipper, bumper pizza, sling triangles with rubber, drop target rack, lane header, oven scoop, plunger meshes (all driven by layout + physics state, with an `updateFx`/sync API).
- [x] `BallMesh` + static ball placed at spawn.
- **Done when:** table renders identically to layout, looks themed and lit, fills viewport at all §7.2 test sizes without HUD overlap, `npm run build` passes; screenshot for review.

### Phase 3 — First playable loop
- [x] `PinballGame` orchestrator: world + rules + scene; rAF accumulator; sync meshes from physics each frame; ball visible/rolls; flipper meshes rotate with physics angle; plunger mesh reflects charge.
- [x] Keyboard input (arrows/A/D/Z//, Space hold-release, P/Esc, M) with `preventDefault`, repeat-ignore, blur auto-pause.
- [x] Ball lifecycle: serve → chute → launch → play → drain → next ball → game over (scoring stubs OK); ball save timer.
- [x] Minimal HUD store + TopBar (score, balls) and Title / Pause / Game Over overlays with working Start / Resume / Restart.
- [x] Debug hook `window.__PIZZA_CADET__` with `startGame`, `stepFor`, `forceDrain`, `getState` (see §9.3).
- **Done when:** a human can start a game, charge and fire the plunger, catch and shoot with both flippers, lose 3 balls through the gap, and see Game Over → Play Again. Weak launches roll back for a re-plunge.

### Phase 4 — Devices & juice
- [x] Wire all engine events to visual/audio feedback and rules scoring: bumpers (pop, flash, squash, floating score), slingshots (flex, flash), rollovers (lights + H-O-T completion flash), drop targets (drop, rack reset with recess-zone guard), oven scoop (capture hide, ember glow, eject; "ORDER UP" sign when mission ready).
- [x] Ball trail/glow (subtle), bumper hit lighting pulses.
- **Done when:** every device in §4.4 scores correctly with distinct visual + audio feedback; a full game can be completed using every device (verify with debug hook + manual play).

### Phase 5 — Ranks, missions, chatter, leaderboard
- [x] `systems/ranks.ts`, `systems/rules.ts` per §3.5–§3.7, §6.3: multipliers, rank-ups, ticket cycle, timers, ready/deliver/fail, ordering, pause-on-drain semantics.
- [x] `systems/chatter.ts` with line tables (backed by `voiceLines.json`, line IDs matching §8.3) and priority queue; wire all events.
- [x] **Top Slices leaderboard (§6.5):** `systems/leaderboard.ts` pure helpers (`parseBoard`, `serializeBoard`, `validateSubmission`, `mergeScores`), `app/api/scores/route.ts` (GET + POST via KeyVal using `process.env.KEYVAL_KEY`, 2.5 s timeout, graceful `degraded: true`), and `systems/highScores.ts` (localStorage mirror + `/api/scores` sync + settings persistence, try/catch everywhere).
- [x] Unit tests: rules/missions/ranks (thresholds, multipliers, ticket cycle incl. ready/early-scoop/expiry, ball save, game over) **and** leaderboard helpers (parse malformed/oversized/`-KEY-DOESNT-EXISTS-`, serialize ≤ 300 chars, validation rejects bad input, merge sorts/ties/truncates to top 5). No network in unit tests.
- **Done when:** tests green; a played game flips tickets, delivers and fails them, and ranks up with fanfare/chatter; with `npm run dev` running, `curl localhost:3000/api/scores` returns the board, a POSTed sample score persists and comes back on the next GET (reset junk to `[]` afterward), and with the route/key unavailable the client falls back to the local top 5 with no errors.

### Phase 6 — HUD & screens (polish pass)
- [x] Build all HUD components in §7.4 with the visual language of §7.1 (ticket card, rank badge + progress bar, multiplier, ball icons, deliveries, ball-save pill, chatter box with Donna avatar, optional score pops).
- [x] TouchControls (flipper zones + LAUNCH button with charge ring) shown on coarse pointers / small screens; verify multi-touch.
- [x] Title, Pause (Resume/Restart/Quit, Music, Voice, Effects, Sound), Game Over (count-up score, **TOP SLICES** leaderboard with new-entry highlight, loading/offline states, new-high callout) fully styled; keyboard focus + Enter/Space shortcuts.
- [x] Responsive layout tuning at all §7.2 viewports; safe-area insets.
- **Done when:** HUD never covers flippers/plunger, overlays are keyboard-navigable, mobile portrait is genuinely playable, and the game looks like a finished product.

### Phase 7 — Audio (synth SFX + ElevenLabs voice & music)
- [x] `audio/audioEngine.ts`: `AudioContext` + buses (`sfxBus`, `voiceBus`, `musicBus`) → master gain → compressor limiter; unlock-on-gesture; charge loop; all §8.2 synth SFX; radio blip; pause fade; settings persistence (`muted`, `musicOn`, `voiceOn`); clean `dispose()`. No-ops before unlock / when muted / when files are absent.
- [x] `src/game/systems/voiceLines.json` + `scripts/generate-audio.mjs` per §8.3: ElevenLabs TTS for every line (incl. 7 `rankUp.N` + 7 `gameOver.N` variants) → `public/assets/audio/voice/*.mp3` + `manifest.json`; ElevenLabs Music prompt → `public/assets/audio/music/pizzeria-loop.mp3`. Run with `npm run audio:generate` (script loads `ELEVENLABS_API_KEY` from the local `.env`). Default run skips existing clips; `--dry-run`, `--only`, `--force`, `--force-music`, `--list-voices` flags; never logs the key; never invoked by build/dev.
- [x] Wire `AudioEngine` into `PinballGame`: chatter → voice clip (bubble lifetime = clip duration + 0.6 s) or radio blip fallback; loop music at low gain, duck under voice/fanfares; pause fade; `M` master mute + pause-menu toggles.
- [x] Commit generated audio files; add ElevenLabs credit lines to `public/assets/CREDITS.md`; README documents regeneration.
- [x] Verify: all manifest files exist; unit test checks `voiceLines.json` ↔ manifest coverage; Playwright sees no 404s for `/assets/audio/*`; rapid-fire bumper hits don't clip; no errors when muted, before gesture, or if a clip/`manifest.json` is temporarily missing (graceful fallback).
- **Done when:** every event in §8.2 has a distinct synth sound, Donna audibly speaks her lines with synced bubble text, the pizzeria music loops cleanly under play, all three layers have working toggles, and a clean clone without the API key still builds, tests, and plays (using the committed mp3s).

### Phase 8 — Art, effects & final polish
- [x] Generate + integrate `backglass.webp`, `donna.webp` (and optional pizza-top texture) with CREDITS.md; build `icon.svg` + OG image; verify image optimization/loading (`next/image` for overlays or plain `<img>` with width/height for textures). Backglass texture loads via `TextureLoader` with proper `colorSpace = SRGBColorSpace`.
- [x] Bloom post-processing (high quality) with quality auto-detect + pause-menu toggle; reduced-motion handling; pixel-ratio cap; shadow tuning.
- [x] Attract-mode idle animation on title; mission stamp animations; rank-up toast; new-high-score callout; game-over "drain beat".
- [ ] Optional **[stretch]** Hot Bag Multiball; **[stretch]** nudge/tilt; **[stretch]** ElevenLabs SFX replacements. Only if everything above is done and tested.

### Phase 9 — QA, performance, docs, deploy
- [x] Playwright smoke test (`e2e/smoke.spec.ts`): load page → Start → hold/release Space → ball leaves chute (via debug hook) → force drain ×3 via debug or `stepFor` → Game Over overlay visible → Play Again resets score. Stub `/api/scores` with `page.route` (GET returns a fixture board, POST echoes a merged board) so tests never touch the real KeyVal; add one degraded case where the route aborts and the "OFFLINE — LOCAL TOP 5" fallback shows. Screenshots at 1440×900 and 390×844 saved as artifacts.
- [x] Manual QA pass: 5 full games desktop, 2 on a phone-sized viewport; check stuck balls, console errors, audio 404s, memory growth, pause/blur behavior, music/voice/mute toggles and persistence, clip/bubble sync, music loop seam, reduced-motion mode.
- [x] Performance: 60 fps target on desktop (Apple Silicon), draw calls reasonable (`renderer.info`), no long tasks > 100 ms during play; record actual numbers in README.
- [x] `README.md`: what it is, screenshot, controls, scripts, architecture map, tuning notes (how to change table coordinates/scoring), audio regeneration (`npm run audio:generate`, key in gitignored `.env`, never required to build), leaderboard setup (KeyVal key in `.env`; on Vercel set `KEYVAL_KEY` in project env; how to reset the board), credits, deploy steps.
- [x] `npm run lint && npm run typecheck && npm run test && npm run build && npm run e2e` all green.
- [x] Deploy to Vercel **only if Chris asks**; otherwise document `vercel` / git-import steps and confirm `npm run build` is Vercel-clean.
- [x] Final commit + `git push origin main`; confirm `git ls-files | grep -c '^\\.env$'` is 0 and `.env` is ignored; remote shows the finished work.

---

## 12. Definition of Done (v1 sign-off)

- [x] All Phase 0–9 **must** items are checked (stretch items optional).
- [x] `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, `npm run e2e` pass from a clean install (`rm -rf node_modules .next && npm ci`).
- [x] A new player can go from landing on `/` to playing within one click, understands controls from the title screen, and finishes a 3-ball game without instructions.
- [x] Full game loop: 3 balls, ball save, ranks ×1–×7, all three tickets deliverable and failable, chatter, SFX, leaderboard persisted (global via `/api/scores`, local mirror), clean restart.
- [x] Audio: synth SFX, **voiced** Dispatch Donna clips covering every chatter line, and an original looping music bed — each with working toggles (`M` master mute, pause-menu Music/Voice). Game degrades gracefully to text + SFX if audio files are missing.
- [x] **Top Slices leaderboard:** finished games POST to `/api/scores` and land on the shared KeyVal board, which is displayed on the Title and Game Over screens; the new entry is highlighted; offline/unset-key mode falls back to local top 5 with the offline note and zero errors; no key material in the client bundle.
- [x] No console errors/warnings and no failed `/assets/audio/*` requests during a full game; no stuck balls in the soak test or manual play; ball never escapes the cabinet.
- [x] Looks intentional and themed at 1440×900, 1280×720, and 390×844 (screenshots attached to the final report).
- [x] All assets original/generated/CC0 with `public/assets/CREDITS.md` (including ElevenLabs voice + music attribution). No secrets in the repo (`ELEVENLABS_API_KEY` and `KEYVAL_KEY` stay in local `.env`; the build requires neither, and `KEYVAL_KEY` appears only in server code).
- [x] Next.js production build passes; README complete.
- [x] Work is committed and pushed to `origin main` on GitHub (`cbonoz/pizza-cadet`), with `.env` untracked.

---

## 13. Verification plan for the implementing agent

1. **After every phase:** `npm run lint && npm run typecheck && npm run test && npm run build`.
2. **Physics confidence:** keep the soak test in CI (`vitest run`), plus targeted trace tests.
3. **Automated play (headless, via debug hook in Playwright):**
   - `startGame()` → `getState().screen === 'playing'`.
   - Simulate plunger down, advance ≥ 950 ms, release, `stepFor(4000)` → `chuteExitedCount` increments (ball entered `play` mode via the top-left arc exit), and the ball is either still in play or has drained — never back at rest on the plunger.
   - Don't add award/mission shortcuts to the debug hook — rule tests exercise `Rules` directly in Vitest.
   - `debug.forceDrain()` ×3 (re-serving between balls) → Game Over overlay; Play Again resets score to 0.
4. **Screenshots:** Playwright at desktop (1440×900), laptop (1280×720), mobile (390×844) on title, mid-game, and game over; visually inspect each before declaring done.
5. **Manual feel pass:** the agent must verify (via screenshots + trace numbers where possible) that a full-charge launch exits the chute, flippers can send the ball up to the bumpers/top lanes, and a ball can be caught on a raised flipper then shot.
6. **Audio checks:** `public/assets/audio/voice/manifest.json` resolves and every `voiceLines.json` key has a clip (or is explicitly unvoiced); music file exists and loops; Playwright records zero failed requests to `/assets/audio/*`; toggling Music/Voice/Mute behaves and persists across reload; temporarily renaming `manifest.json` shows graceful text-only fallback with no console errors.
7. **Leaderboard checks:** Vitest covers the pure board helpers; with `next dev` running, `curl -s localhost:3000/api/scores` returns `{ scores: [...] }`, a POST of `{ "score": 123450, "rankIndex": 5, "deliveries": 3 }` appears in the response and in the next GET (reset to `[]` after testing), bad bodies get 400, and renaming `KEYVAL_KEY` away in a scratch run returns `degraded: true` with 200. Playwright stubs `/api/scores` and never calls the real KeyVal.
8. **Secrets check:** `git grep -n "ELEVENLABS\|xi-api-key\|KEYVAL_KEY\|pizza-cadet-lb-"` shows no values (only variable names/docs/placeholder); `grep -r "pizza-cadet-lb-\|FGY2WhTYpPnrIDTdsKH5" .next/static` finds nothing sensitive (the voice ID is fine to expose, the KeyVal key is not); `npm run build` succeeds with no env vars set at all.
9. **Final report:** list completed phases, screenshots, test/build output summary, audio manifest summary (clip count, total size), leaderboard status (board contents or `[]`, degraded-path verified), known limitations, and any stretch items skipped.

---

## 14. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Flipper tuning feels floaty or launches balls through walls | Use surface-velocity method (§5.4), 240 Hz stepping, clamp speed, add the "launch a resting ball" and "resting flipper deflects" tests; expose constants at top of `layout.ts` for quick tuning |
| Ball tunnels through walls at 1800 u/s | 240 Hz step + max speed 2000 → ≤ 8.3 u/step vs 14.5 ball radius; arcs are polylines with generous segments; long soak test |
| Ball gets stuck in target recess / under slingshot / on a wall seam | Recess guard before bank reset; soak test's "resting for > 5 s" assertion; manual QA; if stuck ever occurs in play, add a gentle "anti-stuck" nudge after 6 s at rest in playfield |
| Mapping is hard to judge headlessly | Include trace assertions in unit tests for device triggers and launch clearance; use debug hook + Playwright metrics |
| Camera cropping / HUD covering flippers on odd viewports | Binary-search `fitCamera` against a fit box; test 6 viewport sizes; HUD safe zones with Tailwind responsive layout |
| Bloom washes out HUD or kills mobile FPS | Bloom only affects canvas; composer at ≤1.5 DPR; auto low-quality fallback + manual toggle; HUD is DOM so always crisp |
| Next.js SSR import errors from three/window | All game code behind client components, dynamic import `ssr:false`; unit tests run in node env without DOM |
| AI-generated art looks off or has garbled text | Generate with "no text" prompts; keep text in DOM/SVG; procedural fallback for every non-hero asset; regenerate at most twice before falling back |
| Audio clipping or blocked autoplay | Unlock on first click/Start; compressor limiter; buses with headroom (music 0.22, ducked under voice); master mute/toggles persisted; lazy context creation |
| **Secrets leak into repo/bundle/logs** (`ELEVENLABS_API_KEY`, `KEYVAL_KEY`) | Both live only in the gitignored `.env`; never `NEXT_PUBLIC_`, never logged. `ELEVENLABS_API_KEY` is read only by the local audio script; `KEYVAL_KEY` is read only inside `app/api/scores/route.ts`. `.gitignore` covers `.env*` with `!.env.example`; committed mp3s mean no ElevenLabs key is needed to build, run, test, or deploy; grep checks on tracked files + `.next/static` in §13 |
| KeyVal outage, malformed board, or race dropping a score | 2.5 s timeout + try/catch → `degraded: true`; client keeps its local mirror and shows "OFFLINE — LOCAL TOP 5"; defensive parse of the ≤ 300-char doc; read-modify-write is best-effort (no CAS) and accepted; README documents how to reset the board to `[]` |
| Leaderboard abuse (spoofed scores via curl) | Accepted for a toy board: strict input validation and value caps, anonymous entries (no names), optional best-effort per-IP rate limit, nothing security-sensitive trusts the board |
| ElevenLabs call fails / quota / model drift | Script retries 429/5xx with backoff, skips existing files (idempotent, resumable), reports failures clearly; response handling accepts raw audio or JSON-with-URL; committed clips are checked in so the game never depends on the API at build/run time; fallback is text + synth SFX |
| Voice/music files bloat the bundle or loop seam clicks | ~45 short clips ≈ 1–2 MB total, one ≤ 1.8 MB music loop, optional 64 kbps re-encode; loop seam fixed with ffmpeg trim/crossfade; all lazy-loaded after unlock |
| Voice lines drift from chatter copy | `voiceLines.json` is the single source of truth for both `chatter.ts` and the generation script; unit test asserts coverage; `--force` regenerates after text edits |
| Scope creep (multiball, more tables, initials entry, ElevenLabs SFX) | Stretch items explicitly gated behind Phase 8 completion; v1 DoD is the contract |

---

## 15. Decisions (locked 2026-12-15)

| # | Question | Decision | Notes |
|---|---|---|---|
| 1 | **Hot Bag Multiball** in v1 or stretch? | **Stretch (P1)** — not in v1 | Engine already supports `balls[]`; add only after Phase 8 is done |
| 2 | **Leaderboard:** local vs global? | **Global top-5 "Top Slices" via KeyVal** (updated 2026-12-15) | Unique key `KEYVAL_KEY` in `.env` (already generated; board initialized to `[]`), read only by the server route `GET/POST /api/scores`; anonymous entries (rank + date, no initials per #9); `localStorage` mirror + offline fallback. Details in §6.5 |
| 3 | **Donna's voice** | **Yes — pre-rendered ElevenLabs TTS** using `ELEVENLABS_API_KEY` from the local, gitignored `.env` (zshrc/env overrides still work) | Generate locally, commit clips; never call the API at runtime/build. Default voice **Laura** (`FGY2WhTYpPnrIDTdsKH5`), model `eleven_multilingual_v2`; override with `ELEVENLABS_VOICE_ID` (backup: Jessica, `cgSgspJ2msm6clMCkdW9`). Text chatter always shown alongside. §8.3 |
| 4 | **Music** | **Yes — one ElevenLabs Music instrumental loop** (`music_v1`, prompt in §8.3), default on at low volume | Synth SFX stay the default for gameplay sounds; ElevenLabs SFX replacements are stretch/P1. Separate Music/Voice toggles in the pause menu |
| 5 | **Art direction** | **Neon pizzeria at night** | Warm tungsten + pink/amber neon, checkered tablecloth, oak rails |
| 6 | **Camera** | **Fixed tilted perspective** during play; subtle drift on the title screen only | No user orbit |
| 7 | **Mobile touch play** | **Required in v1** | Touch flipper zones + hold-to-charge LAUNCH button |
| 8 | **Deploy** | **Deploy-ready only** — scaffold for Vercel, document steps, do **not** deploy without Chris's go-ahead | No Vercel account actions |
| 9 | **High-score initials entry** | **No** — auto-save with rank + date | Arcade "AAA" entry is backlog |
| 10 | **Game length / difficulty** | **As specced** — 3 balls, 12 s ball save, no outlanes | Tune constants in `layout.ts` only if playtests demand |
| 11 | **Third-party audio** | **None beyond ElevenLabs-generated voice + music**; SFX synthesized in code | Any CC0 pack would be added to CREDITS with license |
| 12 | **Nudge / tilt** | **Not in v1** (stretch) | Backlog |

**Implementation calls made in §8.3** (flag if you disagree, otherwise follow them): voice = Laura; music starts on at low gain; generated mp3s are committed under `public/assets/audio/`; manifest + `voiceLines.json` drive everything; script is `scripts/generate-audio.mjs`, run via `npm run audio:generate`, loading its key from the local `.env`; no ElevenLabs SDK in app dependencies.

---

## 16. Backlog (post-v1 ideas)

- Hot Bag Multiball as a full mode with its own music sting and 3-ball juggling.
- More tickets: "Route 66" (hit the scoop twice), "Combo Special" (hit all 3 bumpers within 4 s), "Free Delivery" (skill shot: full-power launch + H-O-T + scoop).
- Leaderboard extras: initials entry, daily "Today's Top Slice" boards, moderation/reset tooling, anti-cheat.
- Second table: "Deep Sea Cadet" or "Taco Cadet" reusing the engine (layout data swapped).
- Nudge/tilt with Shift + accelerometer shake; tilt warnings and TILT.
- Daily seeded "Shift Challenge" (same ticket order + jitter seed).
- Extra Donna voice lines / alternate takes, a second music track for "Lunch Rush" intensity, and ElevenLabs-generated SFX to replace synth sounds (compare side by side).
- Achievement stickers (first delivery, first rank-up, 3 tickets in one ball).
- Unlockable table colorways / cabinet skins.
- PWA install + offline play (Next PWA), gamepad support.
