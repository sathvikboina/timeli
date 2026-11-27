import { DAY_MS, HOUR_MS, MINUTE_MS } from './time';

export interface TimeWindow {
  start: number;
  end: number;
}

/** Full day, 2h, 30m, 5m per screen width. */
export const ZOOM_SPANS: number[] = [24 * HOUR_MS, 2 * HOUR_MS, 30 * MINUTE_MS, 5 * MINUTE_MS];

export const MIN_SPAN_MS = MINUTE_MS;

export function spanOf(w: TimeWindow): number {
  return w.end - w.start;
}

export function clampWindow(
  w: TimeWindow,
  bounds: TimeWindow,
  minSpan = MIN_SPAN_MS,
): TimeWindow {
  const span = Math.max(minSpan, Math.min(spanOf(w), spanOf(bounds)));
  let start = w.start;
  if (start + span > bounds.end) start = bounds.end - span;
  if (start < bounds.start) start = bounds.start;
  return { start, end: start + span };
}

/** Zoom keeping `anchor` (a timestamp) pinned to its current screen position. */
export function zoomAt(
  w: TimeWindow,
  bounds: TimeWindow,
  anchor: number,
  nextSpan: number,
): TimeWindow {
  const span = spanOf(w) || 1;
  const ratio = (anchor - w.start) / span;
  const clampedSpan = Math.max(MIN_SPAN_MS, Math.min(nextSpan, spanOf(bounds)));
  const start = anchor - ratio * clampedSpan;
  return clampWindow({ start, end: start + clampedSpan }, bounds);
}

export function zoomIn(w: TimeWindow, bounds: TimeWindow): TimeWindow {
  const span = spanOf(w);
  const next = ZOOM_SPANS.find((s) => s < span - 1) ?? MIN_SPAN_MS;
  return zoomAt(w, bounds, w.start + span / 2, next);
}

export function zoomOut(w: TimeWindow, bounds: TimeWindow): TimeWindow {
  const span = spanOf(w);
  const next = ZOOM_SPANS.find((s) => s > span + 1) ?? spanOf(bounds);
  return zoomAt(w, bounds, w.start + span / 2, next);
}

export function panBy(w: TimeWindow, bounds: TimeWindow, deltaMs: number): TimeWindow {
  return clampWindow({ start: w.start + deltaMs, end: w.end + deltaMs }, bounds);
}

export function timeToX(t: number, w: TimeWindow, width: number): number {
  if (w.end === w.start) return 0;
  return ((t - w.start) / (w.end - w.start)) * width;
}

export function xToTime(x: number, w: TimeWindow, width: number): number {
  if (width <= 0) return w.start;
  return w.start + (x / width) * (w.end - w.start);
}

/** Human-friendly tick spacing for the visible span. */
export function tickStep(spanMs: number): number {
  if (spanMs <= 10 * MINUTE_MS) return MINUTE_MS;
  if (spanMs <= 45 * MINUTE_MS) return 5 * MINUTE_MS;
  if (spanMs <= 2 * HOUR_MS) return 15 * MINUTE_MS;
  if (spanMs <= 6 * HOUR_MS) return 30 * MINUTE_MS;
  if (spanMs <= 12 * HOUR_MS) return HOUR_MS;
  return 2 * HOUR_MS;
}

/** First aligned tick at or after `start`, aligned to `origin` (default epoch). */
export function firstTick(start: number, step: number, origin = 0): number {
  const offset = (((start - origin) % step) + step) % step;
  return offset === 0 ? start : start + (step - offset);
}

/** A tick can show a label when there is room for roughly 6 characters. */
export function shouldLabelTicks(spanMs: number, widthPx: number, pxPerChar = 7): boolean {
  const step = tickStep(spanMs);
  const tickCount = spanMs / step;
  if (tickCount <= 0) return true;
  const pxPerTick = widthPx / tickCount;
  return pxPerTick >= pxPerChar * 5.5;
}

export function defaultWindowForDay(dayStart: number): TimeWindow {
  return { start: dayStart, end: dayStart + DAY_MS };
}
