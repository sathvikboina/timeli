import type { Session } from './types';

export interface AppTotal {
  packageName: string;
  appLabel: string;
  isSystem: boolean;
  durationMs: number;
  sessionCount: number;
}

export interface Summary {
  totalMs: number;
  sessionCount: number;
  appCount: number;
  apps: AppTotal[];
}

export function summarize(sessions: Session[]): Summary {
  const byApp = new Map<string, AppTotal>();
  let totalMs = 0;
  for (const s of sessions) {
    totalMs += s.durationMs;
    const existing = byApp.get(s.packageName);
    if (existing) {
      existing.durationMs += s.durationMs;
      existing.sessionCount += 1;
      existing.appLabel = s.appLabel;
    } else {
      byApp.set(s.packageName, {
        packageName: s.packageName,
        appLabel: s.appLabel,
        isSystem: s.isSystem,
        durationMs: s.durationMs,
        sessionCount: 1,
      });
    }
  }
  const apps = [...byApp.values()].sort((a, b) => b.durationMs - a.durationMs);
  return { totalMs, sessionCount: sessions.length, appCount: apps.length, apps };
}

export function topApps(summary: Summary, n = 5): AppTotal[] {
  return summary.apps.slice(0, n);
}
