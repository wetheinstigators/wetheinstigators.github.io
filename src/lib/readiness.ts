import type { Challenge, KanbanCard } from './types';

export interface ReadinessResult {
  score: number;
  isGreenLight: boolean;
  dateLocked: boolean;
  synergies: string[];
  neededCount: number;
  claimedCount: number;
  readyCount: number;
}

export function computeReadiness(challenge: Challenge, cards: KanbanCard[]): ReadinessResult {
  if (challenge.status === 'completed_legacy') {
    return {
      score: 100,
      isGreenLight: true,
      dateLocked: true,
      synergies: ['Raid Legacy Preserved'],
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
  let hasMentor = false;
  let hasFirstTimer = false;
  let hasWelcomerOrSnacks = false;

  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    if (c.lane === 'needed') neededCount++;
    else if (c.lane === 'claimed') claimedCount++;
    else readyCount++;

    if (c.is_required) {
      requiredTotal++;
      if (c.lane === 'ready') requiredCovered += 1;
      else if (c.lane === 'claimed') requiredCovered += 0.65;
    }

    const lower = c.title.toLowerCase();
    if (c.lane !== 'needed') {
      if (lower.indexOf('mentor') !== -1 || lower.indexOf('guide') !== -1) hasMentor = true;
      if (lower.indexOf('first-timer') !== -1 || lower.indexOf('beginner') !== -1 || lower.indexOf('learner') !== -1) {
        hasFirstTimer = true;
      }
      if (
        lower.indexOf('welcomer') !== -1 ||
        lower.indexOf('tea') !== -1 ||
        lower.indexOf('snack') !== -1 ||
        lower.indexOf('biscuit') !== -1
      ) {
        hasWelcomerOrSnacks = true;
      }
    }
  }

  const dateLocked = Boolean(challenge.starts_at);
  const dateScore = dateLocked ? 25 : 0;
  const backupScore = challenge.backup_plan && challenge.backup_plan.trim().length > 4 ? 10 : 0;
  const cardsScore = requiredTotal > 0 ? Math.round((requiredCovered / requiredTotal) * 65) : 65;

  const score = Math.min(100, dateScore + backupScore + cardsScore);
  const synergies: string[] = [];

  if (hasMentor && hasFirstTimer) synergies.push('Skill Bridge Synergy');
  if (backupScore > 0) synergies.push('Weatherproof Plan');
  if (hasWelcomerOrSnacks) synergies.push('Warm Welcome Bonus');
  if (challenge.nhs_steps.length >= 4) synergies.push('All-Round Wellbeing');

  return {
    score,
    isGreenLight: dateLocked && score >= 80,
    dateLocked,
    synergies,
    neededCount,
    claimedCount,
    readyCount,
  };
}
