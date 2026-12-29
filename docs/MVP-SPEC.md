# `digi-idle` — MVP Game Design Specification

> **Status:** Locked for `src/game/` implementation  
> **Architecture Contract:** See [`docs/ARCHITECTURE.md`](./ARCHITECTURE.md) and [`AGENTS.md`](../AGENTS.md)  
> **Engine Primitives:** Pure TS fixed-step tick loop (`100ms` ticks), clamped offline catch-up (`24h` single-session cap), deterministic seeded PRNG (`mulberry32` in `src/core/rng.ts`), and versioned Zod-validated JSON/Base64 saves (`src/core/save.ts`).

---

## 1. Core Loop, Stats & Progression Rules

- **Core Loop Feeling:** Milestone Unlocks + Sculpt & Evolve, with 100% hands-off auto-combat. The player switches their active task between `idle`, one of the 4 training drills, or repeatable combat.
- **Core Stats (4):** `hp`, `atk`, `def`, `spd`
  - **No Level/XP curve** in MVP.
  - **No `Bits` currency** in MVP.
- **Total Stat Formula:**
  ```text
  totalStat(stat) = species.baseStats[stat] + trainedStats[stat]
  ```
- **Hard Trained Stat Caps per Evolution Stage:**
  Each stat's `trainedStats[stat]` is independently clamped to `[0, stageCap]`:
  - `in-training`: `15`
  - `rookie`: `60`
  - `champion`: `150`
- **Digivolution Rules:**
  - Triggered **manually** by the player (never auto-evolves) when all predicates are satisfied.
  - Preserves all existing `trainedStats` (no reset).
  - Swaps active `speciesId` to the target species (updating `baseStats` and raising the `stageCap`).
  - Consumes any required items from the bank inventory.
  - Restores current combat HP to the new `totalStat('hp')`.

---

## 2. Digimon Catalog & 4-Node Digivolution Graph

```text
koromon (In-Training) ──▶ agumon (Rookie) ──┬──▶ greymon (Champion — ATK/SPD)
                                            └──▶ tyrannomon (Champion — HP/DEF)
```

### Species Table
| `id` | Name | Stage | Base `hp` | Base `atk` | Base `def` | Base `spd` | Trained Cap (each) | Max Total (`hp/atk/def/spd`) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| `koromon` *(starter)* | Koromon | `in-training` | 20 | 5 | 4 | 5 | 15 | 35 / 20 / 19 / 20 |
| `agumon` | Agumon | `rookie` | 50 | 16 | 12 | 14 | 60 | 110 / 76 / 72 / 74 |
| `greymon` | Greymon | `champion` | 110 | 42 | 28 | 36 | 150 | 260 / 192 / 178 / 186 |
| `tyrannomon` | Tyrannomon | `champion` | 140 | 32 | 42 | 24 | 150 | 290 / 182 / 192 / 174 |

### Digivolution Predicates *(100% deterministic & inspectable)*
Predicates check **Total Stats** (`base + trained`) and **Bank Inventory** counts.

| From | To | Stat Predicates (`>=`) | Item Cost *(Consumed on Evolve)* |
| --- | --- | --- | --- |
| `koromon` | `agumon` | `hp >= 30`, `atk >= 15`, `def >= 10`, `spd >= 10` | None |
| `agumon` | `greymon` | `atk >= 56`, `spd >= 44` | `5× dragon_data` |
| `agumon` | `tyrannomon` | `hp >= 95`, `def >= 48` | `5× beast_data` |

---

## 3. Training Actions

*(Note: Expanded from 2 to 4 single-stat entries in the same data-driven training catalog.)*

- **Cycle Duration:** `3000ms` (`30` ticks at `100ms`) for all 4 actions.
- **Stat Gains:** 100% deterministic (`+1` to the targeted stat's `trainedStats`, clamped to the current stage cap).
- **Seeded RNG Loot Roll:** On every completed cycle, roll `rng.next() < 0.10` → add `1× data_fragment` to bank.
  - Loot rolling **continues even when the trained stat is at its stage cap**, so overnight training still produces `Data Fragment` drops without exceeding stat caps.

| `id` | Name | Cycle (`ms`) | Stat Gain | Bonus Drop Roll |
| --- | --- | ---: | --- | --- |
| `strength_training` | Strength Training | 3000 | `+1 atk` | `10%` → `1× data_fragment` |
| `defense_training` | Defense Training | 3000 | `+1 def` | `10%` → `1× data_fragment` |
| `speed_training` | Speed Training | 3000 | `+1 spd` | `10%` → `1× data_fragment` |
| `hp_training` | HP Training | 3000 | `+1 hp` | `10%` → `1× data_fragment` |

---

## 4. Bank Items & Loot Table

All items are stackable non-negative integers stored in the player's bank (`Record<ItemId, number>`).

| `id` | Name | Drop Sources & Rates | MVP Usage |
| --- | --- | --- | --- |
| `data_fragment` | Data Fragment | Training cycle: `10%` (`1×`) · Combat victory: `100%` (`1×`) | Early bank feedback / collectible |
| `dragon_data` | Dragon Data | Combat victory: `25%` (`1×`, independent roll) | Consumed (`5×`) for `agumon -> greymon` |
| `beast_data` | Beast Data | Combat victory: `25%` (`1×`, independent roll) | Consumed (`5×`) for `agumon -> tyrannomon` |

---

## 5. Repeatable Combat Loop

### Enemy Definition
| `id` | Name | `hp` | `atk` | `def` | `spd` |
| --- | --- | ---: | ---: | ---: | ---: |
| `goblimon` | Wild Goblimon | 105 | 26 | 14 | 18 |

### Combat Tick & Formulas
All randomness MUST use the seeded PRNG from `src/core/rng.ts` (never `Math.random()`).

- **Independent Attack Timers:** Both player and enemy maintain their own elapsed attack timer (`ms`). When a combatant's timer reaches `intervalMs`, they execute an attack and subtract `intervalMs` (or reset to `0`).
  ```text
  intervalMs(totalSpd) = Math.max(500, Math.round((2.5 - totalSpd * 0.02) * 1000))
  ```
  - Hard floor of `500ms` (`5` ticks) guarantees no zero/negative intervals or multi-attack infinite loops.
- **Damage Formula:**
  ```text
  baseDmg  = Math.max(1, attacker.atk - Math.floor(defender.def * 0.5))
  variance = 0.9 + rng.next() * 0.2              // uniform in [0.9, 1.1)
  isCrit   = rng.next() < 0.10                   // 10% crit chance
  critMult = isCrit ? 1.5 : 1.0
  finalDmg = Math.max(1, Math.round(baseDmg * variance * critMult))
  ```
- **Tie-Break Order:** If both timers fire on the same tick, resolve the player's attack first; if the enemy reaches `<= 0 HP`, the fight ends in victory immediately (enemy does not counter-attack after dying).
- **On Victory:**
  1. Roll loot: guaranteed `1× data_fragment`, independent `25%` chance for `1× dragon_data`, independent `25%` chance for `1× beast_data`.
  2. Restore player HP to full (`totalStat('hp')`) and enter a `1500ms` respawn delay.
  3. After `1500ms`, spawn a fresh `goblimon` at full HP (`105`) with reset attack timers and auto-repeat combat.
- **On Defeat (`playerHp <= 0`):**
  1. Restore player HP to full (`totalStat('hp')`).
  2. **Safe retreat to `idle`** (stop active combat so overnight sessions never death-loop).

### Expected Progression Pacing
1. **In-Training (`Koromon` → `Agumon`):** Needs `+10 hp, +10 atk, +6 def, +5 spd` = `31` cycles × `3s` ≈ **1.5 min**.
2. **Fresh `Agumon` vs. `Goblimon`:** Loses cleanly (`60 HP, 26 ATK, 18 DEF, 19 SPD`), motivating Rookie training.
3. **Trained `Agumon` (~4.5 min more training, ~6 min total):** Reliably clears `Goblimon` in ~5s per fight.
4. **Champion (`Greymon` or `Tyrannomon`):** Farming `5×` typed Data (~20 fights ≈ 2.2 min) + finishing Champion stat predicates → **~10–15 min** total active/idle play.

---

## 6. 72-Hour Soak Sanity Check (`scripts/sim.ts` Reference)

Simulated over `72h` (`259,200s` = `2,592,000` ticks at `100ms`; note that single offline catch-up windows remain clamped at `24h` = `86,400,000ms`):

- **Stats:** Strictly bounded by hard stage caps (`Max HP 290, ATK 192, DEF 192, SPD 186`). Zero overflow, zero exponential growth.
- **Attack Interval:** Clamped at `>= 500ms` (`5` ticks). Zero division-by-zero or infinite-loop risk.
- **72h Continuous Training:** `86,400` cycles → stat hits cap cleanly; expected `~8,640` `data_fragment`.
- **72h Max-Capped Combat (`Greymon`, `ATK 192, SPD 186`):** 1-shots `Goblimon` in `500ms` + `1500ms` respawn = `2000ms` minimum fight cycle → max `129,600` wins → `129,600` `data_fragment`, `~32,400` `dragon_data`, `~32,400` `beast_data`.
- **Numeric Safety:** Every stat, timer, HP value, and item counter stays well within safe 32-bit integers with zero `NaN` or `Infinity`.

---

## 7. Implementation Checklist for Handoff
- Keep all game state, catalogs, training, inventory, combat, and digivolution predicates inside `src/game/` (pure TS + Zod, zero Svelte/browser imports).
- Use `src/core/rng.ts` exclusively for all random rolls.
- Validate save state with Zod and include `speciesId`, `trainedStats`, `currentHp`, `activeTask`, `combatState`, `inventory`, and serialized PRNG state.
- Verify with `npm run check && npx tsc -p tsconfig.app.json --noEmit && npm run test` and a 72h headless soak test.

---

## 8. Post-MVP Parking Lot *(Out of Scope for MVP)*
Deferred intentionally to keep the vertical slice tight:
- **Digital World Exploration:** Selectable Digital World areas, zones, and multi-stage exploration progression.
- **Active Turn-Based Combat Mode:** Optional Pokémon-style manual combat alongside idle auto-combat.
- **Expanded RPG Stat System:** `Sp. ATK` & `Sp. DEF`, IVs, EVs (building on top of `trainedStats`), Natures, and Type/Attribute effectiveness triangles.
- **Probabilistic & Bond Evolutions:** Affection meter, weighted/probabilistic evolution outcomes, and Data-type affinity beyond hard predicates.
- **Economy & Progression:** `Bits` currency, shops/crafting sinks for `Data Fragment`, and optional Level/XP curve.
- **Other Deferred Features:** Care mistakes, hunger/poop/sleep meters, equipment/gear slots, multi-Digimon parties, prestige/rebirth, gacha/eggs, PvP, and multi-theme/Xianxia switching.
