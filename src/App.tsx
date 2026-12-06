import { useEffect, useRef, useState } from 'preact/hooks';
import {
  addKanbanCardRemote,
  clearSession,
  completeRaidLegacyRemote,
  compressAndUploadLegacyPhoto,
  computeLaneForClaimants,
  createChallengeRemote,
  fetchChallengeById,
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
  toggleCardClaimRemote,
  toggleDateVoteRemote,
  upsertSquadMemberRemote,
} from './lib/supabase';
import {
  RADIUS_OPTIONS,
  type AuthUser,
  type CardClaimant,
  type CardKind,
  type Challenge,
  type DateProposal,
  type KanbanCard,
  type NhsStepId,
  type SquadMember,
} from './lib/types';
import type { StarterCardSpec } from './lib/templates';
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
  const challengesRef = useRef<Challenge[]>([]);
  const [loadingMap, setLoadingMap] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(function () {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
  });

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
  const hasActiveFilter = !showLegacies || radiusMeters < 50000;

  useEffect(function () {
    challengesRef.current = challenges;
  }, [challenges]);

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
        // Fallback stays centered on nearest beacons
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

  async function openWarRoom(ch: Challenge, updateUrl: boolean = true) {
    if (updateUrl) {
      const path = '/challenge/' + encodeURIComponent(ch.id);
      if (window.location.pathname !== path) window.history.pushState({ wtiRoute: true }, '', path);
    }
    setShowDropModal(false);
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

  async function handleToggleCardClaim(card: KanbanCard) {
    if (!user || !selected) return;
    const existing = Array.isArray(card.claimants) ? card.claimants : [];
    const alreadyMine = existing.some(function (cl) {
      return cl.user_id === user.id;
    });
    const nextClaimants: CardClaimant[] = alreadyMine
      ? existing.filter(function (cl) {
          return cl.user_id !== user.id;
        })
      : existing.concat([{ user_id: user.id, display_name: user.displayName }]);

    const nextLane = computeLaneForClaimants(nextClaimants, card.target_count || 1);
    const first = nextClaimants[0] || null;

    const nextCards = cards.map(function (c) {
      if (c.id !== card.id) return c;
      return {
        ...c,
        claimants: nextClaimants,
        lane: nextLane,
        claimed_by: first ? first.user_id : null,
        claimed_by_name: first ? first.display_name : null,
      };
    });
    setCards(nextCards);

    let nextSquad = squadMembers;
    if (!alreadyMine) {
      nextSquad = ensureSquadMemberLocal(squadMembers, selected.id, user, {});
      setSquadMembers(nextSquad);
    }
    persistCurrentPlan(selected, nextCards, nextSquad, proposals);

    if (!user.isLocalGuest) {
      await toggleCardClaimRemote(user, card, selected.id, nextClaimants, nextLane);
    }
  }

  async function handleAddCard(
    kind: CardKind,
    title: string,
    targetCount: number,
    assignSelf: boolean
  ) {
    if (!user || !selected) return;
    const nextOrder = cards.length + 1;
    const cleanTarget = Math.max(1, Math.min(20, targetCount || 1));

    if (user.isLocalGuest) {
      const claimants: CardClaimant[] = assignSelf
        ? [{ user_id: user.id, display_name: user.displayName }]
        : [];
      const localCard: KanbanCard = {
        id: 'lc-' + Date.now(),
        challenge_id: selected.id,
        kind: kind,
        title: title.slice(0, 60),
        lane: computeLaneForClaimants(claimants, cleanTarget),
        is_required: true,
        target_count: cleanTarget,
        claimants: claimants,
        claimed_by: assignSelf ? user.id : null,
        claimed_by_name: assignSelf ? user.displayName : null,
        sort_order: nextOrder,
      };
      const nextCards = cards.concat([localCard]);
      const nextSquad = assignSelf
        ? ensureSquadMemberLocal(squadMembers, selected.id, user, {})
        : squadMembers;
      setCards(nextCards);
      setSquadMembers(nextSquad);
      persistCurrentPlan(selected, nextCards, nextSquad, proposals);
      return;
    }

    const created = await addKanbanCardRemote(
      user,
      selected.id,
      kind,
      title,
      true,
      cleanTarget,
      assignSelf,
      nextOrder
    );
    const nextCards = cards.concat([created]);
    const nextSquad = assignSelf
      ? ensureSquadMemberLocal(squadMembers, selected.id, user, {})
      : squadMembers;
    setCards(nextCards);
    setSquadMembers(nextSquad);
    persistCurrentPlan(selected, nextCards, nextSquad, proposals);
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
            ? {
                ...c,
                lane: 'ready' as const,
                claimed_by: user.id,
                claimed_by_name: user.displayName,
                claimants: [{ user_id: user.id, display_name: user.displayName }],
              }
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
    starterCards: StarterCardSpec[];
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
          kind: sc.kind,
          title: sc.title,
          lane: 'needed',
          is_required: sc.is_required,
          target_count: sc.target_count || 1,
          claimants: [],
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
      setShowDropModal(false);
      window.history.pushState({ wtiRoute: true }, '', '/challenge/' + encodeURIComponent(localCh.id));
      return;
    }

    const created = await createChallengeRemote(user, data, data.starterCards);
    await loadNearbyChallenges(anchorCenter[0], anchorCenter[1], radiusMeters, false);
    await openWarRoom(created);
  }

  function normalizePath(path: string): string {
    if (!path || path === '/') return '/';
    if (path === '/new' || path === '/new/') return '/new/';
    return path.length > 1 ? path.replace(/\/+$/, '') : path;
  }

  async function applyRoute(pathname: string) {
    const path = normalizePath(pathname);
    setPickingPin(false);

    if (path === '/new/') {
      setSelected(null);
      setShowAuthModal(false);
      setShowDropModal(true);
      return;
    }

    const detailMatch = path.match(/^\/challenge\/([^/]+)$/);
    if (detailMatch) {
      setShowDropModal(false);
      setShowAuthModal(false);
      setCloneSource(null);
      setPickedCoords(null);
      try {
        const id = decodeURIComponent(detailMatch[1]);
        const cached = challengesRef.current.find(function (ch) {
          return ch.id === id;
        });
        const challenge = cached || (await fetchChallengeById(id));
        if (!challenge) {
          setSelected(null);
          setShowDropModal(false);
          window.history.replaceState({ wtiRoute: true }, '', '/');
          return;
        }
        setChallenges(function (items) {
          return items.some(function (item) {
            return item.id === challenge.id;
          }) ? items : [challenge].concat(items);
        });
        await openWarRoom(challenge, false);
      } catch (err) {
        setSelected(null);
        setSyncError(err instanceof Error ? err.message : 'Could not load challenge.');
        window.history.replaceState({ wtiRoute: true }, '', '/');
      }
      return;
    }

    setSelected(null);
    setShowDropModal(false);
    setCloneSource(null);
    setPickedCoords(null);
    setShowAuthModal(false);
    setShowFilters(false);
    setShowProfileMenu(false);
  }

  function navigateTo(path: string) {
    const normalized = normalizePath(path);
    if (window.location.pathname !== normalized) {
      window.history.pushState({ wtiRoute: true }, '', normalized);
    }
    void applyRoute(normalized);
  }

  useEffect(function () {
    function handlePopState() {
      void applyRoute(window.location.pathname);
    }
    window.addEventListener('popstate', handlePopState);
    void applyRoute(window.location.pathname);
    return function () {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  useEffect(
    function () {
      function handleEscape(e: KeyboardEvent) {
        if (e.key === 'Escape' && (selected || showDropModal || pickingPin || showAuthModal)) {
          e.preventDefault();
          navigateTo('/');
        }
      }
      window.addEventListener('keydown', handleEscape);
      return function () {
        window.removeEventListener('keydown', handleEscape);
      };
    },
    [selected, showDropModal, pickingPin, showAuthModal]
  );

  const visibleChallenges = challenges.filter(function (c) {
    if (!showLegacies && c.status === 'completed_legacy') return false;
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

        {/* Top-Left: Circular Player Avatar */}
        {!pickingPin && (
          <div class="hud-top-left">
            <button
              type="button"
              class={'hud-avatar' + (user ? ' signed-in' : '')}
              aria-label={user ? 'Player profile: ' + user.displayName : 'Sign in'}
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
                <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
                  <circle cx="12" cy="8.5" r="4" fill="#FAF7F0" />
                  <path d="M5 20c0-3.8 3.1-6.5 7-6.5s7 2.7 7 6.5" fill="#FAF7F0" />
                </svg>
              )}
              {user && !user.isLocalGuest && <span class="online-pip" />}
            </button>

            {showProfileMenu && user && (
              <div class="hud-popover hud-popover-left">
                <div class="popover-title">{user.displayName}</div>
                <div class="small muted">
                  {user.isLocalGuest ? 'Offline Sandbox' : user.isAnonymous ? 'Live Player' : user.email}
                </div>
                <button
                  type="button"
                  class="btn-secondary full-width btn-compact"
                  style={{ marginTop: '10px' }}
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

        {/* Top-Right: Stacked Compass & Filter Buttons */}
        {!pickingPin && (
          <div class="hud-top-right">
            <button
              type="button"
              class="hud-circle-btn"
              onClick={handleCompassRecenter}
              aria-label="Center on my location"
              title="Center on me"
            >
              <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
                <polygon points="12,3 15.5,12 12,10.5 8.5,12" fill="#22A06B" />
                <polygon points="12,21 8.5,12 12,13.5 15.5,12" fill="#94A3B8" />
                <circle cx="12" cy="12" r="1.5" fill="#FAF7F0" />
              </svg>
            </button>

            <button
              type="button"
              class={'hud-circle-btn' + (showFilters ? ' active' : '')}
              onClick={function () {
                setShowProfileMenu(false);
                setShowFilters(!showFilters);
              }}
              aria-label="Map options"
              title="Map options"
            >
              <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
                <line x1="4" y1="8" x2="20" y2="8" stroke="#1E293B" stroke-width="2" stroke-linecap="round" />
                <circle cx="9" cy="8" r="2.2" fill="#FAF7F0" stroke="#1E293B" stroke-width="2" />
                <line x1="4" y1="16" x2="20" y2="16" stroke="#1E293B" stroke-width="2" stroke-linecap="round" />
                <circle cx="15" cy="16" r="2.2" fill="#FAF7F0" stroke="#1E293B" stroke-width="2" />
              </svg>
              {hasActiveFilter && <span class="filter-pip" />}
            </button>

            {showFilters && (
              <div class="hud-popover hud-popover-right" role="region" aria-label="Map options">
                <div class="popover-head">
                  <strong>Nearby ({visibleChallenges.length})</strong>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      class="btn-link-sm"
                      onClick={function () {
                        setShowLegacies(true);
                        setRadiusMeters(50000);
                      }}
                    >
                      Reset
                    </button>
                  )}
                </div>

                <label class="popover-section">
                  <span class="small muted">Distance</span>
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

                <label class="self-check">
                  <input
                    type="checkbox"
                    checked={showLegacies}
                    onChange={function (e) {
                      setShowLegacies((e.target as HTMLInputElement).checked);
                    }}
                  />
                  <span>Show Past Legacies</span>
                </label>
              </div>
            )}
          </div>
        )}

        {(syncError || isOffline) && !pickingPin && (
          <div class="hud-top-center">
            <button
              type="button"
              class="offline-pill"
              onClick={savedOfflinePlanAvailable ? handleOpenSavedOfflinePlan : undefined}
            >
              {syncError || 'Offline'} {savedOfflinePlanAvailable ? '· Open Plan' : ''}
            </button>
          </div>
        )}

        {loadingMap && !isOffline && (
          <div class="hud-top-center">
            <div class="map-toast-pill">Finding nearby...</div>
          </div>
        )}

        {pickingPin ? (
          <div class="pin-banner" role="status">
            <div>
              <strong>Tap the map to place your pin</strong>
              <div class="small muted">
                {activePinLat.toFixed(4)}, {activePinLng.toFixed(4)}
              </div>
            </div>
            <div class="pin-banner-actions">
              <button
                type="button"
                class="btn-tactile btn-compact"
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
                navigateTo('/new/');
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
            navigateTo('/');
          }}
          onRequireAuth={function () {
            setShowAuthModal(true);
          }}
          onJoinSquad={handleJoinSquad}
          onToggleReadyUp={handleToggleReadyUp}
          onToggleCardClaim={handleToggleCardClaim}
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
            navigateTo('/new/');
          }}
        />
      )}

      {showDropModal && (
        <DropBeaconModal
          pickedLat={activePinLat}
          pickedLng={activePinLng}
          hidden={pickingPin}
          cloneFrom={cloneSource}
          onStartPickOnMap={function () {
            if (!pickedCoords) setPickedCoords([anchorCenter[0], anchorCenter[1]]);
            setPickingPin(true);
          }}
          onUseGpsPin={handleUseGpsForPin}
          onSelectAddressCoords={function (lat, lng) {
            setPickedCoords([lat, lng]);
          }}
          onClose={function () {
            navigateTo('/');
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
