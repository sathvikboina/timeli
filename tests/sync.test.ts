import { describe, it, expect } from 'vitest';
import { MemoryRepository } from '../src/repository/memoryRepository';
import { runSync } from '../src/sync/sync';
import type { UsageBridge } from '../src/bridge/usage';
import type { RawUsageEvent } from '../src/domain/types';

const BASE = new Date(2026, 5, 1, 9, 0).getTime();
const min = (n: number) => n * 60_000;

function makeBridge(events: RawUsageEvent[]): UsageBridge {
  return {
    isNative: () => true,
    hasPermission: async () => true,
    openPermissionSettings: async () => {},
    getEvents: async (since, until) =>
      events
        .filter((e) => e.timestamp >= since && e.timestamp <= until)
        .sort((a, b) => a.timestamp - b.timestamp),
    getAppInfo: async (packages) =>
      packages.map((p) => ({ packageName: p, label: p.toUpperCase(), isSystem: false })),
  };
}

const ev = (pkg: string, kind: RawUsageEvent['kind'], t: number): RawUsageEvent => ({
  packageName: pkg,
  kind,
  timestamp: t,
});

describe('sync', () => {
  it('re-reads the overlap without duplicating sessions or events', async () => {
    const repo = new MemoryRepository();
    const bridge = makeBridge([
      ev('app.a', 'foreground', BASE),
      ev('app.b', 'foreground', BASE + min(10)),
      ev('app.b', 'stopped', BASE + min(25)),
    ]);

    // First open: 20 minutes in.
    await runSync({ bridge, repo, now: () => BASE + min(20) });
    let sessions = await repo.getAllSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].packageName).toBe('app.a');
    let state = await repo.getSyncState();
    expect(state.open?.packageName).toBe('app.b');

    // Second open: 10 minutes later; the 1h overlap returns everything again.
    await runSync({ bridge, repo, now: () => BASE + min(30) });
    sessions = await repo.getAllSessions();
    state = await repo.getSyncState();

    expect(sessions).toHaveLength(2);
    const b = sessions.find((s) => s.packageName === 'app.b')!;
    expect(b.start).toBe(BASE + min(10));
    expect(b.end).toBe(BASE + min(25));
    expect(state.open).toBeNull();
    // coverage is stitched, not duplicated
    expect(state.coverage).toHaveLength(1);
  });

  it('rebuilds an already-open session when its closing event finally arrives', async () => {
    const repo = new MemoryRepository();
    const bridge = makeBridge([
      ev('app.a', 'foreground', BASE),
      ev('app.a', 'screenOff', BASE + min(40)),
    ]);

    await runSync({ bridge, repo, now: () => BASE + min(10) });
    expect((await repo.getSyncState()).open?.packageName).toBe('app.a');
    expect(await repo.getAllSessions()).toHaveLength(0);

    await runSync({ bridge, repo, now: () => BASE + min(50) });
    const sessions = await repo.getAllSessions();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].end).toBe(BASE + min(40));
  });

  it('shows a first run as covered and later gaps as gaps', async () => {
    const repo = new MemoryRepository();
    const bridge = makeBridge([]);
    await runSync({ bridge, repo, now: () => BASE });
    const state = await repo.getSyncState();
    expect(state.coverage).toHaveLength(1);
    expect(state.coverage[0].end).toBe(BASE);
  });

  it('labels apps and flags system packages', async () => {
    const repo = new MemoryRepository();
    const bridge: UsageBridge = {
      ...makeBridge([
        ev('com.android.systemui', 'foreground', BASE),
        ev('com.android.systemui', 'stopped', BASE + min(1)),
      ]),
      getAppInfo: async () => [
        { packageName: 'com.android.systemui', label: 'System UI', isSystem: true },
      ],
    };
    await runSync({ bridge, repo, now: () => BASE + min(2) });
    const [session] = await repo.getAllSessions();
    expect(session.appLabel).toBe('System UI');
    expect(session.isSystem).toBe(true);
  });
});
