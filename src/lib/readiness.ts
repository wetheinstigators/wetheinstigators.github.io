import type { Challenge, KanbanCard } from './types';

export interface ReadinessResult {
  score: number;
  isGreenLight: boolean;
  dateLocked: boolean;
  filledSteps: number;
  totalSteps: number;
  neededCount: number;
  claimedCount: number;
  readyCount: number;
}

export function cardClaimCount(c: KanbanCard): number {
  if (Array.isArray(c.claimants) && c.claimants.length > 0) return c.claimants.length;
  return c.claimed_by_name ? 1 : 0;
}

export function cardTargetCount(c: KanbanCard): number {
  return c.target_count && c.target_count > 0 ? c.target_count : 1;
}

export function isCardFulfilled(c: KanbanCard): boolean {
  const count = cardClaimCount(c);
  const target = cardTargetCount(c);
  if (c.lane === 'ready' && count === 0) return true;
  return count >= target;
}

export function computeReadiness(challenge: Challenge, cards: KanbanCard[]): ReadinessResult {
  if (challenge.status === 'completed_legacy') {
    const count = Math.max(1, cards.length);
    return {
      score: 100,
      isGreenLight: true,
      dateLocked: true,
      filledSteps: count,
      totalSteps: count,
      neededCount: 0,
      claimedCount: 0,
      readyCount: cards.length,
    };
  }

  let neededCount = 0;
  let claimedCount = 0;
  let readyCount = 0;
  let requiredTotal = 0;
  let requiredCovered = 0;
  let filledSteps = 0;

  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    const claims = cardClaimCount(c);
    const target = cardTargetCount(c);
    const ratio = Math.min(1, claims / target);

    if (claims >= target || c.lane === 'ready') {
      readyCount++;
      filledSteps++;
    } else if (claims > 0 || c.lane === 'claimed') {
      claimedCount++;
    } else {
      neededCount++;
    }

    if (c.is_required) {
      requiredTotal++;
      requiredCovered += ratio > 0 ? ratio : c.lane === 'ready' ? 1 : c.lane === 'claimed' ? 0.65 : 0;
    }
  }

  const dateLocked = Boolean(challenge.starts_at);
  const dateScore = dateLocked ? 25 : 0;
  const backupScore = challenge.backup_plan && challenge.backup_plan.trim().length > 4 ? 10 : 0;
  const cardsScore = requiredTotal > 0 ? Math.round((requiredCovered / requiredTotal) * 65) : 65;
  const score = Math.min(100, dateScore + backupScore + cardsScore);

  // Include date lock as one readiness step if undated or scheduled with cards
  const totalSteps = Math.max(1, cards.length);

  return {
    score,
    isGreenLight: dateLocked && score >= 80,
    dateLocked,
    filledSteps,
    totalSteps,
    neededCount,
    claimedCount,
    readyCount,
  };
}
