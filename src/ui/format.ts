import type { EvolutionStage, StatKey } from '@game/types';

export const STAT_KEYS: readonly StatKey[] = ['hp', 'atk', 'def', 'spd'] as const;

export const STAT_LABELS: Readonly<Record<StatKey, string>> = {
  hp: 'HP',
  atk: 'ATK',
  def: 'DEF',
  spd: 'SPD',
};

export const STAGE_LABELS: Readonly<Record<EvolutionStage, string>> = {
  'in-training': 'In-Training',
  rookie: 'Rookie',
  champion: 'Champion',
};

export function clampProgressPercent(current: number, max: number): number {
  if (!Number.isFinite(current) || !Number.isFinite(max) || max <= 0) {
    return 0;
  }
  const ratio = (current / max) * 100;
  if (ratio <= 0) {
    return 0;
  }
  if (ratio >= 100) {
    return 100;
  }
  return ratio;
}

export function formatSeconds(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return '0.0s';
  }
  return `${(ms / 1000).toFixed(1)}s`;
}

export function formatPercent(chance: number): string {
  if (!Number.isFinite(chance) || chance <= 0) {
    return '0%';
  }
  return `${Math.round(chance * 100)}%`;
}

export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return '0s';
  }

  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
  }
  return `${seconds}s`;
}
