import type { Session } from './types';
import { dayKeyOf, startOfLocalDay } from './time';

/**
 * Clip a stored session to a range. Sessions are stored whole and only split
 * for display, which keeps storage, dedupe and summaries simple.
 */
export function clipSession(s: Session, start: number, end: number): Session | null {
  const a = Math.max(s.start, start);
  const b = Math.min(s.end, end);
  if (b <= a) return null;
  if (a === s.start && b === s.end) return s;
  return {
    ...s,
    id: `${s.id}:${a}`,
    start: a,
    end: b,
    durationMs: b - a,
    dayKey: dayKeyOf(a),
  };
}

export function clipSessions(sessions: Session[], start: number, end: number): Session[] {
  const out: Session[] = [];
  for (const s of sessions) {
    const clipped = clipSession(s, start, end);
    if (clipped) out.push(clipped);
  }
  return out;
}

/** Day bounds (local midnight to next local midnight) for a day key or instant. */
export function dayBounds(instant: number): { start: number; end: number } {
  const start = startOfLocalDay(instant);
  const d = new Date(start);
  d.setDate(d.getDate() + 1);
  return { start, end: d.getTime() };
}
