import { useMemo, useState } from 'react';
import type { Session } from './domain/types';
import { dayBounds } from './domain/split';
import { formatDateTime, formatDuration } from './domain/time';
import { useTimely } from './state/useTimely';
import { Header } from './ui/Header';
import { Timeline } from './ui/Timeline';
import { Summary } from './ui/Summary';
import { BlockDetail } from './ui/BlockDetail';
import { Permission } from './ui/Permission';
import { Settings } from './ui/Settings';
import { Debug } from './ui/Debug';

export default function App() {
  const api = useTimely();
  const [selected, setSelected] = useState<Session | null>(null);

  const { start: dayStart, end: dayEnd } = useMemo(() => dayBounds(api.day), [api.day]);

  const recordedUntil = Math.min(dayEnd, Date.now());
  const span = Math.max(0, recordedUntil - dayStart);
  const gapMs = api.gaps.reduce((sum, g) => sum + Math.max(0, g.end - g.start), 0);
  const coveredMs = Math.max(0, span - gapMs);
  const hasAnyCoverage = coveredMs > 60_000;
  const hasSessions = api.sessions.length > 0 || Boolean(api.live);
  const inFuture = dayStart > Date.now();

  if (api.phase === 'boot') {
    return (
      <div className="splash">
        <div className="brand large">
          <span className="brand-mark" aria-hidden="true" />
          <span>Timely</span>
        </div>
        <div className="spinner" aria-label="Loading" />
      </div>
    );
  }

  if (api.phase === 'permission') {
    return (
      <div className="app">
        <Permission onOpenSettings={() => void api.openPermissionSettings()} onRecheck={() => void api.checkPermission()} />
        {api.toast && <div className="toast">{api.toast}</div>}
      </div>
    );
  }

  if (api.phase === 'fatal') {
    return (
      <div className="app">
        <div className="center-screen">
          <div className="permission-card">
            <h1>Something broke</h1>
            <p>{api.error ?? 'Unknown error.'}</p>
            <button className="primary-btn" onClick={() => void api.syncNow()}>
              Try again
            </button>
            <button className="secondary-btn" onClick={() => api.setShowDebug(true)}>
              Open raw events
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (api.showDebug) {
    return (
      <div className="app">
        <Debug api={api} onBack={() => api.setShowDebug(false)} />
        {api.toast && <div className="toast">{api.toast}</div>}
      </div>
    );
  }

  if (api.showSettings) {
    return (
      <div className="app">
        <Settings api={api} onBack={() => api.setShowSettings(false)} />
        {api.toast && <div className="toast">{api.toast}</div>}
      </div>
    );
  }

  return (
    <div className="app">
      <div className="shell">
        <Header
          day={api.day}
          isToday={api.isToday}
          syncing={api.syncing}
          lastSyncAt={api.syncState.lastSyncAt}
          onShift={api.shiftDay}
          onToday={api.goToday}
          onPick={api.gotoDay}
          onSync={() => void api.syncNow()}
          onSettings={() => api.setShowSettings(true)}
        />

        {api.warning && <div className="banner warn">{api.warning}</div>}
        {api.error && api.phase === 'ready' && <div className="banner error">{api.error}</div>}

        {api.syncing && (
          <div className="banner info">
            <span className="spinner small" aria-hidden="true" />
            {api.syncMessage ?? 'Syncing…'}
          </div>
        )}

        {!hasSessions && !hasAnyCoverage ? (
          <div className="empty-card">
            <div className="empty-glyph" aria-hidden="true">
              ◌
            </div>
            <h2>No data for this day</h2>
            <p>
              {inFuture
                ? 'This day has not happened yet.'
                : 'Timely was not opened on this day, so there is nothing verified to show. Gaps are shown honestly instead of as zero screen time.'}
            </p>
          </div>
        ) : (
          <>
            {hasSessions ? (
              <Timeline
                key={api.day}
                dayStart={dayStart}
                dayEnd={dayEnd}
                sessions={api.sessions}
                live={api.live}
                gaps={api.gaps}
                now={Date.now()}
                onSelect={setSelected}
              />
            ) : (
              <div className="empty-card compact">
                <h2>Nothing recorded</h2>
                <p>Timely synced this day but found no app usage.</p>
              </div>
            )}

            <Summary
              summary={api.summary}
              sessionCount={api.sessions.length + (api.live ? 1 : 0)}
            />

            {!hasSessions && hasAnyCoverage && (
              <p className="coverage-note">
                {formatDuration(coveredMs)} of this day verified · no app usage found
              </p>
            )}
          </>
        )}

        <footer className="footer">
          {api.syncState.lastSyncAt ? (
            <span>Last synced {formatDateTime(api.syncState.lastSyncAt)}</span>
          ) : (
            <span>Not synced yet</span>
          )}
          {api.demo && <span className="demo-badge">demo</span>}
        </footer>
      </div>

      {selected && <BlockDetail session={selected} onClose={() => setSelected(null)} />}
      {api.toast && <div className="toast">{api.toast}</div>}
    </div>
  );
}
