import React, {useMemo, useState} from 'react';
import {
  CheckCircle2,
  Clock,
  Layers,
  RotateCcw,
  Trash2,
  Volume2,
} from 'lucide-react';
import {CATEGORY_META} from '../data/scenarios';
import {useSpeech} from '../hooks/useSpeech';
import type {ScenarioCategory, UserProfile, VocabCard} from '../types';

interface VocabularyViewProps {
  cards: VocabCard[];
  profile: UserProfile;
  onRateCard: (cardId: string, rating: 'again' | 'good' | 'easy') => void;
  onDeleteCard: (cardId: string) => void;
}

export const VocabularyView: React.FC<VocabularyViewProps> = ({
  cards,
  profile,
  onRateCard,
  onDeleteCard,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'due' | 'mastered'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ScenarioCategory>('all');
  const [isFlashcardMode, setIsFlashcardMode] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  const {speak} = useSpeech(profile.speechAccent, profile.speechRate);

  const nowMs = Date.now();

  const dueCards = useMemo(
    () =>
      cards.filter(
        (c) => c.mastery !== 'mastered' || new Date(c.nextReviewAt).getTime() <= nowMs
      ),
    [cards, nowMs]
  );

  const masteredCount = useMemo(
    () => cards.filter((c) => c.mastery === 'mastered').length,
    [cards]
  );

  const filteredCards = useMemo(() => {
    return cards.filter((c) => {
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (statusFilter === 'mastered') return c.mastery === 'mastered';
      if (statusFilter === 'due') {
        return c.mastery !== 'mastered' || new Date(c.nextReviewAt).getTime() <= nowMs;
      }
      return true;
    });
  }, [cards, categoryFilter, statusFilter, nowMs]);

  const activeFlashcard = dueCards[cardIndex] ?? null;

  const handleFlashcardRate = (rating: 'again' | 'good' | 'easy') => {
    if (!activeFlashcard) return;
    onRateCard(activeFlashcard.id, rating);
    setIsFlipped(false);
    if (cardIndex + 1 >= dueCards.length) {
      setIsFlashcardMode(false);
      setCardIndex(0);
    } else {
      setCardIndex((i) => i + 1);
    }
  };

  if (isFlashcardMode && activeFlashcard) {
    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-fp-ink">
              个性化闪卡复习
            </h2>
            <p className="text-xs text-fp-ink-variant mt-0.5 font-mono-num font-semibold">
              第 {Math.min(cardIndex + 1, dueCards.length)} / {dueCards.length} 张 · 来自真实对话提取
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsFlashcardMode(false);
              setIsFlipped(false);
            }}
            className="min-h-[42px] px-4 py-2 rounded-2xl bg-fp-surface-lowest border-2 border-fp-outline-variant border-b-4 font-display text-xs font-extrabold text-fp-ink-variant hover:bg-fp-surface-low active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer"
          >
            退出复习
          </button>
        </div>

        <div className="rounded-3xl bg-fp-surface-lowest border-2 border-fp-outline-variant border-b-4 p-6 sm:p-10 min-h-[360px] flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-fp-outline">
            <span className="inline-flex items-center gap-1.5">
              <span className="px-2.5 py-0.5 rounded-lg bg-fp-secondary-container text-fp-on-secondary-container font-mono-num font-extrabold">
                {activeFlashcard.level}
              </span>
              <span>{CATEGORY_META[activeFlashcard.category].label}</span>
            </span>
            <span>来源：{activeFlashcard.sourceScenario}</span>
          </div>

          <div className="py-8 text-center space-y-3">
            <h3 className="font-display text-3xl sm:text-4xl font-black text-fp-ink tracking-tight">
              {activeFlashcard.word}
            </h3>
            <div className="flex items-center justify-center gap-3 text-sm text-fp-ink-variant">
              <span className="font-mono-num font-semibold">
                {activeFlashcard.phonetic}
              </span>
              <span aria-hidden="true">·</span>
              <span>{activeFlashcard.partOfSpeech}</span>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => speak(activeFlashcard.word)}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-2xl bg-fp-surface-lowest border-2 border-fp-outline-variant border-b-4 px-5 py-2 font-display text-sm font-extrabold text-fp-secondary hover:bg-fp-secondary-container active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                <span>听发音</span>
              </button>
            </div>
          </div>

          {!isFlipped ? (
            <button
              type="button"
              onClick={() => setIsFlipped(true)}
              className="w-full min-h-[52px] rounded-2xl bg-fp-inverse-surface text-fp-inverse-ink border-2 border-fp-inverse-surface border-b-4 font-display text-sm font-extrabold hover:opacity-95 active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer"
            >
              点击显示释义与语境例句
            </button>
          ) : (
            <div className="space-y-5 pt-5 border-t-2 border-fp-surface-container">
              <div className="space-y-2.5">
                <p className="font-display text-base font-extrabold text-fp-ink">
                  {activeFlashcard.meaningZh}
                </p>
                <div className="rounded-2xl bg-fp-surface-low border-2 border-fp-outline-variant/70 p-4 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-fp-ink leading-relaxed">
                      {activeFlashcard.exampleEn}
                    </p>
                    <button
                      type="button"
                      onClick={() => speak(activeFlashcard.exampleEn)}
                      aria-label="朗读例句"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-fp-surface-lowest border-2 border-fp-outline-variant text-fp-secondary hover:bg-fp-secondary-container shrink-0 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-fp-ink-variant">
                    {activeFlashcard.exampleZh}
                  </p>
                </div>
                {activeFlashcard.memoryTip && (
                  <p className="text-xs text-fp-ink-variant pt-1">
                    记忆建议：{activeFlashcard.memoryTip}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleFlashcardRate('again')}
                  className="min-h-[48px] rounded-2xl border-2 border-fp-tertiary/40 border-b-4 bg-fp-tertiary-container px-3 py-2 font-display text-xs font-extrabold text-fp-on-tertiary-container hover:brightness-95 active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer"
                >
                  不熟 · 明日重练
                </button>
                <button
                  type="button"
                  onClick={() => handleFlashcardRate('good')}
                  className="min-h-[48px] rounded-2xl border-2 border-fp-secondary/50 border-b-4 bg-fp-secondary-container px-3 py-2 font-display text-xs font-extrabold text-fp-on-secondary-container hover:brightness-95 active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer"
                >
                  熟悉 · 2天后
                </button>
                <button
                  type="button"
                  onClick={() => handleFlashcardRate('easy')}
                  className="min-h-[48px] rounded-2xl border-2 border-fp-primary border-b-4 bg-fp-primary-container px-3 py-2 font-display text-xs font-extrabold text-fp-on-primary-container hover:bg-fp-primary active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer"
                >
                  已掌握
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Review Hero Strip */}
      <div className="rounded-3xl bg-fp-surface-lowest border-2 border-fp-outline-variant border-b-4 p-5 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-fp-secondary-container text-fp-on-secondary-container border-2 border-fp-secondary/30 px-2.5 py-1 font-display font-extrabold">
              <span className="material-symbols-outlined material-symbols-filled text-[15px]">
                style
              </span>
              间隔重复词库
            </span>
            <span className="font-mono-num font-bold text-fp-ink-variant">
              共 {cards.length} 词 · 待复习 {dueCards.length} · 已掌握 {masteredCount}
            </span>
          </div>
          <h2 className="font-display text-2xl sm:text-[28px] font-black text-fp-ink tracking-tight">
            个性化单词与地道表达复习
          </h2>
          <p className="text-sm text-fp-ink-variant leading-relaxed">
            系统会在每次口语对话中自动提炼你卡壳或值得升级的高频表达，按遗忘曲线安排复习优先级，离线也能随时听发音跟读。
          </p>
        </div>

        <button
          type="button"
          disabled={dueCards.length === 0}
          onClick={() => {
            setCardIndex(0);
            setIsFlipped(false);
            setIsFlashcardMode(true);
          }}
          className="min-h-[52px] inline-flex items-center justify-center gap-2 rounded-2xl bg-fp-primary-container px-6 py-3 font-display text-sm font-extrabold text-fp-on-primary-container border-2 border-fp-primary border-b-4 hover:bg-fp-primary active:border-b-2 active:translate-y-[2px] disabled:opacity-45 disabled:pointer-events-none transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Layers className="w-4 h-4" />
          <span>
            {dueCards.length > 0
              ? `开始今日闪卡复习（${dueCards.length} 词）`
              : '今日待复习已全部清空'}
          </span>
        </button>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-fp-surface-low border-2 border-fp-outline-variant/80 rounded-2xl w-fit">
          {(
            [
              ['all', `全部 (${cards.length})`],
              ['due', `待复习 (${dueCards.length})`],
              ['mastered', `已掌握 (${masteredCount})`],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={`px-3.5 py-1.5 rounded-xl font-display text-xs font-extrabold transition-all whitespace-nowrap cursor-pointer ${
                statusFilter === val
                  ? 'bg-fp-secondary-container text-fp-on-secondary-container border-2 border-fp-secondary'
                  : 'text-fp-ink-variant border-2 border-transparent hover:text-fp-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-fp-surface-low border-2 border-fp-outline-variant/80 rounded-2xl overflow-x-auto w-fit max-w-full">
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
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3.5 py-1.5 rounded-xl font-display text-xs font-extrabold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-fp-surface-lowest text-fp-ink border-2 border-fp-outline-variant'
                  : 'text-fp-ink-variant border-2 border-transparent hover:text-fp-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Vocabulary Cards Grid */}
      {filteredCards.length === 0 ? (
        <div className="rounded-3xl bg-fp-surface-lowest border-2 border-fp-outline-variant border-b-4 p-10 text-center text-sm text-fp-ink-variant">
          当前筛选条件下暂无词汇记录。完成更多口语对话后会自动收录新表达。
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCards.map((card) => (
            <article
              key={card.id}
              className="rounded-2xl bg-fp-surface-lowest border-2 border-fp-outline-variant border-b-4 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-fp-outline">
                      <span className="font-semibold text-fp-ink-variant">
                        {CATEGORY_META[card.category].label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num font-bold text-fp-secondary">
                        {card.level}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        {card.mastery === 'mastered' ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-fp-primary" />
                            <span className="text-fp-primary font-bold">已掌握</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3.5 h-3.5 text-fp-tertiary" />
                            <span className="text-fp-tertiary font-bold">待巩固</span>
                          </>
                        )}
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-display text-lg font-extrabold text-fp-ink">
                      {card.word}
                    </h3>
                    <p className="text-xs text-fp-outline font-mono-num font-semibold mt-0.5">
                      {card.phonetic} · {card.partOfSpeech}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => speak(card.word)}
                      aria-label={`朗读 ${card.word}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-fp-surface-low border-2 border-fp-outline-variant text-fp-secondary hover:bg-fp-secondary-container transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCard(card.id)}
                      aria-label={`移除 ${card.word}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-fp-outline hover:text-fp-error hover:bg-fp-error-container/50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm font-semibold text-fp-ink">{card.meaningZh}</p>

                <div className="rounded-2xl bg-fp-surface-low border-2 border-fp-outline-variant/70 p-3.5 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium text-fp-ink leading-relaxed">
                      {card.exampleEn}
                    </p>
                    <button
                      type="button"
                      onClick={() => speak(card.exampleEn)}
                      aria-label="朗读例句"
                      className="text-fp-secondary hover:text-fp-on-secondary-container shrink-0 p-1 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-fp-ink-variant">{card.exampleZh}</p>
                </div>

                {card.memoryTip && (
                  <p className="text-xs text-fp-ink-variant">
                    记忆建议：{card.memoryTip}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t-2 border-fp-surface-container flex items-center justify-between gap-2 text-xs">
                <span className="text-fp-outline truncate">
                  来自：{card.sourceScenario}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {card.mastery === 'mastered' ? (
                    <button
                      type="button"
                      onClick={() => onRateCard(card.id, 'again')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-fp-surface-low border-2 border-fp-outline-variant font-display font-bold text-fp-ink-variant hover:bg-fp-surface-container transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>重新复习</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRateCard(card.id, 'easy')}
                      className="px-3.5 py-1.5 rounded-xl bg-fp-surface-low border-2 border-fp-primary/40 border-b-4 font-display font-extrabold text-fp-primary hover:bg-fp-primary-container hover:text-fp-on-primary-container active:border-b-2 active:translate-y-[1px] transition-all cursor-pointer"
                    >
                      标为已掌握
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
