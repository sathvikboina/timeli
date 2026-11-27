import { describe, it, expect } from 'vitest';
import { buildExport, parseExport } from '../src/domain/exportFormat';
import { DEFAULT_SETTINGS } from '../src/domain/types';
import type { RawUsageEvent, Session, SyncState } from '../src/domain/types';
import { clipSessions } from '../src/domain/split';
import { summarize } from '../src/domain/summary';
import { startOfLocalDay, dayKeyOf } from '../src/domain/time';

const BASE = new Date(2026, 2, 14, 9, 0).getTime();

const sessions: Session[] = [
  {
    id: 'abc',
    packageName: 'app.a',
    appLabel: 'App A',
    isSystem: false,
    start: BASE,
    end: BASE + 30 * 60_000,
    durationMs: 30 * 60_000,
    dayKey: dayKeyOf(BASE),
  },
];

const events: RawUsageEvent[] = [
  { packageName: 'app.a', kind: 'foreground', timestamp: BASE },
  { packageName: 'app.a', kind: 'stopped', timestamp: BASE + 30 * 60_000 },
];

const syncState: SyncState = {
  lastEventTimestamp: BASE + 60 * 60_000,
  lastSyncAt: BASE + 60 * 60_000,
  coverage: [{ start: BASE - 3600_000, end: BASE + 3600_000 }],
  open: null,
};

describe('export / import', () => {
  it('round-trips a backup', () => {
    const exported = buildExport({
      sessions,
      events,
      syncState,
      settings: DEFAULT_SETTINGS,
      now: BASE,
    });
    const parsed = parseExport(JSON.stringify(exported));
    expect(parsed.sessions).toHaveLength(1);
    expect(parsed.sessions[0].durationMs).toBe(30 * 60_000);
    expect(parsed.events).toEqual(events);
    expect(parsed.syncState.coverage).toEqual(syncState.coverage);
  });

  it('rejects a file that is not a Timely backup', () => {
    expect(() => parseExport('{"hello":1}')).toThrow(/not a Timely backup/);
    expect(() => parseExport('not json')).toThrow(/valid JSON/);
  });

  it('drops malformed rows instead of crashing', () => {
    const parsed = parseExport(
      JSON.stringify({
        kind: 'timely-backup',
        version: 1,
        sessions: [{ id: 'x', packageName: 'p', start: 10, end: 5 }],
        events: [{ packageName: 'p', kind: 'foreground', timestamp: 1 }, { nope: true }],
      }),
    );
    expect(parsed.sessions).toHaveLength(0);
    expect(parsed.events).toHaveLength(1);
  });
});

describe('midnight clipping', () => {
  it('splits only at render time and keeps the stored session whole', () => {
    const dayStart = startOfLocalDay(BASE);
    const nextDay = new Date(dayStart);
    nextDay.setDate(nextDay.getDate() + 1);

    const lateStart = new Date(dayStart);
    lateStart.setHours(23, 40, 0, 0);
    const longSession: Session = {
      id: 'late',
      packageName: 'app.b',
      appLabel: 'App B',
      isSystem: false,
      start: lateStart.getTime(),
      end: nextDay.getTime() + 40 * 60_000,
      durationMs: nextDay.getTime() + 40 * 60_000 - lateStart.getTime(),
      dayKey: dayKeyOf(lateStart.getTime()),
    };

    const first = clipSessions([longSession], dayStart, nextDay.getTime());
    const second = clipSessions([longSession], nextDay.getTime(), nextDay.getTime() + 86_400_000);

    expect(first).toHaveLength(1);
    expect(first[0].durationMs).toBe(20 * 60_000);
    expect(second).toHaveLength(1);
    expect(second[0].durationMs).toBe(40 * 60_000);
    // original untouched
    expect(longSession.durationMs).toBe(60 * 60_000);
  });
});

describe('summary', () => {
  it('totals time, counts sessions and sorts apps', () => {
    const other: Session = {
      ...sessions[0],
      id: 'def',
      packageName: 'app.b',
      appLabel: 'App B',
      start: BASE + 60 * 60_000,
      end: BASE + 90 * 60_000,
      durationMs: 30 * 60_000,
    };
    const s = summarize([sessions[0], other, { ...other, id: 'ghi', start: BASE + 120 * 60_000 }]);
    expect(s.totalMs).toBe(90 * 60_000);
    expect(s.sessionCount).toBe(3);
    expect(s.appCount).toBe(2);
    expect(s.apps[0].durationMs).toBe(60 * 60_000);
  });
});
