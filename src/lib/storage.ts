import {STARTER_VOCAB} from '../data/scenarios';
import type {
  DailySessionReport,
  UserProfile,
  VocabCard,
  VocabItemDraft,
} from '../types';

const KEYS = {
  PROFILE: 'fluencypulse_profile_v1',
  REPORTS: 'fluencypulse_reports_v1',
  VOCAB: 'fluencypulse_vocab_v1',
};

export const DEFAULT_PROFILE: UserProfile = {
  hasCompletedPlacement: false,
  currentLevel: 'B1',
  targetCategory: 'daily',
  streakDays: 0,
  lastPracticeDate: null,
  totalMinutes: 0,
  placementResult: null,
  speechAccent: 'en-US',
  speechRate: 1.0,
  autoSpeak: true,
  immersiveHideZh: false,
};

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(KEYS.PROFILE);
    if (!raw) return DEFAULT_PROFILE;
    return {...DEFAULT_PROFILE, ...(JSON.parse(raw) as Partial<UserProfile>)};
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(KEYS.PROFILE, JSON.stringify(profile));
  } catch {
    // Ignore quota errors
  }
}

export function loadReports(): DailySessionReport[] {
  try {
    const raw = localStorage.getItem(KEYS.REPORTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DailySessionReport[]) : [];
  } catch {
    return [];
  }
}

export function saveReports(reports: DailySessionReport[]): void {
  try {
    localStorage.setItem(KEYS.REPORTS, JSON.stringify(reports));
  } catch {
    // Ignore quota errors
  }
}

export function loadVocab(): VocabCard[] {
  try {
    const raw = localStorage.getItem(KEYS.VOCAB);
    if (!raw) return STARTER_VOCAB;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as VocabCard[])
      : STARTER_VOCAB;
  } catch {
    return STARTER_VOCAB;
  }
}

export function saveVocab(cards: VocabCard[]): void {
  try {
    localStorage.setItem(KEYS.VOCAB, JSON.stringify(cards));
  } catch {
    // Ignore quota errors
  }
}

export function mergeVocabDrafts(
  existing: VocabCard[],
  drafts: VocabItemDraft[],
  sourceScenario: string
): {updated: VocabCard[]; addedCount: number} {
  const seen = new Set(existing.map((c) => c.word.trim().toLowerCase()));
  const additions: VocabCard[] = [];
  const nowIso = new Date().toISOString();

  for (const item of drafts) {
    if (!item?.word || !item?.meaningZh) continue;
    const norm = item.word.trim().toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);
    additions.push({
      ...item,
      id: `v-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sourceScenario,
      addedAt: nowIso,
      mastery: 'new',
      reviewCount: 0,
      nextReviewAt: nowIso,
    });
  }

  return {
    updated: [...additions, ...existing],
    addedCount: additions.length,
  };
}

export function computeUpdatedStreak(
  currentStreak: number,
  lastPracticeDate: string | null,
  todayKey: string
): number {
  if (!lastPracticeDate) return 1;
  if (lastPracticeDate === todayKey) return Math.max(1, currentStreak);

  const last = new Date(`${lastPracticeDate}T00:00:00`);
  const today = new Date(`${todayKey}T00:00:00`);
  const diffDays = Math.round((today.getTime() - last.getTime()) / 86_400_000);
  if (diffDays === 1) return currentStreak + 1;
  return 1;
}

export function scheduleNextReview(
  card: VocabCard,
  rating: 'again' | 'good' | 'easy'
): VocabCard {
  const now = new Date();
  let daysToAdd = 1;
  let mastery: VocabCard['mastery'] = card.mastery;

  if (rating === 'again') {
    daysToAdd = 1;
    mastery = 'learning';
  } else if (rating === 'good') {
    daysToAdd = card.reviewCount >= 2 ? 4 : 2;
    mastery = card.reviewCount >= 2 ? 'mastered' : 'learning';
  } else {
    daysToAdd = card.reviewCount >= 1 ? 7 : 4;
    mastery = 'mastered';
  }

  const next = new Date(now.getTime() + daysToAdd * 86_400_000);
  return {
    ...card,
    mastery,
    reviewCount: card.reviewCount + 1,
    nextReviewAt: next.toISOString(),
  };
}
