import type { CoverageRange } from './types';

/** Merge overlapping/adjacent coverage ranges into a minimal sorted set. */
export function mergeCoverage(ranges: CoverageRange[]): CoverageRange[] {
  const sorted = ranges
    .filter((r) => Number.isFinite(r.start) && Number.isFinite(r.end) && r.end > r.start)
    .sort((a, b) => a.start - b.start);
  const out: CoverageRange[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r.start <= last.end) {
      last.end = Math.max(last.end, r.end);
    } else {
      out.push({ start: r.start, end: r.end });
    }
  }
  return out;
}

/**
 * How far we can honestly extend a span that starts at `start`, given the
 * ranges we have actually verified. Returns `end` when fully covered.
 */
export function coveredEnd(
  start: number,
  end: number,
  ranges: CoverageRange[] | undefined,
): number {
  if (!ranges || ranges.length === 0) return end;
  let reach = start;
  for (const r of mergeCoverage(ranges)) {
    if (r.end <= reach) continue;
    if (r.start > reach) break;
    reach = Math.max(reach, Math.min(r.end, end));
    if (reach >= end) return end;
  }
  return reach;
}

export function isCovered(ts: number, ranges: CoverageRange[] | undefined): boolean {
  if (!ranges || ranges.length === 0) return false;
  return mergeCoverage(ranges).some((r) => ts >= r.start && ts < r.end);
}

/** Complement of the coverage inside [start, end). */
export function gapsInRange(
  start: number,
  end: number,
  ranges: CoverageRange[] | undefined,
): CoverageRange[] {
  if (end <= start) return [];
  const merged = mergeCoverage(ranges ?? []).filter((r) => r.end > start && r.start < end);
  if (merged.length === 0) return [{ start, end }];
  const gaps: CoverageRange[] = [];
  let cursor = start;
  for (const r of merged) {
    const rs = Math.max(r.start, start);
    const re = Math.min(r.end, end);
    if (rs > cursor) gaps.push({ start: cursor, end: rs });
    cursor = Math.max(cursor, re);
  }
  if (cursor < end) gaps.push({ start: cursor, end });
  return gaps;
}

export function totalCoverageMs(ranges: CoverageRange[]): number {
  return mergeCoverage(ranges).reduce((sum, r) => sum + (r.end - r.start), 0);
}
