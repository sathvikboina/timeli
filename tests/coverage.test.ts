import { describe, it, expect } from 'vitest';
import { coveredEnd, gapsInRange, isCovered, mergeCoverage } from '../src/domain/coverage';

describe('coverage', () => {
  it('merges overlapping and adjacent ranges', () => {
    expect(
      mergeCoverage([
        { start: 0, end: 10 },
        { start: 5, end: 20 },
        { start: 20, end: 25 },
        { start: 40, end: 45 },
      ]),
    ).toEqual([
      { start: 0, end: 25 },
      { start: 40, end: 45 },
    ]);
  });

  it('finds gaps inside a day', () => {
    expect(gapsInRange(0, 100, [{ start: 20, end: 40 }, { start: 60, end: 80 }])).toEqual([
      { start: 0, end: 20 },
      { start: 40, end: 60 },
      { start: 80, end: 100 },
    ]);
  });

  it('reports the whole range as a gap when nothing was verified', () => {
    expect(gapsInRange(10, 20, [])).toEqual([{ start: 10, end: 20 }]);
  });

  it('clamps to the end of continuous coverage', () => {
    const coverage = [
      { start: 0, end: 50 },
      { start: 90, end: 120 },
    ];
    expect(coveredEnd(10, 120, coverage)).toBe(50);
    expect(coveredEnd(10, 40, coverage)).toBe(40);
    expect(coveredEnd(95, 120, coverage)).toBe(120);
  });

  it('reports uncovered starts honestly', () => {
    expect(coveredEnd(70, 120, [{ start: 0, end: 50 }])).toBe(70);
  });

  it('checks a single instant', () => {
    const c = [{ start: 0, end: 10 }];
    expect(isCovered(5, c)).toBe(true);
    expect(isCovered(10, c)).toBe(false);
    expect(isCovered(5, [])).toBe(false);
  });
});
