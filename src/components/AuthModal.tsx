import { useState } from 'preact/hooks';
import { saveLocalGuest, sendMagicLink } from '../lib/supabase';
import type { AuthUser } from '../lib/types';

interface Props {
  onClose: () => void;
  onSignedIn: (user: AuthUser) => void;
}

export function AuthModal({ onClose, onSignedIn }: Props) {
  const [email, setEmail] = useState('');
  const [guestName, setGuestName] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleMagicLink(e: Event) {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    const res = await sendMagicLink(email);
    setBusy(false);
    if (res.ok) {
      setSent(true);
    } else {
      setError(res.error || 'Could not send link.');
    }
  }

  function handleGuest(e: Event) {
    e.preventDefault();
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

        {sent ? (
          <div class="notice">
            Magic link sent to <strong>{email}</strong>! Tap the link in your inbox to sync live with neighbours.
          </div>
        ) : (
          <form class="stack-form" onSubmit={handleMagicLink}>
            <label class="field-label">
              Live Sync Sign-In (Passwordless Email Magic Link)
              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onInput={function (e) { setEmail((e.target as HTMLInputElement).value); }}
                required
              />
            </label>
            {error && <div class="notice error">{error}</div>}
            <button type="submit" class="btn-primary full-width" disabled={busy}>
              {busy ? 'Sending Link...' : 'Send 1-Tap Magic Link'}
            </button>
          </form>
        )}

        <hr class="divider" />

        <form class="stack-form" onSubmit={handleGuest}>
          <label class="field-label">
            Or try right now in Local Sandbox Mode (stays on this device)
            <input
              type="text"
              maxLength={32}
              placeholder="Your first name or nickname"
              value={guestName}
              onInput={function (e) { setGuestName((e.target as HTMLInputElement).value); }}
            />
          </label>
          <button type="submit" class="btn-secondary full-width">
            Continue as Local Guest
          </button>
        </form>
      </div>
    </div>
  );
}
