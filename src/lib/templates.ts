import type { CardKind, NhsStepId } from './types';

export interface StarterCardSpec {
  kind: CardKind;
  title: string;
  is_required: boolean;
  target_count: number;
}

export interface ChallengeTemplate {
  key: string;
  name: string;
  defaultDuration: number;
  defaultSteps: NhsStepId[];
  defaultBackup: string;
  starterCards: StarterCardSpec[];
}

export const CHALLENGE_TEMPLATES: ChallengeTemplate[] = [
  {
    key: 'green_sweep',
    name: 'Green Sweep & Brew',
    defaultDuration: 90,
    defaultSteps: [1, 2, 4, 5],
    defaultBackup: 'Meet under the nearest covered shelter for tool prep & tea if raining.',
    starterCards: [
      { kind: 'role', title: 'Litter Picker', is_required: true, target_count: 4 },
      { kind: 'role', title: 'Safety & Sharps Lead', is_required: true, target_count: 1 },
      { kind: 'gear', title: 'Litter Pickers & Gloves', is_required: true, target_count: 1 },
      { kind: 'gear', title: 'Heavy-Duty Bin Bags', is_required: true, target_count: 1 },
      { kind: 'gear', title: 'Flask of Tea & Biscuits', is_required: false, target_count: 1 },
    ],
  },
  {
    key: 'fix_it_clinic',
    name: 'Fix-It / Skill Clinic',
    defaultDuration: 90,
    defaultSteps: [1, 3, 4],
    defaultBackup: 'Shift indoors to the local library or community hall alcove.',
    starterCards: [
      { kind: 'role', title: 'Bike Mechanic', is_required: true, target_count: 2 },
      { kind: 'role', title: 'Bike Owner (Learning)', is_required: true, target_count: 3 },
      { kind: 'gear', title: 'Track Pump & Tools', is_required: true, target_count: 1 },
      { kind: 'gear', title: 'Spare Patch Kits & Wipes', is_required: false, target_count: 1 },
    ],
  },
  {
    key: 'skill_swap',
    name: 'Make, Cook or Swap',
    defaultDuration: 120,
    defaultSteps: [1, 3, 4],
    defaultBackup: 'Use covered pavilion or community room if wet.',
    starterCards: [
      { kind: 'role', title: 'Session Host', is_required: true, target_count: 1 },
      { kind: 'role', title: 'Maker / Swapper', is_required: true, target_count: 4 },
      { kind: 'gear', title: 'Shared Materials / Jars', is_required: true, target_count: 1 },
      { kind: 'gear', title: 'Snacks & Water', is_required: false, target_count: 1 },
    ],
  },
  {
    key: 'first_timers',
    name: 'Mindful Walk / Sketch Loop',
    defaultDuration: 60,
    defaultSteps: [1, 2, 5],
    defaultBackup: 'Shorten loop to sheltered path and finish at a local cafe.',
    starterCards: [
      { kind: 'role', title: 'Route Leader', is_required: true, target_count: 1 },
      { kind: 'role', title: 'Sketcher & Walker', is_required: true, target_count: 4 },
      { kind: 'gear', title: 'Spare Sketchpads & Pencils', is_required: false, target_count: 1 },
      { kind: 'gear', title: 'Flask of Tea', is_required: false, target_count: 1 },
    ],
  },
];
