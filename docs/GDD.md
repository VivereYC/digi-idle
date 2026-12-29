# GDD — digi-idle (MVP)

## Vision
Browser-first, mobile-friendly incremental/idle RPG inspired by *Melvor Idle* and *Theory of Magic / Arcanum*.
Game #1 is a Digimon-themed vertical slice built atop a cleanly separated simulation boundary so a future theme (e.g., Xianxia) can later extract the core loop without rewriting engine primitives.

## MVP Scope
- **Training actions (2):** Two discrete, timed training actions that yield stats/resources and support active idle switching.
- **Loot & bank inventory:** Basic stackable item drops and bank storage fed by training and combat.
- **Starter Digimon & digivolution graph:** One starter Digimon with a 3–5 node evolution graph gated by explicit, inspectable stat/item predicates.
- **Combat encounter loop:** One repeatable combat encounter loop driven exclusively by deterministic seeded RNG.
- **Offline progress:** Clamped wall-clock delta-time catch-up to safely simulate away time without clock-abuse exploits.
- **Portable saves:** Versioned JSON/Base64 save export and import with schema validation and migration support.

## Non-Goals (MVP)
- Multi-theme plugin engine or runtime theme switching
- IndexedDB persistence migration
- PixiJS or custom WebGL canvas rendering
- Steam, Electron, or native mobile store wrappers
