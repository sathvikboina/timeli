import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CoverageRange, Session } from '../domain/types';
import { formatClock, formatDuration } from '../domain/time';
import {
  clampWindow,
  firstTick,
  panBy,
  spanOf,
  tickStep,
  timeToX,
  xToTime,
  zoomAt,
  zoomIn,
  zoomOut,
  type TimeWindow,
} from '../domain/zoom';
import { colorForPackage } from './colors';

interface Props {
  dayStart: number;
  dayEnd: number;
  sessions: Session[];
  live: Session | null;
  gaps: CoverageRange[];
  now: number;
  onSelect: (session: Session) => void;
}

function spanLabel(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes >= 1440) return 'Full day';
  if (minutes >= 60) return `${Math.round(minutes / 60)}h`;
  return `${minutes}m`;
}

export function Timeline({ dayStart, dayEnd, sessions, live, gaps, now, onSelect }: Props) {
  const bounds = useMemo<TimeWindow>(() => ({ start: dayStart, end: dayEnd }), [dayStart, dayEnd]);
  const [win, setWin] = useState<TimeWindow>(bounds);
  const winRef = useRef(win);
  winRef.current = win;

  const [width, setWidth] = useState(0);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const pointers = useRef(new Map<number, number>());
  const captured = useRef(new Set<number>());
  const gesture = useRef<{ win: TimeWindow; x: number; dist: number; span: number } | null>(null);
  const moved = useRef(false);

  const capturePointer = useCallback((id: number) => {
    if (captured.current.has(id)) return;
    try {
      trackRef.current?.setPointerCapture(id);
      captured.current.add(id);
    } catch {
      /* capture is best-effort */
    }
  }, []);

  useEffect(() => {
    setWin(bounds);
  }, [bounds]);

  useLayoutEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => setWidth(el.getBoundingClientRect().width);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Wheel needs a non-passive listener so ctrl+wheel can zoom.
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const rect = el.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const w = winRef.current;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const anchor = xToTime(x, w, rect.width);
        const factor = Math.exp(e.deltaY * 0.0025);
        setWin(zoomAt(w, bounds, anchor, spanOf(w) * factor));
      } else {
        const delta = ((e.deltaX || e.deltaY) * spanOf(w)) / Math.max(1, rect.width);
        if (Math.abs(delta) > 0.5) {
          e.preventDefault();
          setWin(panBy(w, bounds, delta));
        }
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [bounds]);

  const localX = useCallback((clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    return rect ? clientX - rect.left : 0;
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    pointers.current.set(e.pointerId, e.clientX);
    moved.current = false;
    if (pointers.current.size === 2) {
      for (const id of pointers.current.keys()) capturePointer(id);
      const xs = [...pointers.current.values()];
      gesture.current = {
        win: winRef.current,
        x: (xs[0] + xs[1]) / 2,
        dist: Math.abs(xs[0] - xs[1]),
        span: spanOf(winRef.current),
      };
    } else if (pointers.current.size === 1) {
      gesture.current = { win: winRef.current, x: e.clientX, dist: 0, span: spanOf(winRef.current) };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, e.clientX);
    const g = gesture.current;
    if (!g || width <= 0) return;

    if (pointers.current.size >= 2) {
      const xs = [...pointers.current.values()];
      const dist = Math.abs(xs[0] - xs[1]);
      const midX = (xs[0] + xs[1]) / 2;
      if (g.dist === 0) {
        g.dist = dist;
        g.x = midX;
        return;
      }
      moved.current = true;
      const ratio = g.dist / Math.max(1, dist);
      const anchor = xToTime(localX(g.x), g.win, width);
      setWin(zoomAt(g.win, bounds, anchor, g.span * ratio));
    } else {
      const dx = e.clientX - g.x;
      if (Math.abs(dx) > 4) moved.current = true;
      if (moved.current) capturePointer(e.pointerId);
      const msPerPx = g.span / Math.max(1, width);
      setWin(panBy(g.win, bounds, -dx * msPerPx));
    }
  };

  const endPointer = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    captured.current.delete(e.pointerId);
    if (pointers.current.size === 1) {
      const [x] = [...pointers.current.values()];
      gesture.current = { win: winRef.current, x, dist: 0, span: spanOf(winRef.current) };
    } else if (pointers.current.size === 0) {
      gesture.current = null;
    }
  };

  const step = tickStep(spanOf(win));
  const ticks: number[] = [];
  for (let t = firstTick(win.start, step, dayStart); t <= win.end; t += step) ticks.push(t);
  const labelEvery = Math.max(1, Math.ceil((5.5 * 7) / Math.max(1, (width / Math.max(1, ticks.length)))));

  const visible = useMemo(() => {
    const out: Array<{ s: Session; left: number; w: number; live: boolean }> = [];
    const add = (s: Session, isLive: boolean) => {
      if (s.end <= win.start || s.start >= win.end) return;
      const a = Math.max(s.start, win.start);
      const b = Math.min(s.end, win.end);
      const left = timeToX(a, win, width);
      const w = Math.max(2, timeToX(b, win, width) - left);
      out.push({ s, left, w, live: isLive });
    };
    for (const s of sessions) add(s, false);
    if (live) add(live, true);
    return out;
  }, [sessions, live, win, width]);

  const visibleGaps = useMemo(
    () =>
      gaps
        .filter((g) => g.end > win.start && g.start < win.end)
        .map((g) => {
          const a = Math.max(g.start, win.start);
          const b = Math.min(g.end, win.end);
          const left = timeToX(a, win, width);
          return { left, w: Math.max(1, timeToX(b, win, width) - left) };
        }),
    [gaps, win, width],
  );

  const zoomed = spanOf(win) < spanOf(bounds) - 1000;
  const nowX = now >= win.start && now <= win.end ? timeToX(now, win, width) : null;

  // Tapping the track anywhere picks the session under the finger (or the
  // nearest one within 10px). At full-day zoom blocks are only a couple of
  // pixels wide, so this is the only usable touch target.
  const pickAt = (clientX: number) => {
    if (width <= 0 || visible.length === 0) return;
    const x = localX(clientX);
    let best: { s: Session; dist: number } | null = null;
    for (const item of visible) {
      const right = item.left + item.w;
      const dist = x < item.left ? item.left - x : x > right ? x - right : 0;
      if (!best || dist < best.dist) best = { s: item.s, dist };
      if (dist === 0) break;
    }
    if (best && best.dist <= 10) onSelect(best.s);
  };

  return (
    <section className="timeline-card">
      <div className="ruler" aria-hidden="true">
        {ticks.map((t, i) => {
          const left = timeToX(t, win, width);
          const showLabel = i % labelEvery === 0;
          return (
            <div key={t} className="tick" style={{ left }}>
              <span className="tick-line" />
              {showLabel && <span className="tick-label">{formatClock(t)}</span>}
            </div>
          );
        })}
      </div>

      <div
        ref={trackRef}
        className="track"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onClick={(e) => {
          if (moved.current) return;
          pickAt(e.clientX);
        }}
      >
        {visibleGaps.map((g, i) => (
          <div key={`gap-${i}`} className="gap" style={{ left: g.left, width: g.w }} />
        ))}

        {visible.map(({ s, left, w, live: isLive }) => (
          <button
            key={s.id}
            className={`block${isLive ? ' live' : ''}${s.isSystem ? ' system' : ''}`}
            style={{
              left,
              width: w,
              background: colorForPackage(s.packageName),
            }}
            title={`${s.appLabel}  ${formatClock(s.start)}–${formatClock(s.end)} (${formatDuration(
              s.durationMs,
            )})`}
            onClick={(e) => {
              e.stopPropagation();
              if (moved.current) return;
              onSelect(s);
            }}
            aria-label={`${s.appLabel}, ${formatClock(s.start)} to ${formatClock(s.end)}, ${formatDuration(s.durationMs)}`}
          >
            {w > 56 && <span className="block-label">{s.appLabel}</span>}
            {w <= 56 && w > 6 && <span className="block-dot" />}
          </button>
        ))}

        {nowX !== null && <div className="now-line" style={{ left: nowX }} />}
      </div>

      <p className="timeline-hint">
        Pinch or use the buttons to zoom · drag to pan
      </p>

      <div className="zoom-bar">
        <button className="icon-btn" onClick={() => setWin(zoomOut(win, bounds))} aria-label="Zoom out">
          −
        </button>
        <span className="zoom-label">{spanLabel(spanOf(win))}</span>
        <button className="icon-btn" onClick={() => setWin(zoomIn(win, bounds))} aria-label="Zoom in">
          +
        </button>
        <button
          className="text-btn"
          onClick={() => setWin(bounds)}
          disabled={!zoomed}
        >
          Fit day
        </button>
      </div>

      {now >= win.start && now <= win.end && (
        <div className="zoom-caption">
          Showing {formatClock(win.start, true)} –{' '}
          {win.end === dayEnd ? '24:00' : formatClock(win.end, true)}
        </div>
      )}
    </section>
  );
}
