import type { AndroidUsageEvent } from './usage';
import type { AppInfo, RawUsageEvent } from '../domain/types';
import { MINUTE_MS, startOfLocalDay } from '../domain/time';
import { toRawEvents, type UsageBridge } from './usage';

/**
 * Deterministic demo data for the browser build (and for testing the UI before
 * the native plugin works on a device). Seeds itself from the calendar date so
 * reloading the page shows the same "day".
 */
const APPS: Array<{ pkg: string; label: string; system?: boolean; color: string }> = [
  { pkg: 'com.android.launcher3', label: 'Launcher', system: true, color: '#4b5563' },
  { pkg: 'com.android.systemui', label: 'System UI', system: true, color: '#374151' },
  { pkg: 'com.google.android.youtube', label: 'YouTube', color: '#ef4444' },
  { pkg: 'com.android.chrome', label: 'Chrome', color: '#3b82f6' },
  { pkg: 'com.whatsapp', label: 'WhatsApp', color: '#22c55e' },
  { pkg: 'com.spotify.music', label: 'Spotify', color: '#1db954' },
  { pkg: 'com.google.android.gm', label: 'Gmail', color: '#f59e0b' },
  { pkg: 'com.slack', label: 'Slack', color: '#a855f7' },
  { pkg: 'com.google.android.apps.maps', label: 'Maps', color: '#14b8a6' },
  { pkg: 'com.android.camera2', label: 'Camera', color: '#eab308' },
];

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function dayOfYear(ts: number): number {
  const start = new Date(ts).getFullYear();
  const a = new Date(start, 0, 0).getTime();
  return Math.floor((startOfLocalDay(ts) - a) / 86_400_000);
}

/** Build a plausible set of Android-shaped events for the given day. */
export function mockEventsForDay(dayTs: number): AndroidUsageEvent[] {
  const rand = seededRandom(dayOfYear(dayTs) * 7919 + 13);
  const start = startOfLocalDay(dayTs);
  const events: AndroidUsageEvent[] = [];
  const push = (pkg: string, eventType: string, ts: number) =>
    events.push({ packageName: pkg, eventType, timestamp: Math.round(ts), className: '' });

  push('com.android.systemui', 'SCREEN_INTERACTIVE', start + 7.2 * 3_600_000);
  let t = start + 7.25 * 3_600_000;
  const dayEnd = start + 23.5 * 3_600_000;

  while (t < dayEnd) {
    const app = APPS[2 + Math.floor(rand() * (APPS.length - 2))];
    const minutes = 3 + Math.floor(rand() * 42);
    const dur = minutes * MINUTE_MS;
    push(app.pkg, 'ACTIVITY_RESUMED', t);
    push(app.pkg, 'ACTIVITY_PAUSED', t + dur * 0.5);
    push(app.pkg, 'ACTIVITY_RESUMED', t + dur * 0.5 + 4000);
    t += dur;
    // Occasionally go through the launcher or lock the screen.
    const roll = rand();
    if (roll > 0.86) {
      push('com.android.launcher3', 'ACTIVITY_RESUMED', t);
      push(app.pkg, 'ACTIVITY_STOPPED', t);
      t += (2 + rand() * 8) * MINUTE_MS;
    } else if (roll > 0.8) {
      push('com.android.systemui', 'SCREEN_NON_INTERACTIVE', t);
      t += (10 + rand() * 40) * MINUTE_MS;
      push('com.android.systemui', 'SCREEN_INTERACTIVE', t);
    } else {
      push(app.pkg, 'ACTIVITY_STOPPED', t);
    }
    // Idle time between sessions, so the timeline spans the whole day.
    t += (6 + rand() * 34) * MINUTE_MS;
  }
  return events;
}

export function createMockBridge(now: () => number = Date.now): UsageBridge {  const appInfo: AppInfo[] = APPS.map((a) => ({
    packageName: a.pkg,
    label: a.label,
    isSystem: Boolean(a.system),
  }));

  return {
    isNative: () => false,
    async hasPermission() {
      return true;
    },
    async openPermissionSettings() {
      /* no-op in the browser */
    },
    async getEvents(since: number, until: number): Promise<RawUsageEvent[]> {
      // Return events for the full requested range, covering multiple days.
      const out: AndroidUsageEvent[] = [];
      let day = startOfLocalDay(since);
      while (day <= until) {
        out.push(...mockEventsForDay(day));
        const d = new Date(day);
        d.setDate(d.getDate() + 1);
        day = d.getTime();
      }
      return toRawEvents(out.filter((e) => e.timestamp >= since && e.timestamp <= until));
    },
    async getAppInfo(packages) {
      return appInfo.filter((a) => packages.includes(a.packageName));
    },
  };
}

export const APP_COLORS: Record<string, string> = Object.fromEntries(
  APPS.map((a) => [a.pkg, a.color]),
);

export function colorForPackage(pkg: string): string {
  if (APP_COLORS[pkg]) return APP_COLORS[pkg];
  let h = 0;
  for (let i = 0; i < pkg.length; i++) h = (Math.imul(h, 31) + pkg.charCodeAt(i)) >>> 0;
  return `hsl(${h % 360} 62% 52%)`;
}
