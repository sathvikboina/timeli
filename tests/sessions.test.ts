import { describe, it, expect } from 'vitest';
import { buildSessions, dedupeAndSortEvents, sessionId } from '../src/domain/sessions';
import type { RawUsageEvent } from '../src/domain/types';

const BASE = new Date(2026, 4, 12, 8, 0, 0, 0).getTime();
const min = (n: number) => n * 60_000;

function ev(packageName: string, kind: RawUsageEvent['kind'], offsetMin: number): RawUsageEvent {
  return { packageName, kind, timestamp: BASE + min(offsetMin) };
}

const labels = { 'app.a': 'App A', 'app.b': 'App B' };

describe('buildSessions', () => {
  it('opens a session on foreground and closes it when another app comes forward', () => {
    const { sessions, open } = buildSessions(
      [ev('app.a', 'foreground', 0), ev('app.b', 'foreground', 10)],
      { now: BASE + min(20), labels },
    );
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      packageName: 'app.a',
      appLabel: 'App A',
      start: BASE,
      end: BASE + min(10),
      durationMs: min(10),
    });
    expect(open?.packageName).toBe('app.b');
  });

  it('treats pause/resume of the same app as one continuous session (dialogs, PiP)', () => {
    const { sessions } = buildSessions(
      [
        ev('app.a', 'foreground', 0),
        ev('app.a', 'background', 3),
        ev('app.a', 'foreground', 4),
        ev('app.b', 'foreground', 10),
      ],
      { now: BASE + min(20) },
    );
    expect(sessions).toHaveLength(1);
    expect(sessions[0].end).toBe(BASE + min(10));
  });

  it('ignores orphan background events', () => {
    const { sessions, open } = buildSessions([ev('app.a', 'background', 0)], {
      now: BASE + min(5),
    });
    expect(sessions).toHaveLength(0);
    expect(open).toBeNull();
  });

  it('closes a session on screen off', () => {
    const { sessions } = buildSessions(
      [
        ev('app.a', 'foreground', 0),
        ev('app.a', 'screenOff', 5),
        ev('app.a', 'foreground', 10),
        ev('app.b', 'foreground', 15),
      ],
      { now: BASE + min(20) },
    );
    expect(sessions.map((s) => [s.packageName, s.start - BASE, s.end - BASE])).toEqual([
      ['app.a', 0, min(5)],
      ['app.a', min(10), min(15)],
    ]);
  });

  it('closes on stop, lock and shutdown', () => {
    const cases: Array<RawUsageEvent['kind']> = ['stopped', 'lock', 'shutdown'];
    for (const kind of cases) {
      const { sessions } = buildSessions(
        [ev('app.a', 'foreground', 0), ev('app.a', kind, 4)],
        { now: BASE + min(10) },
      );
      expect(sessions).toHaveLength(1);
      expect(sessions[0].end).toBe(BASE + min(4));
    }
  });

  it('dedupes and sorts out-of-order events', () => {
    const events = [
      ev('app.a', 'foreground', 10),
      ev('app.a', 'foreground', 0),
      ev('app.a', 'foreground', 0), // duplicate
      ev('app.b', 'foreground', 5),
    ];
    const sorted = dedupeAndSortEvents(events);
    expect(sorted.map((e) => e.timestamp - BASE)).toEqual([0, min(5), min(10)]);
    const { sessions } = buildSessions(events, { now: BASE + min(20) });
    expect(sessions.map((s) => s.packageName)).toEqual(['app.a', 'app.b']);
  });

  it('returns a still-open session instead of inventing an end', () => {
    const now = BASE + min(30);
    const { sessions, open } = buildSessions([ev('app.a', 'foreground', 25)], { now });
    expect(sessions).toHaveLength(0);
    expect(open?.start).toBe(BASE + min(25));
  });

  it('finalizes a stale open session at the end of verified coverage, not at now', () => {
    const start = BASE;
    const coverage = [{ start: BASE - min(60), end: BASE + min(60) }];
    const { sessions, open } = buildSessions([], {
      now: BASE + min(60 * 24 * 3),
      coverage,
      open: { packageName: 'app.a', appLabel: 'App A', isSystem: false, start, lastEventTs: start },
    });
    expect(open).toBeNull();
    expect(sessions).toHaveLength(1);
    // Clamped to the last verified instant, not three days later.
    expect(sessions[0].end).toBe(BASE + min(60));
  });

  it('does not extend a session across an unverified gap', () => {
    const coverage = [
      { start: BASE - min(10), end: BASE + min(1) },
      { start: BASE + min(60 * 24), end: BASE + min(60 * 25) },
    ];
    const { sessions } = buildSessions(
      [ev('app.a', 'foreground', 0), { packageName: 'app.b', kind: 'foreground', timestamp: BASE + min(60 * 24 + 5) }],
      { now: BASE + min(60 * 25), coverage },
    );
    expect(sessions[0].end).toBe(BASE + min(1));
    expect(sessions[0].durationMs).toBe(min(1));
  });

  it('produces deterministic ids so rebuilds are idempotent', () => {
    const a = sessionId('app.a', 1000, 2000);
    const b = sessionId('app.a', 1000, 2000);
    expect(a).toBe(b);
    expect(sessionId('app.a', 1000, 2001)).not.toBe(a);
  });

  it('pads/rounds no negative durations', () => {
    const { sessions } = buildSessions(
      [ev('app.a', 'foreground', 0), ev('app.a', 'stopped', 0)],
      { now: BASE + min(1) },
    );
    expect(sessions).toHaveLength(0);
  });
});
