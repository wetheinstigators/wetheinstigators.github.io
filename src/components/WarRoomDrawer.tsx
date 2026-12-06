import { useEffect, useState } from 'preact/hooks';
import type {
  AuthUser,
  CardKind,
  Challenge,
  DateProposal,
  KanbanCard,
  SquadMember,
} from '../lib/types';
import { cardClaimCount, cardTargetCount, computeReadiness, isCardFulfilled } from '../lib/readiness';
import { QuarterHourPicker, defaultUpcomingSlotIso } from './QuarterHourPicker';

const MAX_LOADOUT_ITEMS = 12;
const AVATAR_PALETTE = ['#22A06B', '#D97706', '#2563EB', '#0D9488', '#C2410C', '#64748B'];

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
  onToggleCardClaim: (card: KanbanCard) => Promise<void>;
  onAddCard: (
    kind: CardKind,
    title: string,
    targetCount: number,
    assignSelf: boolean
  ) => Promise<void>;
  onDeleteCard: (cardId: string) => Promise<void>;
  onProposeDate: (isoDate: string) => Promise<void>;
  onToggleDateVote: (proposal: DateProposal) => Promise<void>;
  onLockDate: (isoDate: string) => Promise<void>;
  onCheckIn: () => Promise<void>;
  onVerifyComplete: () => Promise<void>;
  onCompleteRaid: (summary: string, photoFile: File | null) => Promise<void>;
  onRunAgain: (challenge: Challenge) => void;
}

function formatShortDate(iso: string | null): string {
  if (!iso) return 'Date TBC';
  try {
    const d = new Date(iso);
    return d.toLocaleString('en-GB', {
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

function getCountdownLabel(challenge: Challenge, nowMs: number): string {
  if (!challenge.starts_at) return 'Date not set';
  const startMs = new Date(challenge.starts_at).getTime();
  if (!isFinite(startMs)) return 'Date not set';

  const diff = startMs - nowMs;
  if (diff > 0) {
    const minutes = Math.ceil(diff / 60000);
    if (minutes >= 60) return 'T-' + Math.ceil(minutes / 60) + 'h';
    return 'T-' + minutes + 'm';
  }

  const elapsed = Math.floor((nowMs - startMs) / 60000);
  const duration = Math.max(0, challenge.duration_mins || 0);
  if (elapsed >= duration) return 'Raid complete';
  const hours = Math.floor(elapsed / 60);
  const mins = elapsed % 60;
  return 'T+' + hours + ':' + (mins < 10 ? '0' : '') + mins;
}

function renderShortNote(note: string) {
  const parts = note.split(/(https?:\/\/[^\s<>"']+)/gi);
  return parts.map(function (part, index) {
    if (!/^https?:\/\//i.test(part)) return part;

    let url = part;
    let trailing = '';
    while (/[.,!?;:]$/.test(url)) {
      trailing = url.slice(-1) + trailing;
      url = url.slice(0, -1);
    }
    while (url.charAt(url.length - 1) === ')' && (url.match(/\(/g) || []).length < (url.match(/\)/g) || []).length) {
      trailing = ')' + trailing;
      url = url.slice(0, -1);
    }

    let valid = false;
    try {
      const parsed = new URL(url);
      valid = (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
    } catch (_e) {
      valid = false;
    }
    if (!valid) return part;

    return (
      <span key={index}>
        <a class="short-note-link" href={url} target="_blank" rel="noopener noreferrer">
          {url}
        </a>
        {trailing}
      </span>
    );
  });
}

function avatarTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_PALETTE.length;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.trim().slice(0, 2).toUpperCase() || 'IN';
}

function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

interface RosterAvatar {
  id: string;
  name: string;
  isReady: boolean;
}

function buildVisualSquad(squadMembers: SquadMember[], cards: KanbanCard[]): RosterAvatar[] {
  const map: Record<string, RosterAvatar> = {};
  const list: RosterAvatar[] = [];

  for (let i = 0; i < squadMembers.length; i++) {
    const m = squadMembers[i];
    const key = m.display_name.trim().toLowerCase();
    if (!map[key]) {
      const entry = { id: m.user_id, name: m.display_name, isReady: m.is_ready_up };
      map[key] = entry;
      list.push(entry);
    }
  }

  for (let i = 0; i < cards.length; i++) {
    const claimants = cards[i].claimants || [];
    for (let j = 0; j < claimants.length; j++) {
      const cl = claimants[j];
      const key = cl.display_name.trim().toLowerCase();
      if (!map[key]) {
        const entry = { id: cl.user_id, name: cl.display_name, isReady: true };
        map[key] = entry;
        list.push(entry);
      }
    }
  }

  return list;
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
  onToggleCardClaim,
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
  const [tab, setTab] = useState<'loadout' | 'day'>(isOfflineCached ? 'day' : 'loadout');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newKind, setNewKind] = useState<'role' | 'gear'>('role');
  const [newTitle, setNewTitle] = useState('');
  const [newTarget, setNewTarget] = useState(2);
  const [assignSelf, setAssignSelf] = useState(true);

  const [newDateInput, setNewDateInput] = useState(function () {
    return defaultUpcomingSlotIso();
  });
  const [handshakeInput, setHandshakeInput] = useState('');
  const [soloDemoMode, setSoloDemoMode] = useState(false);
  const [legacySummary, setLegacySummary] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [clockNow, setClockNow] = useState(Date.now());

  useEffect(function () {
    const timer = window.setInterval(function () {
      setClockNow(Date.now());
    }, 30000);
    return function () {
      window.clearInterval(timer);
    };
  }, []);

  useEffect(
    function () {
      setFeedback(null);
      setHandshakeInput('');
      setLegacySummary('');
      setPhotoFile(null);
      setShowAddForm(false);
      setTab(isOfflineCached ? 'day' : 'loadout');
    },
    [challenge.id]
  );

  const readiness = computeReadiness(challenge, cards);
  const visualSquad = buildVisualSquad(squadMembers, cards);
  const countdownLabel = getCountdownLabel(challenge, clockNow);
  const shortNote = challenge.goal && challenge.goal.trim() !== challenge.title.trim() ? challenge.goal : '';

  const myMember = user
    ? squadMembers.find(function (m) {
        return m.user_id === user.id;
      }) || null
    : null;

  const myCards = user
    ? cards.filter(function (c) {
        return (c.claimants || []).some(function (cl) {
          return cl.user_id === user.id;
        });
      })
    : [];

  const isInSquad = Boolean(myMember || myCards.length > 0);
  const isReadyUp = Boolean(myMember && myMember.is_ready_up);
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
  const atCardCap = cards.length >= MAX_LOADOUT_ITEMS;

  // Separate Roles and Supplies cleanly so one person can clearly pick a Role AND/OR Supply
  const roleCards = cards.filter(function (c) {
    return c.kind === 'role';
  });
  const supplyCards = cards.filter(function (c) {
    return c.kind !== 'role';
  });

  const sortedProposals = proposals.slice().sort(function (a, b) {
    const diff = (b.voter_ids ? b.voter_ids.length : 0) - (a.voter_ids ? a.voter_ids.length : 0);
    if (diff !== 0) return diff;
    return a.proposed_start.localeCompare(b.proposed_start);
  });

  // Build 5-node (or N-node capped at 5) stepped readiness track matching Option 3
  const stepCount = Math.min(5, Math.max(3, readiness.totalSteps));
  const filledNodeCount =
    readiness.totalSteps > 0
      ? Math.round((readiness.filledSteps / readiness.totalSteps) * stepCount)
      : 0;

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
      setFeedback(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddSubmit(e: Event) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    const trimmed = newTitle.trim();
    if (trimmed.length < 2) {
      setFeedback('Enter a short role or material name.');
      return;
    }
    if (atCardCap) {
      setFeedback('Loadout is full (12 items max) — keep plans simple.');
      return;
    }
    await runAction(async function () {
      await onAddCard(newKind, trimmed, newTarget, assignSelf);
      setNewTitle('');
      setShowAddForm(false);
    }, assignSelf ? 'Added & signed you up!' : 'Added to Loadout.');
  }

  async function handleAddProposal(e: Event) {
    e.preventDefault();
    if (!newDateInput) return;
    await runAction(async function () {
      const iso = new Date(newDateInput).toISOString();
      await onProposeDate(iso);
    }, 'Time suggested for the squad.');
  }

  async function handleHandshakeSubmit(e: Event) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (handshakeInput.trim().toUpperCase() !== challenge.handshake_code.toUpperCase()) {
      setFeedback('Code did not match (code: ' + challenge.handshake_code + ').');
      return;
    }
    await runAction(onCheckIn, 'Checked in! Enjoy the raid.');
  }

  async function handleCompleteSubmit(e: Event) {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!canEnshrineLegacy) {
      setFeedback('Need 2+ squad members to confirm (or enable Solo Test below).');
      return;
    }
    if (!legacySummary.trim()) {
      setFeedback('Write a short line on what your squad achieved.');
      return;
    }
    await runAction(async function () {
      await onCompleteRaid(legacySummary.trim(), photoFile);
      setTab('loadout');
    }, 'Raid Legacy saved on the map!');
  }

  function renderLoadoutRow(c: KanbanCard) {
    const claimants = c.claimants || [];
    const count = cardClaimCount(c);
    const target = cardTargetCount(c);
    const fulfilled = isCardFulfilled(c);
    const partial = count > 0 && !fulfilled;
    const isMine = Boolean(
      user &&
        claimants.some(function (cl) {
          return cl.user_id === user.id;
        })
    );
    const isRole = c.kind === 'role';

    const namesText =
      claimants.length > 0
        ? claimants
            .map(function (cl) {
              return user && cl.user_id === user.id ? 'You' : firstNameOf(cl.display_name);
            })
            .join(', ')
        : isRole
          ? 'Open role'
          : 'Needed';

    const slotLabel = target > 1 ? count + '/' + target : count > 1 ? count + ' bringing' : '';

    const btnLabel = isMine
      ? isRole
        ? 'Joined'
        : 'Bringing'
      : isRole
        ? '+ Join'
        : count > 0
          ? '+ Bring'
          : 'Bring';

    return (
      <div class="loadout-row" key={c.id}>
        <button
          type="button"
          class={
            'check-orb' +
            (fulfilled ? ' is-done' : partial ? ' is-partial' : '') +
            (isMine ? ' is-mine' : '')
          }
          disabled={busy}
          aria-label={(isMine ? 'Remove yourself from ' : 'Claim ') + c.title}
          onClick={function () {
            runAction(function () {
              return onToggleCardClaim(c);
            });
          }}
        >
          {fulfilled || isMine ? (
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
              <path
                d="M3.2 8.4l3 3 6.6-6.8"
                fill="none"
                stroke="#FAF7F0"
                stroke-width="2.4"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          ) : partial ? (
            <span class="orb-dot" />
          ) : null}
        </button>

        <div class="loadout-info">
          <div class="loadout-title-line">
            <span class="loadout-title">{c.title}</span>
            {slotLabel && <span class="loadout-count">{slotLabel}</span>}
          </div>
          <div class={'loadout-sub' + (isMine ? ' mine-sub' : '')}>{namesText}</div>
        </div>

        <div class="loadout-actions">
          <button
            type="button"
            class={'btn-pill-action' + (isMine ? ' active' : '')}
            disabled={busy}
            onClick={function () {
              runAction(function () {
                return onToggleCardClaim(c);
              });
            }}
          >
            {btnLabel}
          </button>
          {isHost && (
            <button
              type="button"
              class="btn-row-remove"
              disabled={busy}
              aria-label={'Remove ' + c.title}
              onClick={function () {
                runAction(function () {
                  return onDeleteCard(c.id);
                });
              }}
            >
              ×
            </button>
          )}
        </div>
      </div>
    );
  }

  const squadNamesSummary =
    visualSquad.length === 0
      ? 'Be the first to join this squad'
      : visualSquad
          .slice(0, 3)
          .map(function (m) {
            return firstNameOf(m.name);
          })
          .join(', ') +
        (visualSquad.length > 3
          ? ' +' + (visualSquad.length - 3) + ' more'
          : ' · open spots');

  return (
    <section class="drawer" aria-label="Challenge details">
      <div class="sheet-top-bar">
        <span class="sheet-handle" aria-hidden="true" />
        <button type="button" class="sheet-close" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>

      <div class="drawer-scroll">
        {/* Centered Editorial-Game Header (Option 3) */}
        <header class="sheet-header">
          <h2>{challenge.title}</h2>
          <p class="sheet-meta">
            {challenge.place_label} · {formatShortDate(challenge.starts_at)}
          </p>
          {shortNote && <p class="challenge-short-note">{renderShortNote(shortNote)}</p>}
        </header>

        {/* Stepped Emerald Readiness Track */}
        {challenge.status !== 'completed_legacy' && (
          <div class="readiness-block" aria-label={readiness.filledSteps + ' of ' + readiness.totalSteps + ' ready'}>
            <div class="step-track">
              {Array.from({ length: stepCount }).map(function (_item, idx) {
                const filled = idx < filledNodeCount;
                return (
                  <div class="step-node-wrap" key={idx}>
                    {idx > 0 && <span class={'step-line' + (filled ? ' filled' : '')} />}
                    <span class={'step-dot' + (filled ? ' filled' : '')} />
                  </div>
                );
              })}
            </div>
            <div class="readiness-caption">
              {readiness.filledSteps} of {readiness.totalSteps} ready
              {isOfflineCached ? ' · Offline' : ''}
            </div>
          </div>
        )}

        {/* Overlapping Squad Avatars */}
        <div class="squad-cluster">
          <div class="avatar-stack">
            {visualSquad.slice(0, 4).map(function (m) {
              return (
                <span
                  class="stack-avatar"
                  style={{ backgroundColor: avatarTone(m.name) }}
                  key={m.id + m.name}
                  title={m.name}
                >
                  {initialsOf(m.name)}
                </span>
              );
            })}
            {challenge.status !== 'completed_legacy' && (
              <button
                type="button"
                class="stack-avatar stack-open"
                aria-label="Join squad"
                disabled={busy}
                onClick={function () {
                  if (!isInSquad) {
                    runAction(onJoinSquad, 'Joined the squad!');
                  } else {
                    setShowAddForm(true);
                  }
                }}
              >
                +
              </button>
            )}
          </div>
          <div class="squad-caption">{squadNamesSummary}</div>
        </div>

        {challenge.status === 'completed_legacy' ? (
          <div class="legacy-paper">
          <p class="legacy-story">
            {challenge.legacy_summary || 'Completed together by local neighbours.'}
          </p>
          {challenge.legacy_photo_url && (
            <img
              src={challenge.legacy_photo_url}
              alt="Raid Legacy snapshot"
              class="legacy-photo clickable"
              onClick={function () {
                setLightboxOpen(true);
              }}
            />
          )}
          <button
            type="button"
            class="btn-tactile full-width"
            onClick={function () {
              onRunAgain(challenge);
            }}
          >
            Run It Again
          </button>
        </div>
      ) : (
        <div class="sheet-body">
          {/* Quiet 2-Tab Pill Switcher */}
          <div class="paper-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'loadout'}
              class={'paper-tab' + (tab === 'loadout' ? ' active' : '')}
              onClick={function () {
                setTab('loadout');
              }}
            >
              Loadout
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'day'}
              class={'paper-tab' + (tab === 'day' ? ' active' : '')}
              onClick={function () {
                setTab('day');
              }}
            >
              On the Day
            </button>
          </div>

          {feedback && <div class="paper-notice">{feedback}</div>}

          {tab === 'loadout' ? (
            <div class="loadout-panel">
              {challenge.status === 'open_undated' && (
                <div class="date-vote-strip">
                  <div class="group-label">Pick a Date</div>
                  {sortedProposals.map(function (p) {
                    const voters = Array.isArray(p.voter_ids) ? p.voter_ids : [];
                    const voted = Boolean(user && voters.indexOf(user.id) !== -1);
                    return (
                      <div class="date-row" key={p.id}>
                        <span class="date-label">{formatShortDate(p.proposed_start)}</span>
                        <div class="date-btns">
                          <button
                            type="button"
                            class={'btn-pill-action' + (voted ? ' active' : '')}
                            disabled={busy}
                            onClick={function () {
                              runAction(function () {
                                return onToggleDateVote(p);
                              });
                            }}
                          >
                            {voters.length} {voted ? '✓' : '+'}
                          </button>
                          <button
                            type="button"
                            class="btn-pill-subtle"
                            disabled={busy}
                            onClick={function () {
                              runAction(function () {
                                return onLockDate(p.proposed_start);
                              }, 'Date locked!');
                            }}
                          >
                            Lock
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  <form class="suggest-date-form" onSubmit={handleAddProposal}>
                    <QuarterHourPicker
                      value={newDateInput}
                      onChange={setNewDateInput}
                      ariaLabel="Suggest date and time"
                    />
                    <button type="submit" class="btn-pill-action active full-width" disabled={busy || !newDateInput}>
                      Suggest Time
                    </button>
                  </form>
                </div>
              )}

              {loading ? (
                <p class="muted-center">Loading loadout...</p>
              ) : (
                <div>
                  {roleCards.length > 0 && (
                    <div class="loadout-group">
                      <div class="group-label">Roles</div>
                      {roleCards.map(renderLoadoutRow)}
                    </div>
                  )}

                  {supplyCards.length > 0 && (
                    <div class="loadout-group">
                      <div class="group-label">Supplies</div>
                      {supplyCards.map(renderLoadoutRow)}
                    </div>
                  )}

                  {cards.length === 0 && (
                    <p class="muted-center">Add the first role or supply below.</p>
                  )}
                </div>
              )}

              {/* Compact inline composer to add yourself in a Role or Supply */}
              {!showAddForm ? (
                <button
                  type="button"
                  class="btn-add-ghost"
                  disabled={atCardCap}
                  onClick={function () {
                    setShowAddForm(true);
                  }}
                >
                  {atCardCap ? 'Loadout full (12 max)' : '+ Add role or supply'}
                </button>
              ) : (
                <form class="add-composer" onSubmit={handleAddSubmit}>
                  <div class="composer-type-row">
                    <button
                      type="button"
                      class={'type-chip' + (newKind === 'role' ? ' active' : '')}
                      onClick={function () {
                        setNewKind('role');
                        setNewTarget(2);
                      }}
                    >
                      Role
                    </button>
                    <button
                      type="button"
                      class={'type-chip' + (newKind === 'gear' ? ' active' : '')}
                      onClick={function () {
                        setNewKind('gear');
                        setNewTarget(1);
                      }}
                    >
                      Supply / Material
                    </button>
                  </div>

                  <input
                    type="text"
                    class="paper-input"
                    maxLength={60}
                    placeholder={
                      newKind === 'role'
                        ? 'e.g. Litter Picker, Route Spotter'
                        : 'e.g. Flask of Tea, Spare Gloves'
                    }
                    value={newTitle}
                    onInput={function (e) {
                      setNewTitle((e.target as HTMLInputElement).value);
                    }}
                    required
                  />

                  <div class="composer-opts">
                    {newKind === 'role' && (
                      <label class="slots-stepper">
                        <span>Spots</span>
                        <select
                          value={newTarget}
                          onChange={function (e) {
                            setNewTarget(Number((e.target as HTMLSelectElement).value));
                          }}
                        >
                          <option value={1}>1</option>
                          <option value={2}>2</option>
                          <option value={3}>3</option>
                          <option value={4}>4</option>
                          <option value={6}>6</option>
                        </select>
                      </label>
                    )}

                    <label class="self-check">
                      <input
                        type="checkbox"
                        checked={assignSelf}
                        onChange={function (e) {
                          setAssignSelf((e.target as HTMLInputElement).checked);
                        }}
                      />
                      <span>{newKind === 'role' ? 'Add me' : "I'll bring it"}</span>
                    </label>
                  </div>

                  <div class="composer-btns">
                    <button
                      type="button"
                      class="btn-pill-subtle"
                      onClick={function () {
                        setShowAddForm(false);
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      class="btn-pill-action active"
                      disabled={busy || newTitle.trim().length < 2}
                    >
                      Add
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            /* On the Day Tab (Eyes-Up Field Card) */
            <div class="day-panel">
              <div class="raid-countdown" aria-live="polite">{countdownLabel}</div>

              <div class="day-facts">
                <div class="day-fact-row">
                  <span class="fact-key">Meet</span>
                  <span class="fact-val">{challenge.place_label}</span>
                </div>
                <div class="day-fact-row">
                  <span class="fact-key">Code</span>
                  <code class="handshake-code">{challenge.handshake_code}</code>
                </div>
                <div class="day-fact-row">
                  <span class="fact-key">On site</span>
                  <span class="fact-val">{checkedInMembers.length} checked in</span>
                </div>
              </div>

              {isOfflineCached && cachedAt && (
                <div class="paper-notice">Saved offline ({formatShortDate(cachedAt)})</div>
              )}

              {!isCheckedIn ? (
                <div class="day-section">
                  <div class="group-label">Check In On Site</div>
                  <form class="inline-paper-form" onSubmit={handleHandshakeSubmit}>
                    <input
                      type="text"
                      maxLength={4}
                      placeholder="4-char code"
                      value={handshakeInput}
                      onInput={function (e) {
                        setHandshakeInput((e.target as HTMLInputElement).value);
                      }}
                    />
                    <button type="submit" class="btn-pill-action active" disabled={busy}>
                      Check In
                    </button>
                  </form>
                  {isHost && (
                    <button
                      type="button"
                      class="btn-add-ghost"
                      disabled={busy}
                      onClick={function () {
                        runAction(onCheckIn, 'Host checked in!');
                      }}
                    >
                      1-Tap Host Check-In ({challenge.handshake_code})
                    </button>
                  )}
                </div>
              ) : (
                <div class="day-section">
                  <div class="paper-notice">Checked in — phones away until you wrap up!</div>

                  <div class="group-label">Wrap Up ({verifiedMembers.length}/2 verified)</div>
                  {!hasVerified ? (
                    <button
                      type="button"
                      class="btn-pill-action full-width"
                      disabled={busy}
                      onClick={function () {
                        runAction(onVerifyComplete, 'Completion confirmed!');
                      }}
                    >
                      Confirm We Finished
                    </button>
                  ) : (
                    <p class="loadout-sub mine-sub">You confirmed completion.</p>
                  )}

                  <label class="self-check" style={{ marginTop: '8px' }}>
                    <input
                      type="checkbox"
                      checked={soloDemoMode}
                      onChange={function (e) {
                        setSoloDemoMode((e.target as HTMLInputElement).checked);
                      }}
                    />
                    <span>Solo test mode</span>
                  </label>

                  <form class="stack-form" style={{ marginTop: '10px' }} onSubmit={handleCompleteSubmit}>
                    <textarea
                      class="paper-input"
                      rows={2}
                      maxLength={280}
                      placeholder="What did your squad achieve?"
                      value={legacySummary}
                      onInput={function (e) {
                        setLegacySummary((e.target as HTMLTextAreaElement).value);
                      }}
                    />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={function (e) {
                        const files = (e.target as HTMLInputElement).files;
                        setPhotoFile(files && files[0] ? files[0] : null);
                      }}
                    />
                    <button
                      type="submit"
                      class="btn-tactile full-width"
                      disabled={busy || !canEnshrineLegacy}
                    >
                      {canEnshrineLegacy
                        ? 'Save Raid Legacy'
                        : 'Waiting for 2+ (' + verifiedMembers.length + '/2)'}
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
        </div>
      )}
      </div>

      {challenge.status !== 'completed_legacy' && (
        <div class="sheet-footer">
          {myCards.length > 0 && (
            <div class="my-commitments">
              You:{' '}
              {myCards
                .map(function (c) {
                  return c.title;
                })
                .join(' · ')}
            </div>
          )}
          <button
            type="button"
            class={'btn-tactile full-width' + (isReadyUp ? ' is-ready' : '')}
            disabled={busy}
            onClick={function () {
              if (!isInSquad) {
                runAction(onJoinSquad, 'You joined the squad!');
              } else {
                runAction(
                  function () {
                    return onToggleReadyUp(!isReadyUp);
                  },
                  !isReadyUp ? "You're ready for the raid!" : 'Ready status paused.'
                );
              }
            }}
          >
            {!isInSquad ? 'Join Squad' : isReadyUp ? '✓ Ready for Raid' : 'Ready Up'}
          </button>
        </div>
      )}

      {lightboxOpen && challenge.legacy_photo_url && (
        <div
          class="modal-backdrop"
          onClick={function () {
            setLightboxOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Raid Legacy photo"
        >
          <div
            class="lightbox-card"
            onClick={function (e) {
              e.stopPropagation();
            }}
          >
            <img src={challenge.legacy_photo_url} alt="Raid Legacy snapshot" class="lightbox-img" />
            <p class="small" style={{ color: '#FAF7F0', margin: '8px 0 6px' }}>
              {challenge.legacy_summary}
            </p>
            <button
              type="button"
              class="btn-secondary full-width"
              onClick={function () {
                setLightboxOpen(false);
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
