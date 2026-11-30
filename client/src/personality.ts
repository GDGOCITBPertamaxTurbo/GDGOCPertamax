import { BuddyProfile } from './types';

export interface PersonalityTraitOption {
  id: string;
  label: string;
  hint: string;
}

export const PERSONALITY_TRAITS: PersonalityTraitOption[] = [
  {
    id: 'Ambis & Terstruktur',
    label: 'Ambitious & Structured',
    hint: 'Plans ahead, loves clear timelines',
  },
  {
    id: 'Deadliner / SKS',
    label: 'Deadliner / Sprinter',
    hint: 'Works fast under deadline pressure',
  },
  {
    id: 'Santai & Fleksibel',
    label: 'Chill & Flexible',
    hint: 'Easygoing and adapts to any team',
  },
  {
    id: 'Suka Diskusi Aktif',
    label: 'Active Discussion',
    hint: 'Brainstorms & talks through ideas',
  },
  {
    id: 'Pendengar & Eksekutor',
    label: 'Listener & Executor',
    hint: 'Focuses on clean technical delivery',
  },
  {
    id: 'Tim Begadang (Night Owl)',
    label: 'Night Owl',
    hint: 'Most productive 21:00 – 02:00',
  },
  {
    id: 'Fokus Mandiri (Silent Study)',
    label: 'Silent Study',
    hint: 'Prefers quiet, minimal distraction',
  },
  {
    id: 'Praktis & Langsung Coba',
    label: 'Hands-On & Practical',
    hint: 'Turns ideas into prototypes fast',
  },
];

export const SAME_MAJOR_BONUS = 15;

type MatrixEntry = [number, string];

export const MATRIKS_PERSONALITY: Record<string, Record<string, MatrixEntry>> = {
  'Ambis & Terstruktur': {
    'Ambis & Terstruktur': [10, 'Both Ambitious & Structured'],
    'Pendengar & Eksekutor': [10, 'Planner & Executor Synergy'],
    'Praktis & Langsung Coba': [7, 'Plans executed quickly'],
    'Deadliner / SKS': [-5, 'Clashing deadline rhythms'],
    'Tim Begadang (Night Owl)': [-5, 'Different working hours'],
  },
  'Deadliner / SKS': {
    'Deadliner / SKS': [10, 'Both sprint on deadlines'],
    'Tim Begadang (Night Owl)': [10, 'Fast late-night sprint rhythm'],
    'Praktis & Langsung Coba': [7, 'Straight to execution'],
    'Ambis & Terstruktur': [-5, 'Clashing deadline rhythms'],
  },
  'Santai & Fleksibel': {
    'Santai & Fleksibel': [10, 'Both chill & flexible'],
    'Suka Diskusi Aktif': [10, 'Smooth & comfortable discussions'],
    'Pendengar & Eksekutor': [7, 'Low-pressure teamwork'],
  },
  'Suka Diskusi Aktif': {
    'Suka Diskusi Aktif': [10, 'Both love active discussion'],
    'Pendengar & Eksekutor': [7, 'Balanced discussion & execution'],
    'Santai & Fleksibel': [7, 'Smooth study chats'],
    'Fokus Mandiri (Silent Study)': [-5, 'Different study atmosphere'],
  },
  'Pendengar & Eksekutor': {
    'Ambis & Terstruktur': [10, 'Planner & Executor Synergy'],
    'Suka Diskusi Aktif': [10, 'Balanced discussion & execution'],
    'Pendengar & Eksekutor': [7, 'Calm & cooperative'],
  },
  'Tim Begadang (Night Owl)': {
    'Tim Begadang (Night Owl)': [10, 'Matched night productive hours'],
    'Deadliner / SKS': [10, 'Fast late-night sprint rhythm'],
    'Praktis & Langsung Coba': [7, 'Great for late-night sprints'],
    'Ambis & Terstruktur': [-5, 'Different working hours'],
  },
  'Fokus Mandiri (Silent Study)': {
    'Fokus Mandiri (Silent Study)': [10, 'Both enjoy silent study'],
    'Pendengar & Eksekutor': [7, 'Calm & task-focused'],
    'Suka Diskusi Aktif': [-5, 'Different study atmosphere'],
  },
  'Praktis & Langsung Coba': {
    'Praktis & Langsung Coba': [10, 'Both hands-on & practical'],
    'Ambis & Terstruktur': [7, 'Plans executed quickly'],
    'Suka Diskusi Aktif': [7, 'Ideas put into practice fast'],
  },
};

export function getTraitLabel(traitId: string): string {
  return PERSONALITY_TRAITS.find((t) => t.id === traitId)?.label ?? traitId;
}

export interface CompatibilityResult {
  score: number;
  traitScore: number;
  majorBonus: number;
  isSameMajor: boolean;
  isCrossCampusSameMajor: boolean;
  reasons: string[];
  warnings: string[];
}

export function computeBuddyCompatibility(
  me: BuddyProfile | null,
  other: BuddyProfile
): CompatibilityResult {
  if (!me) {
    return {
      score: 0,
      traitScore: 0,
      majorBonus: 0,
      isSameMajor: false,
      isCrossCampusSameMajor: false,
      reasons: [],
      warnings: [],
    };
  }

  const myTraits = Array.isArray(me.personality_traits) ? me.personality_traits : [];
  const otherTraits = Array.isArray(other.personality_traits) ? other.personality_traits : [];

  let traitScore = 0;
  const positiveReasons: Array<{ pts: number; text: string }> = [];
  const warningSet = new Set<string>();

  for (const myT of myTraits) {
    const row = MATRIKS_PERSONALITY[myT];
    if (!row) continue;
    for (const otherT of otherTraits) {
      const match = row[otherT];
      if (!match) continue;
      const [pts, reason] = match;
      traitScore += pts;
      if (pts > 0) {
        positiveReasons.push({ pts, text: `${reason} (+${pts})` });
      } else if (pts < 0) {
        warningSet.add(`${reason} (${pts})`);
      }
    }
  }

  const isSameMajor =
    me.major.trim().toLowerCase() === other.major.trim().toLowerCase();
  const isCrossCampusSameMajor = isSameMajor && me.college !== other.college;
  const majorBonus = isSameMajor ? SAME_MAJOR_BONUS : 0;

  const reasons: string[] = [];
  if (isCrossCampusSameMajor) {
    reasons.push(`Same Major · Cross-Campus (+${SAME_MAJOR_BONUS})`);
  } else if (isSameMajor) {
    reasons.push(`Same Major (+${SAME_MAJOR_BONUS})`);
  }

  const seenReason = new Set<string>();
  positiveReasons
    .sort((a, b) => b.pts - a.pts)
    .forEach((r) => {
      if (!seenReason.has(r.text)) {
        seenReason.add(r.text);
        reasons.push(r.text);
      }
    });

  return {
    score: traitScore + majorBonus,
    traitScore,
    majorBonus,
    isSameMajor,
    isCrossCampusSameMajor,
    reasons: reasons.slice(0, 3),
    warnings: Array.from(warningSet).slice(0, 2),
  };
}
