import type {
  CoverageRange,
  OpenSession,
  RawUsageEvent,
  Session,
} from './types';
import { coveredEnd } from './coverage';
import { dayKeyOf } from './time';

/** After this long with no closing event, an open session is finalized. */
export const STALE_OPEN_MS = 12 * 3_600_000;

export interface BuildOptions {
  /** Session left open by the previous sync. */
  open?: OpenSession | null;
  /** Verified ranges; used to avoid inventing time across gaps. */
  coverage?: CoverageRange[];
  now: number;
  labels?: Record<string, string>;
  isSystem?: Record<string, boolean>;
}

export interface BuildResult {
  sessions: Session[];
  open: OpenSession | null;
}

export function eventKey(e: RawUsageEvent): string {
  return `${e.packageName}|${e.kind}|${e.timestamp}`;
}

/** Stable 32-bit FNV-1a hash, used to build deterministic ids. */
export function hashId(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * Deterministic id: rebuilding the same session always yields the same id, so
 * re-running a sync is idempotent instead of duplicating rows.
 */
export function sessionId(packageName: string, start: number, end: number): string {
  return `${hashId(`${packageName}|${start}|${end}`)}-${start.toString(36)}`;
}

export function dedupeAndSortEvents(events: RawUsageEvent[]): RawUsageEvent[] {
  const seen = new Set<string>();
  const out: RawUsageEvent[] = [];
  for (const e of events) {
    if (!Number.isFinite(e.timestamp)) continue;
    const key = eventKey(e);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(e);
  }
  // Stable sort by timestamp; Array#sort is stable in ES2019+.
  out.sort((a, b) => a.timestamp - b.timestamp);
  return out;
}

function makeSession(
  packageName: string,
  start: number,
  end: number,
  labels: Record<string, string> | undefined,
  system: Record<string, boolean> | undefined,
): Session | null {
  if (!(end > start)) return null;
  return {
    id: sessionId(packageName, start, end),
    packageName,
    appLabel: labels?.[packageName] ?? packageName,
    isSystem: system?.[packageName] ?? false,
    start,
    end,
    durationMs: end - start,
    dayKey: dayKeyOf(start),
  };
}

/**
 * Turn raw events into sessions.
 *
 * Rules:
 *  1. foreground opens a session; foreground of another app closes the current
 *     one at that instant.
 *  2. foreground of the same app continues the session (unlock, dialog dismiss).
 *  3. background alone never closes (activation churn, dialogs, PiP).
 *  4. stopped / screenOff / lock / shutdown close the current session.
 *  5. a session still open at the end is returned as `open`, unless it is stale
 *     (no closing event for STALE_OPEN_MS), in which case it is finalized at
 *     the end of verified coverage and no fake time is invented.
 */
export function buildSessions(events: RawUsageEvent[], opts: BuildOptions): BuildResult {
  const sorted = dedupeAndSortEvents(events);
  const { coverage, now, labels, isSystem } = opts;
  const sessions: Session[] = [];

  let current: OpenSession | null = opts.open ? { ...opts.open } : null;

  const close = (end: number): void => {
    if (!current) return;
    const capped = coverage ? coveredEnd(current.start, end, coverage) : end;
    const s = makeSession(current.packageName, current.start, capped, labels, isSystem);
    if (s) sessions.push(s);
    current = null;
  };

  for (const e of sorted) {
    switch (e.kind) {
      case 'foreground': {
        if (current) {
          if (current.packageName === e.packageName) {
            current.lastEventTs = Math.max(current.lastEventTs, e.timestamp);
            break;
          }
          close(e.timestamp);
        }
        current = {
          packageName: e.packageName,
          appLabel: labels?.[e.packageName] ?? e.packageName,
          isSystem: isSystem?.[e.packageName] ?? false,
          start: e.timestamp,
          lastEventTs: e.timestamp,
        };
        break;
      }
      case 'background': {
        if (current && current.packageName === e.packageName) {
          current.lastEventTs = Math.max(current.lastEventTs, e.timestamp);
        }
        break;
      }
      case 'stopped': {
        if (current && current.packageName === e.packageName) close(e.timestamp);
        break;
      }
      case 'screenOff':
      case 'lock':
      case 'shutdown': {
        close(e.timestamp);
        break;
      }
      default:
        // screenOn / unlock / boot / other do not start or end usage.
        break;
    }
  }

  if (current) {
    const age = now - current.start;
    if (age > STALE_OPEN_MS) {
      // We never saw it end. Trust verified coverage only, never `now`.
      const end = coverage
        ? Math.max(current.lastEventTs, coveredEnd(current.start, now, coverage))
        : current.lastEventTs;
      const s = makeSession(current.packageName, current.start, end, labels, isSystem);
      if (s) sessions.push(s);
      current = null;
    }
  }

  return { sessions, open: current };
}
