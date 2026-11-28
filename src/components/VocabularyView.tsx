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
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">个性化闪卡复习</h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono-num">
              第 {Math.min(cardIndex + 1, dueCards.length)} / {dueCards.length} 张 · 来自真实对话提取
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setIsFlashcardMode(false);
              setIsFlipped(false);
            }}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            退出复习
          </button>
        </div>

        <div className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-10 min-h-[340px] flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              {CATEGORY_META[activeFlashcard.category].label} ·{' '}
              <span className="font-mono-num">{activeFlashcard.level}</span>
            </span>
            <span>来源：{activeFlashcard.sourceScenario}</span>
          </div>

          <div className="py-8 text-center space-y-3">
            <h3 className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
              {activeFlashcard.word}
            </h3>
            <div className="flex items-center justify-center gap-3 text-sm text-slate-500">
              <span className="font-mono-num">{activeFlashcard.phonetic}</span>
              <span aria-hidden="true">·</span>
              <span>{activeFlashcard.partOfSpeech}</span>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => speak(activeFlashcard.word)}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#F7F9FC] border border-slate-200 px-4 py-2 text-sm font-medium text-[#1D4ED8] hover:border-[#1D4ED8] transition-colors"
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
              className="w-full min-h-[48px] rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors"
            >
              点击显示释义与语境例句
            </button>
          ) : (
            <div className="space-y-5 pt-5 border-t border-slate-100">
              <div className="space-y-2">
                <p className="text-base font-semibold text-slate-900">
                  {activeFlashcard.meaningZh}
                </p>
                <div className="rounded-2xl bg-[#F7F9FC] p-4 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm text-slate-900 leading-relaxed">
                      {activeFlashcard.exampleEn}
                    </p>
                    <button
                      type="button"
                      onClick={() => speak(activeFlashcard.exampleEn)}
                      aria-label="朗读例句"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-[#1D4ED8] shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">{activeFlashcard.exampleZh}</p>
                </div>
                {activeFlashcard.memoryTip && (
                  <p className="text-xs text-slate-600 pt-1">
                    记忆建议：{activeFlashcard.memoryTip}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleFlashcardRate('again')}
                  className="min-h-[44px] rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition-colors"
                >
                  不熟 · 明日重练
                </button>
                <button
                  type="button"
                  onClick={() => handleFlashcardRate('good')}
                  className="min-h-[44px] rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100 transition-colors"
                >
                  熟悉 · 2天后
                </button>
                <button
                  type="button"
                  onClick={() => handleFlashcardRate('easy')}
                  className="min-h-[44px] rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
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
      <div className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>间隔重复词库（Spaced Repetition）</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              共 {cards.length} 词 · 待复习 {dueCards.length} · 已掌握 {masteredCount}
            </span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            个性化单词与地道表达复习
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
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
          className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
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
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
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
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                statusFilter === val
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto w-fit max-w-full">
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
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Vocabulary Cards Grid */}
      {filteredCards.length === 0 ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
          当前筛选条件下暂无词汇记录。完成更多口语对话后会自动收录新表达。
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCards.map((card) => (
            <article
              key={card.id}
              className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>{CATEGORY_META[card.category].label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">{card.level}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        {card.mastery === 'mastered' ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-emerald-700 font-medium">已掌握</span>
                          </>
                        ) : (
                          <>
                            <Clock className="w-3.5 h-3.5 text-amber-600" />
                            <span className="text-amber-700 font-medium">待巩固</span>
                          </>
                        )}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-lg font-bold text-slate-900">
                      {card.word}
                    </h3>
                    <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                      {card.phonetic} · {card.partOfSpeech}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => speak(card.word)}
                      aria-label={`朗读 ${card.word}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 hover:text-[#1D4ED8] hover:bg-[#F7F9FC] transition-colors"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCard(card.id)}
                      aria-label={`移除 ${card.word}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-sm font-medium text-slate-800">{card.meaningZh}</p>

                <div className="rounded-xl bg-[#F7F9FC] p-3.5 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs text-slate-800 leading-relaxed">
                      {card.exampleEn}
                    </p>
                    <button
                      type="button"
                      onClick={() => speak(card.exampleEn)}
                      aria-label="朗读例句"
                      className="text-slate-400 hover:text-[#1D4ED8] shrink-0 p-1"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">{card.exampleZh}</p>
                </div>

                {card.memoryTip && (
                  <p className="text-xs text-slate-600">记忆建议：{card.memoryTip}</p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-400 truncate">
                  来自：{card.sourceScenario}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {card.mastery === 'mastered' ? (
                    <button
                      type="button"
                      onClick={() => onRateCard(card.id, 'again')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>重新复习</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRateCard(card.id, 'easy')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 font-medium hover:bg-emerald-100 transition-colors"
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
