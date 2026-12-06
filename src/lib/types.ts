export type NhsStepId = 1 | 2 | 3 | 4 | 5;

export interface NhsStepInfo {
  id: NhsStepId;
  shortLabel: string;
  fullLabel: string;
  color: string;
}

export const NHS_FIVE_STEPS: NhsStepInfo[] = [
  { id: 1, shortLabel: 'Connect', fullLabel: 'Connect with other people', color: '#0ea5e9' },
  { id: 2, shortLabel: 'Be Active', fullLabel: 'Be physically active', color: '#16a34a' },
  { id: 3, shortLabel: 'Learn', fullLabel: 'Learn new skills', color: '#9333ea' },
  { id: 4, shortLabel: 'Help Others', fullLabel: 'Help other people', color: '#ea580c' },
  { id: 5, shortLabel: 'Be Present', fullLabel: 'Pay attention to the present moment', color: '#0d9488' },
];

export interface RadiusOption {
  label: string;
  meters: number;
}

export const RADIUS_OPTIONS: RadiusOption[] = [
  { label: '500m', meters: 500 },
  { label: '1km', meters: 1000 },
  { label: '2km', meters: 2000 },
  { label: '5km', meters: 5000 },
  { label: 'All', meters: 50000 },
];

export type ChallengeStatus = 'open_undated' | 'scheduled' | 'active_raid' | 'completed_legacy';
export type CardKind = 'role' | 'gear' | 'prep';
export type KanbanLane = 'needed' | 'claimed' | 'ready';

export interface CardClaimant {
  user_id: string;
  display_name: string;
}

export interface Challenge {
  id: string;
  creator_id: string | null;
  creator_name: string;
  title: string;
  goal: string;
  template_key: string;
  place_label: string;
  lat: number;
  lng: number;
  nhs_steps: NhsStepId[];
  status: ChallengeStatus;
  starts_at: string | null;
  duration_mins: number;
  backup_plan: string;
  handshake_code: string;
  accessibility_tags: string[];
  legacy_summary: string | null;
  legacy_photo_url: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface KanbanCard {
  id: string;
  challenge_id: string;
  kind: CardKind;
  title: string;
  lane: KanbanLane;
  is_required: boolean;
  target_count: number;
  claimants: CardClaimant[];
  claimed_by: string | null;
  claimed_by_name: string | null;
  sort_order: number;
}

export interface SquadMember {
  challenge_id: string;
  user_id: string;
  display_name: string;
  is_ready_up: boolean;
  checked_in_at: string | null;
  verified_complete_at: string | null;
  joined_at: string;
}

export interface DateProposal {
  id: string;
  challenge_id: string;
  proposed_by: string | null;
  proposed_by_name: string;
  proposed_start: string;
  duration_mins: number;
  voter_ids: string[];
}

export interface OfflineFieldPlan {
  challenge: Challenge;
  cards: KanbanCard[];
  squadMembers: SquadMember[];
  proposals: DateProposal[];
  cachedAt: string;
}

export interface AuthUser {
  id: string;
  email: string | null;
  displayName: string;
  accessToken: string | null;
  refreshToken?: string | null;
  expiresAt?: number | null;
  isAnonymous?: boolean;
  isLocalGuest: boolean;
}
