import { describe, expect, it } from 'vitest';
import { createRng } from '@core/rng';
import {
  COMBAT_CRIT_CHANCE,
  COMBAT_CRIT_MULTIPLIER,
  COMBAT_RESPAWN_MS,
  ENEMIES_CATALOG,
  MIN_ATTACK_INTERVAL_MS,
  advanceGame,
  createCombatTask,
  createInitialGameState,
  digivolve,
  gameStateSchema,
  getAttackIntervalMs,
  getEnemyDefinition,
  getTotalStats,
  rollCombatDamage,
  rollCombatLoot,
  setActiveTask,
  stepGameTick,
  type CombatEvent,
  type GameState,
} from '@game/index';

describe('combat catalog & formulas', () => {
  it('defines Wild Goblimon and combat constants per MVP-SPEC', () => {
    const goblimon = getEnemyDefinition('goblimon');
    expect(goblimon).toBe(ENEMIES_CATALOG.goblimon);
    expect(goblimon.name).toBe('Wild Goblimon');
    expect(goblimon.stats).toEqual({ hp: 105, atk: 26, def: 14, spd: 18 });
    expect(COMBAT_RESPAWN_MS).toBe(1_500);
    expect(MIN_ATTACK_INTERVAL_MS).toBe(500);
    expect(COMBAT_CRIT_CHANCE).toBe(0.1);
    expect(COMBAT_CRIT_MULTIPLIER).toBe(1.5);
  });

  it('computes attack intervals with a strict 500ms floor', () => {
    expect(getAttackIntervalMs(0)).toBe(2_500);
    expect(getAttackIntervalMs(18)).toBe(2_140);
    expect(getAttackIntervalMs(50)).toBe(1_500);
    expect(getAttackIntervalMs(99)).toBe(520);
    expect(getAttackIntervalMs(100)).toBe(500);
    expect(getAttackIntervalMs(186)).toBe(500);
    expect(getAttackIntervalMs(999)).toBe(500);
  });

  it('rolls damage deterministically using the exact variance and crit formula', () => {
    const rngA = createRng(4242);
    const rngB = createRng(4242);

    let sawCrit = false;
    let sawNonCrit = false;

    for (let i = 0; i < 200; i += 1) {
      const roll = rollCombatDamage({ atk: 40 }, { def: 15 }, rngA);
      // baseDmg = max(1, 40 - floor(15 * 0.5)) = 40 - 7 = 33
      expect(roll.baseDamage).toBe(33);

      const expectedVariance = 0.9 + rngB.next() * 0.2;
      const expectedCrit = rngB.chance(COMBAT_CRIT_CHANCE);
      const expectedMult = expectedCrit ? COMBAT_CRIT_MULTIPLIER : 1.0;
      const expectedFinal = Math.max(1, Math.round(33 * expectedVariance * expectedMult));

      expect(roll.variance).toBe(expectedVariance);
      expect(roll.isCrit).toBe(expectedCrit);
      expect(roll.critMultiplier).toBe(expectedMult);
      expect(roll.finalDamage).toBe(expectedFinal);

      if (roll.isCrit) sawCrit = true;
      else sawNonCrit = true;
    }

    expect(sawCrit).toBe(true);
    expect(sawNonCrit).toBe(true);

    // Clamps base and final damage to >= 1 when defense exceeds attack
    const tiny = rollCombatDamage({ atk: 1 }, { def: 500 }, createRng(7));
    expect(tiny.baseDamage).toBe(1);
    expect(tiny.finalDamage).toBeGreaterThanOrEqual(1);
  });

  it('rolls guaranteed data_fragment and independent 25% dragon/beast drops', () => {
    const goblimon = getEnemyDefinition('goblimon');
    const rng = createRng(1337);

    let fragments = 0;
    let dragon = 0;
    let beast = 0;
    let bothTyped = 0;
    const trials = 400;

    for (let i = 0; i < trials; i += 1) {
      const drops = rollCombatLoot(goblimon, rng);
      expect(drops.data_fragment).toBe(1);
      fragments += drops.data_fragment ?? 0;
      dragon += drops.dragon_data ?? 0;
      beast += drops.beast_data ?? 0;
      if ((drops.dragon_data ?? 0) > 0 && (drops.beast_data ?? 0) > 0) {
        bothTyped += 1;
      }
    }

    expect(fragments).toBe(trials);
    expect(dragon).toBeGreaterThan(50);
    expect(dragon).toBeLessThan(150);
    expect(beast).toBeGreaterThan(50);
    expect(beast).toBeLessThan(150);
    expect(bothTyped).toBeGreaterThan(0);
  });
});

describe('combat simulation loop', () => {
  it('replays combat deterministically with identical seeds', () => {
    const makeTrainedAgumon = (seed: number): GameState => {
      const base = createInitialGameState(seed);
      return setActiveTask(
        {
          ...base,
          speciesId: 'agumon',
          trainedStats: { hp: 35, atk: 40, def: 30, spd: 30 },
          currentHp: 85,
        },
        { kind: 'combat', enemyId: 'goblimon' },
      );
    };

    const runA = advanceGame(makeTrainedAgumon(7777), 120_000);
    const runB = advanceGame(makeTrainedAgumon(7777), 120_000);

    expect(runA.state).toEqual(runB.state);
    expect(runA.state.activeTask.kind).toBe('combat');
    if (runA.state.activeTask.kind === 'combat') {
      expect(runA.state.activeTask.wins).toBeGreaterThan(10);
    }
    expect(gameStateSchema.safeParse(runA.state).success).toBe(true);
  });

  it('resolves same-tick tie-break in favor of the player so a slain enemy cannot counter-attack', () => {
    const base = createInitialGameState(55);
    // Trained Greymon with high atk (will easily deal > 1 damage) and 1 HP left
    const playerInterval = getAttackIntervalMs(36 + 50); // spd = 86 -> 780ms
    const enemyInterval = getAttackIntervalMs(18); // goblimon spd = 18 -> 2140ms

    const state: GameState = {
      ...base,
      speciesId: 'greymon',
      trainedStats: { hp: 20, atk: 50, def: 20, spd: 50 },
      currentHp: 1, // Would die if Goblimon counter-attacked
      activeTask: {
        kind: 'combat',
        enemyId: 'goblimon',
        phase: 'fighting',
        enemyCurrentHp: 1,
        playerAttackTimerMs: playerInterval - 100,
        enemyAttackTimerMs: enemyInterval - 100,
        respawnRemainingMs: 0,
        wins: 0,
      },
    };

    const next = stepGameTick(state, 100);

    // Player struck first, killed Goblimon, healed to full, entered respawn delay
    expect(next.currentHp).toBe(getTotalStats(state).hp);
    expect(next.inventory.data_fragment).toBe(1);
    expect(next.activeTask).toEqual({
      kind: 'combat',
      enemyId: 'goblimon',
      phase: 'respawning',
      enemyCurrentHp: 0,
      playerAttackTimerMs: 0,
      enemyAttackTimerMs: 0,
      respawnRemainingMs: COMBAT_RESPAWN_MS,
      wins: 1,
    });
  });

  it('heals on victory, waits 1500ms respawn delay, spawns a fresh Goblimon, and auto-repeats', () => {
    const base = createInitialGameState(99);
    const maxGreymon: GameState = setActiveTask(
      {
        ...base,
        speciesId: 'greymon',
        trainedStats: { hp: 150, atk: 150, def: 150, spd: 150 },
        currentHp: 200, // Start slightly damaged to verify full heal on victory
      },
      'goblimon',
    );

    // Greymon spd = 186 -> 500ms interval; atk = 192 vs def = 14 -> baseDmg = 185 (1-shot)
    // At 400ms, no attack yet
    const beforeHit = advanceGame(maxGreymon, 400).state;
    expect(beforeHit.activeTask.kind).toBe('combat');
    if (beforeHit.activeTask.kind === 'combat') {
      expect(beforeHit.activeTask.phase).toBe('fighting');
      expect(beforeHit.activeTask.enemyCurrentHp).toBe(105);
      expect(beforeHit.activeTask.wins).toBe(0);
    }

    // At 500ms, player 1-shots Goblimon -> victory + full heal + 1500ms respawn
    const onVictory = stepGameTick(beforeHit, 100);
    expect(onVictory.currentHp).toBe(260);
    expect(onVictory.inventory.data_fragment).toBe(1);
    expect(onVictory.activeTask).toEqual({
      kind: 'combat',
      enemyId: 'goblimon',
      phase: 'respawning',
      enemyCurrentHp: 0,
      playerAttackTimerMs: 0,
      enemyAttackTimerMs: 0,
      respawnRemainingMs: 1_500,
      wins: 1,
    });

    // At 1400ms of respawn, still respawning with 100ms remaining
    const midRespawn = advanceGame(onVictory, 1_400).state;
    expect(midRespawn.activeTask.kind).toBe('combat');
    if (midRespawn.activeTask.kind === 'combat') {
      expect(midRespawn.activeTask.phase).toBe('respawning');
      expect(midRespawn.activeTask.respawnRemainingMs).toBe(100);
    }

    // Next 100ms finishes respawn -> fresh Goblimon with 105 HP and reset timers
    const respawned = stepGameTick(midRespawn, 100);
    expect(respawned.activeTask).toEqual(createCombatTask('goblimon', 1));

    // Another 500ms -> 2nd victory auto-repeat
    const secondVictory = advanceGame(respawned, 500).state;
    expect(secondVictory.inventory.data_fragment).toBe(2);
    expect(secondVictory.activeTask.kind).toBe('combat');
    if (secondVictory.activeTask.kind === 'combat') {
      expect(secondVictory.activeTask.phase).toBe('respawning');
      expect(secondVictory.activeTask.wins).toBe(2);
    }
  });

  it('heals to full and safely retreats to idle on defeat (fresh Agumon vs Goblimon)', () => {
    // Fresh Agumon just evolved from Koromon with minimum predicates: hp+10, atk+10, def+6, spd+5
    // Total stats: 60 HP, 26 ATK, 18 DEF, 19 SPD -> loses cleanly to Wild Goblimon
    const base = createInitialGameState(101);
    const freshAgumon: GameState = setActiveTask(
      {
        ...base,
        speciesId: 'agumon',
        trainedStats: { hp: 10, atk: 10, def: 6, spd: 5 },
        currentHp: 60,
      },
      { kind: 'combat', enemyId: 'goblimon' },
    );

    const afterFight = advanceGame(freshAgumon, 30_000).state;

    expect(afterFight.activeTask).toEqual({ kind: 'idle' });
    expect(afterFight.currentHp).toBe(60);
    expect(afterFight.inventory.data_fragment).toBe(0);

    // Staying idle afterwards does not re-enter combat or lose HP
    const later = advanceGame(afterFight, 60_000).state;
    expect(later.activeTask).toEqual({ kind: 'idle' });
    expect(later.currentHp).toBe(60);
  });

  it('restores full HP when switching away from combat via setActiveTask', () => {
    const base = createInitialGameState(202);
    const fighting: GameState = {
      ...setActiveTask(
        {
          ...base,
          speciesId: 'agumon',
          trainedStats: { hp: 20, atk: 20, def: 20, spd: 20 },
          currentHp: 70,
        },
        'goblimon',
      ),
      currentHp: 25,
    };

    // Re-selecting the same enemy is a no-op
    expect(setActiveTask(fighting, { kind: 'combat', enemyId: 'goblimon' })).toBe(fighting);

    // Switching to idle heals to full total HP (50 + 20 = 70)
    const retreated = setActiveTask(fighting, 'idle');
    expect(retreated.activeTask).toEqual({ kind: 'idle' });
    expect(retreated.currentHp).toBe(70);

    // Switching to training also heals to full total HP
    const training = setActiveTask(fighting, 'strength_training');
    expect(training.activeTask).toEqual({
      kind: 'training',
      actionId: 'strength_training',
      progressMs: 0,
    });
    expect(training.currentHp).toBe(70);
  });

  it('completes the full headless vertical slice: koromon -> agumon -> goblimon -> greymon & tyrannomon', () => {
    let state = createInitialGameState(2026);

    // 1. Train Koromon to meet Agumon predicates (hp>=30, atk>=15, def>=10, spd>=10)
    state = setActiveTask(state, 'hp_training');
    state = advanceGame(state, 10 * 3_000).state;
    state = setActiveTask(state, 'strength_training');
    state = advanceGame(state, 10 * 3_000).state;
    state = setActiveTask(state, 'defense_training');
    state = advanceGame(state, 6 * 3_000).state;
    state = setActiveTask(state, 'speed_training');
    state = advanceGame(state, 5 * 3_000).state;

    const toAgumon = digivolve(state, 'agumon');
    expect(toAgumon.ok).toBe(true);
    if (!toAgumon.ok) return;
    state = toAgumon.state;
    expect(state.speciesId).toBe('agumon');

    // 2. Train Agumon to satisfy both Champion stat predicates and reliably clear Goblimon
    // Greymon needs atk>=56 (trained>=40), spd>=44 (trained>=30)
    // Tyrannomon needs hp>=95 (trained>=45), def>=48 (trained>=36)
    state = setActiveTask(state, 'hp_training');
    state = advanceGame(state, 35 * 3_000).state;
    state = setActiveTask(state, 'strength_training');
    state = advanceGame(state, 30 * 3_000).state;
    state = setActiveTask(state, 'defense_training');
    state = advanceGame(state, 30 * 3_000).state;
    state = setActiveTask(state, 'speed_training');
    state = advanceGame(state, 25 * 3_000).state;

    // 3. Farm Wild Goblimon until we have >= 5 dragon_data and >= 5 beast_data
    state = setActiveTask(state, { kind: 'combat', enemyId: 'goblimon' });
    state = advanceGame(state, 10 * 60 * 1_000).state;

    expect(state.activeTask.kind).toBe('combat');
    expect(state.inventory.data_fragment).toBeGreaterThan(20);
    expect(state.inventory.dragon_data).toBeGreaterThanOrEqual(5);
    expect(state.inventory.beast_data).toBeGreaterThanOrEqual(5);

    // 4. Branch into Greymon and Tyrannomon from the farmed Agumon state
    const toGreymon = digivolve(state, 'greymon');
    expect(toGreymon.ok).toBe(true);
    if (toGreymon.ok) {
      expect(toGreymon.state.speciesId).toBe('greymon');
      expect(toGreymon.state.inventory.dragon_data).toBe(state.inventory.dragon_data - 5);
      expect(gameStateSchema.safeParse(toGreymon.state).success).toBe(true);
    }

    const toTyrannomon = digivolve(state, 'tyrannomon');
    expect(toTyrannomon.ok).toBe(true);
    if (toTyrannomon.ok) {
      expect(toTyrannomon.state.speciesId).toBe('tyrannomon');
      expect(toTyrannomon.state.inventory.beast_data).toBe(state.inventory.beast_data - 5);
      expect(gameStateSchema.safeParse(toTyrannomon.state).success).toBe(true);
    }
  });
});

describe('combat event hook', () => {
  it('produces identical final GameState with vs. without onCombatEvent', () => {
    const makeFighter = (seed: number): GameState => {
      const base = createInitialGameState(seed);
      return setActiveTask(
        {
          ...base,
          speciesId: 'agumon',
          trainedStats: { hp: 35, atk: 40, def: 30, spd: 30 },
          currentHp: 85,
        },
        { kind: 'combat', enemyId: 'goblimon' },
      );
    };

    const events: CombatEvent[] = [];
    const withoutHook = advanceGame(makeFighter(9001), 180_000);
    const withHook = advanceGame(makeFighter(9001), 180_000, {
      onCombatEvent: (event) => events.push(event),
    });

    expect(withHook).toEqual(withoutHook);
    expect(events.length).toBeGreaterThan(20);
  });

  it('emits hits, crits, and victory loot matching inventory delta', () => {
    const base = createInitialGameState(4242);
    const fighter: GameState = setActiveTask(
      {
        ...base,
        speciesId: 'agumon',
        trainedStats: { hp: 40, atk: 35, def: 30, spd: 30 },
        currentHp: 90,
      },
      { kind: 'combat', enemyId: 'goblimon' },
    );

    const events: CombatEvent[] = [];
    const result = advanceGame(fighter, 120_000, {
      onCombatEvent: (event) => events.push(event),
    });

    const playerAttacks = events.filter((e) => e.kind === 'player_attack');
    const enemyAttacks = events.filter((e) => e.kind === 'enemy_attack');
    const victories = events.filter((e) => e.kind === 'victory');

    expect(playerAttacks.length).toBeGreaterThan(0);
    expect(enemyAttacks.length).toBeGreaterThan(0);
    expect(victories.length).toBeGreaterThan(5);
    expect(
      playerAttacks.some((e) => e.isCrit) || enemyAttacks.some((e) => e.isCrit),
    ).toBe(true);
    expect(playerAttacks.some((e) => !e.isCrit)).toBe(true);

    // Every victory event must be immediately preceded by a lethal player_attack
    for (let i = 0; i < events.length; i += 1) {
      const event = events[i];
      if (event.kind === 'victory') {
        const prev = events[i - 1];
        expect(prev?.kind).toBe('player_attack');
        if (prev?.kind === 'player_attack') {
          expect(prev.enemyRemainingHp).toBe(0);
        }
      }
    }

    // Sum of victory lootDrops must equal the exact inventory delta
    const lootTotals = { data_fragment: 0, dragon_data: 0, beast_data: 0 };
    for (const victory of victories) {
      for (const drop of victory.lootDrops) {
        lootTotals[drop.itemId] += drop.quantity;
      }
    }

    expect(result.state.inventory.data_fragment - fighter.inventory.data_fragment).toBe(
      lootTotals.data_fragment,
    );
    expect(result.state.inventory.dragon_data - fighter.inventory.dragon_data).toBe(
      lootTotals.dragon_data,
    );
    expect(result.state.inventory.beast_data - fighter.inventory.beast_data).toBe(
      lootTotals.beast_data,
    );
  });

  it('emits only player_attack then victory on same-tick tie-break without dead-enemy attack', () => {
    const base = createInitialGameState(55);
    const playerInterval = getAttackIntervalMs(36 + 50);
    const enemyInterval = getAttackIntervalMs(18);

    const state: GameState = {
      ...base,
      speciesId: 'greymon',
      trainedStats: { hp: 20, atk: 50, def: 20, spd: 50 },
      currentHp: 1,
      activeTask: {
        kind: 'combat',
        enemyId: 'goblimon',
        phase: 'fighting',
        enemyCurrentHp: 1,
        playerAttackTimerMs: playerInterval - 100,
        enemyAttackTimerMs: enemyInterval - 100,
        respawnRemainingMs: 0,
        wins: 0,
      },
    };

    const events: CombatEvent[] = [];
    stepGameTick(state, 100, (event) => events.push(event));

    expect(events.map((e) => e.kind)).toEqual(['player_attack', 'victory']);
    expect(events.some((e) => e.kind === 'enemy_attack')).toBe(false);
    expect(events.some((e) => e.kind === 'defeat')).toBe(false);

    if (events[0]?.kind === 'player_attack') {
      expect(events[0].enemyId).toBe('goblimon');
      expect(events[0].damage).toBeGreaterThanOrEqual(1);
      expect(events[0].enemyRemainingHp).toBe(0);
    }
    if (events[1]?.kind === 'victory') {
      expect(events[1].enemyId).toBe('goblimon');
      expect(events[1].wins).toBe(1);
      expect(events[1].lootDrops.some((d) => d.itemId === 'data_fragment' && d.quantity === 1)).toBe(
        true,
      );
    }
  });

  it('emits enemy_attack followed by defeat on safe retreat and stops emitting afterwards', () => {
    const base = createInitialGameState(101);
    const freshAgumon: GameState = setActiveTask(
      {
        ...base,
        speciesId: 'agumon',
        trainedStats: { hp: 10, atk: 10, def: 6, spd: 5 },
        currentHp: 60,
      },
      { kind: 'combat', enemyId: 'goblimon' },
    );

    const events: CombatEvent[] = [];
    const result = advanceGame(freshAgumon, 30_000, {
      onCombatEvent: (event) => events.push(event),
    });

    expect(result.state.activeTask).toEqual({ kind: 'idle' });
    expect(events.length).toBeGreaterThanOrEqual(2);

    const lastEvent = events[events.length - 1];
    const secondToLast = events[events.length - 2];

    expect(lastEvent).toEqual({ kind: 'defeat', enemyId: 'goblimon' });
    expect(secondToLast?.kind).toBe('enemy_attack');
    if (secondToLast?.kind === 'enemy_attack') {
      expect(secondToLast.playerRemainingHp).toBe(0);
    }
    expect(events.filter((e) => e.kind === 'defeat')).toHaveLength(1);
  });
});
