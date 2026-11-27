interface Props {
  onOpenSettings: () => void;
  onRecheck: () => void;
}

export function Permission({ onOpenSettings, onRecheck }: Props) {
  return (
    <div className="center-screen">
      <div className="permission-card">
        <div className="permission-icon" aria-hidden="true">
          ◔
        </div>
        <h1>Usage access needed</h1>
        <p>
          Timely reads Android's own usage events to draw your day. Nothing leaves your phone, and
          nothing is sent anywhere.
        </p>

        <ol className="steps">
          <li>
            Tap <strong>Open settings</strong>.
          </li>
          <li>
            Find <strong>Timely</strong> in the list and allow <strong>Usage access</strong>.
          </li>
          <li>Come back and tap “I've granted it”.</li>
        </ol>

        <button className="primary-btn" onClick={onOpenSettings}>
          Open settings
        </button>
        <button className="secondary-btn" onClick={onRecheck}>
          I've granted it
        </button>

        <p className="fine-print">
          Android keeps only a few days of usage events. History starts from the day you grant
          access.
        </p>
      </div>
    </div>
  );
}
