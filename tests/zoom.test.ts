import { describe, it, expect } from 'vitest';
import {
  clampWindow,
  firstTick,
  panBy,
  tickStep,
  timeToX,
  xToTime,
  zoomAt,
  zoomIn,
  zoomOut,
} from '../src/domain/zoom';
import { HOUR_MS, MINUTE_MS } from '../src/domain/time';

const bounds = { start: 0, end: 24 * HOUR_MS };

describe('zoom', () => {
  it('round-trips time and pixels', () => {
    const win = { start: HOUR_MS, end: 3 * HOUR_MS };
    expect(timeToX(xToTime(123, win, 360), win, 360)).toBeCloseTo(123, 6);
  });

  it('keeps the anchor point pinned while zooming', () => {
    const win = { start: 0, end: 24 * HOUR_MS };
    const anchor = 6 * HOUR_MS;
    const before = timeToX(anchor, win, 400);
    const next = zoomAt(win, bounds, anchor, 2 * HOUR_MS);
    const after = timeToX(anchor, next, 400);
    expect(after).toBeCloseTo(before, 4);
    expect(next.end - next.start).toBe(2 * HOUR_MS);
  });

  it('does not zoom out past the day bounds', () => {
    const win = { start: HOUR_MS, end: 2 * HOUR_MS };
    const out = zoomOut(win, bounds);
    expect(out.end - out.start).toBeLessThanOrEqual(24 * HOUR_MS);
    expect(out.start).toBeGreaterThanOrEqual(bounds.start);
    expect(out.end).toBeLessThanOrEqual(bounds.end);
  });

  it('clamps window into bounds', () => {
    expect(clampWindow({ start: -HOUR_MS, end: 2 * HOUR_MS }, bounds)).toEqual({
      start: 0,
      end: 3 * HOUR_MS,
    });
    expect(clampWindow({ start: 23 * HOUR_MS, end: 26 * HOUR_MS }, bounds)).toEqual({
      start: 21 * HOUR_MS,
      end: 24 * HOUR_MS,
    });
  });

  it('does not pan a full-day window', () => {
    expect(panBy({ start: 0, end: 24 * HOUR_MS }, bounds, 5 * HOUR_MS)).toEqual(bounds);
  });

  it('steps through the fixed zoom levels', () => {
    let win = { start: 0, end: 24 * HOUR_MS };
    win = zoomIn(win, bounds);
    expect(win.end - win.start).toBe(2 * HOUR_MS);
    win = zoomIn(win, bounds);
    expect(win.end - win.start).toBe(30 * MINUTE_MS);
    win = zoomIn(win, bounds);
    expect(win.end - win.start).toBe(5 * MINUTE_MS);
  });

  it('chooses sensible ticks and alignment', () => {
    expect(tickStep(5 * MINUTE_MS)).toBe(MINUTE_MS);
    expect(tickStep(24 * HOUR_MS)).toBe(2 * HOUR_MS);
    expect(firstTick(7 * MINUTE_MS, 5 * MINUTE_MS)).toBe(10 * MINUTE_MS);
    expect(firstTick(10 * MINUTE_MS, 5 * MINUTE_MS)).toBe(10 * MINUTE_MS);
  });
});
