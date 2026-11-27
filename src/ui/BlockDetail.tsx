import type { Session } from '../domain/types';
import {
  formatClock,
  formatDateTime,
  formatDurationLong,
} from '../domain/time';
import { colorForPackage } from './colors';

interface Props {
  session: Session;
  onClose: () => void;
}

export function BlockDetail({ session, onClose }: Props) {
  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`${session.appLabel} details`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-grabber" aria-hidden="true" />
        <div className="sheet-head">
          <span
            className="sheet-dot"
            style={{ background: colorForPackage(session.packageName) }}
            aria-hidden="true"
          />
          <h2>{session.appLabel}</h2>
        </div>

        <dl className="detail-grid">
          <div>
            <dt>Started</dt>
            <dd>{formatClock(session.start, true)}</dd>
          </div>
          <div>
            <dt>Ended</dt>
            <dd>{formatClock(session.end, true)}</dd>
          </div>
          <div>
            <dt>Duration</dt>
            <dd>{formatDurationLong(session.durationMs)}</dd>
          </div>
          <div>
            <dt>Date</dt>
            <dd>{formatDateTime(session.start)}</dd>
          </div>
        </dl>

        <p className="package-line">
          {session.packageName}
          {session.isSystem ? ' · system app' : ''}
        </p>

        <button className="primary-btn" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}
