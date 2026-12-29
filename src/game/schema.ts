import { z } from 'zod';
import { createSaveSerializer, type SaveSerializer } from '@core/save';
import {
  COMBAT_RESPAWN_MS,
  ENEMY_IDS,
  SPECIES_IDS,
  STAGE_STAT_CAPS,
  TRAINING_ACTION_IDS,
  getEnemyDefinition,
  getSpeciesDefinition,
  getTrainingAction,
} from './data';
import type { GameState } from './types';

export const GAME_SAVE_VERSION = 1;

const UINT32_MAX = 0xffffffff;

export const speciesIdSchema = z.enum(SPECIES_IDS);

export const trainingActionIdSchema = z.enum(TRAINING_ACTION_IDS);

export const enemyIdSchema = z.enum(ENEMY_IDS);

export const combatPhaseSchema = z.enum(['fighting', 'respawning']);

export const statsSchema = z.strictObject({
  hp: z.int().min(0),
  atk: z.int().min(0),
  def: z.int().min(0),
  spd: z.int().min(0),
});

export const inventorySchema = z.strictObject({
  data_fragment: z.int().min(0),
  dragon_data: z.int().min(0),
  beast_data: z.int().min(0),
});

export const rngStateSchema = z.strictObject({
  state: z.int().min(0).max(UINT32_MAX),
});

export const activeTaskSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('idle'),
  }),
  z.strictObject({
    kind: z.literal('training'),
    actionId: trainingActionIdSchema,
    progressMs: z.number().finite().min(0),
  }),
  z.strictObject({
    kind: z.literal('combat'),
    enemyId: enemyIdSchema,
    phase: combatPhaseSchema,
    enemyCurrentHp: z.int().min(0),
    playerAttackTimerMs: z.number().finite().min(0),
    enemyAttackTimerMs: z.number().finite().min(0),
    respawnRemainingMs: z.number().finite().min(0),
    wins: z.int().min(0),
  }),
]);

export const gameStateSchema: z.ZodType<GameState> = z
  .strictObject({
    speciesId: speciesIdSchema,
    trainedStats: statsSchema,
    currentHp: z.int().min(0),
    activeTask: activeTaskSchema,
    inventory: inventorySchema,
    rng: rngStateSchema,
    accumulatorMs: z.number().finite().min(0),
  })
  .superRefine((state, ctx) => {
    const species = getSpeciesDefinition(state.speciesId);
    const stageCap = STAGE_STAT_CAPS[species.stage];

    for (const stat of ['hp', 'atk', 'def', 'spd'] as const) {
      if (state.trainedStats[stat] > stageCap) {
        ctx.addIssue({
          code: 'custom',
          path: ['trainedStats', stat],
          message: `Trained ${stat} (${state.trainedStats[stat]}) exceeds stage cap (${stageCap}) for ${species.stage}.`,
        });
      }
    }

    const maxHp = species.baseStats.hp + state.trainedStats.hp;
    if (state.currentHp > maxHp) {
      ctx.addIssue({
        code: 'custom',
        path: ['currentHp'],
        message: `currentHp (${state.currentHp}) exceeds max total HP (${maxHp}).`,
      });
    }

    if (state.activeTask.kind === 'training') {
      const action = getTrainingAction(state.activeTask.actionId);
      if (state.activeTask.progressMs >= action.cycleMs) {
        ctx.addIssue({
          code: 'custom',
          path: ['activeTask', 'progressMs'],
          message: `Training progressMs (${state.activeTask.progressMs}) must be less than cycleMs (${action.cycleMs}).`,
        });
      }
    }

    if (state.activeTask.kind === 'combat') {
      const enemy = getEnemyDefinition(state.activeTask.enemyId);

      if (state.activeTask.phase === 'fighting') {
        if (state.activeTask.enemyCurrentHp < 1 || state.activeTask.enemyCurrentHp > enemy.stats.hp) {
          ctx.addIssue({
            code: 'custom',
            path: ['activeTask', 'enemyCurrentHp'],
            message: `Fighting enemyCurrentHp (${state.activeTask.enemyCurrentHp}) must be in [1, ${enemy.stats.hp}].`,
          });
        }
        if (state.activeTask.respawnRemainingMs !== 0) {
          ctx.addIssue({
            code: 'custom',
            path: ['activeTask', 'respawnRemainingMs'],
            message: `respawnRemainingMs (${state.activeTask.respawnRemainingMs}) must be 0 while fighting.`,
          });
        }
      } else {
        if (state.activeTask.enemyCurrentHp !== 0) {
          ctx.addIssue({
            code: 'custom',
            path: ['activeTask', 'enemyCurrentHp'],
            message: `Respawning enemyCurrentHp (${state.activeTask.enemyCurrentHp}) must be 0.`,
          });
        }
        if (
          state.activeTask.respawnRemainingMs <= 0 ||
          state.activeTask.respawnRemainingMs > COMBAT_RESPAWN_MS
        ) {
          ctx.addIssue({
            code: 'custom',
            path: ['activeTask', 'respawnRemainingMs'],
            message: `respawnRemainingMs (${state.activeTask.respawnRemainingMs}) must be in (0, ${COMBAT_RESPAWN_MS}].`,
          });
        }
        if (state.activeTask.playerAttackTimerMs !== 0) {
          ctx.addIssue({
            code: 'custom',
            path: ['activeTask', 'playerAttackTimerMs'],
            message: `playerAttackTimerMs (${state.activeTask.playerAttackTimerMs}) must be 0 while respawning.`,
          });
        }
        if (state.activeTask.enemyAttackTimerMs !== 0) {
          ctx.addIssue({
            code: 'custom',
            path: ['activeTask', 'enemyAttackTimerMs'],
            message: `enemyAttackTimerMs (${state.activeTask.enemyAttackTimerMs}) must be 0 while respawning.`,
          });
        }
      }
    }
  });

export const gameSaveSerializer: SaveSerializer<GameState> = createSaveSerializer({
  currentVersion: GAME_SAVE_VERSION,
  schema: gameStateSchema,
});
