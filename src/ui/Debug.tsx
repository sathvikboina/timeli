import { useCallback, useEffect, useState } from 'react';
import type { TimelyApi } from '../state/useTimely';

interface Props {
  api: TimelyApi;
  onBack: () => void;
}

export function Debug({ api, onBack }: Props) {
  const { debugEvents } = api;
  const [text, setText] = useState('Loading…');

  const refresh = useCallback(() => {
    setText('Loading…');
    debugEvents()
      .then(setText)
      .catch((e) => setText(e instanceof Error ? e.message : String(e)));
  }, [debugEvents]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <div className="page">
      <div className="page-head">
        <button className="icon-btn" onClick={onBack} aria-label="Back">
          ‹
        </button>
        <h1>Raw events</h1>
        <button className="icon-btn" onClick={refresh} aria-label="Refresh">
          ⟳
        </button>
      </div>

      <p className="fine-print">
        The last hour exactly as Android reports it. If this list is empty on a real device, the
        Usage Access permission or the native bridge needs attention.
      </p>

      <pre className="debug-output">{text}</pre>

      <div className="button-row">
        <button className="secondary-btn" onClick={refresh}>
          Reload
        </button>
        <button className="secondary-btn" onClick={() => void api.syncNow()}>
          Run sync
        </button>
      </div>
    </div>
  );
}
