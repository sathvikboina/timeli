import type { Summary as SummaryData } from '../domain/summary';
import { formatDuration } from '../domain/time';
import { colorForPackage, withAlpha } from './colors';

interface Props {
  summary: SummaryData;
  sessionCount: number;
  hiddenSystemCount?: number;
}

export function Summary({ summary, sessionCount, hiddenSystemCount = 0 }: Props) {
  const top = summary.apps.slice(0, 5);
  const max = top[0]?.durationMs ?? 1;

  if (sessionCount === 0) return null;

  return (
    <section className="summary">
      <div className="summary-head">
        <div>
          <div className="summary-total">{formatDuration(summary.totalMs)}</div>
          <div className="summary-caption">screen time</div>
        </div>
        <div className="summary-facts">
          <span>{sessionCount} sessions</span>
          <span>{summary.appCount} apps</span>
        </div>
      </div>

      <ol className="app-list">
        {top.map((app) => (
          <li key={app.packageName} className="app-row">
            <span
              className="app-dot"
              style={{ background: colorForPackage(app.packageName) }}
              aria-hidden="true"
            />
            <span className="app-name" title={app.packageName}>
              {app.appLabel}
            </span>
            <span className="app-bar" aria-hidden="true">
              <span
                style={{
                  width: `${Math.max(2, (app.durationMs / max) * 100)}%`,
                  background: withAlpha(colorForPackage(app.packageName), 0.85),
                }}
              />
            </span>
            <span className="app-time">{formatDuration(app.durationMs)}</span>
          </li>
        ))}
      </ol>

      {hiddenSystemCount > 0 && (
        <p className="summary-note">
          {hiddenSystemCount} system app session{hiddenSystemCount === 1 ? '' : 's'} hidden
        </p>
      )}
    </section>
  );
}
