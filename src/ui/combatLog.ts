import { getEnemyDefinition, getItemDefinition, type CombatEvent } from '@game/index';

export const MAX_COMBAT_LOG_ENTRIES = 80;

export type CombatLogTone =
  | 'player_hit'
  | 'player_crit'
  | 'enemy_hit'
  | 'enemy_crit'
  | 'victory'
  | 'defeat';

export interface CombatLogEntry {
  readonly id: number;
  readonly kind: CombatEvent['kind'];
  readonly tone: CombatLogTone;
  readonly isCrit: boolean;
  readonly message: string;
  readonly detail?: string;
}

export function formatCombatEvent(
  event: CombatEvent,
  speciesName: string,
  id: number,
): CombatLogEntry {
  const enemyName = getEnemyDefinition(event.enemyId).name;

  switch (event.kind) {
    case 'player_attack':
      return {
        id,
        kind: event.kind,
        tone: event.isCrit ? 'player_crit' : 'player_hit',
        isCrit: event.isCrit,
        message: `${speciesName} hits ${enemyName} for ${event.damage} dmg`,
        detail: `${event.enemyRemainingHp} HP left`,
      };
    case 'enemy_attack':
      return {
        id,
        kind: event.kind,
        tone: event.isCrit ? 'enemy_crit' : 'enemy_hit',
        isCrit: event.isCrit,
        message: `${enemyName} hits ${speciesName} for ${event.damage} dmg`,
        detail: `${event.playerRemainingHp} HP left`,
      };
    case 'victory': {
      const lootSummary = event.lootDrops
        .map((drop) => `+${drop.quantity} ${getItemDefinition(drop.itemId).name}`)
        .join(', ');
      return {
        id,
        kind: event.kind,
        tone: 'victory',
        isCrit: false,
        message: `Victory! Defeated ${enemyName} (Win #${event.wins})`,
        detail: lootSummary.length > 0 ? lootSummary : undefined,
      };
    }
    case 'defeat':
      return {
        id,
        kind: event.kind,
        tone: 'defeat',
        isCrit: false,
        message: `${speciesName} fell to ${enemyName} — safe retreat to Idle`,
        detail: 'HP restored',
      };
  }
}

export function appendCombatLogEntries(
  existing: readonly CombatLogEntry[],
  incoming: readonly CombatLogEntry[],
  maxEntries: number = MAX_COMBAT_LOG_ENTRIES,
): CombatLogEntry[] {
  const cap = Math.max(0, Math.floor(maxEntries));
  if (cap === 0) {
    return [];
  }
  if (incoming.length === 0) {
    return existing.length <= cap ? [...existing] : existing.slice(existing.length - cap);
  }
  if (incoming.length >= cap) {
    return incoming.slice(incoming.length - cap);
  }
  const combined = [...existing, ...incoming];
  return combined.length <= cap ? combined : combined.slice(combined.length - cap);
}
