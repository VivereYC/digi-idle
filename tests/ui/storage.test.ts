import { describe, expect, it } from 'vitest';
import {
  advanceGame,
  createInitialGameState,
  gameSaveSerializer,
  setActiveTask,
} from '../../src/game';
import {
  STORAGE_KEY,
  createOfflineSummary,
  loadStoredSave,
  parseImportedSave,
  removeStoredSave,
  writeStoredSave,
  type StorageAdapter,
} from '../../src/ui/storage';

function createMemoryStorage(): StorageAdapter {
  const store = new Map<string, string>();
  return {
    getItem(key) {
      return store.get(key) ?? null;
    },
    setItem(key, value) {
      store.set(key, value);
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

describe('ui/storage', () => {
  it('round-trips stored save envelopes via StorageAdapter', () => {
    const storage = createMemoryStorage();
    const state = setActiveTask(createInitialGameState(12345), 'strength_training');
    const savedAtMs = 1_700_000_000_000;

    expect(writeStoredSave(storage, state, savedAtMs)).toBe(true);
    const loaded = loadStoredSave(storage);

    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      expect(loaded.savedAtMs).toBe(savedAtMs);
      expect(loaded.state).toEqual(state);
    }

    removeStoredSave(storage);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });

  it('rejects corrupted storage envelopes without throwing', () => {
    const storage = createMemoryStorage();
    storage.setItem(STORAGE_KEY, '{not-json');

    const loaded = loadStoredSave(storage);
    expect(loaded.ok).toBe(false);
  });

  it('imports both Base64 and JSON save strings and surfaces structured errors', () => {
    const state = setActiveTask(createInitialGameState(999), 'hp_training');
    const base64 = gameSaveSerializer.exportBase64(state);
    const json = gameSaveSerializer.exportJson(state);

    const importedBase64 = parseImportedSave(base64);
    expect(importedBase64.ok).toBe(true);
    if (importedBase64.ok) {
      expect(importedBase64.format).toBe('base64');
      expect(importedBase64.state).toEqual(state);
    }

    const importedJson = parseImportedSave(json);
    expect(importedJson.ok).toBe(true);
    if (importedJson.ok) {
      expect(importedJson.format).toBe('json');
      expect(importedJson.state).toEqual(state);
    }

    const badSchema = parseImportedSave(
      JSON.stringify({
        version: 1,
        data: { ...state, speciesId: 'invalidmon' },
      }),
    );
    expect(badSchema.ok).toBe(false);
    if (!badSchema.ok) {
      expect(badSchema.feedback.kind).toBe('error');
      expect(badSchema.feedback.message).toContain('SCHEMA_VALIDATION_FAILED');
      expect(badSchema.feedback.details && badSchema.feedback.details.length).toBeGreaterThan(0);
    }
  });

  it('builds offline catch-up summaries for >= 5s and ignores short intervals', () => {
    const training = setActiveTask(createInitialGameState(42), 'strength_training');

    const shortResult = advanceGame(training, 3_000);
    expect(createOfflineSummary(training, shortResult)).toBeNull();

    const longResult = advanceGame(training, 30_000);
    const summary = createOfflineSummary(training, longResult);
    expect(summary).not.toBeNull();
    if (summary) {
      expect(summary.clampedMs).toBe(30_000);
      expect(summary.wasClamped).toBe(false);
      expect(summary.ticksExecuted).toBe(300);
      expect(summary.statGains.atk).toBe(10);
      expect(summary.safeRetreat).toBe(false);
    }
  });

  it('detects safe retreat when starter Koromon loses in offline combat', () => {
    const fighting = setActiveTask(createInitialGameState(7), 'goblimon');
    const result = advanceGame(fighting, 30_000);
    const summary = createOfflineSummary(fighting, result);

    expect(summary).not.toBeNull();
    if (summary) {
      expect(summary.safeRetreat).toBe(true);
      expect(summary.combatWins).toBe(0);
    }
  });
});
