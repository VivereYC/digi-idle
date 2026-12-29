import { restoreRng, type Rng } from '@core/rng';
import {
  COMBAT_CRIT_CHANCE,
  COMBAT_CRIT_MULTIPLIER,
  COMBAT_RESPAWN_MS,
  MIN_ATTACK_INTERVAL_MS,
  getEnemyDefinition,
} from './data';
import { getTotalStats } from './state';
import type {
  CombatDamageRoll,
  CombatEventHandler,
  CombatLootDrop,
  CombatTask,
  EnemyDefinition,
  EnemyId,
  GameState,
  ItemId,
  Stats,
} from './types';

export function createCombatTask(enemyId: EnemyId, wins = 0): CombatTask {
  const enemy = getEnemyDefinition(enemyId);
  return {
    kind: 'combat',
    enemyId,
    phase: 'fighting',
    enemyCurrentHp: enemy.stats.hp,
    playerAttackTimerMs: 0,
    enemyAttackTimerMs: 0,
    respawnRemainingMs: 0,
    wins,
  };
}

export function getAttackIntervalMs(totalSpd: number): number {
  return Math.max(MIN_ATTACK_INTERVAL_MS, Math.round((2.5 - totalSpd * 0.02) * 1000));
}

export function rollCombatDamage(
  attacker: Pick<Stats, 'atk'>,
  defender: Pick<Stats, 'def'>,
  rng: Rng,
): CombatDamageRoll {
  const baseDamage = Math.max(1, attacker.atk - Math.floor(defender.def * 0.5));
  const variance = 0.9 + rng.next() * 0.2;
  const isCrit = rng.chance(COMBAT_CRIT_CHANCE);
  const critMultiplier = isCrit ? COMBAT_CRIT_MULTIPLIER : 1.0;
  const finalDamage = Math.max(1, Math.round(baseDamage * variance * critMultiplier));

  return {
    baseDamage,
    variance,
    isCrit,
    critMultiplier,
    finalDamage,
  };
}

export function rollCombatLoot(
  enemy: EnemyDefinition,
  rng: Rng,
): Readonly<Partial<Record<ItemId, number>>> {
  const drops: Partial<Record<ItemId, number>> = {};

  for (const entry of enemy.lootTable) {
    if (entry.chance >= 1 || rng.chance(entry.chance)) {
      drops[entry.itemId] = (drops[entry.itemId] ?? 0) + entry.quantity;
    }
  }

  return drops;
}

export function stepCombatTick(
  state: GameState,
  tickMs: number,
  onCombatEvent?: CombatEventHandler,
): GameState {
  if (state.activeTask.kind !== 'combat') {
    return state;
  }

  const task = state.activeTask;

  if (task.phase === 'respawning') {
    const nextRespawnRemainingMs = task.respawnRemainingMs - tickMs;
    if (nextRespawnRemainingMs > 0) {
      return {
        ...state,
        activeTask: {
          ...task,
          respawnRemainingMs: nextRespawnRemainingMs,
        },
      };
    }

    return {
      ...state,
      activeTask: createCombatTask(task.enemyId, task.wins),
    };
  }

  const totalStats = getTotalStats(state);
  const enemy = getEnemyDefinition(task.enemyId);
  const playerIntervalMs = getAttackIntervalMs(totalStats.spd);
  const enemyIntervalMs = getAttackIntervalMs(enemy.stats.spd);

  let playerAttackTimerMs = task.playerAttackTimerMs + tickMs;
  let enemyAttackTimerMs = task.enemyAttackTimerMs + tickMs;

  const playerTriggers = playerAttackTimerMs >= playerIntervalMs;
  const enemyTriggers = enemyAttackTimerMs >= enemyIntervalMs;

  if (!playerTriggers && !enemyTriggers) {
    return {
      ...state,
      activeTask: {
        ...task,
        playerAttackTimerMs,
        enemyAttackTimerMs,
      },
    };
  }

  const rng = restoreRng(state.rng);
  let enemyCurrentHp = task.enemyCurrentHp;
  let currentHp = state.currentHp;

  if (playerTriggers) {
    playerAttackTimerMs -= playerIntervalMs;
    const playerRoll = rollCombatDamage(totalStats, enemy.stats, rng);
    enemyCurrentHp = Math.max(0, enemyCurrentHp - playerRoll.finalDamage);

    if (onCombatEvent) {
      onCombatEvent({
        kind: 'player_attack',
        enemyId: task.enemyId,
        damage: playerRoll.finalDamage,
        isCrit: playerRoll.isCrit,
        enemyRemainingHp: enemyCurrentHp,
      });
    }

    if (enemyCurrentHp <= 0) {
      const drops = rollCombatLoot(enemy, rng);
      const nextInventory = { ...state.inventory };
      const lootDrops: CombatLootDrop[] | undefined = onCombatEvent ? [] : undefined;

      for (const [itemId, quantity] of Object.entries(drops) as Array<[ItemId, number]>) {
        nextInventory[itemId] += quantity;
        if (lootDrops) {
          lootDrops.push({ itemId, quantity });
        }
      }

      const nextWins = task.wins + 1;

      if (onCombatEvent && lootDrops) {
        onCombatEvent({
          kind: 'victory',
          enemyId: task.enemyId,
          wins: nextWins,
          lootDrops,
        });
      }

      return {
        ...state,
        currentHp: totalStats.hp,
        inventory: nextInventory,
        rng: rng.getState(),
        activeTask: {
          kind: 'combat',
          enemyId: task.enemyId,
          phase: 'respawning',
          enemyCurrentHp: 0,
          playerAttackTimerMs: 0,
          enemyAttackTimerMs: 0,
          respawnRemainingMs: COMBAT_RESPAWN_MS,
          wins: nextWins,
        },
      };
    }
  }

  if (enemyTriggers) {
    enemyAttackTimerMs -= enemyIntervalMs;
    const enemyRoll = rollCombatDamage(enemy.stats, totalStats, rng);
    currentHp = Math.max(0, currentHp - enemyRoll.finalDamage);

    if (onCombatEvent) {
      onCombatEvent({
        kind: 'enemy_attack',
        enemyId: task.enemyId,
        damage: enemyRoll.finalDamage,
        isCrit: enemyRoll.isCrit,
        playerRemainingHp: currentHp,
      });
    }

    if (currentHp <= 0) {
      if (onCombatEvent) {
        onCombatEvent({
          kind: 'defeat',
          enemyId: task.enemyId,
        });
      }

      return {
        ...state,
        currentHp: totalStats.hp,
        activeTask: { kind: 'idle' },
        rng: rng.getState(),
      };
    }
  }

  return {
    ...state,
    currentHp,
    rng: rng.getState(),
    activeTask: {
      ...task,
      enemyCurrentHp,
      playerAttackTimerMs,
      enemyAttackTimerMs,
    },
  };
}
