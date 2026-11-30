import React, {useMemo, useState} from 'react';
import {
  CATEGORY_IMAGES,
  CATEGORY_META,
  CEFR_LEVELS,
  HERO_IMAGE,
  LEVEL_ORDER,
  SCENARIOS,
} from '../data/scenarios';
import type {
  CEFRLevel,
  DailySessionReport,
  Scenario,
  ScenarioCategory,
  UserProfile,
} from '../types';

interface PracticeHubProps {
  profile: UserProfile;
  reports: DailySessionReport[];
  dueVocabCount: number;
  selectedCategory: 'all' | ScenarioCategory;
  onSelectCategory: (cat: 'all' | ScenarioCategory) => void;
  onSelectLevel: (level: CEFRLevel) => void;
  onStartScenario: (scenario: Scenario) => void;
  onGoAssessment: () => void;
  onGoVocabulary: () => void;
}

export const PracticeHub: React.FC<PracticeHubProps> = ({
  profile,
  reports,
  dueVocabCount,
  selectedCategory,
  onSelectCategory,
  onSelectLevel,
  onStartScenario,
  onGoAssessment,
  onGoVocabulary,
}) => {
  const [customTitle, setCustomTitle] = useState('');
  const [customCategory, setCustomCategory] = useState<ScenarioCategory>('workplace');
  const [customRole, setCustomRole] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);

  const levelInfo = CEFR_LEVELS[profile.currentLevel];

  const visibleScenarios = useMemo(() => {
    return SCENARIOS.filter(
      (s) => selectedCategory === 'all' || s.category === selectedCategory
    );
  }, [selectedCategory]);

  const handleLaunchCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const topic = customTitle.trim();
    if (!topic) return;

    const customScenario: Scenario = {
      id: `custom-${Date.now()}`,
      title: topic,
      englishTitle: topic,
      category: customCategory,
      categoryLabel: CATEGORY_META[customCategory].label,
      role: customRole.trim() || '对话参与者',
      aiPersona: `an experienced native English conversation partner realistic to the topic "${topic}"`,
      description: `自定义场景练习：${topic}`,
      openingPrompt: `Hi! I'm ready to practice "${topic}" with you at CEFR ${profile.currentLevel} level. How would you like to kick off our conversation?`,
      recommendedLevels: [profile.currentLevel],
      durationMinutes: 6,
      image: CATEGORY_IMAGES[customCategory],
      objectives: [
        '围绕自定义主题自然展开英文表达',
        `运用匹配 ${profile.currentLevel} 难度的核心句型`,
        '在真实追问中保持表达清晰连贯',
      ],
    };

    setCustomTitle('');
    setCustomRole('');
    setShowCustomForm(false);
    onStartScenario(customScenario);
  };

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      {/* Hero & Gamified CEFR Studio Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        {/* Left Hero Card */}
        <div className="lg:col-span-7 rounded-3xl bg-fp-surface-lowest border-2 border-fp-outline-variant border-b-4 p-5 sm:p-8 flex flex-col justify-between gap-5 sm:gap-6">
          <div className="flex flex-col gap-3.5 sm:gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-fp-tertiary-container text-fp-on-tertiary-container font-display text-xs font-extrabold tabular-nums">
                <span
                  className="material-symbols-outlined material-symbols-filled text-[15px]"
                  aria-hidden="true"
                >
                  local_fire_department
                </span>
                <span>连续打卡 {profile.streakDays} 天</span>
              </span>

              <span className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-fp-secondary-container text-fp-on-secondary-container font-display text-xs font-extrabold tabular-nums">
                <span
                  className="material-symbols-outlined material-symbols-filled text-[15px]"
                  aria-hidden="true"
                >
                  bolt
                </span>
                <span>已完成 {reports.length} 场对话</span>
              </span>

              <span className="hidden sm:inline font-display text-xs font-bold text-fp-ink-variant">
                {profile.hasCompletedPlacement
                  ? `· 已定级 CEFR ${profile.currentLevel}`
                  : '· 尚未完成首次定级'}
              </span>
            </div>

            <h1 className="font-display text-[26px] leading-[34px] sm:text-[36px] sm:leading-[44px] font-extrabold text-fp-ink tracking-tight headline-balance">
              {profile.hasCompletedPlacement
                ? `拨通 ${profile.currentLevel} 难度 AI 英语语音通话，像母语者一样开口！`
                : '先接通 3 分钟语音定级通话，开启你的专属口语教练！'}
            </h1>

            <p className="text-sm sm:text-base text-fp-ink-variant leading-relaxed max-w-prose">
              {profile.hasCompletedPlacement
                ? `${levelInfo.subtitleZh}。选择下方日常生活或职场场景一键拨通语音通话，免提连续对话，挂断后自动打分并推荐词汇复习。`
                : 'AI 考官会通过 4 轮真实语音通话评估你的流利度、词汇、语法与地道表达，精准匹配起始难度，每天打卡持续解锁新成就。'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-1">
            {!profile.hasCompletedPlacement ? (
              <button
                type="button"
                onClick={onGoAssessment}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-fp-primary-container text-fp-on-primary-container border-2 border-fp-primary border-b-4 hover:bg-fp-primary active:border-b-2 active:translate-y-[2px] transition-all duration-100 ease-out font-display text-sm font-extrabold whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  call
                </span>
                <span>拨通首次定级通话</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onStartScenario(visibleScenarios[0] ?? SCENARIOS[0])}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-fp-primary-container text-fp-on-primary-container border-2 border-fp-primary border-b-4 hover:bg-fp-primary active:border-b-2 active:translate-y-[2px] transition-all duration-100 ease-out font-display text-sm font-extrabold whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  call
                </span>
                <span>一键拨通今日语音通话</span>
              </button>
            )}

            <button
              type="button"
              onClick={onGoVocabulary}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-fp-surface-lowest text-fp-secondary border-2 border-fp-outline-variant border-b-4 hover:bg-fp-secondary-container active:border-b-2 active:translate-y-[2px] transition-all duration-100 ease-out font-display text-sm font-extrabold tabular-nums whitespace-nowrap cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                menu_book
              </span>
              <span>复习待巩固词汇 ({dueVocabCount})</span>
            </button>
          </div>
        </div>

        {/* Right Studio CEFR Card (Inverse Dark Surface) */}
        <aside className="lg:col-span-5 rounded-3xl bg-fp-inverse-surface text-fp-inverse-ink border-2 border-fp-inverse-surface border-b-4 overflow-hidden flex flex-col justify-between">
          <div className="relative h-36 sm:h-52 overflow-hidden">
            <img
              src={HERO_IMAGE}
              alt="温暖晨光下的木质桌面与陶瓷咖啡杯，营造沉浸式口语对话氛围"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-fp-inverse-surface via-transparent to-transparent" />
          </div>

          <div className="p-4 sm:p-6 flex sm:flex-col items-center sm:items-stretch justify-between gap-2">
            <div className="flex flex-col gap-0.5 sm:gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-xs font-extrabold text-fp-inverse-primary">
                  今日口语难度档位
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 font-display text-xs font-bold text-fp-inverse-ink">
                  <span
                    className="material-symbols-outlined text-[15px] text-fp-inverse-primary"
                    aria-hidden="true"
                  >
                    mic
                  </span>
                  <span>语音引擎就绪</span>
                </span>
              </div>

              <div className="flex items-baseline gap-2.5">
                <span className="font-display text-xl sm:text-3xl font-extrabold text-fp-inverse-ink tabular-nums">
                  CEFR {profile.currentLevel}
                </span>
                <span className="hidden sm:inline text-sm text-fp-inverse-ink">
                  {levelInfo.labelZh} · {levelInfo.speechPace}
                </span>
              </div>

              <p className="hidden sm:block text-xs text-fp-outline-variant leading-relaxed">
                支持随时切换语速与追问深度，通话结束后自动生成发音与表达报告。
              </p>
            </div>

            <span className="sm:hidden text-xs text-fp-inverse-ink shrink-0">
              {levelInfo.labelZh} · {levelInfo.speechPace}
            </span>
          </div>
        </aside>
      </section>

      {/* Adaptive CEFR Difficulty Bar */}
      <section className="sm:rounded-3xl sm:bg-fp-surface-lowest sm:border-2 sm:border-fp-outline-variant sm:border-b-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 sm:gap-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-display text-base font-extrabold text-fp-ink">
            对话难度自适应调节
          </h2>
          <p className="hidden sm:block text-xs text-fp-ink-variant">
            AI 的句式长度、词汇深度与追问节奏会严格遵循所选 CEFR 级别
          </p>
        </div>

        <div
          role="group"
          aria-label="选择 CEFR 难度级别"
          className="flex sm:flex-wrap items-center gap-2 overflow-x-auto pb-1 sm:pb-0"
        >
          {LEVEL_ORDER.map((lvl) => {
            const active = profile.currentLevel === lvl;
            return (
              <button
                key={lvl}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectLevel(lvl)}
                className={`shrink-0 min-h-[42px] px-4 py-2 rounded-2xl border-2 border-b-4 font-display text-xs font-extrabold transition-all duration-100 ease-out active:border-b-2 active:translate-y-[2px] whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-fp-secondary text-fp-on-secondary border-fp-secondary'
                    : 'bg-fp-surface-lowest text-fp-ink-variant border-fp-outline-variant hover:bg-fp-surface-low'
                }`}
              >
                <span className="tabular-nums">{lvl}</span> {CEFR_LEVELS[lvl].labelZh}
              </button>
            );
          })}
        </div>
      </section>

      {/* Scenario Filters, Custom Scenario & 3-Column Grid */}
      <section className="flex flex-col gap-4 sm:gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
          <div
            role="tablist"
            aria-label="场景分类筛选"
            className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0"
          >
            {(
              [
                ['all', '全部场景'],
                ['daily', '日常生活'],
                ['workplace', '职场商务'],
                ['travel', '出行社交'],
              ] as const
            ).map(([cat, label]) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => onSelectCategory(cat)}
                  className={`shrink-0 min-h-[40px] px-4 py-1.5 sm:py-2 rounded-full border-2 font-display text-xs font-extrabold transition-colors duration-100 ease-out whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-fp-ink text-fp-surface border-fp-ink'
                      : 'bg-fp-surface-lowest text-fp-ink-variant border-fp-outline-variant hover:bg-fp-surface-low'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Desktop Custom Scenario Button */}
          <button
            type="button"
            onClick={() => setShowCustomForm((v) => !v)}
            className="hidden sm:inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 rounded-2xl bg-fp-surface-lowest text-fp-secondary border-2 border-fp-outline-variant border-b-4 hover:bg-fp-secondary-container active:border-b-2 active:translate-y-[2px] transition-all duration-100 ease-out font-display text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add_circle
            </span>
            <span>自定义对话场景</span>
          </button>

          {/* Mobile Dashed Interactive Custom Scenario Card */}
          <button
            type="button"
            onClick={() => setShowCustomForm((v) => !v)}
            className="sm:hidden w-full text-left rounded-2xl bg-fp-surface-low border-2 border-dashed border-fp-outline-variant p-4 flex items-center gap-3.5 hover:bg-fp-surface-container transition-colors cursor-pointer"
          >
            <span
              className="material-symbols-outlined text-[24px] text-fp-secondary shrink-0"
              aria-hidden="true"
            >
              add_circle
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-extrabold text-fp-ink">
                自定义对话场景
              </h3>
              <p className="text-xs text-fp-ink-variant">
                输入你想演练的真实情境与 AI 角色
              </p>
            </div>
          </button>
        </div>

        {/* Expandable Custom Scenario Form */}
        {showCustomForm && (
          <form
            onSubmit={handleLaunchCustom}
            className="rounded-3xl bg-fp-surface-lowest border-2 border-fp-outline-variant border-b-4 p-5 grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end"
          >
            <div className="md:col-span-5 space-y-1.5">
              <label className="font-display text-xs font-extrabold text-fp-ink">
                你想练习的具体场景主题
              </label>
              <input
                type="text"
                required
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="例如：向海外客户汇报 Q4 增长复盘 / 纽约看牙医预约"
                className="w-full min-h-[44px] rounded-2xl border-2 border-fp-outline-variant bg-fp-surface-low px-3.5 py-2 text-sm text-fp-ink focus:bg-fp-surface-lowest focus:outline-none focus:border-fp-secondary"
              />
            </div>

            <div className="md:col-span-3 space-y-1.5">
              <label className="font-display text-xs font-extrabold text-fp-ink">
                你的角色（选填）
              </label>
              <input
                type="text"
                value={customRole}
                onChange={(e) => setCustomRole(e.target.value)}
                placeholder="例如：产品经理 / 房客"
                className="w-full min-h-[44px] rounded-2xl border-2 border-fp-outline-variant bg-fp-surface-low px-3.5 py-2 text-sm text-fp-ink focus:bg-fp-surface-lowest focus:outline-none focus:border-fp-secondary"
              />
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <label className="font-display text-xs font-extrabold text-fp-ink">
                所属分类
              </label>
              <select
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value as ScenarioCategory)}
                className="w-full min-h-[44px] rounded-2xl border-2 border-fp-outline-variant bg-fp-surface-low px-3 py-2 text-sm text-fp-ink focus:bg-fp-surface-lowest focus:outline-none focus:border-fp-secondary"
              >
                <option value="daily">日常生活</option>
                <option value="workplace">职场商务</option>
                <option value="travel">出行社交</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-2xl bg-fp-primary-container text-fp-on-primary-container border-2 border-fp-primary border-b-4 hover:bg-fp-primary active:border-b-2 active:translate-y-[2px] px-4 py-2 font-display text-sm font-extrabold transition-all duration-100 whitespace-nowrap cursor-pointer"
              >
                立即开练
              </button>
            </div>
          </form>
        )}

        {/* 3-Column Scenario Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 items-stretch">
          {visibleScenarios.map((scenario) => {
            const isMatched = scenario.recommendedLevels.includes(profile.currentLevel);
            return (
              <article
                key={scenario.id}
                className="group rounded-2xl bg-fp-surface-lowest border-2 border-fp-outline-variant border-b-4 overflow-hidden flex flex-col h-full hover:border-fp-secondary transition-colors duration-100 ease-out"
              >
                <div className="aspect-video w-full bg-fp-surface-container overflow-hidden">
                  <img
                    src={scenario.image}
                    alt={scenario.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>

                <div className="p-4 sm:p-6 flex flex-col flex-1 gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-extrabold text-fp-ink-variant tabular-nums">
                      {scenario.categoryLabel} · 约 {scenario.durationMinutes} 分钟
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-display text-xs font-bold whitespace-nowrap ${
                        isMatched
                          ? 'bg-fp-secondary-container text-fp-on-secondary-container'
                          : 'bg-fp-surface-low text-fp-ink-variant'
                      }`}
                    >
                      {isMatched
                        ? `匹配 ${profile.currentLevel}`
                        : `推荐 ${scenario.recommendedLevels[0]}–${scenario.recommendedLevels[scenario.recommendedLevels.length - 1]}`}
                    </span>
                  </div>

                  <header className="flex flex-col gap-0.5">
                    <h3 className="font-display text-base sm:text-lg font-extrabold text-fp-ink leading-snug headline-balance">
                      {scenario.title}
                    </h3>
                    <p className="text-xs text-fp-ink-variant">{scenario.englishTitle}</p>
                  </header>

                  <p className="text-sm text-fp-ink-variant leading-relaxed flex-1">
                    {scenario.description}
                  </p>

                  <footer className="pt-3 border-t-2 border-fp-surface-container flex items-center justify-between gap-2">
                    <span className="text-xs text-fp-ink-variant truncate">
                      角色：{scenario.role}
                    </span>
                    <button
                      type="button"
                      onClick={() => onStartScenario(scenario)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-fp-primary-container text-fp-on-primary-container border-2 border-fp-primary border-b-4 hover:bg-fp-primary active:border-b-2 active:translate-y-[2px] transition-all duration-100 ease-out font-display text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        call
                      </span>
                      <span>发起通话</span>
                    </button>
                  </footer>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
