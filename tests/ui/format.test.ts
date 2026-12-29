import { describe, expect, it } from 'vitest';
import {
  clampProgressPercent,
  formatDurationMs,
  formatPercent,
  formatSeconds,
} from '../../src/ui/format';

describe('ui/format', () => {
  it('clamps progress percentages safely into [0, 100]', () => {
    expect(clampProgressPercent(0, 100)).toBe(0);
    expect(clampProgressPercent(50, 200)).toBe(25);
    expect(clampProgressPercent(150, 100)).toBe(100);
    expect(clampProgressPercent(-10, 100)).toBe(0);
    expect(clampProgressPercent(10, 0)).toBe(0);
    expect(clampProgressPercent(Number.NaN, 100)).toBe(0);
  });

  it('formats seconds and percentages cleanly', () => {
    expect(formatSeconds(0)).toBe('0.0s');
    expect(formatSeconds(1500)).toBe('1.5s');
    expect(formatSeconds(3000)).toBe('3.0s');
    expect(formatPercent(0.1)).toBe('10%');
    expect(formatPercent(0.25)).toBe('25%');
    expect(formatPercent(1)).toBe('100%');
  });

  it('formats durations across seconds, minutes, and hours', () => {
    expect(formatDurationMs(0)).toBe('0s');
    expect(formatDurationMs(5_000)).toBe('5s');
    expect(formatDurationMs(125_000)).toBe('2m 05s');
    expect(formatDurationMs(3_665_000)).toBe('1h 01m 05s');
    expect(formatDurationMs(86_400_000)).toBe('24h 00m 00s');
  });
});
