import { useEffect, useState } from 'preact/hooks';
import {
  clearSession,
  completeRaidLegacyRemote,
  compressAndUploadLegacyPhoto,
  createChallengeRemote,
  fetchChallenges,
  fetchWarRoomDetails,
  loadSavedSession,
  lockChallengeDateRemote,
  proposeDateRemote,
  updateKanbanCardRemote,
} from './lib/supabase';
import {
  NHS_FIVE_STEPS,
  type AuthUser,
  type Challenge,
  type DateProposal,
  type KanbanCard,
  type KanbanLane,
  type NhsStepId,
} from './lib/types';
import { MapView } from './components/MapView';
import { WarRoomDrawer } from './components/WarRoomDrawer';
import { DropBeaconModal } from './components/DropBeaconModal';
import { AuthModal } from './components/AuthModal';

const DEFAULT_CENTER: [number, number] = [51.533, -0.048];

export function App() {
  const [user, setUser] = useState<AuthUser | null>(function () {
    return loadSavedSession();
  });
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [loadingMap, setLoadingMap] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [activeStepFilter, setActiveStepFilter] = useState<NhsStepId | null>(null);
  const [showLegacies, setShowLegacies] = useState(true);
  const [center, setCenter] = useState<[number, number]>(DEFAULT_CENTER);

  const [selected, setSelected] = useState<Challenge | null>(null);
  const [cards, setCards] = useState<KanbanCard[]>([]);
  const [proposals, setProposals] = useState<DateProposal[]>([]);
  const [loadingRoom, setLoadingRoom] = useState(false);

  const [showDropModal, setShowDropModal] = useState(false);
  const [cloneSource, setCloneSource] = useState<Challenge | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);

  async function loadAllChallenges() {
    setLoadingMap(true);
    setSyncError(null);
    try {
      const list = await fetchChallenges();
      setChallenges(list);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Offline — could not reach Supabase.');
    } finally {
      setLoadingMap(false);
    }
  }

  useEffect(function () {
    loadAllChallenges();
  }, []);

  async function openWarRoom(ch: Challenge) {
    setSelected(ch);
    setLoadingRoom(true);
    try {
      const details = await fetchWarRoomDetails(ch.id);
      setCards(details.cards);
      setProposals(details.proposals);
      try {
        localStorage.setItem('wti_last_field_plan', JSON.stringify({ challenge: ch, cards: details.cards }));
      } catch (_e) {
        // ignore quota errors
      }
    } catch (_err) {
      setCards([]);
      setProposals([]);
    } finally {
      setLoadingRoom(false);
    }
  }

  function handleLocateMe() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        setCenter([pos.coords.latitude, pos.coords.longitude]);
      },
      function () {
        // user declined or unavailable
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  async function handleAdvanceCard(card: KanbanCard, nextLane: KanbanLane) {
    if (!user) return;
    // Optimistic update for snappy iPhone 5 feel
    setCards(function (prev) {
      return prev.map(function (c) {
        if (c.id !== card.id) return c;
        return {
          ...c,
          lane: nextLane,
          claimed_by: nextLane === 'needed' ? null : user.id,
          claimed_by_name: nextLane === 'needed' ? null : user.displayName,
        };
      });
    });

    if (!user.isLocalGuest) {
      await updateKanbanCardRemote(user, card.id, nextLane);
    }
  }

  async function handleProposeDate(isoDate: string) {
    if (!user || !selected) return;
    if (user.isLocalGuest) {
      setProposals(function (prev) {
        return prev.concat([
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
      });
      return;
    }
    await proposeDateRemote(user, selected.id, isoDate, selected.duration_mins);
    const refreshed = await fetchWarRoomDetails(selected.id);
    setProposals(refreshed.proposals);
  }

  async function handleLockDate(isoDate: string) {
    if (!user || !selected) return;
    const updated: Challenge = { ...selected, starts_at: isoDate, status: 'scheduled' };
    setSelected(updated);
    setChallenges(function (prev) {
      return prev.map(function (c) {
        return c.id === updated.id ? updated : c;
      });
    });
    if (!user.isLocalGuest) {
      await lockChallengeDateRemote(user, selected.id, isoDate);
    }
  }

  async function handleCompleteRaid(summary: string, photoFile: File | null) {
    if (!user || !selected) return;
    let photoUrl: string | null = null;
    if (photoFile && !user.isLocalGuest) {
      photoUrl = await compressAndUploadLegacyPhoto(user, selected.id, photoFile);
    }
    const updated: Challenge = {
      ...selected,
      status: 'completed_legacy',
      legacy_summary: summary,
      legacy_photo_url: photoUrl,
      completed_at: new Date().toISOString(),
    };
    setSelected(updated);
    setChallenges(function (prev) {
      return prev.map(function (c) {
        return c.id === updated.id ? updated : c;
      });
    });
    if (!user.isLocalGuest) {
      await completeRaidLegacyRemote(user, selected.id, summary, photoUrl);
    }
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
      setChallenges(function (prev) {
        return [localCh].concat(prev);
      });
      setSelected(localCh);
      setCards(
        data.starterCards.map(function (sc, i) {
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
        })
      );
      return;
    }

    const created = await createChallengeRemote(user, data, data.starterCards);
    await loadAllChallenges();
    await openWarRoom(created);
  }

  const visibleChallenges = challenges.filter(function (c) {
    if (!showLegacies && c.status === 'completed_legacy') return false;
    if (activeStepFilter !== null && c.nhs_steps.indexOf(activeStepFilter) === -1) return false;
    return true;
  });

  return (
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <strong>We the Instigators</strong>
          <span class="sub">Hyper-Local Co-op Raids</span>
        </div>
        <div class="top-actions">
          {user ? (
            <button
              type="button"
              class="btn-top"
              onClick={function () {
                clearSession();
                setUser(null);
              }}
              title="Tap to sign out"
            >
              {user.displayName} {user.isLocalGuest ? '(Local)' : ''}
            </button>
          ) : (
            <button type="button" class="btn-top" onClick={function () { setShowAuthModal(true); }}>
              Sign In
            </button>
          )}
        </div>
      </header>

      <div class="filter-bar" aria-label="Filter by NHS 5 Steps to Mental Wellbeing">
        <button
          type="button"
          class={'filter-chip' + (activeStepFilter === null ? ' active' : '')}
          onClick={function () { setActiveStepFilter(null); }}
        >
          All ({challenges.length})
        </button>
        {NHS_FIVE_STEPS.map(function (s) {
          const active = activeStepFilter === s.id;
          return (
            <button
              type="button"
              key={s.id}
              class={'filter-chip' + (active ? ' active' : '')}
              style={active ? { backgroundColor: s.color, borderColor: s.color, color: '#fff' } : {}}
              onClick={function () { setActiveStepFilter(active ? null : s.id); }}
            >
              {s.shortLabel}
            </button>
          );
        })}
        <button
          type="button"
          class={'filter-chip' + (showLegacies ? ' active-gold' : '')}
          onClick={function () { setShowLegacies(!showLegacies); }}
        >
          {showLegacies ? 'Legacies: On' : 'Legacies: Off'}
        </button>
      </div>

      {syncError && <div class="notice error banner">{syncError}</div>}

      <main class="map-stage">
        <MapView
          challenges={visibleChallenges}
          selectedId={selected ? selected.id : null}
          onSelect={openWarRoom}
          center={center}
        />

        <div class="legend" aria-label="Map pin legend">
          <span><i class="dot dot-active" /> Active Raid</span>
          <span><i class="dot dot-open" /> Undated Beacon</span>
          <span><i class="dot dot-legacy" /> Raid Legacy</span>
        </div>

        <div class="fab-group">
          <button type="button" class="btn-fab-secondary" onClick={handleLocateMe}>
            Locate Me
          </button>
          <button
            type="button"
            class="btn-fab"
            onClick={function () {
              if (!user) {
                setShowAuthModal(true);
                return;
              }
              setCloneSource(null);
              setShowDropModal(true);
            }}
          >
            + Drop Beacon
          </button>
        </div>

        {loadingMap && <div class="map-toast">Loading neighbourhood beacons...</div>}
      </main>

      {selected && (
        <WarRoomDrawer
          challenge={selected}
          cards={cards}
          proposals={proposals}
          user={user}
          loading={loadingRoom}
          onClose={function () { setSelected(null); }}
          onRequireAuth={function () { setShowAuthModal(true); }}
          onAdvanceCard={handleAdvanceCard}
          onProposeDate={handleProposeDate}
          onLockDate={handleLockDate}
          onCompleteRaid={handleCompleteRaid}
          onRunAgain={function (ch) {
            if (!user) {
              setShowAuthModal(true);
              return;
            }
            setCloneSource(ch);
            setShowDropModal(true);
          }}
        />
      )}

      {showDropModal && (
        <DropBeaconModal
          defaultLat={center[0]}
          defaultLng={center[1]}
          cloneFrom={cloneSource}
          onClose={function () { setShowDropModal(false); }}
          onCreate={handleCreateBeacon}
        />
      )}

      {showAuthModal && (
        <AuthModal
          onClose={function () { setShowAuthModal(false); }}
          onSignedIn={function (u) { setUser(u); }}
        />
      )}
    </div>
  );
}
