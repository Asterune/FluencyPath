import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  FileBarChart2,
  Loader2,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {CATEGORY_META, CEFR_LEVELS, LEVEL_ORDER} from '../data/scenarios';
import {useSpeech} from '../hooks/useSpeech';
import {getTodayKey} from '../lib/storage';
import type {
  CEFRLevel,
  ChatMessage,
  DailySessionReport,
  Scenario,
  UserProfile,
  VocabItemDraft,
} from '../types';

interface ConversationRoomProps {
  scenario: Scenario;
  level: CEFRLevel;
  profile: UserProfile;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onExit: () => void;
  onSaveVocabDrafts: (drafts: VocabItemDraft[], sourceScenario: string) => number;
  onSessionComplete: (
    report: DailySessionReport,
    recommendedVocab: VocabItemDraft[]
  ) => void;
  onViewReports: () => void;
}

export const ConversationRoom: React.FC<ConversationRoomProps> = ({
  scenario,
  level,
  profile,
  onUpdateProfile,
  onExit,
  onSaveVocabDrafts,
  onSessionComplete,
  onViewReports,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'opening-1',
      role: 'assistant',
      content: scenario.openingPrompt,
      timestamp: new Date().toISOString(),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealedTranslations, setRevealedTranslations] = useState<Record<string, boolean>>({});
  const [savedVocabCount, setSavedVocabCount] = useState(0);
  const [completedReport, setCompletedReport] = useState<DailySessionReport | null>(null);

  const startedAtRef = useRef<number>(Date.now());
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const {
    sttSupported,
    isListening,
    interimTranscript,
    sttError,
    speak,
    stopSpeaking,
    startListening,
    stopListening,
    clearSttError,
  } = useSpeech(profile.speechAccent, profile.speechRate);

  const userTurnCount = messages.filter((m) => m.role === 'user').length;
  const levelMeta = CEFR_LEVELS[level];

  useEffect(() => {
    if (profile.autoSpeak) {
      speak(scenario.openingPrompt);
    }
    return () => stopSpeaking();
    // Only speak the opening prompt once when entering the room
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario.id]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isSending]);

  const sendMessage = async (rawText: string) => {
    const cleaned = rawText.trim();
    if (!cleaned || isSending || isEvaluating) return;

    stopSpeaking();
    clearSttError();
    setError(null);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: cleaned,
      timestamp: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInputText('');
    setIsSending(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          level,
          category: scenario.category,
          scenarioTitle: scenario.englishTitle || scenario.title,
          aiPersona: scenario.aiPersona,
          userRole: scenario.role,
          history: nextMessages.map((m) => ({role: m.role, content: m.content})),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || '对话服务暂时不可用，请重试。');
      }

      const extractedVocab: VocabItemDraft[] = Array.isArray(data.extractedVocab)
        ? data.extractedVocab
        : [];

      if (extractedVocab.length > 0) {
        const added = onSaveVocabDrafts(extractedVocab, scenario.title);
        if (added > 0) {
          setSavedVocabCount((c) => c + added);
        }
      }

      const coaching = data.coaching
        ? {
            naturalnessScore: Math.max(
              0,
              Math.min(100, Number(data.coaching.naturalnessScore) || 80)
            ),
            praiseZh: String(data.coaching.praiseZh || '表达流畅清晰。'),
            issueZh: data.coaching.issueZh ? String(data.coaching.issueZh) : undefined,
            betterExpression: data.coaching.betterExpression
              ? String(data.coaching.betterExpression)
              : undefined,
            explanationZh: data.coaching.explanationZh
              ? String(data.coaching.explanationZh)
              : undefined,
          }
        : undefined;

      const aiMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: String(data.reply || ''),
        translationZh: data.translationZh ? String(data.translationZh) : undefined,
        timestamp: new Date().toISOString(),
        extractedVocab,
        suggestedReplies: Array.isArray(data.suggestedReplies)
          ? data.suggestedReplies.map(String)
          : undefined,
      };

      setMessages((prev) =>
        prev
          .map((m) => (m.id === userMsg.id ? {...m, coaching} : m))
          .concat(aiMsg)
      );

      if (profile.autoSpeak && aiMsg.content) {
        speak(aiMsg.content);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '发送失败，请检查网络后重试。');
    } finally {
      setIsSending(false);
    }
  };

  const finishAndEvaluate = async () => {
    if (userTurnCount === 0 || isEvaluating) return;
    stopSpeaking();
    setIsEvaluating(true);
    setError(null);

    try {
      const res = await fetch('/api/ai/evaluate-session', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          level,
          category: scenario.category,
          scenarioTitle: scenario.title,
          history: messages.map((m) => ({role: m.role, content: m.content})),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || '评分报告生成失败，请重试。');
      }

      const elapsedSec = Math.max(30, Math.round((Date.now() - startedAtRef.current) / 1000));
      const recVocab: VocabItemDraft[] = Array.isArray(data.recommendedVocab)
        ? data.recommendedVocab
        : [];

      const validLevel = (val: unknown): CEFRLevel =>
        LEVEL_ORDER.includes(val as CEFRLevel) ? (val as CEFRLevel) : level;

      const levelRec =
        data.levelRecommendation === 'level_up' ||
        data.levelRecommendation === 'consolidate'
          ? data.levelRecommendation
          : 'stay';

      const report: DailySessionReport = {
        id: `rep-${Date.now()}`,
        date: getTodayKey(),
        createdAt: new Date().toISOString(),
        scenarioId: scenario.id,
        scenarioTitle: scenario.title,
        category: scenario.category,
        levelUsed: level,
        turnsCount: userTurnCount,
        durationSeconds: elapsedSec,
        overallScore: Math.max(20, Math.min(100, Number(data.overallScore) || 78)),
        scores: {
          fluency: Math.max(20, Math.min(100, Number(data.scores?.fluency) || 78)),
          vocabulary: Math.max(20, Math.min(100, Number(data.scores?.vocabulary) || 76)),
          grammar: Math.max(20, Math.min(100, Number(data.scores?.grammar) || 77)),
          expression: Math.max(20, Math.min(100, Number(data.scores?.expression) || 80)),
        },
        levelRecommendation: levelRec,
        suggestedNextLevel: validLevel(data.suggestedNextLevel),
        summaryZh: String(
          data.summaryZh || '本次口语对话完成度良好，表达意图清晰。'
        ),
        highlightsZh: Array.isArray(data.highlightsZh)
          ? data.highlightsZh.map(String).slice(0, 3)
          : ['积极参与真实情景交流'],
        improvementsZh: Array.isArray(data.improvementsZh)
          ? data.improvementsZh.map(String).slice(0, 3)
          : ['可进一步丰富地道连接词与短语表达'],
        corrections: Array.isArray(data.corrections)
          ? data.corrections
              .filter((c: unknown) => c && typeof c === 'object')
              .slice(0, 4)
              .map((c: Record<string, unknown>) => ({
                original: String(c.original || ''),
                improved: String(c.improved || ''),
                reasonZh: String(c.reasonZh || ''),
              }))
          : [],
        nextFocusZh: String(data.nextFocusZh || '明日可继续巩固同类场景的高频句式。'),
        newVocabCount: recVocab.length + savedVocabCount,
      };

      onSessionComplete(report, recVocab);
      setCompletedReport(report);
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成学习报告失败，请稍后重试。');
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleVoiceToggle = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening((transcript) => {
        setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      });
    }
  };

  if (completedReport) {
    const recLabel =
      completedReport.levelRecommendation === 'level_up'
        ? `建议进阶至 ${completedReport.suggestedNextLevel}`
        : completedReport.levelRecommendation === 'consolidate'
          ? `建议继续巩固 ${completedReport.levelUsed}`
          : `稳步保持 ${completedReport.levelUsed}`;

    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>今日对话已评分入档</span>
                <span aria-hidden="true">·</span>
                <span>{completedReport.scenarioTitle}</span>
              </div>
              <h2 className="mt-2 text-2xl font-bold text-slate-900">
                本次口语综合得分
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                难度 {completedReport.levelUsed} · {completedReport.turnsCount} 轮发言 ·{' '}
                {recLabel}
              </p>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono-num text-5xl font-bold text-[#1D4ED8]">
                {completedReport.overallScore}
              </span>
              <span className="font-mono-num text-sm text-slate-400">/ 100</span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-5">
            {(
              [
                ['fluency', '流利度'],
                ['vocabulary', '词汇丰富度'],
                ['grammar', '语法准确度'],
                ['expression', '地道表达'],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-600">{label}</span>
                  <span className="font-mono-num font-semibold text-slate-900">
                    {completedReport.scores[k]}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#1D4ED8]"
                    style={{width: `${completedReport.scores[k]}%`}}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 pt-6 border-t border-slate-100 space-y-5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">AI 教练总结</h3>
              <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">
                {completedReport.summaryZh}
              </p>
            </div>

            {completedReport.corrections.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  关键表达打磨（原句对比）
                </h3>
                <div className="mt-3 divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                  {completedReport.corrections.map((c, idx) => (
                    <div key={idx} className="p-4 bg-[#F7F9FC]/60 space-y-1.5">
                      <p className="text-xs text-slate-500 line-through">{c.original}</p>
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-medium text-slate-900">{c.improved}</p>
                        <button
                          type="button"
                          onClick={() => speak(c.improved)}
                          aria-label="朗读润色句"
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-[#1D4ED8] hover:bg-white shrink-0"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-slate-600">{c.reasonZh}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-[#F7F9FC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs text-slate-500">明日练习建议</p>
                <p className="mt-0.5 text-sm font-medium text-slate-900">
                  {completedReport.nextFocusZh}
                </p>
              </div>
              <span className="text-xs text-emerald-700 font-medium whitespace-nowrap">
                已同步 {completedReport.newVocabCount} 个新词至复习词库
              </span>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onViewReports}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors"
            >
              <FileBarChart2 className="w-4 h-4" />
              <span>查看成长轨迹与历史报告</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <span>返回场景大厅</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const latestAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const latestCoaching = [...messages].reverse().find((m) => m.coaching)?.coaching;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Interactive Conversation Stage (8 cols on desktop) */}
      <div className="lg:col-span-8 rounded-3xl bg-white border border-slate-200 overflow-hidden flex flex-col min-h-[560px] max-h-[82vh]">
        {/* Compact Room Top Bar */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                onExit();
              }}
              aria-label="返回场景列表"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                {scenario.title}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {CATEGORY_META[scenario.category].label} · 难度 {level}（{levelMeta.labelZh}）· 已对话{' '}
                <span className="font-mono-num">{userTurnCount}</span> 轮
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void finishAndEvaluate()}
            disabled={userTurnCount === 0 || isEvaluating || isSending}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-medium hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
          >
            {isEvaluating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>评分中...</span>
              </>
            ) : (
              <span>结束并评分</span>
            )}
          </button>
        </div>

        {/* Immersion & Speech Toolbar */}
        <div className="px-4 sm:px-6 py-2.5 bg-[#F7F9FC] border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onUpdateProfile({immersiveHideZh: !profile.immersiveHideZh})
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-slate-300 whitespace-nowrap"
            >
              {profile.immersiveHideZh ? (
                <EyeOff className="w-3.5 h-3.5 text-[#1D4ED8]" />
              ) : (
                <Eye className="w-3.5 h-3.5 text-slate-500" />
              )}
              <span>{profile.immersiveHideZh ? '纯英沉浸中' : '显示参考译文'}</span>
            </button>

            <button
              type="button"
              onClick={() => onUpdateProfile({autoSpeak: !profile.autoSpeak})}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-slate-300 whitespace-nowrap"
            >
              {profile.autoSpeak ? (
                <Volume2 className="w-3.5 h-3.5 text-[#1D4ED8]" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>{profile.autoSpeak ? '自动朗读' : '静音模式'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-lg bg-slate-200/70 p-0.5">
              {(['en-US', 'en-GB'] as const).map((acc) => (
                <button
                  key={acc}
                  type="button"
                  onClick={() => onUpdateProfile({speechAccent: acc})}
                  className={`px-2 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    profile.speechAccent === acc
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {acc === 'en-US' ? '美音' : '英音'}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center rounded-lg bg-slate-200/70 p-0.5">
              {[0.8, 1.0, 1.15].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onUpdateProfile({speechRate: r})}
                  className={`px-2 py-1 rounded-md font-mono-num text-xs font-medium transition-colors whitespace-nowrap ${
                    profile.speechRate === r
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {r}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Message Stream */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {messages.map((msg) => {
            const showZh =
              !profile.immersiveHideZh || Boolean(revealedTranslations[msg.id]);

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[80%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-[#F7F9FC] text-slate-900 border border-slate-200/80'
                  }`}
                >
                  <p>{msg.content}</p>

                  {msg.role === 'assistant' && msg.translationZh && showZh && (
                    <p className="mt-2 pt-2 border-t border-slate-200/70 text-xs text-slate-500">
                      {msg.translationZh}
                    </p>
                  )}
                </div>

                {msg.role === 'assistant' && (
                  <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-500">
                    <button
                      type="button"
                      onClick={() => speak(msg.content)}
                      className="inline-flex items-center gap-1 py-1 hover:text-[#1D4ED8] transition-colors"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>朗读</span>
                    </button>
                    {msg.translationZh && profile.immersiveHideZh && (
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedTranslations((prev) => ({
                            ...prev,
                            [msg.id]: !prev[msg.id],
                          }))
                        }
                        className="py-1 hover:text-slate-800 transition-colors"
                      >
                        {showZh ? '隐藏译文' : '查看译文'}
                      </button>
                    )}
                  </div>
                )}

                {msg.role === 'user' && msg.coaching && (
                  <div className="mt-2 max-w-[90%] sm:max-w-[80%] rounded-2xl bg-[#F7F9FC] border border-slate-200 px-3.5 py-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-medium text-slate-800">
                        即时表达点评
                      </span>
                      <span className="font-mono-num font-semibold text-[#1D4ED8]">
                        地道度 {msg.coaching.naturalnessScore}
                      </span>
                    </div>
                    <p className="text-slate-600">{msg.coaching.praiseZh}</p>
                    {msg.coaching.betterExpression && (
                      <div className="pt-1.5 border-t border-slate-200/70 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">更地道说法：</span>
                          <button
                            type="button"
                            onClick={() =>
                              speak(msg.coaching!.betterExpression || '')
                            }
                            className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>跟读</span>
                          </button>
                        </div>
                        <p className="font-medium text-slate-900">
                          {msg.coaching.betterExpression}
                        </p>
                        {msg.coaching.explanationZh && (
                          <p className="text-slate-500">{msg.coaching.explanationZh}</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {isSending && (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
              <span>AI 语伴正在回应并分析你的表达...</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
        </div>

        {/* Reply Hints + Voice & Text Input Dock */}
        <div className="border-t border-slate-100 bg-white p-4 sm:p-5 space-y-3">
          {latestAssistant?.suggestedReplies &&
            latestAssistant.suggestedReplies.length > 0 &&
            !isSending && (
              <div className="space-y-1.5">
                <p className="text-xs text-slate-500">
                  卡壳提示（{level} 难度参考，点击填入）：
                </p>
                <div className="flex flex-wrap gap-2">
                  {latestAssistant.suggestedReplies.map((hint, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setInputText(hint)}
                      className="text-left text-xs px-3 py-2 rounded-lg bg-[#F7F9FC] border border-slate-200 text-slate-700 hover:border-[#1D4ED8] hover:text-[#1D4ED8] transition-colors"
                    >
                      {hint}
                    </button>
                  ))}
                </div>
              </div>
            )}

          {(interimTranscript || sttError) && (
            <div className="text-xs px-1">
              {interimTranscript && (
                <p className="text-[#1D4ED8] font-medium">
                  正在听写：{interimTranscript}
                </p>
              )}
              {sttError && <p className="text-amber-700">{sttError}</p>}
            </div>
          )}

          <div className="flex items-center gap-2.5">
            {sttSupported && (
              <button
                type="button"
                onClick={handleVoiceToggle}
                disabled={isSending || isEvaluating}
                aria-label={isListening ? '停止录音' : '开口说英语'}
                className={`min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                  isListening
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-[#F7F9FC] border border-slate-200 text-slate-800 hover:border-[#1D4ED8] hover:text-[#1D4ED8]'
                }`}
              >
                {isListening ? (
                  <MicOff className="w-5 h-5" />
                ) : (
                  <Mic className="w-5 h-5" />
                )}
              </button>
            )}

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage(inputText);
                }
              }}
              disabled={isSending || isEvaluating}
              placeholder={
                isListening
                  ? '麦克风收音中，请直接说英语...'
                  : '点击左侧麦克风开口练习，或直接输入英文...'
              }
              className="flex-1 min-h-[48px] rounded-xl border border-slate-200 bg-[#F7F9FC] px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
            />

            <button
              type="button"
              onClick={() => void sendMessage(inputText)}
              disabled={isSending || isEvaluating || !inputText.trim()}
              aria-label="发送英文消息"
              className="min-h-[48px] px-4 sm:px-5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#1E40AF] disabled:opacity-40 transition-colors shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">发送</span>
            </button>
          </div>
        </div>
      </div>

      {/* Side Coaching & Objectives Deck (4 cols on desktop) */}
      <aside className="lg:col-span-4 space-y-5">
        <div className="rounded-3xl bg-white border border-slate-200 p-5 space-y-4">
          <div>
            <p className="text-xs text-slate-500">当前角色设定</p>
            <h3 className="mt-1 text-base font-semibold text-slate-900">
              你扮演：{scenario.role}
            </h3>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">
              {scenario.description}
            </p>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-900">本场口语目标</p>
            <ul className="mt-2.5 space-y-2 text-xs text-slate-600">
              {scenario.objectives.map((obj, i) => (
                <li key={i} className="flex items-start gap-2 leading-relaxed">
                  <span className="font-mono-num text-[#1D4ED8] font-semibold">
                    0{i + 1}.
                  </span>
                  <span>{obj}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#1D4ED8]" />
              本场已自动收录词汇
            </span>
            <span className="font-mono-num font-semibold text-slate-900">
              {savedVocabCount} 个
            </span>
          </div>
        </div>

        {latestCoaching && (
          <div className="rounded-3xl bg-white border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">最新一轮反馈</h3>
              <span className="font-mono-num text-sm font-bold text-[#1D4ED8]">
                {latestCoaching.naturalnessScore} 分
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {latestCoaching.praiseZh}
            </p>
            {latestCoaching.betterExpression && (
              <div className="rounded-2xl bg-[#F7F9FC] p-3.5 space-y-1">
                <p className="text-xs text-slate-500">地道升级句</p>
                <p className="text-sm font-medium text-slate-900">
                  {latestCoaching.betterExpression}
                </p>
                {latestCoaching.explanationZh && (
                  <p className="text-xs text-slate-600 pt-1">
                    {latestCoaching.explanationZh}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="rounded-3xl bg-[#F7F9FC] border border-slate-200/80 p-5 text-xs text-slate-600 leading-relaxed">
          建议完成 <strong className="text-slate-900">3–6 轮</strong>{' '}
          完整来回后点击右上角「结束并评分」，系统将为今天的口语表现打分、记录进步曲线，并生成个性化词汇复习建议。
        </div>
      </aside>
    </div>
  );
};
