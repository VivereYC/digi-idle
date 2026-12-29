import { describe, expect, it } from 'vitest';
import {
  DIGIVOLUTION_EDGES,
  DIGIVOLUTION_GRAPH,
  TRAINING_CYCLE_MS,
  advanceGame,
  createInitialGameState,
  digivolve,
  evaluateDigivolution,
  gameSaveSerializer,
  gameStateSchema,
  getDigivolutionEdge,
  getDigivolutionEdgesFrom,
  getDigivolutionOptions,
  getStageCap,
  getTotalStats,
  setActiveTask,
  stepGameTick,
  type GameState,
} from '@game/index';

function createStateWith(overrides: Partial<GameState>, seed = 101): GameState {
  return {
    ...createInitialGameState(seed),
    ...overrides,
  };
}

describe('digivolution catalog', () => {
  it('defines the 4-node MVP digivolution graph and edges', () => {
    expect(DIGIVOLUTION_EDGES).toHaveLength(3);

    expect(getDigivolutionEdgesFrom('koromon').map((e) => e.toSpeciesId)).toEqual(['agumon']);
    expect(getDigivolutionEdgesFrom('agumon').map((e) => e.toSpeciesId)).toEqual([
      'greymon',
      'tyrannomon',
    ]);
    expect(getDigivolutionEdgesFrom('greymon')).toEqual([]);
    expect(getDigivolutionEdgesFrom('tyrannomon')).toEqual([]);

    expect(DIGIVOLUTION_GRAPH.koromon).toHaveLength(1);
    expect(DIGIVOLUTION_GRAPH.agumon).toHaveLength(2);
    expect(DIGIVOLUTION_GRAPH.greymon).toEqual([]);
    expect(DIGIVOLUTION_GRAPH.tyrannomon).toEqual([]);

    expect(getDigivolutionEdge('koromon', 'agumon')).toEqual({
      fromSpeciesId: 'koromon',
      toSpeciesId: 'agumon',
      statRequirements: [
        { stat: 'hp', minTotal: 30 },
        { stat: 'atk', minTotal: 15 },
        { stat: 'def', minTotal: 10 },
        { stat: 'spd', minTotal: 10 },
      ],
      itemCosts: [],
    });

    expect(getDigivolutionEdge('agumon', 'greymon')).toEqual({
      fromSpeciesId: 'agumon',
      toSpeciesId: 'greymon',
      statRequirements: [
        { stat: 'atk', minTotal: 56 },
        { stat: 'spd', minTotal: 44 },
      ],
      itemCosts: [{ itemId: 'dragon_data', quantity: 5 }],
    });

    expect(getDigivolutionEdge('agumon', 'tyrannomon')).toEqual({
      fromSpeciesId: 'agumon',
      toSpeciesId: 'tyrannomon',
      statRequirements: [
        { stat: 'hp', minTotal: 95 },
        { stat: 'def', minTotal: 48 },
      ],
      itemCosts: [{ itemId: 'beast_data', quantity: 5 }],
    });

    expect(getDigivolutionEdge('koromon', 'greymon')).toBeUndefined();
    expect(getDigivolutionEdge('greymon', 'agumon')).toBeUndefined();
  });
});

describe('digivolution predicate evaluation', () => {
  it('returns inspectable partial progress checks for koromon -> agumon', () => {
    // koromon base: hp 20, atk 5, def 4, spd 5
    // total with trained: hp 30 (met), atk 14 (unmet), def 10 (met), spd 9 (unmet)
    const state = createStateWith({
      speciesId: 'koromon',
      trainedStats: { hp: 10, atk: 9, def: 6, spd: 4 },
      currentHp: 30,
    });

    const options = getDigivolutionOptions(state);
    expect(options).toHaveLength(1);

    const evaluation = evaluateDigivolution(state, 'agumon');
    expect(evaluation).toEqual(options[0]);
    expect(evaluation).not.toBeNull();
    if (!evaluation) return;

    expect(evaluation.fromSpeciesId).toBe('koromon');
    expect(evaluation.toSpeciesId).toBe('agumon');
    expect(evaluation.statChecks).toEqual([
      { stat: 'hp', current: 30, required: 30, met: true },
      { stat: 'atk', current: 14, required: 15, met: false },
      { stat: 'def', current: 10, required: 10, met: true },
      { stat: 'spd', current: 9, required: 10, met: false },
    ]);
    expect(evaluation.itemChecks).toEqual([]);
    expect(evaluation.statsMet).toBe(false);
    expect(evaluation.itemsMet).toBe(true);
    expect(evaluation.canDigivolve).toBe(false);
  });

  it('enforces exact >= boundaries for stats and item requirements', () => {
    // agumon base: hp 50, atk 16, def 12, spd 14
    // greymon requires: atk >= 56 (trained >= 40), spd >= 44 (trained >= 30), 5x dragon_data
    const oneShortStat = createStateWith({
      speciesId: 'agumon',
      trainedStats: { hp: 10, atk: 39, def: 6, spd: 30 },
      currentHp: 60,
      inventory: { data_fragment: 0, dragon_data: 5, beast_data: 0 },
    });

    const evalShortStat = evaluateDigivolution(oneShortStat, 'greymon');
    expect(evalShortStat?.statChecks).toEqual([
      { stat: 'atk', current: 55, required: 56, met: false },
      { stat: 'spd', current: 44, required: 44, met: true },
    ]);
    expect(evalShortStat?.itemChecks).toEqual([
      { itemId: 'dragon_data', current: 5, required: 5, met: true },
    ]);
    expect(evalShortStat?.statsMet).toBe(false);
    expect(evalShortStat?.itemsMet).toBe(true);
    expect(evalShortStat?.canDigivolve).toBe(false);

    const oneShortItem = createStateWith({
      speciesId: 'agumon',
      trainedStats: { hp: 10, atk: 40, def: 6, spd: 30 },
      currentHp: 60,
      inventory: { data_fragment: 0, dragon_data: 4, beast_data: 0 },
    });

    const evalShortItem = evaluateDigivolution(oneShortItem, 'greymon');
    expect(evalShortItem?.statsMet).toBe(true);
    expect(evalShortItem?.itemsMet).toBe(false);
    expect(evalShortItem?.itemChecks).toEqual([
      { itemId: 'dragon_data', current: 4, required: 5, met: false },
    ]);
    expect(evalShortItem?.canDigivolve).toBe(false);

    const exactBoundary = createStateWith({
      speciesId: 'agumon',
      trainedStats: { hp: 10, atk: 40, def: 6, spd: 30 },
      currentHp: 60,
      inventory: { data_fragment: 0, dragon_data: 5, beast_data: 0 },
    });

    const evalExact = evaluateDigivolution(exactBoundary, 'greymon');
    expect(evalExact?.statsMet).toBe(true);
    expect(evalExact?.itemsMet).toBe(true);
    expect(evalExact?.canDigivolve).toBe(true);
  });

  it('returns both champion branches for agumon and empty options for champions', () => {
    const agumon = createStateWith({
      speciesId: 'agumon',
      trainedStats: { hp: 45, atk: 40, def: 36, spd: 30 },
      currentHp: 95,
      inventory: { data_fragment: 3, dragon_data: 5, beast_data: 2 },
    });

    const options = getDigivolutionOptions(agumon);
    expect(options.map((o) => o.toSpeciesId)).toEqual(['greymon', 'tyrannomon']);
    expect(options[0].canDigivolve).toBe(true);
    expect(options[1].statsMet).toBe(true);
    expect(options[1].itemsMet).toBe(false);
    expect(options[1].canDigivolve).toBe(false);

    const greymon = createStateWith({ speciesId: 'greymon', currentHp: 110 });
    expect(getDigivolutionOptions(greymon)).toEqual([]);
    expect(evaluateDigivolution(greymon, 'tyrannomon')).toBeNull();
  });
});

describe('manual digivolution execution', () => {
  it('evolves koromon -> agumon, preserving trainedStats, task, rng, accumulatorMs, and healing currentHp', () => {
    const before: GameState = {
      ...createInitialGameState(4242),
      speciesId: 'koromon',
      trainedStats: { hp: 10, atk: 10, def: 6, spd: 5 },
      currentHp: 7, // damaged before evolving
      activeTask: {
        kind: 'training',
        actionId: 'strength_training',
        progressMs: 1_200,
      },
      inventory: {
        data_fragment: 4,
        dragon_data: 0,
        beast_data: 0,
      },
      accumulatorMs: 35,
    };
    const snapshot = structuredClone(before);

    const result = digivolve(before, 'agumon');

    // Input state is never mutated
    expect(before).toEqual(snapshot);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.fromSpeciesId).toBe('koromon');
    expect(result.toSpeciesId).toBe('agumon');
    expect(result.consumedItems).toEqual([]);
    // agumon base hp (50) + trained hp (10) = 60
    expect(result.restoredHp).toBe(60);

    expect(result.state.speciesId).toBe('agumon');
    expect(result.state.trainedStats).toEqual({ hp: 10, atk: 10, def: 6, spd: 5 });
    expect(result.state.currentHp).toBe(60);
    expect(getTotalStats(result.state)).toEqual({ hp: 60, atk: 26, def: 18, spd: 19 });
    expect(getStageCap(result.state)).toBe(60);
    expect(result.state.inventory).toEqual({
      data_fragment: 4,
      dragon_data: 0,
      beast_data: 0,
    });
    expect(result.state.activeTask).toEqual(before.activeTask);
    expect(result.state.rng).toEqual(before.rng);
    expect(result.state.accumulatorMs).toBe(35);
    expect(gameStateSchema.safeParse(result.state).success).toBe(true);
  });

  it('evolves agumon -> greymon, consuming exactly 5 dragon_data and leaving other items intact', () => {
    const before = createStateWith({
      speciesId: 'agumon',
      trainedStats: { hp: 20, atk: 40, def: 15, spd: 30 },
      currentHp: 12,
      inventory: { data_fragment: 11, dragon_data: 8, beast_data: 6 },
    });
    const snapshot = structuredClone(before);

    const result = digivolve(before, 'greymon');
    expect(before).toEqual(snapshot);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.fromSpeciesId).toBe('agumon');
    expect(result.toSpeciesId).toBe('greymon');
    expect(result.consumedItems).toEqual([{ itemId: 'dragon_data', quantity: 5 }]);
    // greymon base hp (110) + trained hp (20) = 130
    expect(result.restoredHp).toBe(130);
    expect(result.state.speciesId).toBe('greymon');
    expect(result.state.trainedStats).toEqual({ hp: 20, atk: 40, def: 15, spd: 30 });
    expect(result.state.currentHp).toBe(130);
    expect(result.state.inventory).toEqual({
      data_fragment: 11,
      dragon_data: 3,
      beast_data: 6,
    });
    expect(getStageCap(result.state)).toBe(150);
    expect(gameStateSchema.safeParse(result.state).success).toBe(true);
  });

  it('evolves agumon -> tyrannomon, consuming exactly 5 beast_data and restoring full HP', () => {
    const before = createStateWith({
      speciesId: 'agumon',
      trainedStats: { hp: 45, atk: 20, def: 36, spd: 12 },
      currentHp: 1,
      inventory: { data_fragment: 9, dragon_data: 4, beast_data: 5 },
    });
    const snapshot = structuredClone(before);

    const result = digivolve(before, 'tyrannomon');
    expect(before).toEqual(snapshot);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.fromSpeciesId).toBe('agumon');
    expect(result.toSpeciesId).toBe('tyrannomon');
    expect(result.consumedItems).toEqual([{ itemId: 'beast_data', quantity: 5 }]);
    // tyrannomon base hp (140) + trained hp (45) = 185
    expect(result.restoredHp).toBe(185);
    expect(result.state.speciesId).toBe('tyrannomon');
    expect(result.state.trainedStats).toEqual({ hp: 45, atk: 20, def: 36, spd: 12 });
    expect(result.state.currentHp).toBe(185);
    expect(result.state.inventory).toEqual({
      data_fragment: 9,
      dragon_data: 4,
      beast_data: 0,
    });
    expect(getStageCap(result.state)).toBe(150);
    expect(gameStateSchema.safeParse(result.state).success).toBe(true);
  });

  it('rejects invalid transitions (skipping stage, self-evolution, reverse, champion outgoing)', () => {
    const koromon = createStateWith({
      speciesId: 'koromon',
      trainedStats: { hp: 15, atk: 15, def: 15, spd: 15 },
      currentHp: 35,
      inventory: { data_fragment: 10, dragon_data: 10, beast_data: 10 },
    });
    const agumon = createStateWith({
      speciesId: 'agumon',
      trainedStats: { hp: 50, atk: 50, def: 50, spd: 50 },
      currentHp: 100,
    });
    const greymon = createStateWith({
      speciesId: 'greymon',
      trainedStats: { hp: 50, atk: 50, def: 50, spd: 50 },
      currentHp: 160,
    });
    const tyrannomon = createStateWith({
      speciesId: 'tyrannomon',
      trainedStats: { hp: 50, atk: 50, def: 50, spd: 50 },
      currentHp: 190,
    });

    const invalidCases: Array<[GameState, GameState['speciesId']]> = [
      [koromon, 'koromon'],
      [koromon, 'greymon'],
      [koromon, 'tyrannomon'],
      [agumon, 'agumon'],
      [agumon, 'koromon'],
      [greymon, 'greymon'],
      [greymon, 'tyrannomon'],
      [greymon, 'agumon'],
      [tyrannomon, 'greymon'],
      [tyrannomon, 'koromon'],
    ];

    for (const [state, target] of invalidCases) {
      const snapshot = structuredClone(state);
      const res = digivolve(state, target);

      expect(state).toEqual(snapshot);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe('INVALID_TRANSITION');
        expect(res.fromSpeciesId).toBe(state.speciesId);
        expect(res.toSpeciesId).toBe(target);
        expect(res.evaluation).toBeUndefined();
      }
    }
  });

  it('returns structured failure codes for insufficient stats, insufficient items, and both unmet', () => {
    const insufficientStats = createStateWith({
      speciesId: 'agumon',
      trainedStats: { hp: 10, atk: 39, def: 10, spd: 30 },
      currentHp: 60,
      inventory: { data_fragment: 0, dragon_data: 5, beast_data: 0 },
    });
    const resStats = digivolve(insufficientStats, 'greymon');
    expect(resStats.ok).toBe(false);
    if (!resStats.ok) {
      expect(resStats.code).toBe('INSUFFICIENT_STATS');
      expect(resStats.evaluation?.statsMet).toBe(false);
      expect(resStats.evaluation?.itemsMet).toBe(true);
    }

    const insufficientItems = createStateWith({
      speciesId: 'agumon',
      trainedStats: { hp: 45, atk: 10, def: 36, spd: 10 },
      currentHp: 95,
      inventory: { data_fragment: 0, dragon_data: 0, beast_data: 4 },
    });
    const resItems = digivolve(insufficientItems, 'tyrannomon');
    expect(resItems.ok).toBe(false);
    if (!resItems.ok) {
      expect(resItems.code).toBe('INSUFFICIENT_ITEMS');
      expect(resItems.evaluation?.statsMet).toBe(true);
      expect(resItems.evaluation?.itemsMet).toBe(false);
    }

    const bothUnmet = createStateWith({
      speciesId: 'agumon',
      trainedStats: { hp: 10, atk: 10, def: 10, spd: 10 },
      currentHp: 60,
      inventory: { data_fragment: 0, dragon_data: 2, beast_data: 0 },
    });
    const resBoth = digivolve(bothUnmet, 'greymon');
    expect(resBoth.ok).toBe(false);
    if (!resBoth.ok) {
      expect(resBoth.code).toBe('REQUIREMENTS_NOT_MET');
      expect(resBoth.evaluation?.statsMet).toBe(false);
      expect(resBoth.evaluation?.itemsMet).toBe(false);
    }
  });
});

describe('progression, tick invariants, and save round-trip', () => {
  it('never auto-evolves during stepGameTick or advanceGame even when all predicates are met', () => {
    let state = setActiveTask(
      createStateWith({
        speciesId: 'koromon',
        trainedStats: { hp: 10, atk: 10, def: 6, spd: 5 },
        currentHp: 30,
      }),
      'strength_training',
    );

    expect(evaluateDigivolution(state, 'agumon')?.canDigivolve).toBe(true);

    state = stepGameTick(state, 100);
    expect(state.speciesId).toBe('koromon');

    const advanced = advanceGame(state, 20 * TRAINING_CYCLE_MS);
    expect(advanced.state.speciesId).toBe('koromon');
  });

  it('allows continued training up to the raised stage cap (15 -> 60 -> 150) after evolving', () => {
    // Cap koromon atk at 15
    let state = setActiveTask(
      createStateWith({
        speciesId: 'koromon',
        trainedStats: { hp: 10, atk: 15, def: 6, spd: 5 },
        currentHp: 30,
      }),
      'strength_training',
    );

    // Extra training while koromon stays clamped at 15
    state = advanceGame(state, 5 * TRAINING_CYCLE_MS).state;
    expect(state.trainedStats.atk).toBe(15);

    // Evolve to agumon (stage cap 60)
    const toAgumon = digivolve(state, 'agumon');
    expect(toAgumon.ok).toBe(true);
    if (!toAgumon.ok) return;

    // Train 50 cycles: should reach rookie cap (60), not exceed it
    let rookie = advanceGame(toAgumon.state, 50 * TRAINING_CYCLE_MS).state;
    expect(rookie.trainedStats.atk).toBe(60);

    // Prepare spd and dragon_data for greymon (stage cap 150)
    rookie = {
      ...rookie,
      trainedStats: { ...rookie.trainedStats, spd: 30 },
      inventory: { ...rookie.inventory, dragon_data: 5 },
    };
    const toGreymon = digivolve(rookie, 'greymon');
    expect(toGreymon.ok).toBe(true);
    if (!toGreymon.ok) return;

    // Train 100 more cycles: should reach champion cap (150), not exceed it
    const champion = advanceGame(toGreymon.state, 100 * TRAINING_CYCLE_MS).state;
    expect(champion.trainedStats.atk).toBe(150);
    expect(getTotalStats(champion).atk).toBe(192);
  });

  it('round-trips evolved states cleanly through gameSaveSerializer JSON and Base64', () => {
    const koromon = createStateWith(
      {
        speciesId: 'koromon',
        trainedStats: { hp: 10, atk: 10, def: 6, spd: 5 },
        currentHp: 25,
        activeTask: {
          kind: 'training',
          actionId: 'hp_training',
          progressMs: 700,
        },
        inventory: { data_fragment: 2, dragon_data: 5, beast_data: 5 },
      },
      777,
    );

    const agumonResult = digivolve(koromon, 'agumon');
    expect(agumonResult.ok).toBe(true);
    if (!agumonResult.ok) return;

    const readyForChampion: GameState = {
      ...agumonResult.state,
      trainedStats: { hp: 45, atk: 40, def: 36, spd: 30 },
      currentHp: 95,
    };

    const greymonResult = digivolve(readyForChampion, 'greymon');
    expect(greymonResult.ok).toBe(true);
    if (!greymonResult.ok) return;

    const json = gameSaveSerializer.exportJson(greymonResult.state);
    const base64 = gameSaveSerializer.exportBase64(greymonResult.state);

    const loadedJson = gameSaveSerializer.importJson(json);
    const loadedBase64 = gameSaveSerializer.importBase64(base64);

    expect(loadedJson.ok).toBe(true);
    if (loadedJson.ok) {
      expect(loadedJson.data).toEqual(greymonResult.state);
    }

    expect(loadedBase64.ok).toBe(true);
    if (loadedBase64.ok) {
      expect(loadedBase64.data).toEqual(greymonResult.state);
    }
  });
});
