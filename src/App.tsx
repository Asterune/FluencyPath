import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  FileBarChart2,
  MessageSquareText,
} from 'lucide-react';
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
  Icon: React.ComponentType<{className?: string}>;
}> = [
  {id: 'practice', label: '口语练习', Icon: MessageSquareText},
  {id: 'assessment', label: '水平定级', Icon: Compass},
  {id: 'reports', label: '学习报告', Icon: FileBarChart2},
  {id: 'vocabulary', label: '单词复习', Icon: BookOpen},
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
    <div className="min-h-screen flex flex-col bg-[#F7F9FC] text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-[56px] sm:h-[64px] bg-white/90 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: 二级页显示「返回 + 标题」，一级页显示品牌字标 */}
          {showRoom ? (
            <div className="flex items-center gap-1.5 min-w-0 -ml-1.5">
              <button
                type="button"
                onClick={handleExitScenario}
                aria-label="返回上一页"
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 active:bg-slate-200 transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <span className="text-sm font-semibold text-slate-900 truncate max-w-[52vw] sm:max-w-xs">
                {scenario.title}
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleSelectNav('practice')}
              className="font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:text-[#1D4ED8] transition-colors"
            >
              FluencyPulse
            </button>
          )}

          {/* Zone 2: 4 clean single-line navigation links */}
          <nav
            aria-label="主导航"
            className={`hidden md:flex items-center gap-7 text-sm font-medium ${
              showRoom ? 'md:hidden' : ''
            }`}
          >
            {NAV_ITEMS.map(({id, label}) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectNav(id)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-[#1D4ED8] text-[#1D4ED8] font-semibold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action (In-App PWA Install) */}
          <div className="flex items-center shrink-0">
            <PWAInstallButton compact={false} />
          </div>
        </div>
      </header>

      {/* Main Content Canvas */}
      <main
        data-view-shell
        className={`flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 ${
          showRoom ? 'py-4 sm:py-6 pb-6' : 'py-6 sm:py-8 pb-24 md:pb-12'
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
      <footer className="hidden md:block border-t border-slate-200/80 bg-white/60">
        <div className="max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-4 text-xs text-slate-500">
          <span>FluencyPulse · 沉浸式英语口语对话学习 PWA</span>
          {aiStatus && (
            <span>
              当前对话引擎：{aiStatus.providerLabel}（{aiStatus.model}）
            </span>
          )}
        </div>
      </footer>

      {/* Mobile Fixed Bottom Tab Bar (Hidden during active voice call so call dock owns thumb zone) */}
      {!showRoom && (
        <nav
          aria-label="移动端底部导航"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        >
          <div className="grid grid-cols-4 items-center h-16">
            {NAV_ITEMS.map(({id, label, Icon}) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectNav(id)}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                    isActive ? 'text-[#1D4ED8]' : 'text-slate-500'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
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
