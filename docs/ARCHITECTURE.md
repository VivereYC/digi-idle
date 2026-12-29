# Architecture Contract

## Module Layers & Dependency Direction

```text
@ui (src/ui)  ──▶  @game (src/game)  ──▶  @core (src/core)
scripts/      ──▶  @game (src/game)  ──▶  @core (src/core)
```

Dependencies flow strictly downward. Cycles and upward/sideways boundary violations are forbidden.

| Alias | Directory | Allowed Dependencies | Responsibility |
| --- | --- | --- | --- |
| `@core/*` | `src/core/` | Standard TypeScript only (plus Zod if needed for generic schema utilities) | Theme-agnostic engine primitives: seeded PRNG (`rng.ts`), tick/offline loop (`loop.ts`), versioned save serializer & migration runner (`save.ts`). **Zero** Digimon terms, **zero** Svelte imports, **zero** browser globals. |
| `@game/*` | `src/game/` | `@core/*`, `zod` | Game state, data catalogs, training actions, inventory, combat formulas, and digivolution predicates. Pure TypeScript; **zero** UI/Svelte imports or browser globals. |
| `@ui/*` | `src/ui/` | `@game/*`, `@core/*`, Svelte 5, Tailwind CSS | Thin Svelte 5 (Runes) components and view state. Dispatches user actions to the game controller; **never** embeds simulation math or mutation logic in `.svelte` files. |
| *(CLI)* | `scripts/` | `@game/*`, `@core/*` | Headless Node/`tsx` runners (e.g., 72h soak simulation in `scripts/sim.ts`) validating balance and determinism without a browser or UI. |

## Core Invariants

1. **Pure TypeScript Simulation (`@core` & `@game`):**
   - No Svelte imports and no browser globals (`window`, `localStorage`, `document`, `requestAnimationFrame`) anywhere inside `src/core/` or `src/game/`.
   - Simulation functions must run identically in browser, Vitest, and headless `tsx` scripts.
2. **Deterministic Seeded PRNG Only:**
   - `Math.random()` is forbidden across simulation and game logic.
   - All randomness must flow through the serializable seeded PRNG in `src/core/rng.ts` so saves, replays, and soak tests are reproducible.
3. **Clamped Offline Delta-Time:**
   - Offline catch-up must clamp elapsed time to a safe `[0, MAX_OFFLINE_MS]` window before advancing the simulation, preventing negative clock jumps, system-clock abuse, or unbounded tick loops.
4. **Versioned, Zod-Validated Saves:**
   - Every persisted or exported payload carries an explicit schema version and is parsed through Zod before entering game state.
   - `src/core/save.ts` owns versioned JSON/Base64 encoding, decoding, validation, and sequential schema migrations.
