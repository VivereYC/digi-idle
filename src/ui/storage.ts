import type { SaveError } from '@core/save';
import {
  gameSaveSerializer,
  type AdvanceGameResult,
  type GameState,
  type Inventory,
  type Stats,
} from '@game/index';

export const STORAGE_KEY = 'digi-idle:save:v1';
export const OFFLINE_SUMMARY_MIN_MS = 5_000;

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface StoredSaveEnvelope {
  readonly savedAtMs: number;
  readonly payload: string;
}

export interface OfflineCatchUpSummary {
  readonly requestedMs: number;
  readonly clampedMs: number;
  readonly wasClamped: boolean;
  readonly ticksExecuted: number;
  readonly statGains: Stats;
  readonly itemGains: Inventory;
  readonly combatWins: number;
  readonly safeRetreat: boolean;
}

export interface SaveFeedback {
  readonly kind: 'idle' | 'success' | 'error';
  readonly message: string;
  readonly details?: readonly string[];
}

export type ParsedStorageEnvelope =
  | { readonly ok: true; readonly state: GameState; readonly savedAtMs: number }
  | { readonly ok: false; readonly reason: string };

export type ParsedManualImport =
  | {
      readonly ok: true;
      readonly state: GameState;
      readonly format: 'base64' | 'json';
      readonly migrated: boolean;
    }
  | { readonly ok: false; readonly feedback: SaveFeedback };

export function formatSaveError(error: SaveError): SaveFeedback {
  const details =
    error.issues && error.issues.length > 0
      ? error.issues.slice(0, 6).map((issue) => {
          const path = issue.path.length > 0 ? issue.path.join('.') : 'root';
          return `${path}: ${issue.message}`;
        })
      : undefined;

  return {
    kind: 'error',
    message: `[${error.code}] ${error.message}`,
    ...(details ? { details } : {}),
  };
}

export function serializeStorageEnvelope(state: GameState, savedAtMs: number): string {
  const envelope: StoredSaveEnvelope = {
    savedAtMs,
    payload: gameSaveSerializer.exportJson(state),
  };
  return JSON.stringify(envelope);
}

export function parseStorageEnvelope(raw: string | null): ParsedStorageEnvelope {
  if (!raw) {
    return { ok: false, reason: 'No saved data found.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'Stored save wrapper is not valid JSON.' };
  }

  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    typeof (parsed as Record<string, unknown>).savedAtMs !== 'number' ||
    !Number.isFinite((parsed as Record<string, unknown>).savedAtMs) ||
    typeof (parsed as Record<string, unknown>).payload !== 'string'
  ) {
    return { ok: false, reason: 'Stored save wrapper has invalid shape.' };
  }

  const envelope = parsed as StoredSaveEnvelope;
  const imported = gameSaveSerializer.importJson(envelope.payload);
  if (!imported.ok) {
    return { ok: false, reason: imported.error.message };
  }

  return {
    ok: true,
    state: imported.data,
    savedAtMs: envelope.savedAtMs,
  };
}

export function loadStoredSave(storage: StorageAdapter | null): ParsedStorageEnvelope {
  if (!storage) {
    return { ok: false, reason: 'Storage unavailable.' };
  }

  try {
    return parseStorageEnvelope(storage.getItem(STORAGE_KEY));
  } catch {
    return { ok: false, reason: 'Unable to read from localStorage.' };
  }
}

export function writeStoredSave(
  storage: StorageAdapter | null,
  state: GameState,
  savedAtMs: number,
): boolean {
  if (!storage) {
    return false;
  }

  try {
    storage.setItem(STORAGE_KEY, serializeStorageEnvelope(state, savedAtMs));
    return true;
  } catch {
    return false;
  }
}

export function removeStoredSave(storage: StorageAdapter | null): void {
  if (!storage) {
    return;
  }

  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage removal errors in restricted browser contexts.
  }
}

export function parseImportedSave(raw: string): ParsedManualImport {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      feedback: {
        kind: 'error',
        message: 'Paste a Base64 or JSON save string before importing.',
      },
    };
  }

  if (trimmed.startsWith('{')) {
    const jsonResult = gameSaveSerializer.importJson(trimmed);
    if (jsonResult.ok) {
      return {
        ok: true,
        state: jsonResult.data,
        format: 'json',
        migrated: jsonResult.migrated,
      };
    }
    return {
      ok: false,
      feedback: formatSaveError(jsonResult.error),
    };
  }

  const base64Result = gameSaveSerializer.importBase64(trimmed);
  if (base64Result.ok) {
    return {
      ok: true,
      state: base64Result.data,
      format: 'base64',
      migrated: base64Result.migrated,
    };
  }

  if (base64Result.error.code === 'INVALID_BASE64') {
    const fallbackJson = gameSaveSerializer.importJson(trimmed);
    if (fallbackJson.ok) {
      return {
        ok: true,
        state: fallbackJson.data,
        format: 'json',
        migrated: fallbackJson.migrated,
      };
    }
  }

  return {
    ok: false,
    feedback: formatSaveError(base64Result.error),
  };
}

export function createOfflineSummary(
  before: GameState,
  result: AdvanceGameResult,
  minMs: number = OFFLINE_SUMMARY_MIN_MS,
): OfflineCatchUpSummary | null {
  if (result.clampedMs < minMs || result.ticksExecuted <= 0) {
    return null;
  }

  const after = result.state;
  const statGains: Stats = {
    hp: Math.max(0, after.trainedStats.hp - before.trainedStats.hp),
    atk: Math.max(0, after.trainedStats.atk - before.trainedStats.atk),
    def: Math.max(0, after.trainedStats.def - before.trainedStats.def),
    spd: Math.max(0, after.trainedStats.spd - before.trainedStats.spd),
  };

  const itemGains: Inventory = {
    data_fragment: Math.max(0, after.inventory.data_fragment - before.inventory.data_fragment),
    dragon_data: Math.max(0, after.inventory.dragon_data - before.inventory.dragon_data),
    beast_data: Math.max(0, after.inventory.beast_data - before.inventory.beast_data),
  };

  const combatWins =
    before.activeTask.kind === 'combat' && after.activeTask.kind === 'combat'
      ? Math.max(0, after.activeTask.wins - before.activeTask.wins)
      : 0;

  const safeRetreat = before.activeTask.kind === 'combat' && after.activeTask.kind === 'idle';

  return {
    requestedMs: result.requestedMs,
    clampedMs: result.clampedMs,
    wasClamped: result.wasClamped,
    ticksExecuted: result.ticksExecuted,
    statGains,
    itemGains,
    combatWins,
    safeRetreat,
  };
}
