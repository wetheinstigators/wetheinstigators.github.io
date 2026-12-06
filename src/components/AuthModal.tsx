import { useState } from 'preact/hooks';
import { saveLocalGuest, sendMagicLink, signInAnonymously } from '../lib/supabase';
import type { AuthUser } from '../lib/types';

interface Props {
  onClose: () => void;
  onSignedIn: (user: AuthUser) => void;
}

export function AuthModal({ onClose, onSignedIn }: Props) {
  const [guestName, setGuestName] = useState('');
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busyAnon, setBusyAnon] = useState(false);
  const [busyEmail, setBusyEmail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleInstantJoin(e: Event) {
    e.preventDefault();
    setBusyAnon(true);
    setError(null);
    try {
      const u = await signInAnonymously(guestName || 'Neighbour');
      onSignedIn(u);
      onClose();
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : 'Live sign-in unavailable.') +
          ' You can still play offline below.'
      );
    } finally {
      setBusyAnon(false);
    }
  }

  async function handleMagicLink(e: Event) {
    e.preventDefault();
    if (!email.trim()) return;
    setBusyEmail(true);
    setError(null);
    const res = await sendMagicLink(email);
    setBusyEmail(false);
    if (res.ok) {
      setSent(true);
    } else {
      setError(res.error || 'Could not send link.');
    }
  }

  function handleOfflineGuest() {
    const u = saveLocalGuest(guestName || 'Neighbour');
    onSignedIn(u);
    onClose();
  }

  return (
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label="Join We the Instigators">
      <div class="modal-card">
        <div class="modal-head">
          <h2>Join a Squad</h2>
          <button type="button" class="sheet-close static-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <form class="stack-form" onSubmit={handleInstantJoin}>
          <label class="field-label">
            Your Name
            <input
              type="text"
              class="paper-input"
              maxLength={32}
              placeholder="First name or nickname"
              value={guestName}
              onInput={function (e) {
                setGuestName((e.target as HTMLInputElement).value);
              }}
            />
          </label>
          <button type="submit" class="btn-tactile full-width" disabled={busyAnon}>
            {busyAnon ? 'Joining...' : 'Join Live (1-Tap)'}
          </button>
        </form>

        {error && <div class="paper-notice error">{error}</div>}

        <hr class="divider" />

        {sent ? (
          <div class="paper-notice">
            Check <strong>{email}</strong> for your sign-in link.
          </div>
        ) : (
          <form class="stack-form" onSubmit={handleMagicLink}>
            <label class="field-label">
              Save Across Devices (optional)
              <input
                type="email"
                class="paper-input"
                placeholder="you@example.com"
                value={email}
                onInput={function (e) {
                  setEmail((e.target as HTMLInputElement).value);
                }}
                required
              />
            </label>
            <button type="submit" class="btn-secondary full-width" disabled={busyEmail}>
              {busyEmail ? 'Sending...' : 'Email Magic Link'}
            </button>
          </form>
        )}

        <div class="offline-link-row">
          <button type="button" class="btn-link" onClick={handleOfflineGuest}>
            Try offline sandbox
          </button>
        </div>
      </div>
    </div>
  );
}
