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
          ' You can still use Offline Sandbox below.'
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
          <button type="button" class="icon-btn" onClick={onClose} aria-label="Close modal">
            X
          </button>
        </div>

        <form class="stack-form" onSubmit={handleInstantJoin}>
          <label class="field-label">
            Instant Live Play (No Email Needed)
            <input
              type="text"
              maxLength={32}
              placeholder="Your first name or nickname"
              value={guestName}
              onInput={function (e) { setGuestName((e.target as HTMLInputElement).value); }}
            />
          </label>
          <p class="small muted no-margin">
            Creates an instant anonymous session on Supabase so your Beacons, Kanban cards, Date Votes, and Raid Legacies sync live with neighbours.
          </p>
          <button type="submit" class="btn-primary full-width" disabled={busyAnon}>
            {busyAnon ? 'Joining Live...' : 'Join Live Now (1-Tap)'}
          </button>
        </form>

        {error && <div class="notice error">{error}</div>}

        <hr class="divider" />

        {sent ? (
          <div class="notice">
            Magic link sent to <strong>{email}</strong>! Tap the link in your inbox to keep your profile across devices.
          </div>
        ) : (
          <form class="stack-form" onSubmit={handleMagicLink}>
            <label class="field-label">
              Or Save Profile Across Devices (Email Magic Link)
              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onInput={function (e) { setEmail((e.target as HTMLInputElement).value); }}
                required
              />
            </label>
            <button type="submit" class="btn-secondary full-width" disabled={busyEmail}>
              {busyEmail ? 'Sending Link...' : 'Send 1-Tap Magic Link'}
            </button>
          </form>
        )}

        <div class="offline-link-row">
          <button type="button" class="btn-link" onClick={handleOfflineGuest}>
            Try offline-only sandbox (no server sync)
          </button>
        </div>
      </div>
    </div>
  );
}
