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
  });
});
