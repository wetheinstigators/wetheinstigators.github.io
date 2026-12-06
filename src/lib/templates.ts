import type { CardKind, NhsStepId } from './types';

export interface ChallengeTemplate {
  key: string;
  name: string;
  defaultDuration: number;
  defaultSteps: NhsStepId[];
  defaultBackup: string;
  starterCards: Array<{ kind: CardKind; title: string; is_required: boolean }>;
}

export const CHALLENGE_TEMPLATES: ChallengeTemplate[] = [
  {
    key: 'green_sweep',
    name: 'Green Sweep & Brew',
    defaultDuration: 90,
    defaultSteps: [1, 2, 4, 5],
    defaultBackup: 'Meet under the nearest covered shelter for tool prep & tea if raining.',
    starterCards: [
      { kind: 'role', title: 'First-Timer Welcomer', is_required: true },
      { kind: 'role', title: 'Safety & Sharps Lead', is_required: true },
      { kind: 'gear', title: '4x Litter Pickers & Gloves', is_required: true },
      { kind: 'gear', title: 'Heavy-Duty Bin Bags', is_required: true },
      { kind: 'gear', title: 'Flask of Tea & Biscuits', is_required: false },
    ],
  },
  {
    key: 'fix_it_clinic',
    name: 'Fix-It / Skill Clinic',
    defaultDuration: 90,
    defaultSteps: [1, 3, 4],
    defaultBackup: 'Shift indoors to the local library or community hall alcove.',
    starterCards: [
      { kind: 'role', title: 'Patient Skill Mentor', is_required: true },
      { kind: 'role', title: '2x Curious First-Timers', is_required: true },
      { kind: 'gear', title: 'Basic Tool Roll / Pump', is_required: true },
      { kind: 'gear', title: 'Spare Parts & Wipes', is_required: false },
      { kind: 'prep', title: 'Confirm Public Bench / Space', is_required: true },
    ],
  },
  {
    key: 'skill_swap',
    name: 'Make, Cook or Swap',
    defaultDuration: 120,
    defaultSteps: [1, 3, 4],
    defaultBackup: 'Use covered pavilion or community room if wet.',
    starterCards: [
      { kind: 'role', title: 'Lead Guide / Host', is_required: true },
      { kind: 'role', title: 'Beginner Buddy', is_required: true },
      { kind: 'gear', title: 'Shared Materials / Jars', is_required: true },
      { kind: 'gear', title: 'Snacks & Water', is_required: false },
    ],
  },
  {
    key: 'first_timers',
    name: 'Mindful Walk / First-Timers Loop',
    defaultDuration: 60,
    defaultSteps: [1, 2, 5],
    defaultBackup: 'Shorten loop to sheltered path and finish at a local cafe.',
    starterCards: [
      { kind: 'role', title: 'Gentle Pace Leader', is_required: true },
      { kind: 'role', title: '2x First-Time Neighbours', is_required: true },
      { kind: 'gear', title: 'Spare Pencils / Route Map', is_required: false },
      { kind: 'prep', title: 'Check Step-Free Route', is_required: true },
    ],
  },
];
