import type { EnemyDefinition, EnemyId } from '../types';

export const COMBAT_RESPAWN_MS = 1_500;
export const MIN_ATTACK_INTERVAL_MS = 500;
export const COMBAT_CRIT_CHANCE = 0.1;
export const COMBAT_CRIT_MULTIPLIER = 1.5;

export const ENEMY_IDS = ['goblimon'] as const;

export const ENEMIES_CATALOG: Readonly<Record<EnemyId, EnemyDefinition>> = {
  goblimon: {
    id: 'goblimon',
    name: 'Wild Goblimon',
    stats: {
      hp: 105,
      atk: 26,
      def: 14,
      spd: 18,
    },
    lootTable: [
      {
        itemId: 'data_fragment',
        quantity: 1,
        chance: 1,
      },
      {
        itemId: 'dragon_data',
        quantity: 1,
        chance: 0.25,
      },
      {
        itemId: 'beast_data',
        quantity: 1,
        chance: 0.25,
      },
    ],
  },
};

export function getEnemyDefinition(enemyId: EnemyId): EnemyDefinition {
  return ENEMIES_CATALOG[enemyId];
}
