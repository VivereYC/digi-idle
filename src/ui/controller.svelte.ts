import { DEFAULT_TICK_MS } from '@core/loop';
import {
  advanceGame,
  createInitialGameState,
  digivolve,
  gameSaveSerializer,
  getAttackIntervalMs,
  getDigivolutionOptions,
  getEnemyDefinition,
  getSpeciesDefinition,
  getStageCap,
  getTotalStats,
  setActiveTask,
  type DigivolutionEvaluation,
  type DigivolveResult,
  type EnemyDefinition,
  type GameState,
  type SpeciesDefinition,
  type SpeciesId,
  type Stats,
  type TaskSelection,
} from '@game/index';
import {
  MAX_COMBAT_LOG_ENTRIES,
  appendCombatLogEntries,
  formatCombatEvent,
  type CombatLogEntry,
} from './combatLog';
import {
  createOfflineSummary,
  loadStoredSave,
  parseImportedSave,
  removeStoredSave,
  writeStoredSave,
  type OfflineCatchUpSummary,
  type SaveFeedback,
  type StorageAdapter,
} from './storage';

const AUTOSAVE_INTERVAL_MS = 5_000;

function getBrowserStorage(): StorageAdapter | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export interface GameController {
  readonly state: GameState;
  readonly species: SpeciesDefinition;
  readonly totalStats: Stats;
  readonly stageCap: number;
  readonly digivolutionOptions: readonly DigivolutionEvaluation[];
  readonly playerAttackIntervalMs: number;
  readonly enemy: EnemyDefinition;
  readonly enemyAttackIntervalMs: number;
  readonly combatLog: readonly CombatLogEntry[];
  readonly offlineSummary: OfflineCatchUpSummary | null;
  readonly saveFeedback: SaveFeedback;
  readonly lastSavedAtMs: number | null;
  selectTask(task: TaskSelection): void;
  triggerDigivolve(targetSpeciesId: SpeciesId): DigivolveResult;
  clearCombatLog(): void;
  exportBase64(): string;
  exportJson(): string;
  importSave(raw: string): SaveFeedback;
  resetGame(): void;
  dismissOfflineSummary(): void;
  destroy(): void;
}

export function createGameController(): GameController {
  const storage = getBrowserStorage();
  const bootNow = Date.now();
  const restored = loadStoredSave(storage);

  let initialState: GameState;
  let initialOfflineSummary: OfflineCatchUpSummary | null = null;
  let initialSavedAtMs: number | null = null;

  if (restored.ok) {
    const elapsedMs = bootNow - restored.savedAtMs;
    const catchUp = advanceGame(restored.state, elapsedMs);
    initialState = catchUp.state;
    initialOfflineSummary = createOfflineSummary(restored.state, catchUp);
    initialSavedAtMs = restored.savedAtMs;
  } else {
    initialState = createInitialGameState(bootNow >>> 0);
  }

  let gameState = $state<GameState>(initialState);
  let combatLog = $state<CombatLogEntry[]>([]);
  let offlineSummary = $state<OfflineCatchUpSummary | null>(initialOfflineSummary);
  let saveFeedback = $state<SaveFeedback>({ kind: 'idle', message: '' });
  let lastSavedAtMs = $state<number | null>(initialSavedAtMs);
  let nextCombatLogId = 1;

  const species = $derived(getSpeciesDefinition(gameState.speciesId));
  const totalStats = $derived(getTotalStats(gameState));
  const stageCap = $derived(getStageCap(gameState));
  const digivolutionOptions = $derived(getDigivolutionOptions(gameState));
  const playerAttackIntervalMs = $derived(getAttackIntervalMs(totalStats.spd));

  const enemy = getEnemyDefinition('goblimon');
  const enemyAttackIntervalMs = getAttackIntervalMs(enemy.stats.spd);

  let lastTickAtMs = bootNow;
  let lastPersistedAtMs = bootNow;

  function persist(now: number): void {
    if (writeStoredSave(storage, gameState, now)) {
      lastSavedAtMs = now;
      lastPersistedAtMs = now;
    }
  }

  function stepElapsed(
    now: number,
    surfaceOfflineSummary: boolean,
    recordCombatLog: boolean,
  ): void {
    const deltaMs = now - lastTickAtMs;
    lastTickAtMs = now;

    if (deltaMs <= 0) {
      return;
    }

    const before = gameState;
    const shouldLogCombat = recordCombatLog && before.activeTask.kind === 'combat';
    const incomingEntries: CombatLogEntry[] = [];
    const currentSpeciesName = shouldLogCombat
      ? getSpeciesDefinition(before.speciesId).name
      : '';

    const result = shouldLogCombat
      ? advanceGame(before, deltaMs, {
          onCombatEvent: (event) => {
            incomingEntries.push(
              formatCombatEvent(event, currentSpeciesName, nextCombatLogId++),
            );
          },
        })
      : advanceGame(before, deltaMs);

    gameState = result.state;

    if (incomingEntries.length > 0) {
      combatLog = appendCombatLogEntries(
        combatLog,
        incomingEntries,
        MAX_COMBAT_LOG_ENTRIES,
      );
    }

    if (surfaceOfflineSummary) {
      const summary = createOfflineSummary(before, result);
      if (summary) {
        offlineSummary = summary;
      }
    }

    if (now - lastPersistedAtMs >= AUTOSAVE_INTERVAL_MS) {
      persist(now);
    }
  }

  // Persist initial boot state (or post-catch-up state).
  persist(bootNow);

  const intervalId =
    typeof window !== 'undefined'
      ? window.setInterval(() => {
          stepElapsed(Date.now(), false, true);
        }, DEFAULT_TICK_MS)
      : null;

  const handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') {
      return;
    }
    const now = Date.now();
    if (document.visibilityState === 'hidden') {
      stepElapsed(now, false, false);
      persist(now);
    } else if (document.visibilityState === 'visible') {
      stepElapsed(now, true, false);
      persist(now);
    }
  };

  const handlePageHide = (): void => {
    const now = Date.now();
    stepElapsed(now, false, false);
    persist(now);
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', handlePageHide);
  }

  return {
    get state() {
      return gameState;
    },
    get species() {
      return species;
    },
    get totalStats() {
      return totalStats;
    },
    get stageCap() {
      return stageCap;
    },
    get digivolutionOptions() {
      return digivolutionOptions;
    },
    get playerAttackIntervalMs() {
      return playerAttackIntervalMs;
    },
    get enemy() {
      return enemy;
    },
    get enemyAttackIntervalMs() {
      return enemyAttackIntervalMs;
    },
    get combatLog() {
      return combatLog;
    },
    get offlineSummary() {
      return offlineSummary;
    },
    get saveFeedback() {
      return saveFeedback;
    },
    get lastSavedAtMs() {
      return lastSavedAtMs;
    },
    selectTask(task: TaskSelection): void {
      const now = Date.now();
      stepElapsed(now, false, true);
      gameState = setActiveTask(gameState, task);
      persist(now);
    },
    triggerDigivolve(targetSpeciesId: SpeciesId): DigivolveResult {
      const now = Date.now();
      stepElapsed(now, false, true);
      const result = digivolve(gameState, targetSpeciesId);
      if (result.ok) {
        gameState = result.state;
        persist(now);
      }
      return result;
    },
    clearCombatLog(): void {
      combatLog = [];
    },
    exportBase64(): string {
      return gameSaveSerializer.exportBase64(gameState);
    },
    exportJson(): string {
      return gameSaveSerializer.exportJson(gameState);
    },
    importSave(raw: string): SaveFeedback {
      const parsed = parseImportedSave(raw);
      if (!parsed.ok) {
        saveFeedback = parsed.feedback;
        return saveFeedback;
      }

      const now = Date.now();
      gameState = parsed.state;
      combatLog = [];
      lastTickAtMs = now;
      offlineSummary = null;
      persist(now);

      const importedSpecies = getSpeciesDefinition(parsed.state.speciesId);
      saveFeedback = {
        kind: 'success',
        message: `Imported ${parsed.format.toUpperCase()} save (${importedSpecies.name}).`,
      };
      return saveFeedback;
    },
    resetGame(): void {
      const now = Date.now();
      removeStoredSave(storage);
      gameState = createInitialGameState(now >>> 0);
      combatLog = [];
      lastTickAtMs = now;
      offlineSummary = null;
      persist(now);
      saveFeedback = {
        kind: 'success',
        message: 'Save reset. Started a fresh Koromon.',
      };
    },
    dismissOfflineSummary(): void {
      offlineSummary = null;
    },
    destroy(): void {
      if (intervalId !== null && typeof window !== 'undefined') {
        window.clearInterval(intervalId);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', handlePageHide);
      }
      persist(Date.now());
    },
  };
}
