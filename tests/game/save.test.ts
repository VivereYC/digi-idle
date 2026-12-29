import { describe, expect, it } from 'vitest';
import {
  GAME_SAVE_VERSION,
  advanceGame,
  createInitialGameState,
  gameSaveSerializer,
  setActiveTask,
} from '@game/index';

describe('gameSaveSerializer', () => {
  it('uses schema version 1 and round-trips JSON and Base64 saves losslessly', () => {
    expect(gameSaveSerializer.currentVersion).toBe(GAME_SAVE_VERSION);
    expect(GAME_SAVE_VERSION).toBe(1);

    const initial = setActiveTask(createInitialGameState(12345), 'hp_training');
    const progressed = advanceGame(initial, 31_450).state;

    const json = gameSaveSerializer.exportJson(progressed);
    const base64 = gameSaveSerializer.exportBase64(progressed);

    const fromJson = gameSaveSerializer.importJson(json);
    const fromBase64 = gameSaveSerializer.importBase64(base64);

    expect(fromJson.ok).toBe(true);
    if (fromJson.ok) {
      expect(fromJson.sourceVersion).toBe(1);
      expect(fromJson.targetVersion).toBe(1);
      expect(fromJson.migrated).toBe(false);
      expect(fromJson.data).toEqual(progressed);
    }

    expect(fromBase64.ok).toBe(true);
    if (fromBase64.ok) {
      expect(fromBase64.data).toEqual(progressed);
    }
  });

  it('preserves deterministic simulation after save/load round-trip', () => {
    const initial = setActiveTask(createInitialGameState(9001), 'strength_training');
    const midpoint = advanceGame(initial, 17_340).state;

    const saved = gameSaveSerializer.exportBase64(midpoint);
    const loaded = gameSaveSerializer.importBase64(saved);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;

    const originalContinued = advanceGame(midpoint, 60_000).state;
    const restoredContinued = advanceGame(loaded.data, 60_000).state;
    expect(restoredContinued).toEqual(originalContinued);
  });

  it('rejects saves violating domain invariants or schema bounds', () => {
    const valid = createInitialGameState(42);

    const wrap = (data: unknown) => JSON.stringify({ version: 1, data });

    // Trained stat above stage cap (koromon cap is 15)
    const overCap = gameSaveSerializer.importJson(
      wrap({
        ...valid,
        trainedStats: { ...valid.trainedStats, atk: 16 },
      }),
    );
    expect(overCap.ok).toBe(false);
    if (!overCap.ok) {
      expect(overCap.error.code).toBe('SCHEMA_VALIDATION_FAILED');
    }

    // currentHp above max total HP (20 for untrained koromon)
    const overHp = gameSaveSerializer.importJson(
      wrap({
        ...valid,
        currentHp: 21,
      }),
    );
    expect(overHp.ok).toBe(false);
    if (!overHp.ok) {
      expect(overHp.error.code).toBe('SCHEMA_VALIDATION_FAILED');
    }

    // progressMs >= cycleMs (3000)
    const invalidProgress = gameSaveSerializer.importJson(
      wrap({
        ...valid,
        activeTask: {
          kind: 'training',
          actionId: 'strength_training',
          progressMs: 3_000,
        },
      }),
    );
    expect(invalidProgress.ok).toBe(false);
    if (!invalidProgress.ok) {
      expect(invalidProgress.error.code).toBe('SCHEMA_VALIDATION_FAILED');
    }

    // Negative inventory count
    const negativeInventory = gameSaveSerializer.importJson(
      wrap({
        ...valid,
        inventory: { ...valid.inventory, data_fragment: -1 },
      }),
    );
    expect(negativeInventory.ok).toBe(false);
    if (!negativeInventory.ok) {
      expect(negativeInventory.error.code).toBe('SCHEMA_VALIDATION_FAILED');
    }

    // Unknown extra field (strictObject)
    const extraField = gameSaveSerializer.importJson(
      wrap({
        ...valid,
        unknownField: true,
      }),
    );
    expect(extraField.ok).toBe(false);
    if (!extraField.ok) {
      expect(extraField.error.code).toBe('SCHEMA_VALIDATION_FAILED');
    }

    // Invalid fighting combat state (enemyCurrentHp = 0)
    const deadFightingEnemy = gameSaveSerializer.importJson(
      wrap({
        ...valid,
        activeTask: {
          kind: 'combat',
          enemyId: 'goblimon',
          phase: 'fighting',
          enemyCurrentHp: 0,
          playerAttackTimerMs: 0,
          enemyAttackTimerMs: 0,
          respawnRemainingMs: 0,
          wins: 0,
        },
      }),
    );
    expect(deadFightingEnemy.ok).toBe(false);

    // Invalid fighting combat state (respawnRemainingMs > 0)
    const fightingWithRespawn = gameSaveSerializer.importJson(
      wrap({
        ...valid,
        activeTask: {
          kind: 'combat',
          enemyId: 'goblimon',
          phase: 'fighting',
          enemyCurrentHp: 50,
          playerAttackTimerMs: 100,
          enemyAttackTimerMs: 100,
          respawnRemainingMs: 500,
          wins: 0,
        },
      }),
    );
    expect(fightingWithRespawn.ok).toBe(false);

    // Invalid respawning combat state (non-zero enemy HP or timers)
    const invalidRespawn = gameSaveSerializer.importJson(
      wrap({
        ...valid,
        activeTask: {
          kind: 'combat',
          enemyId: 'goblimon',
          phase: 'respawning',
          enemyCurrentHp: 10,
          playerAttackTimerMs: 0,
          enemyAttackTimerMs: 0,
          respawnRemainingMs: 500,
          wins: 1,
        },
      }),
    );
    expect(invalidRespawn.ok).toBe(false);
  });

  it('round-trips mid-combat saves losslessly and continues combat deterministically', () => {
    const base = createInitialGameState(5050);
    const combatStart = setActiveTask(
      {
        ...base,
        speciesId: 'agumon',
        trainedStats: { hp: 35, atk: 40, def: 30, spd: 30 },
        currentHp: 85,
      },
      { kind: 'combat', enemyId: 'goblimon' },
    );

    const midFight = advanceGame(combatStart, 2_350).state;
    expect(midFight.activeTask.kind).toBe('combat');

    const json = gameSaveSerializer.exportJson(midFight);
    const base64 = gameSaveSerializer.exportBase64(midFight);

    const fromJson = gameSaveSerializer.importJson(json);
    const fromBase64 = gameSaveSerializer.importBase64(base64);

    expect(fromJson.ok).toBe(true);
    expect(fromBase64.ok).toBe(true);
    if (!fromJson.ok || !fromBase64.ok) return;

    expect(fromJson.data).toEqual(midFight);
    expect(fromBase64.data).toEqual(midFight);

    const originalContinued = advanceGame(midFight, 45_000).state;
    const restoredContinued = advanceGame(fromBase64.data, 45_000).state;
    expect(restoredContinued).toEqual(originalContinued);
  });
});
