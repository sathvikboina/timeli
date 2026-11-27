import { useEffect, useRef, useState } from 'react';
import type { TimelyApi } from '../state/useTimely';
import type { Settings as SettingsModel } from '../domain/types';
import { daysBetween, formatDateTime, formatDuration } from '../domain/time';
import { totalCoverageMs } from '../domain/coverage';
interface Props {
  api: TimelyApi;
  onBack: () => void;
}

export function Settings({ api, onBack }: Props) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [stats, setStats] = useState<{ sessions: number; events: number } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const { getStats } = api;

  useEffect(() => {
    getStats().then(setStats).catch(() => setStats(null));
  }, [getStats]);

  const theme = api.settings.theme;
  const syncState = api.syncState;

  const set = (patch: Partial<SettingsModel>) => void api.updateSettings(patch);

  return (
    <div className="page">
      <div className="page-head">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          ‹
        </button>
        <h1>Settings</h1>
        <span className="page-head-spacer" />
      </div>

      {api.demo && (
        <div className="banner info">
          Browser demo — data is mocked. Install the APK for real usage.
        </div>
      )}

      <section className="card">
        <h2 className="card-title">Appearance</h2>
        <div className="segmented" role="group" aria-label="Theme">
          {(['system', 'dark', 'light'] as const).map((t) => (
            <button
              key={t}
              className={`segment${theme === t ? ' active' : ''}`}
              onClick={() => set({ theme: t })}
            >
              {t === 'system' ? 'System' : t === 'dark' ? 'Dark' : 'Light'}
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2 className="card-title">Display</h2>
        <label className="row-toggle">
          <span>
            <span className="row-title">Hide system apps</span>
            <span className="row-sub">Launcher, System UI and other preinstalled apps</span>
          </span>
          <input
            type="checkbox"
            checked={api.settings.hideSystemApps}
            onChange={(e) => set({ hideSystemApps: e.target.checked })}
          />
        </label>
      </section>

      <section className="card">
        <h2 className="card-title">Data</h2>
        <div className="data-row">
          <div>
            <div className="row-title">Sessions</div>
            <div className="row-sub">{stats ? stats.sessions.toLocaleString() : '—'} stored</div>
          </div>
          <div>
            <div className="row-title">Events</div>
            <div className="row-sub">{stats ? stats.events.toLocaleString() : '—'} stored</div>
          </div>
        </div>

        <div className="data-row">
          <div>
            <div className="row-title">Verified coverage</div>
            <div className="row-sub">
              {formatDuration(totalCoverageMs(syncState.coverage))} across the history
            </div>
          </div>
          <div>
            <div className="row-title">Last sync</div>
            <div className="row-sub">
              {syncState.lastSyncAt ? formatDateTime(syncState.lastSyncAt) : 'never'}
              {syncState.lastSyncAt
                ? ` · ${daysBetween(syncState.lastSyncAt, Date.now())}d ago`
                : ''}
            </div>
          </div>
        </div>

        <div className="button-row">
          <button className="secondary-btn" onClick={() => void api.exportData()}>
            Export backup
          </button>
          <button className="secondary-btn" onClick={() => fileRef.current?.click()}>
            Import backup
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void api.importData(file);
            e.target.value = '';
          }}
        />

        <p className="fine-print">
          Last export:{' '}
          {api.settings.lastExportAt ? formatDateTime(api.settings.lastExportAt) : 'never'}. A copy
          is also saved on every sync inside the app's private storage.
        </p>
      </section>

      <section className="card">
        <h2 className="card-title">Diagnostics</h2>
        <div className="button-row">
          <button className="secondary-btn" onClick={() => api.setShowDebug(true)}>
            Raw events (last hour)
          </button>
          <button className="secondary-btn" onClick={() => void api.syncNow()}>
            Force sync
          </button>
        </div>
        <p className="fine-print">
          Open Timely at least every few days: Android deletes usage events after roughly five days.
        </p>
      </section>

      <section className="card danger-zone">
        <h2 className="card-title">Danger zone</h2>
        {confirmClear ? (
          <div className="button-row">
            <button
              className="danger-btn"
              onClick={() => {
                void api.clearData().then(() => setConfirmClear(false));
              }}
            >
              Yes, delete everything
            </button>
            <button className="secondary-btn" onClick={() => setConfirmClear(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button className="danger-btn outline" onClick={() => setConfirmClear(true)}>
            Delete all local data
          </button>
        )}
        <p className="fine-print">This cannot be undone. Export a backup first.</p>
      </section>

      <p className="version">Timely 0.1.0</p>
    </div>
  );
}
