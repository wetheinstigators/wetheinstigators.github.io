import { useState } from 'preact/hooks';
import type { AuthUser, Challenge, DateProposal, KanbanCard, KanbanLane } from '../lib/types';
import { NHS_FIVE_STEPS } from '../lib/types';
import { computeReadiness } from '../lib/readiness';
import { ChargeRingCanvas } from './ChargeRingCanvas';

interface Props {
  challenge: Challenge;
  cards: KanbanCard[];
  proposals: DateProposal[];
  user: AuthUser | null;
  loading: boolean;
  onClose: () => void;
  onRequireAuth: () => void;
  onAdvanceCard: (card: KanbanCard, nextLane: KanbanLane) => Promise<void>;
  onProposeDate: (isoDate: string) => Promise<void>;
  onLockDate: (isoDate: string) => Promise<void>;
  onCompleteRaid: (summary: string, photoFile: File | null) => Promise<void>;
  onRunAgain: (challenge: Challenge) => void;
}

function formatDate(iso: string | null): string {
  if (!iso) return 'Undated Open Beacon — Squad picks date';
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch (_e) {
    return iso;
  }
}

export function WarRoomDrawer({
  challenge,
  cards,
  proposals,
  user,
  loading,
  onClose,
  onRequireAuth,
  onAdvanceCard,
  onProposeDate,
  onLockDate,
  onCompleteRaid,
  onRunAgain,
}: Props) {
  const [lane, setLane] = useState<KanbanLane>('needed');
  const [tab, setTab] = useState<'warroom' | 'field'>('warroom');
  const [newDateInput, setNewDateInput] = useState('');
  const [handshakeInput, setHandshakeInput] = useState('');
  const [checkedIn, setCheckedIn] = useState(false);
  const [legacySummary, setLegacySummary] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const readiness = computeReadiness(challenge, cards);
  const laneCards = cards.filter(function (c) {
    return c.lane === lane;
  });

  function nextLaneFor(c: KanbanCard): KanbanLane {
    if (c.lane === 'needed') return 'claimed';
    if (c.lane === 'claimed') return 'ready';
    return 'needed';
  }

  function actionLabelFor(c: KanbanCard): string {
    if (c.lane === 'needed') return 'Claim';
    if (c.lane === 'claimed') return 'Mark Ready';
    return 'Release';
  }

  async function handleCardTap(card: KanbanCard) {
    if (!user) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await onAdvanceCard(card, nextLaneFor(card));
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddProposal(e: Event) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!newDateInput) return;
    setBusy(true);
    setFeedback(null);
    try {
      const iso = new Date(newDateInput).toISOString();
      await onProposeDate(iso);
      setNewDateInput('');
      setFeedback('Date suggested to the squad!');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not propose date.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLock(iso: string) {
    if (!user) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await onLockDate(iso);
      setFeedback('Date locked! Beacon is now an Active Scheduled Raid.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not lock date.');
    } finally {
      setBusy(false);
    }
  }

  function handleHandshakeCheck(e: Event) {
    e.preventDefault();
    if (handshakeInput.trim().toUpperCase() === challenge.handshake_code.toUpperCase()) {
      setCheckedIn(true);
      setFeedback('Squad Handshake verified! Stay phone-down and enjoy the raid.');
    } else {
      setFeedback('Code did not match. Ask the host on site (hint for demo: ' + challenge.handshake_code + ').');
    }
  }

  async function handleComplete(e: Event) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!legacySummary.trim()) {
      setFeedback('Add a short sentence describing what your squad achieved.');
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await onCompleteRaid(legacySummary.trim(), photoFile);
      setFeedback('Raid Legacy enshrined on the neighbourhood map!');
      setTab('warroom');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not complete raid.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section class="drawer" aria-label="Challenge War-Room">
      <div class="drawer-header">
        <ChargeRingCanvas score={readiness.score} status={challenge.status} />
        <div class="drawer-title-wrap">
          <div class="status-row">
            <span class={'pill status-' + challenge.status}>
              {challenge.status === 'completed_legacy'
                ? 'Raid Legacy'
                : challenge.status === 'open_undated'
                  ? 'Open Beacon (Undated)'
                  : readiness.isGreenLight
                    ? 'Green Light — Ready'
                    : 'Scheduled Raid'}
            </span>
          </div>
          <h2>{challenge.title}</h2>
          <p class="muted small">{challenge.place_label}</p>
        </div>
        <button type="button" class="icon-btn" onClick={onClose} aria-label="Close drawer">
          X
        </button>
      </div>

      <div class="step-chips">
        {challenge.nhs_steps.map(function (stepId) {
          const info = NHS_FIVE_STEPS.find(function (s) {
            return s.id === stepId;
          });
          if (!info) return null;
          return (
            <span class="step-chip" style={{ borderColor: info.color, color: info.color }} key={stepId}>
              {info.shortLabel}
            </span>
          );
        })}
      </div>

      <p class="goal-text">{challenge.goal}</p>

      <div class="meta-strip">
        <strong>When:</strong> {formatDate(challenge.starts_at)} ({challenge.duration_mins} min)
      </div>

      {challenge.backup_plan && (
        <div class="meta-strip">
          <strong>Backup Plan:</strong> {challenge.backup_plan}
        </div>
      )}

      {challenge.status === 'completed_legacy' ? (
        <div class="legacy-box">
          <h3>Raid Legacy Story</h3>
          <p>{challenge.legacy_summary || 'Completed together by local neighbours!'}</p>
          {challenge.legacy_photo_url && (
            <img src={challenge.legacy_photo_url} alt="Raid Legacy snapshot" class="legacy-photo" />
          )}
          <button type="button" class="btn-primary full-width" onClick={function () { onRunAgain(challenge); }}>
            Run It Again (Clone Loadout)
          </button>
        </div>
      ) : (
        <div>
          {readiness.synergies.length > 0 && (
            <div class="synergy-bar">
              {readiness.synergies.map(function (syn) {
                return (
                  <span class="synergy-pill" key={syn}>
                    + {syn}
                  </span>
                );
              })}
            </div>
          )}

          <div class="mode-tabs">
            <button
              type="button"
              class={'mode-tab' + (tab === 'warroom' ? ' active' : '')}
              onClick={function () { setTab('warroom'); }}
            >
              Kanban War-Room
            </button>
            <button
              type="button"
              class={'mode-tab' + (tab === 'field' ? ' active' : '')}
              onClick={function () { setTab('field'); }}
            >
              IRL Field Plan
            </button>
          </div>

          {feedback && <div class="notice">{feedback}</div>}

          {tab === 'warroom' ? (
            <div>
              {challenge.status === 'open_undated' && (
                <div class="undated-box">
                  <h3>Squad Date Picker (Undated Beacon)</h3>
                  <p class="small muted">
                    This idea stays on the map until a squad locks a date. Pick an existing slot or suggest one:
                  </p>
                  {proposals.map(function (p) {
                    return (
                      <div class="proposal-row" key={p.id}>
                        <span>{formatDate(p.proposed_start)}</span>
                        <button
                          type="button"
                          class="btn-sm"
                          disabled={busy}
                          onClick={function () { handleLock(p.proposed_start); }}
                        >
                          Lock Date
                        </button>
                      </div>
                    );
                  })}
                  <form class="inline-form" onSubmit={handleAddProposal}>
                    <input
                      type="datetime-local"
                      value={newDateInput}
                      onInput={function (e) { setNewDateInput((e.target as HTMLInputElement).value); }}
                      aria-label="Propose raid date and time"
                    />
                    <button type="submit" class="btn-sm" disabled={busy || !newDateInput}>
                      Suggest
                    </button>
                  </form>
                </div>
              )}

              <div class="lane-tabs" role="tablist">
                <button
                  type="button"
                  class={'lane-tab' + (lane === 'needed' ? ' active' : '')}
                  onClick={function () { setLane('needed'); }}
                >
                  Needed ({readiness.neededCount})
                </button>
                <button
                  type="button"
                  class={'lane-tab' + (lane === 'claimed' ? ' active' : '')}
                  onClick={function () { setLane('claimed'); }}
                >
                  Claimed ({readiness.claimedCount})
                </button>
                <button
                  type="button"
                  class={'lane-tab' + (lane === 'ready' ? ' active' : '')}
                  onClick={function () { setLane('ready'); }}
                >
                  Ready ({readiness.readyCount})
                </button>
              </div>

              {loading ? (
                <p class="muted small">Loading squad loadout...</p>
              ) : laneCards.length === 0 ? (
                <p class="muted small empty-lane">No cards in this lane yet.</p>
              ) : (
                <div class="card-list">
                  {laneCards.map(function (c) {
                    return (
                      <div class="k-card" key={c.id}>
                        <div class="k-card-main">
                          <span class={'kind-tag kind-' + c.kind}>{c.kind}</span>
                          <div class="k-card-title">{c.title}</div>
                          {c.claimed_by_name && (
                            <div class="small muted">Claimed by {c.claimed_by_name}</div>
                          )}
                        </div>
                        <button
                          type="button"
                          class="btn-claim"
                          disabled={busy}
                          onClick={function () { handleCardTap(c); }}
                        >
                          {actionLabelFor(c)}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div class="field-box">
              <h3>On-Site Check-In & Eyes-Up Mode</h3>
              <p class="small muted">
                Host Handshake Code for this raid: <strong>{challenge.handshake_code}</strong>
              </p>

              {!checkedIn ? (
                <form class="inline-form" onSubmit={handleHandshakeCheck}>
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="4-char code"
                    value={handshakeInput}
                    onInput={function (e) { setHandshakeInput((e.target as HTMLInputElement).value); }}
                  />
                  <button type="submit" class="btn-primary">
                    Check In
                  </button>
                </form>
              ) : (
                <form class="stack-form" onSubmit={handleComplete}>
                  <div class="notice">Checked in! Phones in pockets—finish the raid together, then log your legacy.</div>
                  <label class="field-label">
                    What did your squad achieve? (Saved as permanent Raid Legacy)
                    <textarea
                      rows={3}
                      maxLength={280}
                      placeholder="e.g. 5 neighbours fixed 4 bikes and shared hot tea by the bandstand!"
                      value={legacySummary}
                      onInput={function (e) { setLegacySummary((e.target as HTMLTextAreaElement).value); }}
                    />
                  </label>
                  <label class="field-label">
                    Optional snapshot (auto-compressed ~40 KB JPEG)
                    <input
                      type="file"
                      accept="image/*"
                      onChange={function (e) {
                        const files = (e.target as HTMLInputElement).files;
                        setPhotoFile(files && files[0] ? files[0] : null);
                      }}
                    />
                  </label>
                  <button type="submit" class="btn-primary full-width" disabled={busy}>
                    Complete Raid & Plant Legacy Pin
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
