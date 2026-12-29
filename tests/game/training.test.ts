import { describe, expect, it } from 'vitest';
import { DEFAULT_MAX_OFFLINE_MS, DEFAULT_TICK_MS } from '@core/loop';
import {
  ITEMS_CATALOG,
  SPECIES_CATALOG,
  STAGE_STAT_CAPS,
  TRAINING_ACTIONS,
  TRAINING_CYCLE_MS,
  TRAINING_DROP_CHANCE,
  advanceGame,
  createInitialGameState,
  getStageCap,
  getTotalStats,
  setActiveTask,
  stepGameTick,
  type GameState,
  type TrainingActionId,
} from '@game/index';

describe('data catalogs', () => {
  it('defines MVP species base stats and stage caps', () => {
    expect(STAGE_STAT_CAPS).toEqual({
      'in-training': 15,
      rookie: 60,
      champion: 150,
    });

    expect(SPECIES_CATALOG.koromon.baseStats).toEqual({ hp: 20, atk: 5, def: 4, spd: 5 });
    expect(SPECIES_CATALOG.agumon.baseStats).toEqual({ hp: 50, atk: 16, def: 12, spd: 14 });
    expect(SPECIES_CATALOG.greymon.baseStats).toEqual({ hp: 110, atk: 42, def: 28, spd: 36 });
    expect(SPECIES_CATALOG.tyrannomon.baseStats).toEqual({ hp: 140, atk: 32, def: 42, spd: 24 });
  });

  it('defines 4 single-stat training actions with 3000ms cycles and 10% data_fragment drop', () => {
    expect(TRAINING_CYCLE_MS).toBe(3_000);
    expect(TRAINING_DROP_CHANCE).toBe(0.1);

    const expectedMapping: Record<TrainingActionId, 'hp' | 'atk' | 'def' | 'spd'> = {
      strength_training: 'atk',
      defense_training: 'def',
      speed_training: 'spd',
      hp_training: 'hp',
    };

    for (const [actionId, stat] of Object.entries(expectedMapping) as Array<
      [TrainingActionId, 'hp' | 'atk' | 'def' | 'spd']
    >) {
      const action = TRAINING_ACTIONS[actionId];
      expect(action.cycleMs).toBe(3_000);
      expect(action.stat).toBe(stat);
      expect(action.statGain).toBe(1);
      expect(action.bonusDrop).toEqual({
        itemId: 'data_fragment',
        quantity: 1,
        chance: 0.1,
      });
    }

    expect(Object.keys(ITEMS_CATALOG).sort()).toEqual([
      'beast_data',
      'data_fragment',
      'dragon_data',
    ]);
  });
});

describe('initial state and stat math', () => {
  it('starts with koromon, zero trained stats, full currentHp, idle task, and zeroed inventory', () => {
    const state = createInitialGameState(1337);

    expect(state.speciesId).toBe('koromon');
    expect(state.trainedStats).toEqual({ hp: 0, atk: 0, def: 0, spd: 0 });
    expect(state.currentHp).toBe(20);
    expect(state.activeTask).toEqual({ kind: 'idle' });
    expect(state.inventory).toEqual({
      data_fragment: 0,
      dragon_data: 0,
      beast_data: 0,
    });
    expect(state.accumulatorMs).toBe(0);
    expect(getStageCap(state)).toBe(15);
    expect(getTotalStats(state)).toEqual({ hp: 20, atk: 5, def: 4, spd: 5 });
  });

  it('computes total stats as base + trained across species stages', () => {
    const agumonState: GameState = {
      ...createInitialGameState(1),
      speciesId: 'agumon',
      trainedStats: { hp: 25, atk: 10, def: 8, spd: 6 },
      currentHp: 75,
    };

    expect(getStageCap(agumonState)).toBe(60);
    expect(getTotalStats(agumonState)).toEqual({ hp: 75, atk: 26, def: 20, spd: 20 });
  });
});

describe('training progression and task switching', () => {
  it('advances training cycles every 3000ms (30 ticks at 100ms) for all 4 drills', () => {
    const cases: Array<{ action: TrainingActionId; stat: 'hp' | 'atk' | 'def' | 'spd' }> = [
      { action: 'strength_training', stat: 'atk' },
      { action: 'defense_training', stat: 'def' },
      { action: 'speed_training', stat: 'spd' },
      { action: 'hp_training', stat: 'hp' },
    ];

    for (const { action, stat } of cases) {
      let state = setActiveTask(createInitialGameState(42), action);

      // 29 ticks (2900ms): no completion yet
      const before = advanceGame(state, 2_900);
      expect(before.ticksExecuted).toBe(29);
      expect(before.state.trainedStats[stat]).toBe(0);
      expect(before.state.activeTask).toEqual({
        kind: 'training',
        actionId: action,
        progressMs: 2_900,
      });

      // 30th tick (100ms): completes first cycle
      const after = advanceGame(before.state, 100);
      expect(after.ticksExecuted).toBe(1);
      expect(after.state.trainedStats[stat]).toBe(1);
      expect(after.state.activeTask).toEqual({
        kind: 'training',
        actionId: action,
        progressMs: 0,
      });

      if (stat === 'hp') {
        expect(after.state.currentHp).toBe(21);
      } else {
        expect(after.state.currentHp).toBe(20);
      }
    }
  });

  it('clamps trained stats at the stage cap while continuing to roll data_fragment drops', () => {
    const initial = setActiveTask(createInitialGameState(999), 'strength_training');

    // Run 15 cycles to reach koromon's stage cap (15)
    const atCap = advanceGame(initial, 15 * TRAINING_CYCLE_MS);
    expect(atCap.state.trainedStats.atk).toBe(15);
    expect(getTotalStats(atCap.state).atk).toBe(20);

    const fragmentsAtCap = atCap.state.inventory.data_fragment;
    const rngAtCap = atCap.state.rng.state;

    // Run 200 more cycles after hitting the cap
    const postCap = advanceGame(atCap.state, 200 * TRAINING_CYCLE_MS);
    expect(postCap.state.trainedStats.atk).toBe(15);
    expect(postCap.state.rng.state).not.toBe(rngAtCap);
    expect(postCap.state.inventory.data_fragment).toBeGreaterThan(fragmentsAtCap);
  });

  it('resets cycle progressMs when switching tasks and preserves progress when re-selecting the same task', () => {
    let state = setActiveTask(createInitialGameState(7), 'strength_training');
    state = advanceGame(state, 1_700).state;
    expect(state.activeTask).toEqual({
      kind: 'training',
      actionId: 'strength_training',
      progressMs: 1_700,
    });

    // Re-selecting same training task is a no-op
    const sameTask = setActiveTask(state, { kind: 'training', actionId: 'strength_training' });
    expect(sameTask).toBe(state);

    // Switching to another training action resets progressMs to 0
    const switched = setActiveTask(state, 'defense_training');
    expect(switched.activeTask).toEqual({
      kind: 'training',
      actionId: 'defense_training',
      progressMs: 0,
    });

    // Switching to idle stops training and does not advance stats
    const idled = setActiveTask(switched, 'idle');
    expect(idled.activeTask).toEqual({ kind: 'idle' });
    const afterIdle = advanceGame(idled, 10_000);
    expect(afterIdle.state.trainedStats).toEqual(idled.trainedStats);
    expect(afterIdle.state.inventory).toEqual(idled.inventory);
  });

  it('rejects invalid tickMs in stepGameTick', () => {
    const state = setActiveTask(createInitialGameState(1), 'strength_training');
    expect(() => stepGameTick(state, 0)).toThrow(RangeError);
    expect(() => stepGameTick(state, -100)).toThrow(RangeError);
    expect(() => stepGameTick(state, Number.NaN)).toThrow(RangeError);
  });
});

describe('determinism, chunked equivalence, and offline clamping', () => {
  it('produces identical results for identical seeds and diverges for different seeds', () => {
    const run = (seed: number) =>
      advanceGame(setActiveTask(createInitialGameState(seed), 'speed_training'), 300_000).state;

    const first = run(2026);
    const second = run(2026);
    const other = run(2027);

    expect(first).toEqual(second);
    expect(first.rng).not.toEqual(other.rng);
  });

  it('matches across irregular chunked deltas and a single batched advanceGame call', () => {
    const seed = 77777;
    const framePattern = [16, 17, 33, 25, 49, 11, 83, 66];
    const deltas: number[] = [];
    for (let i = 0; i < 60; i += 1) {
      deltas.push(...framePattern);
    }
    const totalMs = deltas.reduce((sum, d) => sum + d, 0);

    let chunked = setActiveTask(createInitialGameState(seed), 'hp_training');
    let chunkedTicks = 0;
    for (const deltaMs of deltas) {
      const res = advanceGame(chunked, deltaMs);
      chunked = res.state;
      chunkedTicks += res.ticksExecuted;
    }

    const batched = advanceGame(setActiveTask(createInitialGameState(seed), 'hp_training'), totalMs);

    expect(batched.wasClamped).toBe(false);
    expect(batched.ticksExecuted).toBe(chunkedTicks);
    expect(batched.state).toEqual(chunked);
  });

  it('clamps offline delta to 24h by default unless maxOfflineMs is overridden', () => {
    const initial = setActiveTask(createInitialGameState(55), 'strength_training');
    const seventyTwoHoursMs = 72 * 60 * 60 * 1000;

    const clamped = advanceGame(initial, seventyTwoHoursMs);
    expect(clamped.wasClamped).toBe(true);
    expect(clamped.clampedMs).toBe(DEFAULT_MAX_OFFLINE_MS);
    expect(clamped.ticksExecuted).toBe(DEFAULT_MAX_OFFLINE_MS / DEFAULT_TICK_MS);
  });
});

describe('72h soak invariants', () => {
  it('completes 72h continuous training deterministically with bounded stats and expected drops', () => {
    const seventyTwoHoursMs = 72 * 60 * 60 * 1000;
    const seed = 20260072;

    const runA = advanceGame(
      setActiveTask(createInitialGameState(seed), 'strength_training'),
      seventyTwoHoursMs,
      { maxOfflineMs: seventyTwoHoursMs },
    );
    const runB = advanceGame(
      setActiveTask(createInitialGameState(seed), 'strength_training'),
      seventyTwoHoursMs,
      { maxOfflineMs: seventyTwoHoursMs },
    );

    expect(runA.wasClamped).toBe(false);
    expect(runA.ticksExecuted).toBe(2_592_000);
    expect(runA.state).toEqual(runB.state);

    const stageCap = getStageCap(runA.state);
    expect(runA.state.trainedStats.atk).toBe(stageCap);
    expect(runA.state.trainedStats.hp).toBe(0);
    expect(runA.state.trainedStats.def).toBe(0);
    expect(runA.state.trainedStats.spd).toBe(0);
    expect(getTotalStats(runA.state)).toEqual({ hp: 20, atk: 20, def: 4, spd: 5 });

    // 86,400 cycles * 10% drop rate => expected ~8,640 data_fragment
    expect(runA.state.inventory.data_fragment).toBeGreaterThan(8_000);
    expect(runA.state.inventory.data_fragment).toBeLessThan(9_300);
    expect(runA.state.inventory.dragon_data).toBe(0);
    expect(runA.state.inventory.beast_data).toBe(0);
  });
});
