# digi-idle

A browser-first, mobile-friendly Digimon incremental/idle RPG built with Svelte 5, TypeScript, Tailwind CSS, and a deterministic pure-TypeScript simulation engine.

## v0.1 Playable Vertical Slice

- **Digivolution Graph:** Raise **Koromon** (`in-training`) → **Agumon** (`rookie`) → **Greymon** or **Tyrannomon** (`champion`) via explicit, inspectable stat and item predicates.
- **Training Drills (4):** Switch freely between `HP`, `Strength`, `Defense`, and `Speed` training (`3s` cycles, deterministic `+1` stat gains clamped to stage caps, plus a `10%` seeded drop roll for `Data Fragment`).
- **Auto-Combat & Live Log:** Repeatable hands-off encounter against **Wild Goblimon** with independent speed-scaled attack timers, deterministic seeded RNG rolls, live combat log, guaranteed `Data Fragment` drops, independent `25%` `Dragon Data` / `Beast Data` drops, and safe retreat to idle on defeat.
- **Bank Inventory:** Stackable storage for `Data Fragment`, `Dragon Data`, and `Beast Data`.
- **Offline Progress:** Wall-clock catch-up clamped to a `24h` maximum window per session to prevent system-clock abuse.
- **Portable Saves:** Versioned, Zod-validated JSON/Base64 save export and import with schema migration support.

## Quick Start

```bash
npm install
npm run dev
```

### Commands

| Command | Purpose |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Start the local Vite dev server |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run check` | Run `svelte-check` and Node `tsc` checks |
| `npm run test` | Run the Vitest unit/simulation test suite |
| `npx tsx --tsconfig tsconfig.app.json scripts/sim.ts` | Run the headless 72-hour soak simulation |

## Architecture

Dependencies flow strictly downward across three layers:

```text
@ui (src/ui)  ──▶  @game (src/game)  ──▶  @core (src/core)
```

- **`@core` (`src/core/`):** Pure TypeScript, theme-agnostic engine primitives (seeded PRNG, fixed-step/offline tick loop, versioned save serializer). No Svelte imports, browser globals, or Digimon-specific terms.
- **`@game` (`src/game/`):** Pure TypeScript + Zod game state, catalogs, training, inventory, combat formulas, and digivolution predicates. No UI imports or browser globals.
- **`@ui` (`src/ui/`):** Thin Svelte 5 (Runes) + Tailwind CSS components that dispatch actions to the game controller without embedding simulation math.

### Documentation

- [Game Design Document (`docs/GDD.md`)](./docs/GDD.md)
- [MVP Specification (`docs/MVP-SPEC.md`)](./docs/MVP-SPEC.md)
- [Architecture Contract (`docs/ARCHITECTURE.md`)](./docs/ARCHITECTURE.md)
