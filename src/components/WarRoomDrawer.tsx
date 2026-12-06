import { useEffect, useState } from 'preact/hooks';
import type {
  AuthUser,
  CardKind,
  Challenge,
  DateProposal,
  KanbanCard,
  KanbanLane,
  SquadMember,
} from '../lib/types';
import { NHS_FIVE_STEPS } from '../lib/types';
import { computeReadiness } from '../lib/readiness';
import { ChargeRingCanvas } from './ChargeRingCanvas';

const MAX_KANBAN_CARDS = 12;
const AVATAR_COLORS = ['#0ea5e9', '#16a34a', '#9333ea', '#ea580c', '#0d9488', '#d97706', '#2563eb'];

interface Props {
  challenge: Challenge;
  cards: KanbanCard[];
  proposals: DateProposal[];
  squadMembers: SquadMember[];
  user: AuthUser | null;
  loading: boolean;
  isOfflineCached: boolean;
  cachedAt: string | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onJoinSquad: () => Promise<void>;
  onToggleReadyUp: (nextReady: boolean) => Promise<void>;
  onAdvanceCard: (card: KanbanCard, nextLane: KanbanLane) => Promise<void>;
  onAddCard: (kind: CardKind, title: string, isRequired: boolean) => Promise<void>;
  onDeleteCard: (cardId: string) => Promise<void>;
  onProposeDate: (isoDate: string) => Promise<void>;
  onToggleDateVote: (proposal: DateProposal) => Promise<void>;
  onLockDate: (isoDate: string) => Promise<void>;
  onCheckIn: () => Promise<void>;
  onVerifyComplete: () => Promise<void>;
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

function avatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_COLORS.length;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.trim().slice(0, 2).toUpperCase() || 'IN';
}

function isWithin24Hours(iso: string | null): boolean {
  if (!iso) return false;
  const diff = new Date(iso).getTime() - Date.now();
  return diff <= 24 * 60 * 60 * 1000 && diff >= -4 * 60 * 60 * 1000;
}

export function WarRoomDrawer({
  challenge,
  cards,
  proposals,
  squadMembers,
  user,
  loading,
  isOfflineCached,
  cachedAt,
  onClose,
  onRequireAuth,
  onJoinSquad,
  onToggleReadyUp,
  onAdvanceCard,
  onAddCard,
  onDeleteCard,
  onProposeDate,
  onToggleDateVote,
  onLockDate,
  onCheckIn,
  onVerifyComplete,
  onCompleteRaid,
  onRunAgain,
}: Props) {
  const [lane, setLane] = useState<KanbanLane>('needed');
  const [tab, setTab] = useState<'warroom' | 'field'>(isOfflineCached ? 'field' : 'warroom');
  const [showAddCard, setShowAddCard] = useState(false);
  const [newCardKind, setNewCardKind] = useState<CardKind>('gear');
  const [newCardTitle, setNewCardTitle] = useState('');
  const [newCardRequired, setNewCardRequired] = useState(true);

  const [newDateInput, setNewDateInput] = useState('');
  const [handshakeInput, setHandshakeInput] = useState('');
  const [soloDemoMode, setSoloDemoMode] = useState(false);
  const [legacySummary, setLegacySummary] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(
    function () {
      setFeedback(null);
      setHandshakeInput('');
      setLegacySummary('');
      setPhotoFile(null);
      setShowAddCard(false);
      setTab(isOfflineCached ? 'field' : 'warroom');
    },
    [challenge.id]
  );

  const readiness = computeReadiness(challenge, cards);
  const laneCards = cards.filter(function (c) {
    return c.lane === lane;
  });

  const myMember = user
    ? squadMembers.find(function (m) {
        return m.user_id === user.id;
      }) || null
    : null;

  const readyUpCount = squadMembers.filter(function (m) {
    return m.is_ready_up;
  }).length;

  const checkedInMembers = squadMembers.filter(function (m) {
    return Boolean(m.checked_in_at);
  });

  const verifiedMembers = squadMembers.filter(function (m) {
    return Boolean(m.verified_complete_at);
  });

  const isCheckedIn = Boolean(myMember && myMember.checked_in_at);
  const hasVerified = Boolean(myMember && myMember.verified_complete_at);
  const canEnshrineLegacy = verifiedMembers.length >= 2 || (soloDemoMode && (hasVerified || isCheckedIn));
  const isHost = Boolean(user && challenge.creator_id && user.id === challenge.creator_id);
  const within24h = isWithin24Hours(challenge.starts_at);
  const atCardCap = cards.length >= MAX_KANBAN_CARDS;

  const sortedProposals = proposals.slice().sort(function (a, b) {
    const diff = (b.voter_ids ? b.voter_ids.length : 0) - (a.voter_ids ? a.voter_ids.length : 0);
    if (diff !== 0) return diff;
    return a.proposed_start.localeCompare(b.proposed_start);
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

  async function runAction(fn: () => Promise<void>, successMsg?: string) {
    if (!user) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await fn();
      if (successMsg) setFeedback(successMsg);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddCardSubmit(e: Event) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const trimmed = newCardTitle.trim();
    if (trimmed.length < 2) {
      setFeedback('Enter a short card title (2–60 chars).');
      return;
    }
    if (atCardCap) {
      setFeedback('12-card soft cap reached — keep plans nimble for IRL action!');
      return;
    }
    await runAction(async function () {
      await onAddCard(newCardKind, trimmed, newCardRequired);
      setNewCardTitle('');
      setShowAddCard(false);
      setLane('needed');
    }, 'Added card to War-Room!');
  }

  async function handleAddProposal(e: Event) {
    e.preventDefault();
    if (!newDateInput) return;
    await runAction(async function () {
      const iso = new Date(newDateInput).toISOString();
      await onProposeDate(iso);
      setNewDateInput('');
    }, 'Date slot suggested! Squad can now vote.');
  }

  async function handleHandshakeSubmit(e: Event) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (handshakeInput.trim().toUpperCase() !== challenge.handshake_code.toUpperCase()) {
      setFeedback(
        'Code did not match. Ask the host on site (demo code: ' + challenge.handshake_code + ').'
      );
      return;
    }
    await runAction(
      onCheckIn,
      'Squad Handshake recorded! Phones in pockets — enjoy the IRL raid.'
    );
  }

  async function handleCompleteSubmit(e: Event) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!canEnshrineLegacy) {
      setFeedback(
        'Need 2+ squad members to verify completion (or toggle Solo Test Mode below to test alone).'
      );
      return;
    }
    if (!legacySummary.trim()) {
      setFeedback('Add a short sentence describing what your squad achieved.');
      return;
    }
    await runAction(async function () {
      await onCompleteRaid(legacySummary.trim(), photoFile);
      setTab('warroom');
    }, 'Raid Legacy enshrined permanently on the map!');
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
            {isOfflineCached && <span class="pill status-offline">Offline Cache</span>}
          </div>
          <h2>{challenge.title}</h2>
          <p class="muted small no-margin">{challenge.place_label}</p>
        </div>
        <button type="button" class="icon-btn" onClick={onClose} aria-label="Close drawer">
          X
        </button>
      </div>

      {/* Live Squad Roster Bar (Issue #5) */}
      <div class="roster-bar" aria-label="Squad Roster">
        <div class="roster-header">
          <strong class="small">Squad ({squadMembers.length})</strong>
          {challenge.status !== 'completed_legacy' && !myMember && (
            <button
              type="button"
              class="btn-xs"
              disabled={busy}
              onClick={function () {
                runAction(onJoinSquad, 'Joined the squad!');
              }}
            >
              + Join Squad
            </button>
          )}
        </div>
        <div class="roster-chips">
          {squadMembers.length === 0 ? (
            <span class="small muted">Be the first neighbour to join this squad!</span>
          ) : (
            squadMembers.map(function (m) {
              return (
                <span
                  class={'roster-chip' + (m.is_ready_up ? ' is-ready' : '')}
                  key={m.user_id}
                  title={m.display_name}
                >
                  <span class="avatar-dot" style={{ backgroundColor: avatarColor(m.display_name) }}>
                    {initialsOf(m.display_name)}
                  </span>
                  <span class="roster-name">{m.display_name}</span>
                  {m.verified_complete_at ? (
                    <span class="badge-mini badge-gold">Done</span>
                  ) : m.checked_in_at ? (
                    <span class="badge-mini badge-blue">IRL</span>
                  ) : m.is_ready_up ? (
                    <span class="badge-mini badge-green">Ready</span>
                  ) : null}
                </span>
              );
            })
          )}
        </div>
      </div>

      {/* Fortnite-Style 24h Ready-Up Lobby Toggle (Issue #5) */}
      {challenge.status !== 'completed_legacy' && (
        <div class={'readyup-bar' + (myMember && myMember.is_ready_up ? ' readyup-active' : '')}>
          <div class="readyup-info">
            <strong>
              {within24h ? '24h Ready-Up Lobby Active!' : 'Squad Ready-Up Check'}
            </strong>
            <span class="small muted">
              {readyUpCount} / {Math.max(1, squadMembers.length)} neighbours locked in
            </span>
          </div>
          <button
            type="button"
            class={'btn-readyup' + (myMember && myMember.is_ready_up ? ' active' : '')}
            disabled={busy}
            onClick={function () {
              const nextState = !(myMember && myMember.is_ready_up);
              runAction(
                function () {
                  return onToggleReadyUp(nextState);
                },
                nextState ? 'You are READY UP for the raid!' : 'Ready-Up toggled off.'
              );
            }}
          >
            {myMember && myMember.is_ready_up ? 'READY!' : 'READY UP'}
          </button>
        </div>
      )}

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
          <p class="no-margin">{challenge.legacy_summary || 'Completed together by local neighbours!'}</p>
          {challenge.completed_at && (
            <p class="small muted" style={{ margin: '6px 0' }}>
              Completed {formatDate(challenge.completed_at)}
            </p>
          )}
          {challenge.legacy_photo_url && (
            <div>
              <img
                src={challenge.legacy_photo_url}
                alt="Raid Legacy snapshot"
                class="legacy-photo clickable"
                onClick={function () { setLightboxOpen(true); }}
              />
              <span class="small muted">Tap photo to enlarge</span>
            </div>
          )}
          <button
            type="button"
            class="btn-primary full-width"
            style={{ marginTop: '10px' }}
            onClick={function () { onRunAgain(challenge); }}
          >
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
                  <h3>Squad Date Voting (Undated Beacon)</h3>
                  <p class="small muted no-margin">
                    Vote on slots that work for you, or suggest a new time. Once a squad agrees, lock the winning date!
                  </p>
                  {sortedProposals.length === 0 ? (
                    <p class="small muted" style={{ margin: '6px 0' }}>
                      No dates proposed yet — suggest the first slot below.
                    </p>
                  ) : (
                    sortedProposals.map(function (p, idx) {
                      const voters = Array.isArray(p.voter_ids) ? p.voter_ids : [];
                      const voted = Boolean(user && voters.indexOf(user.id) !== -1);
                      return (
                        <div class="proposal-row" key={p.id}>
                          <div class="proposal-main">
                            <strong>{formatDate(p.proposed_start)}</strong>
                            <span class="small muted">
                              by {p.proposed_by_name}
                              {idx === 0 && voters.length > 0 ? ' • Top Pick' : ''}
                            </span>
                          </div>
                          <div class="proposal-actions">
                            <button
                              type="button"
                              class={'btn-vote' + (voted ? ' voted' : '')}
                              disabled={busy}
                              onClick={function () {
                                runAction(function () {
                                  return onToggleDateVote(p);
                                });
                              }}
                              aria-label="Vote for date"
                            >
                              {voted ? 'Voted' : 'Vote'} ({voters.length})
                            </button>
                            <button
                              type="button"
                              class="btn-sm"
                              disabled={busy}
                              onClick={function () {
                                runAction(
                                  function () {
                                    return onLockDate(p.proposed_start);
                                  },
                                  'Date locked! Beacon is now an Active Scheduled Raid.'
                                );
                              }}
                            >
                              Lock
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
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

              {/* Kanban Lane Tabs + Add Card Trigger (FR-06) */}
              <div class="lane-header-row">
                <span class="small muted">
                  Loadout: <strong>{cards.length} / {MAX_KANBAN_CARDS}</strong> cards
                </span>
                <button
                  type="button"
                  class="btn-xs"
                  disabled={atCardCap && !showAddCard}
                  onClick={function () { setShowAddCard(!showAddCard); }}
                >
                  {showAddCard ? 'Cancel' : atCardCap ? 'Cap Reached (12)' : '+ Add Card'}
                </button>
              </div>

              {showAddCard && (
                <form class="add-card-box" onSubmit={handleAddCardSubmit}>
                  <div class="add-card-row">
                    <select
                      value={newCardKind}
                      onChange={function (e) {
                        setNewCardKind((e.target as HTMLSelectElement).value as CardKind);
                      }}
                      aria-label="Card category"
                    >
                      <option value="role">Role</option>
                      <option value="gear">Gear</option>
                      <option value="prep">Prep</option>
                    </select>
                    <input
                      type="text"
                      maxLength={60}
                      placeholder="Short task or item (max 60 chars)"
                      value={newCardTitle}
                      onInput={function (e) {
                        setNewCardTitle((e.target as HTMLInputElement).value);
                      }}
                      required
                    />
                  </div>
                  <div class="add-card-footer">
                    <label class="checkbox-inline">
                      <input
                        type="checkbox"
                        checked={newCardRequired}
                        onChange={function (e) {
                          setNewCardRequired((e.target as HTMLInputElement).checked);
                        }}
                      />
                      <span>Required for Green Light ({newCardTitle.length}/60)</span>
                    </label>
                    <button type="submit" class="btn-sm" disabled={busy || newCardTitle.trim().length < 2}>
                      Add
                    </button>
                  </div>
                </form>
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
                          <div class="k-card-tags">
                            <span class={'kind-tag kind-' + c.kind}>{c.kind}</span>
                            {!c.is_required && <span class="opt-tag">Optional</span>}
                          </div>
                          <div class="k-card-title">{c.title}</div>
                          {c.claimed_by_name && (
                            <div class="small muted">Claimed by {c.claimed_by_name}</div>
                          )}
                        </div>
                        <div class="k-card-btns">
                          <button
                            type="button"
                            class="btn-claim"
                            disabled={busy}
                            onClick={function () {
                              runAction(function () {
                                return onAdvanceCard(c, nextLaneFor(c));
                              });
                            }}
                          >
                            {actionLabelFor(c)}
                          </button>
                          {isHost && (
                            <button
                              type="button"
                              class="btn-del"
                              disabled={busy}
                              title="Remove card"
                              aria-label="Remove card"
                              onClick={function () {
                                runAction(function () {
                                  return onDeleteCard(c.id);
                                }, 'Card removed.');
                              }}
                            >
                              ×
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div class="field-box">
              {isOfflineCached && (
                <div class="notice offline-notice">
                  <strong>Offline Field Plan Active</strong>
                  {cachedAt ? ' (saved ' + formatDate(cachedAt) + ')' : ''} — all meeting details &
                  checklist stay readable outdoors without signal.
                </div>
              )}

              <h3>Eyes-Up Field Card & On-Site Check-In</h3>
              <div class="field-summary">
                <div>
                  <strong>Spot:</strong> {challenge.place_label}
                </div>
                <div>
                  <strong>Host Handshake Code:</strong>{' '}
                  <code class="handshake-pill">{challenge.handshake_code}</code>
                </div>
                <div>
                  <strong>Checked In On Site:</strong> {checkedInMembers.length} neighbour
                  {checkedInMembers.length === 1 ? '' : 's'}
                </div>
              </div>

              {/* Compact Offline-Safe Checklist Recap */}
              {cards.length > 0 && (
                <div class="field-checklist">
                  <strong class="small">Ready & Claimed Checklist:</strong>
                  <ul>
                    {cards.map(function (c) {
                      return (
                        <li key={c.id} class={c.lane === 'ready' ? 'done-item' : ''}>
                          [{c.lane === 'ready' ? 'OK' : c.lane === 'claimed' ? 'CLM' : 'TODO'}]{' '}
                          {c.title}
                          {c.claimed_by_name ? ' — ' + c.claimed_by_name : ''}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {/* Step 1: On-Site Handshake Check-In */}
              {!isCheckedIn ? (
                <div class="step-block">
                  <strong class="small">Step 1 — IRL Handshake Check-In</strong>
                  <form class="inline-form" onSubmit={handleHandshakeSubmit}>
                    <input
                      type="text"
                      maxLength={4}
                      placeholder="4-char code"
                      value={handshakeInput}
                      onInput={function (e) {
                        setHandshakeInput((e.target as HTMLInputElement).value);
                      }}
                    />
                    <button type="submit" class="btn-primary" disabled={busy}>
                      Check In
                    </button>
                  </form>
                  {isHost && (
                    <button
                      type="button"
                      class="btn-secondary full-width"
                      style={{ marginTop: '6px' }}
                      disabled={busy}
                      onClick={function () {
                        runAction(onCheckIn, 'Host checked in on site!');
                      }}
                    >
                      1-Tap Host Check-In ({challenge.handshake_code})
                    </button>
                  )}
                </div>
              ) : (
                <div class="step-block">
                  <div class="notice">
                    Checked in on site! Stay phone-down until the raid wraps up, then verify
                    completion together.
                  </div>

                  {/* Step 2: Mutual 2+ Completion Verification (Issue #6) */}
                  <div class="verify-box">
                    <div class="verify-head">
                      <strong>
                        Step 2 — Mutual Verification ({verifiedMembers.length} / 2 Squad)
                      </strong>
                    </div>
                    {verifiedMembers.length > 0 && (
                      <p class="small muted no-margin">
                        Verified by:{' '}
                        {verifiedMembers
                          .map(function (m) {
                            return m.display_name;
                          })
                          .join(', ')}
                      </p>
                    )}
                    {!hasVerified ? (
                      <button
                        type="button"
                        class="btn-secondary full-width"
                        style={{ marginTop: '6px' }}
                        disabled={busy}
                        onClick={function () {
                          runAction(
                            onVerifyComplete,
                            'Your completion vote is recorded! Need 2+ squad members to plant the Raid Legacy.'
                          );
                        }}
                      >
                        Confirm We Finished Together
                      </button>
                    ) : (
                      <p class="small" style={{ color: '#166534', margin: '6px 0 0' }}>
                        You verified completion!
                        {verifiedMembers.length < 2
                          ? ' Waiting for 1 more neighbour (or enable Solo Test Mode below).'
                          : ' 2+ squad members verified — ready to plant Raid Legacy!'}
                      </p>
                    )}

                    <label class="checkbox-row solo-toggle">
                      <input
                        type="checkbox"
                        checked={soloDemoMode}
                        onChange={function (e) {
                          setSoloDemoMode((e.target as HTMLInputElement).checked);
                        }}
                      />
                      <span>Solo Test Mode (allow 1-player completion for testing)</span>
                    </label>
                  </div>

                  {/* Step 3: Enshrine Raid Legacy */}
                  <form class="stack-form" onSubmit={handleCompleteSubmit}>
                    <label class="field-label">
                      Step 3 — What did your squad achieve? (Saved as permanent Raid Legacy)
                      <textarea
                        rows={3}
                        maxLength={280}
                        placeholder="e.g. 5 neighbours fixed 4 bikes and shared hot tea by the bandstand!"
                        value={legacySummary}
                        onInput={function (e) {
                          setLegacySummary((e.target as HTMLTextAreaElement).value);
                        }}
                      />
                    </label>
                    <label class="field-label">
                      Optional snapshot (auto-compressed &lt;90 KB JPEG)
                      <input
                        type="file"
                        accept="image/*"
                        onChange={function (e) {
                          const files = (e.target as HTMLInputElement).files;
                          setPhotoFile(files && files[0] ? files[0] : null);
                        }}
                      />
                    </label>
                    <button
                      type="submit"
                      class="btn-primary full-width"
                      disabled={busy || !canEnshrineLegacy}
                    >
                      {canEnshrineLegacy
                        ? 'Complete Raid & Plant Legacy Pin'
                        : 'Waiting for 2+ Verifications (' + verifiedMembers.length + '/2)'}
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {lightboxOpen && challenge.legacy_photo_url && (
        <div
          class="modal-backdrop"
          onClick={function () { setLightboxOpen(false); }}
          role="dialog"
          aria-modal="true"
          aria-label="Raid Legacy photo full view"
        >
          <div class="lightbox-card" onClick={function (e) { e.stopPropagation(); }}>
            <img src={challenge.legacy_photo_url} alt="Raid Legacy full snapshot" class="lightbox-img" />
            <p class="small" style={{ color: '#ffffff', margin: '8px 0 4px' }}>
              {challenge.legacy_summary}
            </p>
            <button
              type="button"
              class="btn-secondary full-width"
              onClick={function () { setLightboxOpen(false); }}
            >
              Close Photo
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
