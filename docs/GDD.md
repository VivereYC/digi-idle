# GDD — digi-idle (MVP)

## Vision
Browser-first, mobile-friendly incremental/idle RPG inspired by Melvor Idle and Theory of Magic / Arcanum.
Game #1 is a Digimon-themed vertical slice layered on a decoupled simulation boundary so a future theme (e.g., Xianxia) can later extract the core.

## MVP Scope
- **Discrete actions:** 2 training actions + basic loot/bank inventory.
- **Progression:** 1 starter Digimon with a small digivolution graph (3–5 nodes, explicit predicates).
- **Combat:** 1 encounter loop with deterministic seeded RNG.
- **Offline progress:** Clamped delta-time catch-up + versioned JSON/Base64 export/import.

## Non-Goals (MVP)
- Multi-theme plugin abstraction, IndexedDB migration, PixiJS canvas, Steam/mobile store wrappers.
