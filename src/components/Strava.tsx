import { useState } from 'react';
import { useStore } from '../store';
import { serverUrl, builtInServer } from '../lib/strava';
import { ago, cancelConnect, connect, disconnect, syncNow, useStravaLive } from '../lib/useStrava';
import { Icon } from './Icon';

const STRAVA_ORANGE = '#FC4C02';

function StravaMark({ size = 18 }: { size?: number }) {
  // Simple chevron mark in Strava orange.
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M10 2 4 14h3.6L10 9.3 12.4 14H16z" fill={STRAVA_ORANGE} />
      <path d="m16 14-1.8 3.6L12.4 14H9.7l4.5 8 4.5-8z" fill={STRAVA_ORANGE} opacity=".6" />
    </svg>
  );
}

export function ConnectButton({ block }: { block?: boolean }) {
  return (
    <button
      className={`btn${block ? ' block' : ''}`}
      style={{ background: STRAVA_ORANGE, borderColor: STRAVA_ORANGE, color: '#fff' }}
      onClick={connect}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
        <path d="M10 2 4 14h3.6L10 9.3 12.4 14H16z" fill="#fff" />
        <path d="m16 14-1.8 3.6L12.4 14H9.7l4.5 8 4.5-8z" fill="#fff" opacity=".7" />
      </svg>
      Connect with Strava
    </button>
  );
}

function Connecting() {
  return (
    <div className="callout info" style={{ alignItems: 'center' }}>
      <span className="ic spin" style={{ color: STRAVA_ORANGE }}><Icon name="reset" /></span>
      <span className="grow">
        <strong>Waiting for Strava…</strong> Approve access in the window that opened, then come back here.
      </span>
      <button className="btn sm ghost" onClick={cancelConnect}>Cancel</button>
    </div>
  );
}

/** Today: a compact status pill once connected; a friendly prompt before. */
export function StravaToday() {
  const settings = useStore((s) => s.settings);
  const strava = useStore((s) => s.strava);
  const setStrava = useStore((s) => s.setStrava);
  const { busy, connecting, error } = useStravaLive();
  if (!serverUrl(settings)) return null;

  if (strava.connected)
    return (
      <button className="strava-pill" onClick={() => syncNow()} disabled={busy} aria-label="Sync with Strava now">
        <StravaMark size={15} />
        <span>{busy ? 'Syncing…' : error ? 'Sync issue · tap to retry' : `Synced ${ago(strava.lastSync)}`}</span>
        <span className={busy ? 'spin' : ''} style={{ display: 'grid' }}><Icon name="reset" size={14} /></span>
      </button>
    );

  if (connecting) return <div style={{ marginBottom: 12 }}><Connecting /></div>;
  if (strava.dismissed && !error) return null;

  return (
    <div className="card" style={{ marginBottom: 12, borderColor: `color-mix(in srgb, ${STRAVA_ORANGE} 40%, var(--line))` }}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <StravaMark size={26} />
        <div className="grow">
          <div style={{ fontWeight: 650 }}>{error ? 'Reconnect Strava' : 'Log runs automatically'}</div>
          <p className="muted" style={{ fontSize: 13.5, marginTop: 2 }}>
            {error ?? 'Finish a run on your Coros and it lands here — distance, time, heart rate and cadence, on the right day.'}
          </p>
        </div>
        {!error && (
          <button className="icon-btn plain" aria-label="Not now" onClick={() => setStrava({ dismissed: true })}>
            <Icon name="x" size={16} />
          </button>
        )}
      </div>
      <div style={{ marginTop: 12 }}><ConnectButton block /></div>
    </div>
  );
}

/** Guide → Settings card with full controls. */
export function StravaSettings() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);
  const strava = useStore((s) => s.strava);
  const { busy, connecting, error } = useStravaLive();
  const [url, setUrl] = useState(settings.stravaUrl ?? '');
  const server = serverUrl(settings);
  const imported = Object.values(strava.imported).filter((v) => v !== '-').length;

  return (
    <div className="card stack">
      <div className="row">
        <StravaMark size={24} />
        <div className="grow">
          <div style={{ fontWeight: 650 }}>Strava</div>
          <div className="faint" style={{ fontSize: 12.5 }}>
            {!server
              ? 'Sync server not set up yet'
              : strava.connected
                ? `Connected${strava.athlete ? ` as ${strava.athlete}` : ''} · synced ${ago(strava.lastSync)}`
                : 'Not connected'}
          </div>
        </div>
        {strava.connected && <span className="chip lighter"><Icon name="check" size={13} /> On</span>}
      </div>

      {error && (
        <div className="callout warn">
          <span className="ic"><Icon name="alert" /></span>
          <span>{error}</span>
        </div>
      )}
      {connecting && <Connecting />}

      {server && !strava.connected && !connecting && (
        <>
          <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.5 }}>
            Runs from your Coros (via Strava) are logged automatically against the right day. If you ran on a different day than planned, the session moves with you. Anything you've typed in yourself is never overwritten.
          </p>
          <ConnectButton block />
        </>
      )}

      {strava.connected && (
        <>
          <div className="stats" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="stat">
              <div className="v">{imported}</div>
              <div className="k">Activities logged</div>
            </div>
            <div className="stat">
              <div className="v" style={{ fontSize: 16, lineHeight: '27px' }}>{ago(strava.lastSync)}</div>
              <div className="k">Last sync</div>
            </div>
          </div>
          <div className="grid2">
            <button className="btn" onClick={() => syncNow()} disabled={busy}>
              <span className={busy ? 'spin' : ''} style={{ display: 'grid' }}><Icon name="reset" size={17} /></span> {busy ? 'Syncing…' : 'Sync now'}
            </button>
            <button
              className="btn danger"
              onClick={() => {
                if (confirm('Disconnect Strava? Runs already logged stay in the app.')) void disconnect();
              }}
            >
              Disconnect
            </button>
          </div>
        </>
      )}

      <details className="disclose">
        <summary className="faint" style={{ fontSize: 12.5 }}>Sync server {builtInServer && !settings.stravaUrl ? '(built in)' : ''} ▾</summary>
        <div className="row" style={{ marginTop: 8 }}>
          <input className="input grow" placeholder="https://durability-strava.you.workers.dev" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="btn sm" onClick={() => setSettings({ stravaUrl: url.trim() || undefined })}>Save</button>
        </div>
        <p className="faint" style={{ fontSize: 12, marginTop: 6 }}>Only needed if the server isn't built into this copy of the app. See docs/STRAVA_SETUP.md.</p>
      </details>

      <div className="faint" style={{ fontSize: 11.5, textAlign: 'right' }}>Powered by Strava</div>
    </div>
  );
}

/** Run sheet: where the data came from. */
export function FromStrava({ id, name }: { id: number; name: string }) {
  return (
    <div className="row" style={{ padding: '10px 12px', borderRadius: 12, background: 'color-mix(in srgb, #FC4C02 10%, var(--surface))', fontSize: 13.5 }}>
      <StravaMark size={18} />
      <span className="grow" style={{ minWidth: 0 }}>
        <span className="faint">From Strava · </span>
        <span style={{ fontWeight: 600 }}>{name}</span>
      </span>
      <a href={`https://www.strava.com/activities/${id}`} target="_blank" rel="noreferrer" style={{ color: STRAVA_ORANGE, fontWeight: 700, whiteSpace: 'nowrap', textDecoration: 'none' }}>
        View on Strava
      </a>
    </div>
  );
}
