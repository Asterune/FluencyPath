export type CEFRLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';

export type ScenarioCategory = 'daily' | 'workplace' | 'travel';

export type ActiveTab = 'practice' | 'assessment' | 'reports' | 'vocabulary';

export interface Scenario {
  id: string;
  title: string;
  englishTitle: string;
  category: ScenarioCategory;
  categoryLabel: string;
  role: string;
  aiPersona: string;
  description: string;
  openingPrompt: string;
  recommendedLevels: CEFRLevel[];
  durationMinutes: number;
  image: string;
  objectives: string[];
}

export interface DimensionScores {
  fluency: number;
  vocabulary: number;
  grammar: number;
  expression: number;
}

export interface VocabItemDraft {
  word: string;
  phonetic: string;
  partOfSpeech: string;
  meaningZh: string;
  exampleEn: string;
  exampleZh: string;
  memoryTip: string;
  level: CEFRLevel;
  category: ScenarioCategory;
}

export interface VocabCard extends VocabItemDraft {
  id: string;
  sourceScenario: string;
  addedAt: string;
  mastery: 'new' | 'learning' | 'mastered';
  reviewCount: number;
  nextReviewAt: string;
}

export interface CoachingFeedback {
  naturalnessScore: number;
  praiseZh: string;
  issueZh?: string;
  betterExpression?: string;
  explanationZh?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  translationZh?: string;
  timestamp: string;
  coaching?: CoachingFeedback;
  extractedVocab?: VocabItemDraft[];
  suggestedReplies?: string[];
}

export interface SessionCorrection {
  original: string;
  improved: string;
  reasonZh: string;
}

export interface DailySessionReport {
  id: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  scenarioId: string;
  scenarioTitle: string;
  category: ScenarioCategory;
  levelUsed: CEFRLevel;
  turnsCount: number;
  durationSeconds: number;
  overallScore: number;
  scores: DimensionScores;
  levelRecommendation: 'level_up' | 'stay' | 'consolidate';
  suggestedNextLevel: CEFRLevel;
  summaryZh: string;
  highlightsZh: string[];
  improvementsZh: string[];
  corrections: SessionCorrection[];
  nextFocusZh: string;
  newVocabCount: number;
}

export interface PlacementResult {
  assessedAt: string;
  level: CEFRLevel;
  overallScore: number;
  scores: DimensionScores;
  diagnosisZh: string;
  strengthsZh: string[];
  focusAreasZh: string[];
  recommendedCategory: ScenarioCategory;
}

export interface UserProfile {
  hasCompletedPlacement: boolean;
  currentLevel: CEFRLevel;
  targetCategory: ScenarioCategory;
  streakDays: number;
  lastPracticeDate: string | null;
  totalMinutes: number;
  placementResult: PlacementResult | null;
  speechAccent: 'en-US' | 'en-GB';
  speechRate: number;
  autoSpeak: boolean;
  immersiveHideZh: boolean;
}

export interface AIStatus {
  provider: 'opencode-go' | 'gemini';
  providerLabel: string;
  model: string;
  opencodeConfigured: boolean;
}
