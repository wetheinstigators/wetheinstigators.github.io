import type {
  AuthUser,
  CardClaimant,
  CardKind,
  Challenge,
  DateProposal,
  KanbanCard,
  KanbanLane,
  OfflineFieldPlan,
  SquadMember,
} from './types';
import type { StarterCardSpec } from './templates';

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://bsccxbqbafguuwkpcjdl.supabase.co';
export const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_3PCBXLjDRUlWkstovgcXRQ_T_e8KMts';
export const MAP_TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL ||
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';

const SESSION_KEY = 'wti_auth_session_v1';
const CHALLENGES_CACHE_KEY = 'wti_cached_challenges_v1';
const FIELD_PLANS_CACHE_KEY = 'wti_offline_field_plans_v1';
const LAST_FIELD_PLAN_KEY = 'wti_last_field_plan';

function buildHeaders(accessToken?: string | null, extra?: Record<string, string>): Record<string, string> {
  const h: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: 'Bearer ' + (accessToken || SUPABASE_ANON_KEY),
    'Content-Type': 'application/json',
  };
  if (extra) {
    const keys = Object.keys(extra);
    for (let i = 0; i < keys.length; i++) {
      h[keys[i]] = extra[keys[i]];
    }
  }
  return h;
}

export function normalizeCard(raw: Partial<KanbanCard>): KanbanCard {
  const target = raw.target_count && raw.target_count > 0 ? raw.target_count : 1;
  let claimants: CardClaimant[] = [];
  if (Array.isArray(raw.claimants) && raw.claimants.length > 0) {
    claimants = raw.claimants.filter(function (cl) {
      return Boolean(cl && cl.user_id && cl.display_name);
    });
  } else if (raw.claimed_by_name) {
    claimants = [
      {
        user_id: raw.claimed_by || 'legacy-' + raw.claimed_by_name.toLowerCase().replace(/[^a-z0-9]/g, ''),
        display_name: raw.claimed_by_name,
      },
    ];
  }

  return {
    id: String(raw.id || ''),
    challenge_id: String(raw.challenge_id || ''),
    kind: (raw.kind as CardKind) || 'gear',
    title: String(raw.title || ''),
    lane: (raw.lane as KanbanLane) || 'needed',
    is_required: raw.is_required !== false,
    target_count: target,
    claimants: claimants,
    claimed_by: raw.claimed_by || null,
    claimed_by_name: raw.claimed_by_name || (claimants[0] ? claimants[0].display_name : null),
    sort_order: typeof raw.sort_order === 'number' ? raw.sort_order : 0,
  };
}

export function computeLaneForClaimants(claimants: CardClaimant[], targetCount: number): KanbanLane {
  if (claimants.length === 0) return 'needed';
  if (claimants.length >= Math.max(1, targetCount)) return 'ready';
  return 'claimed';
}

function parseJwtPayload(token: string): { sub?: string; email?: string; exp?: number; is_anonymous?: boolean } {
  try {
    const seg = token.split('.')[1];
    const base64 = seg.replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    return JSON.parse(json);
  } catch (_e) {
    return {};
  }
}

export function persistSession(user: AuthUser): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  } catch (_e) {
    // storage unavailable
  }
}

export function loadSavedSession(): AuthUser | null {
  try {
    if (window.location.hash && window.location.hash.indexOf('access_token=') !== -1) {
      const hashStr = window.location.hash.slice(1);
      const parts = hashStr.split('&');
      let token = '';
      let refreshToken = '';
      for (let i = 0; i < parts.length; i++) {
        const kv = parts[i].split('=');
        if (kv[0] === 'access_token' && kv[1]) token = decodeURIComponent(kv[1]);
        if (kv[0] === 'refresh_token' && kv[1]) refreshToken = decodeURIComponent(kv[1]);
      }
      if (token) {
        const payload = parseJwtPayload(token);
        const user: AuthUser = {
          id: payload.sub || 'user',
          email: payload.email || null,
          displayName: (payload.email ? payload.email.split('@')[0] : 'Instigator').slice(0, 28),
          accessToken: token,
          refreshToken: refreshToken || null,
          expiresAt: payload.exp ? payload.exp * 1000 : null,
          isAnonymous: Boolean(payload.is_anonymous),
          isLocalGuest: false,
        };
        persistSession(user);
        try {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        } catch (_e) {
          // ignore on older browsers
        }
        return user;
      }
    }

    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthUser;
  } catch (_e) {
    return null;
  }
}

export function saveLocalGuest(displayName: string): AuthUser {
  const user: AuthUser = {
    id: 'guest-' + Math.random().toString(36).slice(2, 10),
    email: null,
    displayName: displayName.trim().slice(0, 32) || 'Local Instigator',
    accessToken: null,
    refreshToken: null,
    expiresAt: null,
    isAnonymous: false,
    isLocalGuest: true,
  };
  persistSession(user);
  return user;
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch (_e) {
    // ignore
  }
}

export async function signInAnonymously(displayName: string): Promise<AuthUser> {
  const cleanName = displayName.trim().slice(0, 32) || 'Neighbour';
  const res = await fetch(SUPABASE_URL + '/auth/v1/signup', {
    method: 'POST',
    headers: buildHeaders(null),
    body: JSON.stringify({
      data: { display_name: cleanName },
    }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(txt || 'Could not start live guest session.');
  }
  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_at?: number;
    expires_in?: number;
    user?: { id?: string; email?: string | null; is_anonymous?: boolean };
  };
  if (!data.access_token || !data.user || !data.user.id) {
    throw new Error('Anonymous session unavailable.');
  }

  const expiresAt = data.expires_at
    ? data.expires_at * 1000
    : data.expires_in
      ? Date.now() + data.expires_in * 1000
      : null;

  const user: AuthUser = {
    id: data.user.id,
    email: data.user.email || null,
    displayName: cleanName,
    accessToken: data.access_token,
    refreshToken: data.refresh_token || null,
    expiresAt: expiresAt,
    isAnonymous: true,
    isLocalGuest: false,
  };
  persistSession(user);

  try {
    await fetch(SUPABASE_URL + '/rest/v1/profiles', {
      method: 'POST',
      headers: buildHeaders(user.accessToken, { Prefer: 'resolution=merge-duplicates' }),
      body: JSON.stringify({
        id: user.id,
        display_name: cleanName,
      }),
    });
  } catch (_e) {
    // non-fatal
  }

  return user;
}

export async function refreshSessionIfNeeded(user: AuthUser): Promise<AuthUser> {
  if (user.isLocalGuest || !user.accessToken) return user;
  const now = Date.now();
  const payload = user.expiresAt ? null : parseJwtPayload(user.accessToken);
  const expMs = user.expiresAt || (payload && payload.exp ? payload.exp * 1000 : null);
  if (!expMs || expMs - now > 90000) return user;
  if (!user.refreshToken) return user;

  try {
    const res = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: buildHeaders(null),
      body: JSON.stringify({ refresh_token: user.refreshToken }),
    });
    if (!res.ok) return user;
    const data = (await res.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_at?: number;
      expires_in?: number;
    };
    if (!data.access_token) return user;
    const refreshed: AuthUser = {
      ...user,
      accessToken: data.access_token,
      refreshToken: data.refresh_token || user.refreshToken,
      expiresAt: data.expires_at
        ? data.expires_at * 1000
        : data.expires_in
          ? Date.now() + data.expires_in * 1000
          : null,
    };
    persistSession(refreshed);
    return refreshed;
  } catch (_e) {
    return user;
  }
}

export async function sendMagicLink(email: string): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(SUPABASE_URL + '/auth/v1/otp', {
    method: 'POST',
    headers: buildHeaders(null),
    body: JSON.stringify({
      email: email.trim(),
      create_user: true,
      email_redirect_to: window.location.origin + window.location.pathname,
    }),
  });
  if (!res.ok) {
    const txt = await res.text();
    return { ok: false, error: txt || 'Could not send magic link.' };
  }
  return { ok: true };
}

/* ---- Offline Cache Helpers ---- */

export function saveOfflineChallenges(list: Challenge[]): void {
  try {
    localStorage.setItem(CHALLENGES_CACHE_KEY, JSON.stringify(list.slice(0, 60)));
  } catch (_e) {
    // quota full
  }
}

export function loadOfflineChallenges(): Challenge[] {
  try {
    const raw = localStorage.getItem(CHALLENGES_CACHE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as Challenge[];
  } catch (_e) {
    return [];
  }
}

export function saveOfflineFieldPlan(plan: OfflineFieldPlan): void {
  try {
    localStorage.setItem(LAST_FIELD_PLAN_KEY, JSON.stringify(plan));
    const mapRaw = localStorage.getItem(FIELD_PLANS_CACHE_KEY);
    const map: Record<string, OfflineFieldPlan> = mapRaw ? JSON.parse(mapRaw) : {};
    map[plan.challenge.id] = plan;
    const keys = Object.keys(map);
    if (keys.length > 10) {
      delete map[keys[0]];
    }
    localStorage.setItem(FIELD_PLANS_CACHE_KEY, JSON.stringify(map));
  } catch (_e) {
    // ignore quota errors
  }
}

export function loadOfflineFieldPlan(challengeId: string): OfflineFieldPlan | null {
  try {
    const mapRaw = localStorage.getItem(FIELD_PLANS_CACHE_KEY);
    if (mapRaw) {
      const map = JSON.parse(mapRaw) as Record<string, OfflineFieldPlan>;
      if (map[challengeId]) {
        return {
          ...map[challengeId],
          cards: (map[challengeId].cards || []).map(normalizeCard),
        };
      }
    }
    const last = loadLatestOfflineFieldPlan();
    if (last && last.challenge && last.challenge.id === challengeId) return last;
    return null;
  } catch (_e) {
    return null;
  }
}

export function loadLatestOfflineFieldPlan(): OfflineFieldPlan | null {
  try {
    const raw = localStorage.getItem(LAST_FIELD_PLAN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineFieldPlan>;
    if (!parsed || !parsed.challenge) return null;
    return {
      challenge: parsed.challenge,
      cards: (parsed.cards || []).map(normalizeCard),
      squadMembers: parsed.squadMembers || [],
      proposals: parsed.proposals || [],
      cachedAt: parsed.cachedAt || new Date().toISOString(),
    };
  } catch (_e) {
    return null;
  }
}

/* ---- Hyper-Local PostGIS Query & War-Room APIs ---- */

export async function fetchChallengeById(challengeId: string): Promise<Challenge | null> {
  const id = encodeURIComponent(challengeId);
  const url = SUPABASE_URL + '/rest/v1/challenges?id=eq.' + id + '&select=*';
  const res = await fetch(url, { headers: buildHeaders(null) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Could not load challenge (' + res.status + ').');
  const rows = (await res.json()) as Challenge[];
  return rows.length > 0 ? rows[0] : null;
}

export async function fetchNearbyChallenges(
  lat: number,
  lng: number,
  radiusMeters: number
): Promise<Challenge[]> {
  const res = await fetch(SUPABASE_URL + '/rest/v1/rpc/nearby_challenges', {
    method: 'POST',
    headers: buildHeaders(null),
    body: JSON.stringify({
      p_lat: lat,
      p_lng: lng,
      p_radius_m: radiusMeters,
    }),
  });
  if (!res.ok) throw new Error('Failed to load nearby beacons (' + res.status + ')');
  const list = (await res.json()) as Challenge[];
  saveOfflineChallenges(list);
  return list;
}

export async function fetchWarRoomDetails(challengeId: string): Promise<{
  cards: KanbanCard[];
  proposals: DateProposal[];
  squadMembers: SquadMember[];
}> {
  const enc = encodeURIComponent(challengeId);
  const cardsUrl =
    SUPABASE_URL + '/rest/v1/kanban_cards?challenge_id=eq.' + enc + '&order=sort_order.asc,created_at.asc';
  const propsUrl =
    SUPABASE_URL + '/rest/v1/date_proposals?challenge_id=eq.' + enc + '&order=proposed_start.asc';
  const squadUrl =
    SUPABASE_URL + '/rest/v1/squad_members?challenge_id=eq.' + enc + '&order=joined_at.asc';

  const [cardsRes, propsRes, squadRes] = await Promise.all([
    fetch(cardsUrl, { headers: buildHeaders(null) }),
    fetch(propsUrl, { headers: buildHeaders(null) }),
    fetch(squadUrl, { headers: buildHeaders(null) }),
  ]);

  if (!cardsRes.ok || !propsRes.ok || !squadRes.ok) {
    throw new Error('Failed to load challenge details');
  }

  const rawCards = (await cardsRes.json()) as Partial<KanbanCard>[];
  return {
    cards: rawCards.map(normalizeCard),
    proposals: (await propsRes.json()) as DateProposal[],
    squadMembers: (await squadRes.json()) as SquadMember[],
  };
}

export async function createChallengeRemote(
  user: AuthUser,
  payload: {
    title: string;
    goal: string;
    template_key: string;
    place_label: string;
    lat: number;
    lng: number;
    nhs_steps: number[];
    starts_at: string | null;
    duration_mins: number;
    backup_plan: string;
    accessibility_tags: string[];
  },
  starterCards: StarterCardSpec[]
): Promise<Challenge> {
  const activeUser = await refreshSessionIfNeeded(user);
  const cleanTitle = payload.title.trim().slice(0, 80);
  const cleanGoal =
    payload.goal && payload.goal.trim().length >= 3
      ? payload.goal.trim().slice(0, 280)
      : cleanTitle;
  const cleanPlace = payload.place_label.trim().slice(0, 100);
  const body = {
    title: cleanTitle,
    goal: cleanGoal,
    template_key: payload.template_key || 'green_sweep',
    place_label: cleanPlace,
    lat: payload.lat,
    lng: payload.lng,
    nhs_steps: payload.nhs_steps && payload.nhs_steps.length > 0 ? payload.nhs_steps : [1],
    starts_at: payload.starts_at,
    duration_mins: payload.duration_mins || 90,
    backup_plan: payload.backup_plan || '',
    accessibility_tags: Array.isArray(payload.accessibility_tags) ? payload.accessibility_tags : [],
    creator_id: activeUser.id,
    creator_name: activeUser.displayName,
    status: payload.starts_at ? 'scheduled' : 'open_undated',
  };

  const res = await fetch(SUPABASE_URL + '/rest/v1/challenges', {
    method: 'POST',
    headers: buildHeaders(activeUser.accessToken, { Prefer: 'return=representation' }),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let detail = '';
    try {
      const errJson = (await res.json()) as { message?: string; details?: string };
      detail = errJson.message || errJson.details || '';
    } catch (_e) {
      // ignore parse failure
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error('Session expired — please tap your avatar to sign in again.');
    }
    throw new Error('Could not publish challenge' + (detail ? ': ' + detail : '.'));
  }

  const createdArr = (await res.json()) as Challenge[];
  const created = createdArr[0];

  await fetch(SUPABASE_URL + '/rest/v1/squad_members', {
    method: 'POST',
    headers: buildHeaders(activeUser.accessToken, { Prefer: 'resolution=merge-duplicates' }),
    body: JSON.stringify({
      challenge_id: created.id,
      user_id: activeUser.id,
      display_name: activeUser.displayName,
    }),
  });

  const cardsToInsert = starterCards.slice(0, 10).map(function (c, idx) {
    return {
      challenge_id: created.id,
      kind: c.kind,
      title: c.title.slice(0, 60),
      lane: 'needed',
      is_required: c.is_required,
      target_count: c.target_count || 1,
      claimants: [] as CardClaimant[],
      sort_order: idx + 1,
    };
  });

  if (cardsToInsert.length > 0) {
    const cardsRes = await fetch(SUPABASE_URL + '/rest/v1/kanban_cards', {
      method: 'POST',
      headers: buildHeaders(activeUser.accessToken),
      body: JSON.stringify(cardsToInsert),
    });
    if (!cardsRes.ok) {
      throw new Error('Challenge created, but starter loadout could not be added.');
    }
  }

  return created;
}

export async function addKanbanCardRemote(
  user: AuthUser,
  challengeId: string,
  kind: CardKind,
  title: string,
  isRequired: boolean,
  targetCount: number,
  assignSelf: boolean,
  sortOrder: number
): Promise<KanbanCard> {
  const activeUser = await refreshSessionIfNeeded(user);
  const cleanTarget = Math.max(1, Math.min(20, targetCount || 1));
  const initialClaimants: CardClaimant[] = assignSelf
    ? [{ user_id: activeUser.id, display_name: activeUser.displayName }]
    : [];
  const lane = computeLaneForClaimants(initialClaimants, cleanTarget);

  const res = await fetch(SUPABASE_URL + '/rest/v1/kanban_cards', {
    method: 'POST',
    headers: buildHeaders(activeUser.accessToken, { Prefer: 'return=representation' }),
    body: JSON.stringify({
      challenge_id: challengeId,
      kind: kind,
      title: title.trim().slice(0, 60),
      lane: lane,
      is_required: isRequired,
      target_count: cleanTarget,
      claimants: initialClaimants,
      claimed_by: assignSelf ? activeUser.id : null,
      claimed_by_name: assignSelf ? activeUser.displayName : null,
      sort_order: sortOrder,
    }),
  });
  if (!res.ok) throw new Error('Could not add item to Loadout.');
  const arr = (await res.json()) as Partial<KanbanCard>[];

  if (assignSelf) {
    await fetch(SUPABASE_URL + '/rest/v1/squad_members', {
      method: 'POST',
      headers: buildHeaders(activeUser.accessToken, { Prefer: 'resolution=ignore-duplicates' }),
      body: JSON.stringify({
        challenge_id: challengeId,
        user_id: activeUser.id,
        display_name: activeUser.displayName,
      }),
    });
  }

  return normalizeCard(arr[0]);
}

export async function deleteKanbanCardRemote(user: AuthUser, cardId: string): Promise<void> {
  const activeUser = await refreshSessionIfNeeded(user);
  const res = await fetch(
    SUPABASE_URL + '/rest/v1/kanban_cards?id=eq.' + encodeURIComponent(cardId),
    {
      method: 'DELETE',
      headers: buildHeaders(activeUser.accessToken),
    }
  );
  if (!res.ok) throw new Error('Only the challenge host can remove items.');
}

export async function toggleCardClaimRemote(
  user: AuthUser,
  card: KanbanCard,
  challengeId: string,
  nextClaimants: CardClaimant[],
  nextLane: KanbanLane
): Promise<void> {
  const activeUser = await refreshSessionIfNeeded(user);
  const firstClaimant = nextClaimants[0] || null;
  const isUuid =
    firstClaimant && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(firstClaimant.user_id);

  const patch = {
    claimants: nextClaimants,
    lane: nextLane,
    claimed_by: isUuid && firstClaimant ? firstClaimant.user_id : null,
    claimed_by_name: firstClaimant ? firstClaimant.display_name : null,
  };

  const res = await fetch(
    SUPABASE_URL + '/rest/v1/kanban_cards?id=eq.' + encodeURIComponent(card.id),
    {
      method: 'PATCH',
      headers: buildHeaders(activeUser.accessToken),
      body: JSON.stringify(patch),
    }
  );
  if (!res.ok) throw new Error('Could not update loadout item.');

  // Automatically add claiming player to the Squad Roster
  const userInNext = nextClaimants.some(function (cl) {
    return cl.user_id === activeUser.id;
  });
  if (userInNext) {
    await fetch(SUPABASE_URL + '/rest/v1/squad_members', {
      method: 'POST',
      headers: buildHeaders(activeUser.accessToken, { Prefer: 'resolution=ignore-duplicates' }),
      body: JSON.stringify({
        challenge_id: challengeId,
        user_id: activeUser.id,
        display_name: activeUser.displayName,
      }),
    });
  }
}

export async function upsertSquadMemberRemote(
  user: AuthUser,
  challengeId: string,
  patch: Partial<Pick<SquadMember, 'is_ready_up' | 'checked_in_at' | 'verified_complete_at'>>
): Promise<SquadMember> {
  const activeUser = await refreshSessionIfNeeded(user);
  const body: Record<string, unknown> = {
    challenge_id: challengeId,
    user_id: activeUser.id,
    display_name: activeUser.displayName,
  };
  if (typeof patch.is_ready_up === 'boolean') body.is_ready_up = patch.is_ready_up;
  if (patch.checked_in_at !== undefined) body.checked_in_at = patch.checked_in_at;
  if (patch.verified_complete_at !== undefined) body.verified_complete_at = patch.verified_complete_at;

  const res = await fetch(SUPABASE_URL + '/rest/v1/squad_members?on_conflict=challenge_id,user_id', {
    method: 'POST',
    headers: buildHeaders(activeUser.accessToken, {
      Prefer: 'resolution=merge-duplicates,return=representation',
    }),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('Could not update squad status.');
  const arr = (await res.json()) as SquadMember[];
  return arr[0];
}

export async function proposeDateRemote(
  user: AuthUser,
  challengeId: string,
  proposedStartIso: string,
  durationMins: number
): Promise<void> {
  const activeUser = await refreshSessionIfNeeded(user);
  const res = await fetch(SUPABASE_URL + '/rest/v1/date_proposals', {
    method: 'POST',
    headers: buildHeaders(activeUser.accessToken),
    body: JSON.stringify({
      challenge_id: challengeId,
      proposed_by: activeUser.id,
      proposed_by_name: activeUser.displayName,
      proposed_start: proposedStartIso,
      duration_mins: durationMins,
      voter_ids: [activeUser.id],
    }),
  });
  if (!res.ok) throw new Error('Could not propose date.');
}

export async function toggleDateVoteRemote(
  user: AuthUser,
  proposal: DateProposal
): Promise<string[]> {
  const activeUser = await refreshSessionIfNeeded(user);
  const current = Array.isArray(proposal.voter_ids) ? proposal.voter_ids : [];
  const hasVoted = current.indexOf(activeUser.id) !== -1;
  const nextVoters = hasVoted
    ? current.filter(function (id) {
        return id !== activeUser.id;
      })
    : current.concat([activeUser.id]);

  const res = await fetch(
    SUPABASE_URL + '/rest/v1/date_proposals?id=eq.' + encodeURIComponent(proposal.id),
    {
      method: 'PATCH',
      headers: buildHeaders(activeUser.accessToken),
      body: JSON.stringify({ voter_ids: nextVoters }),
    }
  );
  if (!res.ok) throw new Error('Could not record vote.');
  return nextVoters;
}

export async function lockChallengeDateRemote(
  user: AuthUser,
  challengeId: string,
  startsAtIso: string,
  dateCardId?: string
): Promise<void> {
  const activeUser = await refreshSessionIfNeeded(user);
  await fetch(SUPABASE_URL + '/rest/v1/squad_members', {
    method: 'POST',
    headers: buildHeaders(activeUser.accessToken, { Prefer: 'resolution=ignore-duplicates' }),
    body: JSON.stringify({
      challenge_id: challengeId,
      user_id: activeUser.id,
      display_name: activeUser.displayName,
    }),
  });

  const res = await fetch(
    SUPABASE_URL + '/rest/v1/challenges?id=eq.' + encodeURIComponent(challengeId),
    {
      method: 'PATCH',
      headers: buildHeaders(activeUser.accessToken),
      body: JSON.stringify({ starts_at: startsAtIso, status: 'scheduled' }),
    }
  );
  if (!res.ok) throw new Error('Could not lock raid date.');

  if (dateCardId) {
    await fetch(
      SUPABASE_URL + '/rest/v1/kanban_cards?id=eq.' + encodeURIComponent(dateCardId),
      {
        method: 'PATCH',
        headers: buildHeaders(activeUser.accessToken),
        body: JSON.stringify({
          lane: 'ready',
          claimed_by: activeUser.id,
          claimed_by_name: activeUser.displayName,
          claimants: [{ user_id: activeUser.id, display_name: activeUser.displayName }],
        }),
      }
    );
  }
}

export async function completeRaidLegacyRemote(
  user: AuthUser,
  challengeId: string,
  legacySummary: string,
  legacyPhotoUrl: string | null
): Promise<void> {
  const activeUser = await refreshSessionIfNeeded(user);
  const nowIso = new Date().toISOString();

  await upsertSquadMemberRemote(activeUser, challengeId, {
    checked_in_at: nowIso,
    verified_complete_at: nowIso,
  });

  const res = await fetch(
    SUPABASE_URL + '/rest/v1/challenges?id=eq.' + encodeURIComponent(challengeId),
    {
      method: 'PATCH',
      headers: buildHeaders(activeUser.accessToken),
      body: JSON.stringify({
        status: 'completed_legacy',
        legacy_summary: legacySummary.slice(0, 280),
        legacy_photo_url: legacyPhotoUrl,
        completed_at: nowIso,
      }),
    }
  );
  if (!res.ok) throw new Error('Could not record Raid Legacy.');
}

export async function compressAndUploadLegacyPhoto(
  user: AuthUser,
  challengeId: string,
  file: File
): Promise<string> {
  const activeUser = await refreshSessionIfNeeded(user);
  const blob = await compressImageToCap(file, 92000);
  const path = challengeId + '/' + Date.now() + '.jpg';
  const upRes = await fetch(SUPABASE_URL + '/storage/v1/object/raid-legacies/' + path, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: 'Bearer ' + (activeUser.accessToken || SUPABASE_ANON_KEY),
      'Content-Type': 'image/jpeg',
      'x-upsert': 'true',
    },
    body: blob,
  });
  if (!upRes.ok) throw new Error('Photo upload failed — check connection or sign in.');
  return SUPABASE_URL + '/storage/v1/object/public/raid-legacies/' + path;
}

function compressImageToCap(file: File, maxBytes: number): Promise<Blob> {
  return new Promise(function (resolve, reject) {
    const reader = new FileReader();
    reader.onerror = function () {
      reject(new Error('Could not read photo file.'));
    };
    reader.onload = function () {
      const img = new Image();
      img.onerror = function () {
        reject(new Error('Unsupported image format.'));
      };
      img.onload = function () {
        function attempt(maxW: number, quality: number) {
          const scale = img.width > maxW ? maxW / img.width : 1;
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas unavailable.'));
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          canvas.toBlob(
            function (blob) {
              if (!blob) {
                reject(new Error('Compression failed.'));
                return;
              }
              if (blob.size > maxBytes && quality > 0.35) {
                attempt(Math.round(maxW * 0.8), Number((quality - 0.14).toFixed(2)));
                return;
              }
              resolve(blob);
            },
            'image/jpeg',
            quality
          );
        }
        attempt(720, 0.68);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
