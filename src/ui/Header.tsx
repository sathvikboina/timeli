import { useState } from 'react';
import { dayKeyOf, formatDayLabel, formatDateTime } from '../domain/time';

interface Props {
  day: number;
  isToday: boolean;
  syncing: boolean;
  lastSyncAt: number | null;
  onShift: (delta: number) => void;
  onToday: () => void;
  onPick: (ts: number) => void;
  onSync: () => void;
  onSettings: () => void;
}

export function Header({ day, isToday, syncing, lastSyncAt, onShift, onToday, onPick, onSync, onSettings }: Props) {
  const [editing, setEditing] = useState(false);

  return (
    <header className="header">
      <div className="header-top">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <span>Timely</span>
        </div>
        <div className="header-actions">
          <button
            className={`icon-btn${syncing ? ' spinning' : ''}`}
            onClick={onSync}
            disabled={syncing}
            aria-label="Sync now"
            title={lastSyncAt ? `Last sync ${formatDateTime(lastSyncAt)}` : 'Sync now'}
          >
            ⟳
          </button>
          <button className="icon-btn" onClick={onSettings} aria-label="Settings">
            ⚙
          </button>
        </div>
      </div>

      <div className="day-nav">
        <button className="nav-btn" onClick={() => onShift(-1)} aria-label="Previous day">
          ‹
        </button>
        <div className="day-center">
          {editing ? (
            <input
              type="date"
              className="date-input"
              value={dayKeyOf(day)}
              autoFocus
              onChange={(e) => {
                if (!e.target.value) return;
                const [y, m, d] = e.target.value.split('-').map(Number);
                onPick(new Date(y, m - 1, d).getTime());
                setEditing(false);
              }}
              onBlur={() => setEditing(false)}
            />
          ) : (
            <button className="day-label" onClick={() => setEditing(true)} title="Jump to a date">
              <span className="day-main">{formatDayLabel(day)}</span>
              <span className="day-sub">{dayKeyOf(day)}</span>
            </button>
          )}
        </div>
        <button className="nav-btn" onClick={() => onShift(1)} aria-label="Next day">
          ›
        </button>
      </div>

      {!isToday && (
        <button className="today-chip" onClick={onToday}>
          Back to today
        </button>
      )}
    </header>
  );
}
