import React, {useEffect, useMemo, useState} from 'react';
import {ArrowLeft} from 'lucide-react';
import {ConversationRoom} from './components/ConversationRoom';
import {OfflineIndicator, PWAInstallButton} from './components/PWAInstallButton';
import {PlacementAssessment} from './components/PlacementAssessment';
import {PracticeHub} from './components/PracticeHub';
import {ReportsView} from './components/ReportsView';
import {VocabularyView} from './components/VocabularyView';
import {
  goBack,
  navigate,
  replaceSilently,
  roomPath,
  switchTab,
  tabPath,
  useAppRoute,
} from './lib/navigation';
import {findScenario, rememberScenario} from './lib/scenarioRegistry';
import {
  computeUpdatedStreak,
  getTodayKey,
  loadProfile,
  loadReports,
  loadVocab,
  mergeVocabDrafts,
  saveProfile,
  saveReports,
  saveVocab,
  scheduleNextReview,
} from './lib/storage';
import type {
  AIStatus,
  ActiveTab,
  CEFRLevel,
  DailySessionReport,
  PlacementResult,
  Scenario,
  ScenarioCategory,
  UserProfile,
  VocabCard,
  VocabItemDraft,
} from './types';

const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  symbol: string;
}> = [
  {id: 'practice', label: '口语练习', symbol: 'mic'},
  {id: 'assessment', label: '水平定级', symbol: 'explore'},
  {id: 'reports', label: '学习报告', symbol: 'analytics'},
  {id: 'vocabulary', label: '单词复习', symbol: 'menu_book'},
];

export default function App() {
  // 路由取代原来的 activeTab / activeScenario 两个本地状态：
  // 一级 tab 与场景对话都落到真实地址上，iOS 侧滑返回才有历史可回。
  const route = useAppRoute();
  const activeTab = route.name === 'tab' ? route.tab : null;
  const scenario = route.name === 'room' ? findScenario(route.scenarioId) : undefined;

  const [profile, setProfile] = useState<UserProfile>(() => loadProfile());
  const [reports, setReports] = useState<DailySessionReport[]>(() => loadReports());
  const [vocabCards, setVocabCards] = useState<VocabCard[]>(() => loadVocab());
  const [selectedCategory, setSelectedCategory] = useState<'all' | ScenarioCategory>('all');
  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null);

  // 场景 id 失效（自定义场景换了设备 / 手输地址）时退回首页，
  // 否则会停在一张空白页上，返回键也没得按。
  useEffect(() => {
    if (route.name === 'room' && !scenario) {
      replaceSilently(tabPath('practice'));
    }
  }, [route, scenario]);

  useEffect(() => {
    saveProfile(profile);
  }, [profile]);

  useEffect(() => {
    saveReports(reports);
  }, [reports]);

  useEffect(() => {
    saveVocab(vocabCards);
  }, [vocabCards]);

  useEffect(() => {
    fetch('/api/ai/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: AIStatus | null) => {
        if (data?.provider) setAiStatus(data);
      })
      .catch(() => {
        // Offline mode: safely ignore status check
      });
  }, []);

  const dueVocabCount = useMemo(() => {
    const now = Date.now();
    return vocabCards.filter(
      (c) => c.mastery !== 'mastered' || new Date(c.nextReviewAt).getTime() <= now
    ).length;
  }, [vocabCards]);

  const updateProfile = (patch: Partial<UserProfile>) => {
    setProfile((prev) => ({...prev, ...patch}));
  };

  const handleSaveVocabDrafts = (
    drafts: VocabItemDraft[],
    sourceScenario: string
  ): number => {
    let added = 0;
    setVocabCards((prev) => {
      const merged = mergeVocabDrafts(prev, drafts, sourceScenario);
      added = merged.addedCount;
      return merged.updated;
    });
    return added;
  };

  const handlePlacementComplete = (
    result: PlacementResult,
    starterVocab: VocabItemDraft[]
  ) => {
    updateProfile({
      hasCompletedPlacement: true,
      currentLevel: result.level,
      targetCategory: result.recommendedCategory,
      placementResult: result,
    });
    if (starterVocab.length > 0) {
      handleSaveVocabDrafts(starterVocab, '首次口语定级推荐');
    }
  };

  const handleSessionComplete = (
    report: DailySessionReport,
    recommendedVocab: VocabItemDraft[]
  ) => {
    setReports((prev) => [report, ...prev]);

    const todayKey = getTodayKey();
    const addedMinutes = Math.max(1, Math.round(report.durationSeconds / 60));

    setProfile((prev) => {
      const nextStreak = computeUpdatedStreak(
        prev.streakDays,
        prev.lastPracticeDate,
        todayKey
      );
      const shouldAutoLevelUp =
        report.levelRecommendation === 'level_up' &&
        report.suggestedNextLevel !== prev.currentLevel;

      return {
        ...prev,
        streakDays: nextStreak,
        lastPracticeDate: todayKey,
        totalMinutes: prev.totalMinutes + addedMinutes,
        currentLevel: shouldAutoLevelUp
          ? report.suggestedNextLevel
          : prev.currentLevel,
      };
    });

    if (recommendedVocab.length > 0) {
      handleSaveVocabDrafts(recommendedVocab, report.scenarioTitle);
    }
  };

  const handleRateVocab = (cardId: string, rating: 'again' | 'good' | 'easy') => {
    setVocabCards((prev) =>
      prev.map((c) => (c.id === cardId ? scheduleNextReview(c, rating) : c))
    );
  };

  const handleDeleteVocab = (cardId: string) => {
    setVocabCards((prev) => prev.filter((c) => c.id !== cardId));
  };

  const handleSelectNav = (tab: ActiveTab) => {
    switchTab(tab);
  };

  const handleSelectLevel = (level: CEFRLevel) => {
    updateProfile({currentLevel: level});
  };

  // 进入二级页：先登记场景（自定义主题是运行时对象），再 push 一条历史
  const handleStartScenario = (sc: Scenario) => {
    rememberScenario(sc);
    navigate(roomPath(sc.id));
  };

  const handleExitScenario = () => {
    goBack(tabPath('practice'));
  };

  const handleViewReports = () => {
    // 用 replace：返回时应该回到进入场景前的 tab，而不是又一个场景页
    navigate(tabPath('reports'), {direction: 'pop', replace: true});
  };

  const showRoom = route.name === 'room' && !!scenario;
  // 场景 id 失效时上面会立刻纠错回首页，这一帧先把一级页渲染出来，避免闪空白
  const currentTab = activeTab ?? 'practice';

  return (
    <div className="min-h-screen flex flex-col bg-fp-bg text-fp-ink">
      {/* Top Navigation Shell — Stitch Tactile 3-Zone Contract */}
      <header className="sticky top-0 z-30 h-14 sm:h-16 bg-fp-surface-lowest border-b-2 border-fp-outline-variant">
        <div className="max-w-[1200px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3 sm:gap-6">
          {/* Zone 1: Brand Lockup (or Back + Title in Voice Room) */}
          {showRoom ? (
            <div className="flex items-center gap-2 min-w-0 -ml-1.5">
              <button
                type="button"
                onClick={handleExitScenario}
                aria-label="返回上一页"
                className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl text-fp-ink hover:bg-fp-surface-low active:bg-fp-surface-container transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <span className="font-display text-sm sm:text-base font-extrabold text-fp-ink truncate max-w-[54vw] sm:max-w-xs">
                {scenario.title}
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleSelectNav('practice')}
              className="flex items-center gap-2 sm:gap-2.5 text-fp-ink shrink-0 cursor-pointer group"
            >
              <span className="w-8 h-8 sm:w-10 sm:h-10 rounded-2xl bg-fp-primary-container text-fp-on-primary-container border-2 border-fp-primary border-b-4 inline-flex items-center justify-center group-hover:bg-fp-primary transition-colors">
                <span
                  className="material-symbols-outlined text-[18px] sm:text-[22px]"
                  aria-hidden="true"
                >
                  graphic_eq
                </span>
              </span>
              <span className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-fp-primary whitespace-nowrap">
                FluencyPulse
              </span>
            </button>
          )}

          {/* Zone 2: Desktop Segmented Horizontal Navigation */}
          <nav
            aria-label="主导航"
            className={`hidden md:block shrink-0 ${showRoom ? 'md:hidden' : ''}`}
          >
            <div
              role="tablist"
              aria-label="主导航"
              className="inline-flex items-center gap-1 p-1 rounded-2xl bg-fp-surface-low border-2 border-fp-outline-variant"
            >
              {NAV_ITEMS.map(({id, label}) => {
                const isActive = currentTab === id;
                return (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={isActive}
                    type="button"
                    onClick={() => handleSelectNav(id)}
                    className={`shrink-0 px-4 py-1.5 rounded-[12px] font-display text-sm font-extrabold transition-colors duration-100 ease-out whitespace-nowrap cursor-pointer border-2 ${
                      isActive
                        ? 'bg-fp-secondary-container text-fp-on-secondary-container border-fp-secondary'
                        : 'border-transparent text-fp-ink-variant hover:text-fp-ink'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Zone 3: Single Primary Action (In-App PWA Install) */}
          <div className="flex items-center shrink-0">
            <PWAInstallButton compact={false} />
          </div>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main
        data-view-shell
        className={`flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 ${
          showRoom ? 'py-4 sm:py-6 pb-6' : 'py-5 sm:py-8 pb-24 md:pb-12'
        }`}
      >
        {showRoom ? (
          <ConversationRoom
            scenario={scenario}
            level={profile.currentLevel}
            profile={profile}
            onUpdateProfile={updateProfile}
            onExit={handleExitScenario}
            onSaveVocabDrafts={handleSaveVocabDrafts}
            onSessionComplete={handleSessionComplete}
            onViewReports={handleViewReports}
          />
        ) : currentTab === 'practice' ? (
          <PracticeHub
            profile={profile}
            reports={reports}
            dueVocabCount={dueVocabCount}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            onSelectLevel={handleSelectLevel}
            onStartScenario={handleStartScenario}
            onGoAssessment={() => handleSelectNav('assessment')}
            onGoVocabulary={() => handleSelectNav('vocabulary')}
          />
        ) : currentTab === 'assessment' ? (
          <PlacementAssessment
            profile={profile}
            onComplete={handlePlacementComplete}
            onStartPractice={(cat) => {
              setSelectedCategory(cat);
              handleSelectNav('practice');
            }}
          />
        ) : currentTab === 'reports' ? (
          <ReportsView
            profile={profile}
            reports={reports}
            onStartPractice={() => handleSelectNav('practice')}
          />
        ) : (
          <VocabularyView
            cards={vocabCards}
            profile={profile}
            onRateCard={handleRateVocab}
            onDeleteCard={handleDeleteVocab}
          />
        )}
      </main>

      {/* Quiet Editorial Footer (Desktop) */}
      <footer className="hidden md:block border-t-2 border-fp-outline-variant bg-fp-surface-lowest">
        <div className="max-w-[1200px] mx-auto px-6 py-5 flex items-center justify-between gap-4 text-xs text-fp-ink-variant">
          <span>FluencyPulse · 沉浸式英语口语对话学习 PWA</span>
          <span>
            {aiStatus
              ? `自适应 CEFR 语音教练 · ${aiStatus.providerLabel}（${aiStatus.model}）`
              : '自适应 CEFR 语音教练'}
          </span>
        </div>
      </footer>

      {/* Mobile Fixed Bottom PWA Tab Bar */}
      {!showRoom && (
        <nav
          aria-label="移动端底部导航"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-fp-surface-lowest border-t-2 border-fp-outline-variant pb-safe"
        >
          <div role="tablist" aria-label="移动端底部导航" className="grid grid-cols-4 py-1.5 px-2">
            {NAV_ITEMS.map(({id, label, symbol}) => {
              const isActive = currentTab === id;
              return (
                <button
                  key={id}
                  role="tab"
                  aria-selected={isActive}
                  type="button"
                  onClick={() => handleSelectNav(id)}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 py-1 transition-colors cursor-pointer ${
                    isActive ? 'text-fp-secondary' : 'text-fp-ink-variant'
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-[22px] ${
                      isActive ? 'material-symbols-filled' : ''
                    }`}
                    aria-hidden="true"
                  >
                    {symbol}
                  </span>
                  <span className="font-display text-[11px] font-bold tracking-tight whitespace-nowrap">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      <OfflineIndicator />
    </div>
  );
}
