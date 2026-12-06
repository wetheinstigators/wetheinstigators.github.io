import { useEffect, useState } from 'preact/hooks';
import {
  addKanbanCardRemote,
  clearSession,
  completeRaidLegacyRemote,
  compressAndUploadLegacyPhoto,
  createChallengeRemote,
  deleteKanbanCardRemote,
  fetchNearbyChallenges,
  fetchWarRoomDetails,
  loadLatestOfflineFieldPlan,
  loadOfflineChallenges,
  loadOfflineFieldPlan,
  loadSavedSession,
  lockChallengeDateRemote,
  proposeDateRemote,
  saveOfflineFieldPlan,
  toggleDateVoteRemote,
  updateKanbanCardRemote,
  upsertSquadMemberRemote,
} from './lib/supabase';
import {
  NHS_FIVE_STEPS,
  RADIUS_OPTIONS,
  type AuthUser,
  type CardKind,
  type Challenge,
  type DateProposal,
  type KanbanCard,
  type KanbanLane,
  type NhsStepId,
  type SquadMember,
} from './lib/types';
import { MapView } from './components/MapView';
import { WarRoomDrawer } from './components/WarRoomDrawer';
import { DropBeaconModal } from './components/DropBeaconModal';
import { AuthModal } from './components/AuthModal';
import { CelebrationCanvas } from './components/CelebrationCanvas';

const DEFAULT_CENTER: [number, number] = [51.533, -0.048];

function userInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.trim().slice(0, 2).toUpperCase() || 'ME';
}

export function App() {
  const [user, setUser] = useState<AuthUser | null>(function () {
    return loadSavedSession();
  });
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [loadingMap, setLoadingMap] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(function () {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
  });

  const [activeStepFilter, setActiveStepFilter] = useState<NhsStepId | null>(null);
  const [showLegacies, setShowLegacies] = useState(true);
  const [showFilters, setShowFilters] = useState(false);

  const [playerPos, setPlayerPos] = useState<[number, number] | null>(null);
  const [radiusMeters, setRadiusMeters] = useState<number>(50000);
  const [fitTrigger, setFitTrigger] = useState<number>(0);

  const [selected, setSelected] = useState<Challenge | null>(null);
  const [cards, setCards] = useState<KanbanCard[]>([]);
  const [proposals, setProposals] = useState<DateProposal[]>([]);
  const [squadMembers, setSquadMembers] = useState<SquadMember[]>([]);
  const [loadingRoom, setLoadingRoom] = useState(false);
  const [roomIsOfflineCache, setRoomIsOfflineCache] = useState(false);
  const [roomCachedAt, setRoomCachedAt] = useState<string | null>(null);

  const [showDropModal, setShowDropModal] = useState(false);
  const [pickingPin, setPickingPin] = useState(false);
  const [pickedCoords, setPickedCoords] = useState<[number, number] | null>(null);
  const [cloneSource, setCloneSource] = useState<Challenge | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [celebrating, setCelebrating] = useState(false);

  const [savedOfflinePlanAvailable, setSavedOfflinePlanAvailable] = useState(function () {
    return Boolean(loadLatestOfflineFieldPlan());
  });

  const anchorCenter = playerPos || DEFAULT_CENTER;
  const hasActiveFilter = activeStepFilter !== null || !showLegacies || radiusMeters < 50000;

  // Automatically request player location on launch and center/frame 5-10 beacons
  useEffect(function () {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        setPlayerPos([pos.coords.latitude, pos.coords.longitude]);
        setFitTrigger(function (n) {
          return n + 1;
        });
      },
      function () {
        // Permission declined or unavailable — stays cleanly centered on nearest beacons
      },
      { enableHighAccuracy: false, timeout: 6500, maximumAge: 60000 }
    );
  }, []);

  useEffect(
    function () {
      function handleOnline() {
        setIsOffline(false);
        loadNearbyChallenges(anchorCenter[0], anchorCenter[1], radiusMeters, false);
      }
      function handleOffline() {
        setIsOffline(true);
      }
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      return function () {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    },
    [anchorCenter[0], anchorCenter[1], radiusMeters]
  );

  async function loadNearbyChallenges(
    lat: number,
    lng: number,
    radiusM: number,
    shouldAutoFit: boolean
  ) {
    setLoadingMap(true);
    setSyncError(null);
    try {
      const list = await fetchNearbyChallenges(lat, lng, radiusM);
      setChallenges(list);
      setIsOffline(false);
      if (shouldAutoFit) {
        setFitTrigger(function (n) {
          return n + 1;
        });
      }
    } catch (err) {
      const cached = loadOfflineChallenges();
      if (cached.length > 0) {
        setChallenges(cached);
        setIsOffline(true);
        setSyncError('Offline — cached map');
      } else {
        setSyncError(err instanceof Error ? err.message : 'Offline');
      }
    } finally {
      setLoadingMap(false);
    }
  }

  useEffect(
    function () {
      loadNearbyChallenges(anchorCenter[0], anchorCenter[1], radiusMeters, true);
    },
    [radiusMeters]
  );

  function persistCurrentPlan(
    ch: Challenge,
    nextCards: KanbanCard[],
    nextSquad: SquadMember[],
    nextProps: DateProposal[]
  ) {
    const nowIso = new Date().toISOString();
    saveOfflineFieldPlan({
      challenge: ch,
      cards: nextCards,
      squadMembers: nextSquad,
      proposals: nextProps,
      cachedAt: nowIso,
    });
    setSavedOfflinePlanAvailable(true);
  }

  async function openWarRoom(ch: Challenge) {
    setShowFilters(false);
    setShowProfileMenu(false);
    setSelected(ch);
    setLoadingRoom(true);
    setRoomIsOfflineCache(false);
    setRoomCachedAt(null);
    try {
      const details = await fetchWarRoomDetails(ch.id);
      setCards(details.cards);
      setProposals(details.proposals);
      setSquadMembers(details.squadMembers);
      persistCurrentPlan(ch, details.cards, details.squadMembers, details.proposals);
    } catch (_err) {
      const cached = loadOfflineFieldPlan(ch.id);
      if (cached) {
        setCards(cached.cards);
        setProposals(cached.proposals);
        setSquadMembers(cached.squadMembers);
        setRoomIsOfflineCache(true);
        setRoomCachedAt(cached.cachedAt);
      } else {
        setCards([]);
        setProposals([]);
        setSquadMembers([]);
        setRoomIsOfflineCache(true);
      }
    } finally {
      setLoadingRoom(false);
    }
  }

  function handleOpenSavedOfflinePlan() {
    const cached = loadLatestOfflineFieldPlan();
    if (!cached) return;
    setSelected(cached.challenge);
    setCards(cached.cards);
    setProposals(cached.proposals);
    setSquadMembers(cached.squadMembers);
    setRoomIsOfflineCache(true);
    setRoomCachedAt(cached.cachedAt);
  }

  function handleCompassRecenter() {
    setShowFilters(false);
    setShowProfileMenu(false);
    if (!navigator.geolocation) {
      setFitTrigger(function (n) {
        return n + 1;
      });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        setPlayerPos([pos.coords.latitude, pos.coords.longitude]);
        setFitTrigger(function (n) {
          return n + 1;
        });
      },
      function () {
        setFitTrigger(function (n) {
          return n + 1;
        });
      },
      { enableHighAccuracy: true, timeout: 6500 }
    );
  }

  function handleUseGpsForPin() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        const coords: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        setPlayerPos(coords);
        setPickedCoords(coords);
      },
      function () {
        // ignore if denied
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  function ensureSquadMemberLocal(
    list: SquadMember[],
    chId: string,
    u: AuthUser,
    patch: Partial<SquadMember>
  ): SquadMember[] {
    const exists = list.some(function (m) {
      return m.user_id === u.id;
    });
    if (exists) {
      return list.map(function (m) {
        return m.user_id === u.id ? { ...m, ...patch } : m;
      });
    }
    return list.concat([
      {
        challenge_id: chId,
        user_id: u.id,
        display_name: u.displayName,
        is_ready_up: Boolean(patch.is_ready_up),
        checked_in_at: patch.checked_in_at || null,
        verified_complete_at: patch.verified_complete_at || null,
        joined_at: new Date().toISOString(),
      },
    ]);
  }

  async function handleJoinSquad() {
    if (!user || !selected) return;
    const nextSquad = ensureSquadMemberLocal(squadMembers, selected.id, user, {});
    setSquadMembers(nextSquad);
    persistCurrentPlan(selected, cards, nextSquad, proposals);
    if (!user.isLocalGuest) {
      await upsertSquadMemberRemote(user, selected.id, {});
    }
  }

  async function handleToggleReadyUp(nextReady: boolean) {
    if (!user || !selected) return;
    const nextSquad = ensureSquadMemberLocal(squadMembers, selected.id, user, {
      is_ready_up: nextReady,
    });
    setSquadMembers(nextSquad);
    persistCurrentPlan(selected, cards, nextSquad, proposals);
    if (!user.isLocalGuest) {
      await upsertSquadMemberRemote(user, selected.id, { is_ready_up: nextReady });
    }
  }

  async function handleAdvanceCard(card: KanbanCard, nextLane: KanbanLane) {
    if (!user || !selected) return;
    const nextCards = cards.map(function (c) {
      if (c.id !== card.id) return c;
      return {
        ...c,
        lane: nextLane,
        claimed_by: nextLane === 'needed' ? null : user.id,
        claimed_by_name: nextLane === 'needed' ? null : user.displayName,
      };
    });
    setCards(nextCards);

    let nextSquad = squadMembers;
    if (nextLane !== 'needed') {
      nextSquad = ensureSquadMemberLocal(squadMembers, selected.id, user, {});
      setSquadMembers(nextSquad);
    }
    persistCurrentPlan(selected, nextCards, nextSquad, proposals);

    if (!user.isLocalGuest) {
      await updateKanbanCardRemote(user, card.id, selected.id, nextLane);
    }
  }

  async function handleAddCard(kind: CardKind, title: string, isRequired: boolean) {
    if (!user || !selected) return;
    const nextOrder = cards.length + 1;
    if (user.isLocalGuest) {
      const localCard: KanbanCard = {
        id: 'lc-' + Date.now(),
        challenge_id: selected.id,
        kind: kind,
        title: title.slice(0, 60),
        lane: 'needed',
        is_required: isRequired,
        claimed_by: null,
        claimed_by_name: null,
        sort_order: nextOrder,
      };
      const nextCards = cards.concat([localCard]);
      setCards(nextCards);
      persistCurrentPlan(selected, nextCards, squadMembers, proposals);
      return;
    }

    const created = await addKanbanCardRemote(user, selected.id, kind, title, isRequired, nextOrder);
    const nextCards = cards.concat([created]);
    setCards(nextCards);
    persistCurrentPlan(selected, nextCards, squadMembers, proposals);
  }

  async function handleDeleteCard(cardId: string) {
    if (!user || !selected) return;
    const nextCards = cards.filter(function (c) {
      return c.id !== cardId;
    });
    setCards(nextCards);
    persistCurrentPlan(selected, nextCards, squadMembers, proposals);
    if (!user.isLocalGuest) {
      await deleteKanbanCardRemote(user, cardId);
    }
  }

  async function handleProposeDate(isoDate: string) {
    if (!user || !selected) return;
    if (user.isLocalGuest) {
      const nextProps = proposals.concat([
        {
          id: 'local-' + Date.now(),
          challenge_id: selected.id,
          proposed_by: user.id,
          proposed_by_name: user.displayName,
          proposed_start: isoDate,
          duration_mins: selected.duration_mins,
          voter_ids: [user.id],
        },
      ]);
      setProposals(nextProps);
      persistCurrentPlan(selected, cards, squadMembers, nextProps);
      return;
    }
    await proposeDateRemote(user, selected.id, isoDate, selected.duration_mins);
    const refreshed = await fetchWarRoomDetails(selected.id);
    setProposals(refreshed.proposals);
    persistCurrentPlan(selected, refreshed.cards, refreshed.squadMembers, refreshed.proposals);
  }

  async function handleToggleDateVote(proposal: DateProposal) {
    if (!user || !selected) return;
    const existing = Array.isArray(proposal.voter_ids) ? proposal.voter_ids : [];
    const hasVoted = existing.indexOf(user.id) !== -1;
    const optimisticVoters = hasVoted
      ? existing.filter(function (id) {
          return id !== user.id;
        })
      : existing.concat([user.id]);

    const nextProps = proposals.map(function (p) {
      return p.id === proposal.id ? { ...p, voter_ids: optimisticVoters } : p;
    });
    setProposals(nextProps);
    persistCurrentPlan(selected, cards, squadMembers, nextProps);

    if (!user.isLocalGuest) {
      await toggleDateVoteRemote(user, proposal);
    }
  }

  async function handleLockDate(isoDate: string) {
    if (!user || !selected) return;
    const dateCard = cards.find(function (c) {
      return c.title.toLowerCase().indexOf('date') !== -1 && c.lane !== 'ready';
    });

    const updated: Challenge = { ...selected, starts_at: isoDate, status: 'scheduled' };
    setSelected(updated);
    setChallenges(function (prev) {
      return prev.map(function (c) {
        return c.id === updated.id ? updated : c;
      });
    });

    const nextCards = dateCard
      ? cards.map(function (c) {
          return c.id === dateCard.id
            ? { ...c, lane: 'ready' as KanbanLane, claimed_by: user.id, claimed_by_name: user.displayName }
            : c;
        })
      : cards;
    setCards(nextCards);

    const nextSquad = ensureSquadMemberLocal(squadMembers, selected.id, user, {});
    setSquadMembers(nextSquad);
    persistCurrentPlan(updated, nextCards, nextSquad, proposals);

    if (!user.isLocalGuest) {
      await lockChallengeDateRemote(user, selected.id, isoDate, dateCard ? dateCard.id : undefined);
    }
  }

  async function handleCheckIn() {
    if (!user || !selected) return;
    const nowIso = new Date().toISOString();
    const nextSquad = ensureSquadMemberLocal(squadMembers, selected.id, user, {
      checked_in_at: nowIso,
    });
    setSquadMembers(nextSquad);
    persistCurrentPlan(selected, cards, nextSquad, proposals);
    if (!user.isLocalGuest) {
      await upsertSquadMemberRemote(user, selected.id, { checked_in_at: nowIso });
    }
  }

  async function handleVerifyComplete() {
    if (!user || !selected) return;
    const nowIso = new Date().toISOString();
    const existingCheckIn =
      squadMembers.find(function (m) {
        return m.user_id === user.id;
      })?.checked_in_at || nowIso;

    const nextSquad = ensureSquadMemberLocal(squadMembers, selected.id, user, {
      checked_in_at: existingCheckIn,
      verified_complete_at: nowIso,
    });
    setSquadMembers(nextSquad);
    persistCurrentPlan(selected, cards, nextSquad, proposals);
    if (!user.isLocalGuest) {
      await upsertSquadMemberRemote(user, selected.id, {
        checked_in_at: existingCheckIn,
        verified_complete_at: nowIso,
      });
    }
  }

  async function handleCompleteRaid(summary: string, photoFile: File | null) {
    if (!user || !selected) return;
    let photoUrl: string | null = null;
    if (photoFile) {
      if (!user.isLocalGuest) {
        photoUrl = await compressAndUploadLegacyPhoto(user, selected.id, photoFile);
      } else {
        photoUrl = URL.createObjectURL(photoFile);
      }
    }
    const nowIso = new Date().toISOString();
    const updated: Challenge = {
      ...selected,
      status: 'completed_legacy',
      legacy_summary: summary,
      legacy_photo_url: photoUrl,
      completed_at: nowIso,
    };
    const nextSquad = ensureSquadMemberLocal(squadMembers, selected.id, user, {
      checked_in_at: nowIso,
      verified_complete_at: nowIso,
    });

    setSelected(updated);
    setSquadMembers(nextSquad);
    setChallenges(function (prev) {
      return prev.map(function (c) {
        return c.id === updated.id ? updated : c;
      });
    });
    persistCurrentPlan(updated, cards, nextSquad, proposals);

    if (!user.isLocalGuest) {
      await completeRaidLegacyRemote(user, selected.id, summary, photoUrl);
    }

    setCelebrating(true);
  }

  async function handleCreateBeacon(data: {
    title: string;
    goal: string;
    template_key: string;
    place_label: string;
    lat: number;
    lng: number;
    nhs_steps: NhsStepId[];
    starts_at: string | null;
    duration_mins: number;
    backup_plan: string;
    accessibility_tags: string[];
    starterCards: Array<{ kind: string; title: string; is_required: boolean }>;
  }) {
    if (!user) {
      setShowAuthModal(true);
      return;
    }

    setPickedCoords(null);
    setPickingPin(false);

    if (user.isLocalGuest) {
      const localCh: Challenge = {
        id: 'local-' + Date.now(),
        creator_id: user.id,
        creator_name: user.displayName,
        title: data.title,
        goal: data.goal,
        template_key: data.template_key,
        place_label: data.place_label,
        lat: data.lat,
        lng: data.lng,
        nhs_steps: data.nhs_steps,
        status: data.starts_at ? 'scheduled' : 'open_undated',
        starts_at: data.starts_at,
        duration_mins: data.duration_mins,
        backup_plan: data.backup_plan,
        handshake_code: Math.random().toString(36).slice(2, 6).toUpperCase(),
        accessibility_tags: data.accessibility_tags,
        legacy_summary: null,
        legacy_photo_url: null,
        completed_at: null,
        created_at: new Date().toISOString(),
      };
      const localCards: KanbanCard[] = data.starterCards.map(function (sc, i) {
        return {
          id: 'lc-' + i,
          challenge_id: localCh.id,
          kind: sc.kind as KanbanCard['kind'],
          title: sc.title,
          lane: 'needed',
          is_required: sc.is_required,
          claimed_by: null,
          claimed_by_name: null,
          sort_order: i,
        };
      });
      const localSquad: SquadMember[] = [
        {
          challenge_id: localCh.id,
          user_id: user.id,
          display_name: user.displayName,
          is_ready_up: false,
          checked_in_at: null,
          verified_complete_at: null,
          joined_at: new Date().toISOString(),
        },
      ];
      setChallenges(function (prev) {
        return [localCh].concat(prev);
      });
      setSelected(localCh);
      setCards(localCards);
      setSquadMembers(localSquad);
      setProposals([]);
      persistCurrentPlan(localCh, localCards, localSquad, []);
      return;
    }

    const created = await createChallengeRemote(user, data, data.starterCards);
    await loadNearbyChallenges(anchorCenter[0], anchorCenter[1], radiusMeters, false);
    await openWarRoom(created);
  }

  const visibleChallenges = challenges.filter(function (c) {
    if (!showLegacies && c.status === 'completed_legacy') return false;
    if (activeStepFilter !== null && c.nhs_steps.indexOf(activeStepFilter) === -1) return false;
    return true;
  });

  const activePinLat = pickedCoords ? pickedCoords[0] : anchorCenter[0];
  const activePinLng = pickedCoords ? pickedCoords[1] : anchorCenter[1];

  return (
    <div class="game-viewport">
      <main class="map-fullscreen">
        <MapView
          challenges={visibleChallenges}
          selectedId={selected ? selected.id : null}
          onSelect={openWarRoom}
          playerPos={playerPos}
          fallbackCenter={DEFAULT_CENTER}
          fitTrigger={fitTrigger}
          radiusMeters={radiusMeters}
          pickingPin={pickingPin}
          pickedCoords={pickedCoords || anchorCenter}
          onPickCoords={function (lat, lng) {
            setPickedCoords([lat, lng]);
          }}
        />

        {/* Top-Left: Circular Player Avatar Badge (Option A HUD) */}
        {!pickingPin && (
          <div class="hud-top-left">
            <button
              type="button"
              class={'hud-avatar' + (user ? ' signed-in' : '')}
              aria-label={user ? 'Player profile: ' + user.displayName : 'Sign in to play'}
              onClick={function () {
                setShowFilters(false);
                if (!user) {
                  setShowAuthModal(true);
                } else {
                  setShowProfileMenu(!showProfileMenu);
                }
              }}
            >
              {user ? (
                <span class="avatar-initials">{userInitials(user.displayName)}</span>
              ) : (
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                  <circle cx="12" cy="8.5" r="4" fill="#ffffff" />
                  <path d="M5 20c0-3.8 3.1-6.5 7-6.5s7 2.7 7 6.5" fill="#ffffff" />
                </svg>
              )}
              {user && !user.isLocalGuest && <span class="online-pip" />}
            </button>

            {showProfileMenu && user && (
              <div class="hud-popover hud-popover-left">
                <div class="popover-title">{user.displayName}</div>
                <div class="small muted">
                  {user.isLocalGuest ? 'Offline Sandbox' : user.isAnonymous ? 'Live Instigator' : user.email}
                </div>
                <button
                  type="button"
                  class="btn-secondary full-width btn-compact"
                  style={{ marginTop: '8px' }}
                  onClick={function () {
                    clearSession();
                    setUser(null);
                    setShowProfileMenu(false);
                  }}
                >
                  Sign Out
                </button>
              </div>
            )}
          </div>
        )}

        {/* Top-Right: Stacked Circular Compass & Filter Icon Buttons (Option A HUD) */}
        {!pickingPin && (
          <div class="hud-top-right">
            <button
              type="button"
              class="hud-circle-btn"
              onClick={handleCompassRecenter}
              aria-label="Center on my location"
              title="Center on me"
            >
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                <polygon points="12,3 15.5,12 12,10.5 8.5,12" fill="#ef4444" />
                <polygon points="12,21 8.5,12 12,13.5 15.5,12" fill="#64748b" />
                <circle cx="12" cy="12" r="1.5" fill="#ffffff" />
              </svg>
            </button>

            <button
              type="button"
              class={'hud-circle-btn' + (showFilters ? ' active' : '')}
              onClick={function () {
                setShowProfileMenu(false);
                setShowFilters(!showFilters);
              }}
              aria-label="Filter challenges"
              title="Filters"
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <line x1="4" y1="7" x2="20" y2="7" stroke="#0f172a" stroke-width="2" stroke-linecap="round" />
                <circle cx="9" cy="7" r="2.3" fill="#ffffff" stroke="#0f172a" stroke-width="2" />
                <line x1="4" y1="12" x2="20" y2="12" stroke="#0f172a" stroke-width="2" stroke-linecap="round" />
                <circle cx="15" cy="12" r="2.3" fill="#ffffff" stroke="#0f172a" stroke-width="2" />
                <line x1="4" y1="17" x2="20" y2="17" stroke="#0f172a" stroke-width="2" stroke-linecap="round" />
                <circle cx="10" cy="17" r="2.3" fill="#ffffff" stroke="#0f172a" stroke-width="2" />
              </svg>
              {hasActiveFilter && <span class="filter-pip" />}
            </button>

            {showFilters && (
              <div class="hud-popover hud-popover-right" role="region" aria-label="Challenge filters">
                <div class="popover-head">
                  <strong>Filter Map ({visibleChallenges.length})</strong>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      class="btn-link-sm"
                      onClick={function () {
                        setActiveStepFilter(null);
                        setShowLegacies(true);
                        setRadiusMeters(50000);
                      }}
                    >
                      Reset
                    </button>
                  )}
                </div>

                <label class="popover-section">
                  <span class="small muted">Search Radius</span>
                  <select
                    class="popover-select"
                    value={radiusMeters}
                    onChange={function (e) {
                      setRadiusMeters(Number((e.target as HTMLSelectElement).value));
                    }}
                  >
                    {RADIUS_OPTIONS.map(function (opt) {
                      return (
                        <option value={opt.meters} key={opt.meters}>
                          {opt.label === 'All' ? 'Auto (5–10 Nearest)' : opt.label}
                        </option>
                      );
                    })}
                  </select>
                </label>

                <div class="popover-section">
                  <span class="small muted">NHS 5 Steps</span>
                  <div class="popover-chips">
                    {NHS_FIVE_STEPS.map(function (s) {
                      const active = activeStepFilter === s.id;
                      return (
                        <button
                          type="button"
                          key={s.id}
                          class={'filter-chip' + (active ? ' active' : '')}
                          style={active ? { backgroundColor: s.color, borderColor: s.color, color: '#fff' } : {}}
                          onClick={function () {
                            setActiveStepFilter(active ? null : s.id);
                          }}
                        >
                          {s.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label class="checkbox-inline" style={{ marginTop: '6px' }}>
                  <input
                    type="checkbox"
                    checked={showLegacies}
                    onChange={function (e) {
                      setShowLegacies((e.target as HTMLInputElement).checked);
                    }}
                  />
                  <span>Show Past Raid Legacies</span>
                </label>
              </div>
            )}
          </div>
        )}

        {/* Discreet floating offline / loading pill at top-center only when active */}
        {(syncError || isOffline) && !pickingPin && (
          <div class="hud-top-center">
            <button
              type="button"
              class="offline-pill"
              onClick={savedOfflinePlanAvailable ? handleOpenSavedOfflinePlan : undefined}
            >
              {syncError || 'Offline'} {savedOfflinePlanAvailable ? '• Open Field Plan' : ''}
            </button>
          </div>
        )}

        {loadingMap && !isOffline && (
          <div class="hud-top-center">
            <div class="map-toast-pill">Scanning nearby...</div>
          </div>
        )}

        {/* Bottom-Center: Glossy Emerald '+ Drop Challenge' CTA OR Pin Picker Banner */}
        {pickingPin ? (
          <div class="pin-banner" role="status">
            <div>
              <strong>Tap the map to place your Challenge pin</strong>
              <div class="small muted">
                {activePinLat.toFixed(4)}, {activePinLng.toFixed(4)}
              </div>
            </div>
            <div class="pin-banner-actions">
              <button
                type="button"
                class="btn-primary btn-compact"
                onClick={function () {
                  setPickingPin(false);
                }}
              >
                Confirm Pin
              </button>
              <button
                type="button"
                class="btn-secondary btn-compact"
                onClick={function () {
                  setPickingPin(false);
                }}
              >
                Back
              </button>
            </div>
          </div>
        ) : (
          <div class="hud-bottom-center">
            <button
              type="button"
              class="btn-drop-challenge"
              onClick={function () {
                setShowFilters(false);
                setShowProfileMenu(false);
                if (!user) {
                  setShowAuthModal(true);
                  return;
                }
                setCloneSource(null);
                setPickedCoords(null);
                setPickingPin(false);
                setShowDropModal(true);
              }}
            >
              + Drop Challenge
            </button>
          </div>
        )}
      </main>

      {selected && !pickingPin && (
        <WarRoomDrawer
          challenge={selected}
          cards={cards}
          proposals={proposals}
          squadMembers={squadMembers}
          user={user}
          loading={loadingRoom}
          isOfflineCached={roomIsOfflineCache}
          cachedAt={roomCachedAt}
          onClose={function () {
            setSelected(null);
          }}
          onRequireAuth={function () {
            setShowAuthModal(true);
          }}
          onJoinSquad={handleJoinSquad}
          onToggleReadyUp={handleToggleReadyUp}
          onAdvanceCard={handleAdvanceCard}
          onAddCard={handleAddCard}
          onDeleteCard={handleDeleteCard}
          onProposeDate={handleProposeDate}
          onToggleDateVote={handleToggleDateVote}
          onLockDate={handleLockDate}
          onCheckIn={handleCheckIn}
          onVerifyComplete={handleVerifyComplete}
          onCompleteRaid={handleCompleteRaid}
          onRunAgain={function (ch) {
            if (!user) {
              setShowAuthModal(true);
              return;
            }
            setCloneSource(ch);
            setPickedCoords([ch.lat, ch.lng]);
            setPickingPin(false);
            setShowDropModal(true);
          }}
        />
      )}

      {showDropModal && (
        <DropBeaconModal
          pickedLat={activePinLat}
          pickedLng={activePinLng}
          hasCustomPin={Boolean(pickedCoords)}
          hidden={pickingPin}
          cloneFrom={cloneSource}
          onStartPickOnMap={function () {
            if (!pickedCoords) setPickedCoords([anchorCenter[0], anchorCenter[1]]);
            setPickingPin(true);
          }}
          onUseGpsPin={handleUseGpsForPin}
          onClose={function () {
            setShowDropModal(false);
            setPickingPin(false);
          }}
          onCreate={handleCreateBeacon}
        />
      )}

      {showAuthModal && (
        <AuthModal
          onClose={function () {
            setShowAuthModal(false);
          }}
          onSignedIn={function (u) {
            setUser(u);
          }}
        />
      )}

      <CelebrationCanvas
        active={celebrating}
        onDone={function () {
          setCelebrating(false);
        }}
      />
    </div>
  );
}
