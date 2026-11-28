import React, {useMemo, useState} from 'react';
import {ArrowRight, Compass, Phone, Plus} from 'lucide-react';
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
    <div className="space-y-8">
      {/* Editorial Hero Split (2-Column Balanced Stretch) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>
                {profile.hasCompletedPlacement
                  ? `已定级 · CEFR ${profile.currentLevel}（${levelInfo.labelZh}）`
                  : '尚未完成首次口语定级'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                连续打卡 {profile.streakDays} 天
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                已完成 {reports.length} 场对话
              </span>
            </div>

            <h1 className="mt-3 text-2xl sm:text-4xl font-bold text-slate-900 tracking-tight leading-tight headline-balance">
              {profile.hasCompletedPlacement
                ? `拨通 ${profile.currentLevel} 难度 AI 英语语音通话，像母语者一样开口`
                : '先接通 3 分钟语音定级通话，开启你的专属口语教练'}
            </h1>

            <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
              {profile.hasCompletedPlacement
                ? `${levelInfo.subtitleZh}。选择下方日常生活或职场场景一键拨通语音通话，免提连续对话，挂断后自动打分、记录进步曲线并推荐词汇复习。`
                : 'AI 考官会通过 4 轮真实语音通话评估你的流利度、词汇、语法与地道表达，精准匹配起始难度，后续每天通话持续追踪进步。'}
            </p>
          </div>

          <div className="mt-6 pt-6 border-t border-slate-100 flex flex-wrap items-center gap-3">
            {!profile.hasCompletedPlacement ? (
              <button
                type="button"
                onClick={onGoAssessment}
                className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
              >
                <Compass className="w-4 h-4" />
                <span>拨通首次定级通话</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onStartScenario(visibleScenarios[0] ?? SCENARIOS[0])}
                className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
              >
                <Phone className="w-4 h-4" />
                <span>一键拨通今日语音通话</span>
              </button>
            )}

            <button
              type="button"
              onClick={onGoVocabulary}
              className="min-h-[48px] inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <span>复习待巩固词汇（{dueVocabCount}）</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative rounded-3xl overflow-hidden bg-slate-900 min-h-[240px] lg:min-h-0">
          <img
            src={HERO_IMAGE}
            alt="阳光充足的现代咖啡馆对话练习空间"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/30 to-transparent flex flex-col justify-end p-6 text-white">
            <p className="text-xs text-slate-200">今日口语难度档位</p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="font-mono-num text-2xl font-bold">
                CEFR {profile.currentLevel}
              </span>
              <span className="text-sm text-slate-200">
                {levelInfo.labelZh} · {levelInfo.speechPace}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Difficulty Selector & Category Filter Bar */}
      <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              对话难度自适应调节
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              AI 的句式长度、词汇深度与追问节奏会严格遵循所选 CEFR 级别
            </p>
          </div>

          <div
            role="group"
            aria-label="选择对话难度等级"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto max-w-full"
          >
            {LEVEL_ORDER.map((lvl) => {
              const active = profile.currentLevel === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onSelectLevel(lvl)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#1D4ED8] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span className="font-mono-num">{lvl}</span>{' '}
                  <span className="font-normal opacity-90">
                    {CEFR_LEVELS[lvl].labelZh}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div
            role="tablist"
            aria-label="场景分类筛选"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto max-w-full"
          >
            {(
              [
                ['all', '全部场景'],
                ['daily', '日常生活'],
                ['workplace', '职场商务'],
                ['travel', '出行社交'],
              ] as const
            ).map(([cat, label]) => (
              <button
                key={cat}
                role="tab"
                aria-selected={selectedCategory === cat}
                type="button"
                onClick={() => onSelectCategory(cat)}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowCustomForm((v) => !v)}
            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:border-[#1D4ED8] hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>自定义对话场景</span>
          </button>
        </div>

        {showCustomForm && (
          <form
            onSubmit={handleLaunchCustom}
            className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-5 space-y-1">
              <label className="text-xs font-medium text-slate-700">
                你想练习的具体场景主题
              </label>
              <input
                type="text"
                required
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="例如：向海外客户汇报 Q4 增长复盘 / 纽约看牙医预约"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F7F9FC] px-3.5 py-2 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="md:col-span-3 space-y-1">
              <label className="text-xs font-medium text-slate-700">你的角色（选填）</label>
              <input
                type="text"
                value={customRole}
                onChange={(e) => setCustomRole(e.target.value)}
                placeholder="例如：产品经理 / 房客"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F7F9FC] px-3.5 py-2 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="md:col-span-2 space-y-1">
              <label className="text-xs font-medium text-slate-700">所属分类</label>
              <select
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value as ScenarioCategory)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-[#F7F9FC] px-3 py-2 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="daily">日常生活</option>
                <option value="workplace">职场商务</option>
                <option value="travel">出行社交</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                立即开练
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Curated Scenario Cards Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {visibleScenarios.map((scenario) => {
          const isMatched = scenario.recommendedLevels.includes(profile.currentLevel);
          return (
            <article
              key={scenario.id}
              className="group rounded-3xl bg-white border border-slate-200 overflow-hidden flex flex-col justify-between transition-colors hover:border-slate-300"
            >
              <div>
                <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100 relative">
                  <img
                    src={scenario.image}
                    alt={scenario.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>

                <div className="p-5 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{scenario.categoryLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">约 {scenario.durationMinutes} 分钟</span>
                    {isMatched && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#1D4ED8] font-medium">
                          匹配当前 {profile.currentLevel}
                        </span>
                      </>
                    )}
                  </div>

                  <h3 className="text-lg font-bold text-slate-900 leading-snug">
                    {scenario.title}
                  </h3>
                  <p className="text-xs text-slate-500">{scenario.englishTitle}</p>
                  <p className="text-sm text-slate-600 leading-relaxed pt-1">
                    {scenario.description}
                  </p>
                </div>
              </div>

              <div className="px-5 pb-5 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500 truncate">
                  角色：{scenario.role}
                </span>
                <button
                  type="button"
                  onClick={() => onStartScenario(scenario)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#F7F9FC] border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-emerald-600 hover:border-emerald-600 hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>发起通话</span>
                </button>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
};
