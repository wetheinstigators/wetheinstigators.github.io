import type { AuthUser, Challenge, DateProposal, KanbanCard, KanbanLane } from './types';

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://bsccxbqbafguuwkpcjdl.supabase.co';
export const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_3PCBXLjDRUlWkstovgcXRQ_T_e8KMts';
export const MAP_TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

const SESSION_KEY = 'wti_auth_session_v1';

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

export function loadSavedSession(): AuthUser | null {
  try {
    // Parse Supabase magic-link redirect hash if present (#access_token=...)
    if (window.location.hash && window.location.hash.indexOf('access_token=') !== -1) {
      const hashStr = window.location.hash.slice(1);
      const parts = hashStr.split('&');
      let token = '';
      for (let i = 0; i < parts.length; i++) {
        const kv = parts[i].split('=');
        if (kv[0] === 'access_token' && kv[1]) token = decodeURIComponent(kv[1]);
      }
      if (token) {
        const payload = parseJwtPayload(token);
        const user: AuthUser = {
          id: payload.sub || 'user',
          email: payload.email || null,
          displayName: (payload.email ? payload.email.split('@')[0] : 'Instigator').slice(0, 28),
          accessToken: token,
          isLocalGuest: false,
        };
        localStorage.setItem(SESSION_KEY, JSON.stringify(user));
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

function parseJwtPayload(token: string): { sub?: string; email?: string } {
  try {
    const seg = token.split('.')[1];
    const base64 = seg.replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    return JSON.parse(json);
  } catch (_e) {
    return {};
  }
}

export function saveLocalGuest(displayName: string): AuthUser {
  const user: AuthUser = {
    id: 'guest-' + Math.random().toString(36).slice(2, 10),
    email: null,
    displayName: displayName.trim().slice(0, 32) || 'Local Instigator',
    accessToken: null,
    isLocalGuest: true,
  };
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  } catch (_e) {
    // storage unavailable
  }
  return user;
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch (_e) {
    // ignore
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

export async function fetchChallenges(): Promise<Challenge[]> {
  const url =
    SUPABASE_URL +
    '/rest/v1/challenges?select=id,creator_id,creator_name,title,goal,template_key,place_label,lat,lng,nhs_steps,status,starts_at,duration_mins,backup_plan,handshake_code,accessibility_tags,legacy_summary,legacy_photo_url,completed_at,created_at&order=created_at.desc&limit=100';
  const res = await fetch(url, { headers: buildHeaders(null) });
  if (!res.ok) throw new Error('Failed to load challenges (' + res.status + ')');
  return (await res.json()) as Challenge[];
}

export async function fetchWarRoomDetails(challengeId: string): Promise<{
  cards: KanbanCard[];
  proposals: DateProposal[];
}> {
  const cardsUrl =
    SUPABASE_URL +
    '/rest/v1/kanban_cards?challenge_id=eq.' +
    encodeURIComponent(challengeId) +
    '&order=sort_order.asc,created_at.asc';
  const propsUrl =
    SUPABASE_URL +
    '/rest/v1/date_proposals?challenge_id=eq.' +
    encodeURIComponent(challengeId) +
    '&order=proposed_start.asc';

  const [cardsRes, propsRes] = await Promise.all([
    fetch(cardsUrl, { headers: buildHeaders(null) }),
    fetch(propsUrl, { headers: buildHeaders(null) }),
  ]);

  if (!cardsRes.ok || !propsRes.ok) {
    throw new Error('Failed to load War-Room details');
  }

  return {
    cards: (await cardsRes.json()) as KanbanCard[],
    proposals: (await propsRes.json()) as DateProposal[],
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
  starterCards: Array<{ kind: string; title: string; is_required: boolean }>
): Promise<Challenge> {
  const body = {
    ...payload,
    creator_id: user.id,
    creator_name: user.displayName,
    status: payload.starts_at ? 'scheduled' : 'open_undated',
  };

  const res = await fetch(SUPABASE_URL + '/rest/v1/challenges', {
    method: 'POST',
    headers: buildHeaders(user.accessToken, { Prefer: 'return=representation' }),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('Sign in with email magic link to publish live beacons.');

  const createdArr = (await res.json()) as Challenge[];
  const created = createdArr[0];

  // Auto-join creator to squad & insert starter Kanban cards
  await fetch(SUPABASE_URL + '/rest/v1/squad_members', {
    method: 'POST',
    headers: buildHeaders(user.accessToken),
    body: JSON.stringify({
      challenge_id: created.id,
      user_id: user.id,
      display_name: user.displayName,
    }),
  });

  const cardsToInsert = starterCards.slice(0, 10).map(function (c, idx) {
    return {
      challenge_id: created.id,
      kind: c.kind,
      title: c.title.slice(0, 60),
      lane: 'needed',
      is_required: c.is_required,
      sort_order: idx + 1,
    };
  });

  if (!payload.starts_at) {
    cardsToInsert.unshift({
      challenge_id: created.id,
      kind: 'prep',
      title: 'Squad Votes & Locks Date/Time',
      lane: 'needed',
      is_required: true,
      sort_order: 0,
    });
  }

  await fetch(SUPABASE_URL + '/rest/v1/kanban_cards', {
    method: 'POST',
    headers: buildHeaders(user.accessToken),
    body: JSON.stringify(cardsToInsert),
  });

  return created;
}

export async function updateKanbanCardRemote(
  user: AuthUser,
  cardId: string,
  nextLane: KanbanLane
): Promise<void> {
  const patch =
    nextLane === 'needed'
      ? { lane: 'needed', claimed_by: null, claimed_by_name: null }
      : { lane: nextLane, claimed_by: user.id, claimed_by_name: user.displayName };

  const res = await fetch(
    SUPABASE_URL + '/rest/v1/kanban_cards?id=eq.' + encodeURIComponent(cardId),
    {
      method: 'PATCH',
      headers: buildHeaders(user.accessToken),
      body: JSON.stringify(patch),
    }
  );
  if (!res.ok) throw new Error('Could not update card (sign in via email to sync live).');
}

export async function proposeDateRemote(
  user: AuthUser,
  challengeId: string,
  proposedStartIso: string,
  durationMins: number
): Promise<void> {
  const res = await fetch(SUPABASE_URL + '/rest/v1/date_proposals', {
    method: 'POST',
    headers: buildHeaders(user.accessToken),
    body: JSON.stringify({
      challenge_id: challengeId,
      proposed_by: user.id,
      proposed_by_name: user.displayName,
      proposed_start: proposedStartIso,
      duration_mins: durationMins,
      voter_ids: [user.id],
    }),
  });
  if (!res.ok) throw new Error('Could not propose date.');
}

export async function lockChallengeDateRemote(
  user: AuthUser,
  challengeId: string,
  startsAtIso: string
): Promise<void> {
  // Ensure user is in squad_members first so RLS allows squad update
  await fetch(SUPABASE_URL + '/rest/v1/squad_members', {
    method: 'POST',
    headers: buildHeaders(user.accessToken, { Prefer: 'resolution=ignore-duplicates' }),
    body: JSON.stringify({
      challenge_id: challengeId,
      user_id: user.id,
      display_name: user.displayName,
    }),
  });

  const res = await fetch(
    SUPABASE_URL + '/rest/v1/challenges?id=eq.' + encodeURIComponent(challengeId),
    {
      method: 'PATCH',
      headers: buildHeaders(user.accessToken),
      body: JSON.stringify({ starts_at: startsAtIso, status: 'scheduled' }),
    }
  );
  if (!res.ok) throw new Error('Could not lock raid date.');
}

export async function completeRaidLegacyRemote(
  user: AuthUser,
  challengeId: string,
  legacySummary: string,
  legacyPhotoUrl: string | null
): Promise<void> {
  await fetch(SUPABASE_URL + '/rest/v1/squad_members', {
    method: 'POST',
    headers: buildHeaders(user.accessToken, { Prefer: 'resolution=ignore-duplicates' }),
    body: JSON.stringify({
      challenge_id: challengeId,
      user_id: user.id,
      display_name: user.displayName,
      verified_complete_at: new Date().toISOString(),
    }),
  });

  const res = await fetch(
    SUPABASE_URL + '/rest/v1/challenges?id=eq.' + encodeURIComponent(challengeId),
    {
      method: 'PATCH',
      headers: buildHeaders(user.accessToken),
      body: JSON.stringify({
        status: 'completed_legacy',
        legacy_summary: legacySummary.slice(0, 280),
        legacy_photo_url: legacyPhotoUrl,
        completed_at: new Date().toISOString(),
      }),
    }
  );
  if (!res.ok) throw new Error('Could not record Raid Legacy.');
}

/**
 * Compresses a user-selected image file to <= 800px wide (~35-60 KB JPEG)
 * on an offscreen HTML5 Canvas 2D before uploading to Supabase Storage (100 KB cap).
 */
export function compressAndUploadLegacyPhoto(
  user: AuthUser,
  challengeId: string,
  file: File
): Promise<string> {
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
        const maxW = 720;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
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
            const path = challengeId + '/' + Date.now() + '.jpg';
            fetch(SUPABASE_URL + '/storage/v1/object/raid-legacies/' + path, {
              method: 'POST',
              headers: {
                apikey: SUPABASE_ANON_KEY,
                Authorization: 'Bearer ' + (user.accessToken || SUPABASE_ANON_KEY),
                'Content-Type': 'image/jpeg',
                'x-upsert': 'true',
              },
              body: blob,
            })
              .then(function (upRes) {
                if (!upRes.ok) throw new Error('Photo upload requires email sign-in.');
                resolve(SUPABASE_URL + '/storage/v1/object/public/raid-legacies/' + path);
              })
              .catch(reject);
          },
          'image/jpeg',
          0.68
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
