import { describe, expect, it } from 'vitest';
import type { CombatEvent } from '@game/index';
import {
  MAX_COMBAT_LOG_ENTRIES,
  appendCombatLogEntries,
  formatCombatEvent,
  type CombatLogEntry,
} from '../../src/ui/combatLog';

describe('ui/combatLog formatting', () => {
  it('formats normal and critical player attacks', () => {
    const hit = formatCombatEvent(
      {
        kind: 'player_attack',
        enemyId: 'goblimon',
        damage: 24,
        isCrit: false,
        enemyRemainingHp: 81,
      },
      'Agumon',
      1,
    );

    expect(hit).toEqual({
      id: 1,
      kind: 'player_attack',
      tone: 'player_hit',
      isCrit: false,
      message: 'Agumon hits Wild Goblimon for 24 dmg',
      detail: '81 HP left',
    });

    const crit = formatCombatEvent(
      {
        kind: 'player_attack',
        enemyId: 'goblimon',
        damage: 42,
        isCrit: true,
        enemyRemainingHp: 39,
      },
      'Greymon',
      2,
    );

    expect(crit).toEqual({
      id: 2,
      kind: 'player_attack',
      tone: 'player_crit',
      isCrit: true,
      message: 'Greymon hits Wild Goblimon for 42 dmg',
      detail: '39 HP left',
    });
  });

  it('formats normal and critical enemy attacks', () => {
    const hit = formatCombatEvent(
      {
        kind: 'enemy_attack',
        enemyId: 'goblimon',
        damage: 18,
        isCrit: false,
        playerRemainingHp: 62,
      },
      'Agumon',
      3,
    );

    expect(hit.tone).toBe('enemy_hit');
    expect(hit.isCrit).toBe(false);
    expect(hit.message).toBe('Wild Goblimon hits Agumon for 18 dmg');
    expect(hit.detail).toBe('62 HP left');

    const crit = formatCombatEvent(
      {
        kind: 'enemy_attack',
        enemyId: 'goblimon',
        damage: 29,
        isCrit: true,
        playerRemainingHp: 0,
      },
      'Agumon',
      4,
    );

    expect(crit.tone).toBe('enemy_crit');
    expect(crit.isCrit).toBe(true);
    expect(crit.detail).toBe('0 HP left');
  });

  it('formats victory with single and multiple loot drops', () => {
    const singleDrop = formatCombatEvent(
      {
        kind: 'victory',
        enemyId: 'goblimon',
        wins: 1,
        lootDrops: [{ itemId: 'data_fragment', quantity: 1 }],
      },
      'Agumon',
      5,
    );

    expect(singleDrop).toEqual({
      id: 5,
      kind: 'victory',
      tone: 'victory',
      isCrit: false,
      message: 'Victory! Defeated Wild Goblimon (Win #1)',
      detail: '+1 Data Fragment',
    });

    const multiDrop = formatCombatEvent(
      {
        kind: 'victory',
        enemyId: 'goblimon',
        wins: 7,
        lootDrops: [
          { itemId: 'data_fragment', quantity: 1 },
          { itemId: 'dragon_data', quantity: 1 },
          { itemId: 'beast_data', quantity: 1 },
        ],
      },
      'Greymon',
      6,
    );

    expect(multiDrop.message).toBe('Victory! Defeated Wild Goblimon (Win #7)');
    expect(multiDrop.detail).toBe('+1 Data Fragment, +1 Dragon Data, +1 Beast Data');
  });

  it('formats defeat as a safe retreat to Idle', () => {
    const retreat = formatCombatEvent(
      {
        kind: 'defeat',
        enemyId: 'goblimon',
      },
      'Agumon',
      7,
    );

    expect(retreat).toEqual({
      id: 7,
      kind: 'defeat',
      tone: 'defeat',
      isCrit: false,
      message: 'Agumon fell to Wild Goblimon — safe retreat to Idle',
      detail: 'HP restored',
    });
  });
});

describe('ui/combatLog ring buffer', () => {
  function makeEntry(id: number): CombatLogEntry {
    const event: CombatEvent = {
      kind: 'player_attack',
      enemyId: 'goblimon',
      damage: 10,
      isCrit: false,
      enemyRemainingHp: 95,
    };
    return formatCombatEvent(event, 'Agumon', id);
  }

  it('caps the log at MAX_COMBAT_LOG_ENTRIES (80) and evicts oldest entries', () => {
    expect(MAX_COMBAT_LOG_ENTRIES).toBe(80);

    let log: CombatLogEntry[] = [];
    for (let id = 1; id <= 105; id += 1) {
      log = appendCombatLogEntries(log, [makeEntry(id)]);
    }

    expect(log).toHaveLength(80);
    expect(log[0]?.id).toBe(26);
    expect(log[log.length - 1]?.id).toBe(105);
  });

  it('handles incoming batches larger than the cap cleanly', () => {
    const existing = [makeEntry(1), makeEntry(2)];
    const largeBatch = Array.from({ length: 120 }, (_, i) => makeEntry(i + 3));

    const result = appendCombatLogEntries(existing, largeBatch, 80);

    expect(result).toHaveLength(80);
    expect(result[0]?.id).toBe(43);
    expect(result[result.length - 1]?.id).toBe(122);
  });

  it('handles empty incoming arrays and zero cap safely', () => {
    const existing = [makeEntry(1), makeEntry(2), makeEntry(3)];
    expect(appendCombatLogEntries(existing, [], 80)).toEqual(existing);
    expect(appendCombatLogEntries(existing, [makeEntry(4)], 0)).toEqual([]);
  });
});
