import { z } from 'zod';
import { createSaveSerializer, type SaveSerializer } from '@core/save';
import {
  SPECIES_IDS,
  STAGE_STAT_CAPS,
  TRAINING_ACTION_IDS,
  getSpeciesDefinition,
  getTrainingAction,
} from './data';
import type { GameState } from './types';

export const GAME_SAVE_VERSION = 1;

const UINT32_MAX = 0xffffffff;

export const speciesIdSchema = z.enum(SPECIES_IDS);

export const trainingActionIdSchema = z.enum(TRAINING_ACTION_IDS);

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
  });

export const gameSaveSerializer: SaveSerializer<GameState> = createSaveSerializer({
  currentVersion: GAME_SAVE_VERSION,
  schema: gameStateSchema,
});
