import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileBarChart2,
  Keyboard,
  Lightbulb,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Send,
  Volume2,
  X,
} from 'lucide-react';
import {CATEGORY_META, CEFR_LEVELS, LEVEL_ORDER} from '../data/scenarios';
import {useVoiceCall} from '../hooks/useVoiceCall';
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

function formatCallDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function extractPartnerName(aiPersona: string): string {
  const firstComma = aiPersona.split(',')[0]?.trim();
  if (firstComma && firstComma.length <= 24 && /^[A-Z]/.test(firstComma)) {
    return firstComma;
  }
  return 'AI 外教语伴';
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
  const [callPhase, setCallPhase] = useState<'ready' | 'active' | 'evaluating' | 'report'>(
    'ready'
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'opening-1',
      role: 'assistant',
      content: scenario.openingPrompt,
      timestamp: new Date().toISOString(),
    },
  ]);

  const [handsFree, setHandsFree] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [blindAudioMode, setBlindAudioMode] = useState(false);
  const [showZhSubtitle, setShowZhSubtitle] = useState(!profile.immersiveHideZh);
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [showHints, setShowHints] = useState(false);
  const [showMobileTranscript, setShowMobileTranscript] = useState(false);

  const [inputText, setInputText] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedVocabCount, setSavedVocabCount] = useState(0);
  const [completedReport, setCompletedReport] = useState<DailySessionReport | null>(null);
  const [callSeconds, setCallSeconds] = useState(0);

  const startedAtRef = useRef<number>(Date.now());
  const transcriptScrollRef = useRef<HTMLDivElement | null>(null);
  const handsFreeRef = useRef(handsFree);
  const isMutedRef = useRef(isMuted);
  const callPhaseRef = useRef(callPhase);

  handsFreeRef.current = handsFree;
  isMutedRef.current = isMuted;
  callPhaseRef.current = callPhase;

  const {
    sttSupported,
    isListening,
    isSpeaking,
    interimTranscript,
    sttError,
    audioLevels,
    speak,
    stopSpeaking,
    startListening,
    stopListening,
    playConnectTone,
    playEndCallTone,
    cleanup,
    clearSttError,
  } = useVoiceCall(profile.speechAccent, profile.speechRate);

  const partnerName = extractPartnerName(scenario.aiPersona);
  const userTurnCount = messages.filter((m) => m.role === 'user').length;
  const levelMeta = CEFR_LEVELS[level];

  const latestAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const latestCoaching = [...messages].reverse().find((m) => m.coaching)?.coaching;

  // Live call duration timer
  useEffect(() => {
    if (callPhase !== 'active') return;
    const timer = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [callPhase]);

  useEffect(() => {
    if (transcriptScrollRef.current) {
      transcriptScrollRef.current.scrollTop = transcriptScrollRef.current.scrollHeight;
    }
  }, [messages, isThinking, showMobileTranscript]);

  // Ref for sendUtterance so auto-listen callback always calls the latest version
  const sendUtteranceRef = useRef<(rawText: string) => Promise<void>>(async () => {});

  const beginListeningTurn = useCallback(() => {
    if (callPhaseRef.current !== 'active' || isMutedRef.current) return;
    startListening((committedText) => {
      void sendUtteranceRef.current(committedText);
    });
  }, [startListening]);

  const sendUtterance = useCallback(
    async (rawText: string) => {
      const cleaned = rawText.trim();
      if (!cleaned || isThinking || callPhaseRef.current !== 'active') return;

      stopSpeaking();
      stopListening(false);
      clearSttError();
      setError(null);
      setShowHints(false);

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: cleaned,
        timestamp: new Date().toISOString(),
      };

      const nextMessages = [...messages, userMsg];
      setMessages(nextMessages);
      setInputText('');
      setIsThinking(true);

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
          throw new Error(data?.error || '语音对话服务暂时不可用，请重试。');
        }

        if (callPhaseRef.current !== 'active') return;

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
              praiseZh: String(data.coaching.praiseZh || '表达自然清晰。'),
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
        setIsThinking(false);

        if (aiMsg.content) {
          speak(aiMsg.content, () => {
            if (
              callPhaseRef.current === 'active' &&
              handsFreeRef.current &&
              !isMutedRef.current &&
              sttSupported
            ) {
              window.setTimeout(() => {
                beginListeningTurn();
              }, 260);
            }
          });
        }
      } catch (err) {
        setIsThinking(false);
        setError(err instanceof Error ? err.message : '网络连接异常，请重试。');
      }
    },
    [
      beginListeningTurn,
      clearSttError,
      isThinking,
      level,
      messages,
      onSaveVocabDrafts,
      scenario,
      speak,
      stopListening,
      stopSpeaking,
      sttSupported,
    ]
  );

  sendUtteranceRef.current = sendUtterance;

  const startCall = () => {
    startedAtRef.current = Date.now();
    setCallSeconds(0);
    setCallPhase('active');
    callPhaseRef.current = 'active';
    playConnectTone();

    window.setTimeout(() => {
      speak(scenario.openingPrompt, () => {
        if (
          callPhaseRef.current === 'active' &&
          handsFreeRef.current &&
          !isMutedRef.current &&
          sttSupported
        ) {
          window.setTimeout(() => {
            beginListeningTurn();
          }, 280);
        }
      });
    }, 320);
  };

  const handleMicAction = () => {
    clearSttError();
    if (isSpeaking) {
      // Tap to interrupt AI and speak immediately
      stopSpeaking();
      setIsMuted(false);
      isMutedRef.current = false;
      beginListeningTurn();
      return;
    }

    if (isListening) {
      if (interimTranscript.trim()) {
        // User finished speaking and tapped to send immediately
        stopListening(true);
      } else {
        // Mute mic
        stopListening(false);
        setIsMuted(true);
      }
      return;
    }

    setIsMuted(false);
    isMutedRef.current = false;
    beginListeningTurn();
  };

  const handleToggleMute = () => {
    if (isMuted) {
      setIsMuted(false);
      isMutedRef.current = false;
      if (!isSpeaking && !isThinking && sttSupported) {
        beginListeningTurn();
      }
    } else {
      setIsMuted(true);
      isMutedRef.current = true;
      stopListening(false);
    }
  };

  const hangUpAndEvaluate = async () => {
    cleanup();
    playEndCallTone();

    if (userTurnCount === 0) {
      onExit();
      return;
    }

    setCallPhase('evaluating');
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

      const elapsedSec = Math.max(
        30,
        callSeconds || Math.round((Date.now() - startedAtRef.current) / 1000)
      );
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
          data.summaryZh || '本次语音通话自然流畅，核心意思传达准确。'
        ),
        highlightsZh: Array.isArray(data.highlightsZh)
          ? data.highlightsZh.map(String).slice(0, 3)
          : ['敢于连续开口完成真实口语交流'],
        improvementsZh: Array.isArray(data.improvementsZh)
          ? data.improvementsZh.map(String).slice(0, 3)
          : ['可进一步丰富地道短语与连贯过渡词'],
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
        nextFocusZh: String(data.nextFocusZh || '明日可继续用同难度巩固场景表达。'),
        newVocabCount: recVocab.length + savedVocabCount,
      };

      onSessionComplete(report, recVocab);
      setCompletedReport(report);
      setCallPhase('report');
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成学习报告失败，请重试。');
      setCallPhase('active');
    }
  };

  // Pre-call Ready Screen (ensures clean user gesture for Web Audio + Mic + SpeechSynthesis)
  if (callPhase === 'ready') {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="rounded-3xl bg-fp-inverse-surface text-fp-inverse-ink overflow-hidden border-2 border-fp-inverse-surface border-b-4">
          <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
            <div className="md:col-span-5 relative min-h-[220px] bg-black/30">
              <img
                src={scenario.image}
                alt={scenario.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-fp-inverse-surface via-fp-inverse-surface/40 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5">
                <p className="text-xs font-bold text-fp-inverse-primary">通话对象</p>
                <p className="mt-1 font-display text-xl font-black text-white">
                  {partnerName}
                </p>
                <p className="text-xs text-fp-inverse-ink/75 mt-0.5">
                  {scenario.englishTitle}
                </p>
              </div>
            </div>

            <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-6">
              <div>
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-fp-inverse-ink/70">
                  <span className="whitespace-nowrap">
                    {CATEGORY_META[scenario.category].label}
                  </span>
                  <span className="whitespace-nowrap">
                    <span aria-hidden="true" className="mr-1.5">·</span>
                    <span className="font-mono-num font-bold text-fp-inverse-primary">
                      CEFR {level}（{levelMeta.labelZh}）
                    </span>
                  </span>
                  <span className="whitespace-nowrap">
                    <span aria-hidden="true" className="mr-1.5">·</span>
                    你扮演：{scenario.role}
                  </span>
                </div>

                <h1 className="mt-2.5 font-display text-2xl font-black text-white tracking-tight headline-balance">
                  {scenario.title}
                </h1>
                <p className="mt-2 text-sm text-fp-inverse-ink/80 leading-relaxed">
                  {scenario.description}
                </p>

                <div className="mt-5 pt-5 border-t border-white/15 space-y-2.5">
                  <p className="text-xs font-bold text-fp-inverse-ink/85">
                    通话前语音设定
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <div className="inline-flex items-center rounded-xl bg-white/10 p-1 border border-white/15">
                      {(['en-US', 'en-GB'] as const).map((acc) => (
                        <button
                          key={acc}
                          type="button"
                          onClick={() => onUpdateProfile({speechAccent: acc})}
                          className={`px-3 py-1.5 rounded-lg font-display font-extrabold transition-colors whitespace-nowrap cursor-pointer ${
                            profile.speechAccent === acc
                              ? 'bg-fp-surface-lowest text-fp-ink'
                              : 'text-fp-inverse-ink/80 hover:text-white'
                          }`}
                        >
                          {acc === 'en-US' ? '美式口音' : '英式口音'}
                        </button>
                      ))}
                    </div>

                    <div className="inline-flex items-center rounded-xl bg-white/10 p-1 border border-white/15">
                      {[0.8, 1.0, 1.15].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => onUpdateProfile({speechRate: r})}
                          className={`px-2.5 py-1.5 rounded-lg font-mono-num font-bold transition-colors whitespace-nowrap cursor-pointer ${
                            profile.speechRate === r
                              ? 'bg-fp-surface-lowest text-fp-ink'
                              : 'text-fp-inverse-ink/80 hover:text-white'
                          }`}
                        >
                          {r}x
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-5 space-y-1.5">
                  <p className="text-xs font-bold text-fp-inverse-ink/70">
                    本次通话练习目标
                  </p>
                  <ul className="space-y-1 text-xs text-fp-inverse-ink/85">
                    {scenario.objectives.map((obj, idx) => (
                      <li key={idx}>
                        <span className="font-mono-num font-bold text-fp-inverse-primary mr-1.5">
                          0{idx + 1}.
                        </span>
                        {obj}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={startCall}
                  className="min-h-[54px] flex-1 inline-flex items-center justify-center gap-2.5 rounded-2xl bg-fp-primary-container px-6 py-3.5 font-display text-sm font-extrabold text-fp-on-primary-container border-2 border-fp-primary border-b-4 hover:bg-fp-primary active:border-b-2 active:translate-y-[2px] transition-all whitespace-nowrap cursor-pointer"
                >
                  <Phone className="w-4 h-4" />
                  <span>立即拨通语音通话</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBlindAudioMode((v) => !v)}
                  className={`min-h-[54px] inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-b-4 px-4 py-3 font-display text-xs font-extrabold transition-all whitespace-nowrap cursor-pointer active:border-b-2 active:translate-y-[2px] ${
                    blindAudioMode
                      ? 'border-fp-inverse-primary bg-fp-inverse-primary/15 text-fp-inverse-primary'
                      : 'border-white/20 bg-white/10 text-fp-inverse-ink/85 hover:bg-white/15'
                  }`}
                >
                  {blindAudioMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  <span>{blindAudioMode ? '盲听模式：开' : '盲听模式：关'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Evaluating state after hanging up
  if (callPhase === 'evaluating') {
    return (
      <div className="max-w-xl mx-auto">
        <div className="rounded-3xl bg-fp-inverse-surface text-fp-inverse-ink border-2 border-fp-inverse-surface border-b-4 p-10 text-center space-y-4">
          <Loader2 className="w-9 h-9 animate-spin text-fp-inverse-primary mx-auto" />
          <h2 className="font-display text-xl font-black text-white">
            通话已结束，正在生成今日学习报告…
          </h2>
          <p className="text-sm text-fp-inverse-ink/80 leading-relaxed">
            AI 教练正在回顾你刚刚 {formatCallDuration(callSeconds)} 的 {userTurnCount}{' '}
            轮英文通话内容，评估四维得分并提炼个性化复习词汇。
          </p>
        </div>
      </div>
    );
  }

  // Post-call Learning Report View
  if (callPhase === 'report' && completedReport) {
    const recLabel =
      completedReport.levelRecommendation === 'level_up'
        ? `建议进阶至 ${completedReport.suggestedNextLevel}`
        : completedReport.levelRecommendation === 'consolidate'
          ? `建议继续巩固 ${completedReport.levelUsed}`
          : `稳步保持 ${completedReport.levelUsed}`;

    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="rounded-3xl bg-fp-surface-lowest border-2 border-fp-outline-variant border-b-4 p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b-2 border-fp-surface-container">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-fp-ink-variant">
                <CheckCircle2 className="w-4 h-4 text-fp-primary" />
                <span className="text-fp-primary font-bold">语音通话评分已入档</span>
                <span aria-hidden="true">·</span>
                <span>{completedReport.scenarioTitle}</span>
              </div>
              <h2 className="mt-2 font-display text-2xl font-black text-fp-ink">
                本次通话综合得分
              </h2>
              <p className="mt-1 text-sm text-fp-ink-variant">
                时长 {formatCallDuration(completedReport.durationSeconds)} · 难度{' '}
                <span className="font-mono-num font-bold text-fp-secondary">
                  {completedReport.levelUsed}
                </span>{' '}
                · {completedReport.turnsCount} 轮发言 · {recLabel}
              </p>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono-num text-5xl font-black text-fp-primary">
                {completedReport.overallScore}
              </span>
              <span className="font-mono-num text-sm font-bold text-fp-outline">
                / 100
              </span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-5">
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
                  <span className="text-fp-ink-variant font-semibold">{label}</span>
                  <span className="font-mono-num font-extrabold text-fp-ink">
                    {completedReport.scores[k]}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-fp-surface-container border border-fp-outline-variant/60 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-fp-primary-container"
                    style={{width: `${completedReport.scores[k]}%`}}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 pt-6 border-t-2 border-fp-surface-container space-y-5">
            <div>
              <h3 className="font-display text-sm font-extrabold text-fp-ink">
                AI 教练总结
              </h3>
              <p className="mt-1.5 text-sm text-fp-ink-variant leading-relaxed">
                {completedReport.summaryZh}
              </p>
            </div>

            {completedReport.corrections.length > 0 && (
              <div>
                <h3 className="font-display text-sm font-extrabold text-fp-ink">
                  关键口语表达打磨（原句对比）
                </h3>
                <div className="mt-3 divide-y-2 divide-fp-surface-container border-2 border-fp-outline-variant rounded-2xl overflow-hidden">
                  {completedReport.corrections.map((c, idx) => (
                    <div key={idx} className="p-4 bg-fp-surface-low space-y-1.5">
                      <p className="text-xs text-fp-outline line-through">{c.original}</p>
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-bold text-fp-ink">{c.improved}</p>
                        <button
                          type="button"
                          onClick={() => speak(c.improved)}
                          aria-label="朗读润色句"
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-fp-surface-lowest border-2 border-fp-outline-variant text-fp-secondary hover:bg-fp-secondary-container shrink-0 cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-xs text-fp-ink-variant">{c.reasonZh}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-fp-inverse-surface text-fp-inverse-ink p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-fp-inverse-primary">
                  明日练习建议
                </p>
                <p className="mt-0.5 text-sm font-medium text-fp-inverse-ink">
                  {completedReport.nextFocusZh}
                </p>
              </div>
              <span className="inline-flex items-center rounded-xl bg-fp-inverse-primary/15 border border-fp-inverse-primary/35 px-3 py-1.5 text-xs text-fp-inverse-primary font-bold whitespace-nowrap">
                已同步 {completedReport.newVocabCount} 个新词至复习词库
              </span>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onViewReports}
              className="min-h-[48px] inline-flex items-center gap-2 rounded-2xl bg-fp-primary-container px-5 py-2.5 font-display text-sm font-extrabold text-fp-on-primary-container border-2 border-fp-primary border-b-4 hover:bg-fp-primary active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer"
            >
              <FileBarChart2 className="w-4 h-4" />
              <span>查看成长轨迹与历史报告</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="min-h-[48px] inline-flex items-center gap-2 rounded-2xl bg-fp-surface-lowest border-2 border-fp-outline-variant border-b-4 px-5 py-2.5 font-display text-sm font-extrabold text-fp-secondary hover:bg-fp-secondary-container active:border-b-2 active:translate-y-[2px] transition-all cursor-pointer"
            >
              <span>返回场景大厅</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Active Voice Call Status Label (Explicit text + icon, never hue-only)
  let callStateText = '点击下方麦克风开口说英语';
  let waveColorClass = 'bg-white/30';
  if (isThinking) {
    callStateText = `${partnerName} 正在思考回复…`;
    waveColorClass = 'bg-[#7CC8FF]/80';
  } else if (isSpeaking) {
    callStateText = `${partnerName} 正在说话 · 点击麦克风可随时打断`;
    waveColorClass = 'bg-[#7CC8FF]';
  } else if (isListening) {
    callStateText = '正在聆听你的英语，说完停顿片刻自动发送';
    waveColorClass = 'bg-fp-inverse-primary';
  } else if (isMuted) {
    callStateText = '麦克风已静音 · 点击取消静音继续对话';
    waveColorClass = 'bg-white/25';
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Primary Live Voice Call Studio (8 cols on desktop, full focus on mobile) */}
      <section className="lg:col-span-8 rounded-3xl bg-fp-inverse-surface text-fp-inverse-ink border-2 border-fp-inverse-surface border-b-4 overflow-hidden flex flex-col min-h-[calc(100dvh-110px)] md:min-h-[640px] justify-between">
        {/* Top Call Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-fp-inverse-ink/70">
              <span className="font-mono-num text-fp-inverse-primary font-bold">
                通话中 {formatCallDuration(callSeconds)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num font-semibold">CEFR {level}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num font-semibold">
                第 {userTurnCount + 1} 轮
              </span>
            </div>
            <h2 className="mt-0.5 font-display text-sm sm:text-base font-extrabold text-white truncate">
              {scenario.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setHandsFree((v) => !v)}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl font-display text-xs font-extrabold transition-colors whitespace-nowrap border-2 cursor-pointer ${
                handsFree
                  ? 'border-fp-inverse-primary/50 bg-fp-inverse-primary/15 text-fp-inverse-primary'
                  : 'border-white/20 bg-white/10 text-fp-inverse-ink/80'
              }`}
            >
              {handsFree ? '自动接听：开' : '手动按键说话'}
            </button>

            <button
              type="button"
              onClick={() => setBlindAudioMode((v) => !v)}
              aria-label="切换纯听模式"
              className="min-h-[36px] px-3 py-1.5 rounded-xl font-display text-xs font-extrabold border-2 border-white/20 bg-white/10 text-fp-inverse-ink hover:bg-white/15 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer"
            >
              {blindAudioMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {blindAudioMode ? '盲听中' : '字幕'}
              </span>
            </button>
          </div>
        </div>

        {/* Center Acoustic Presence Stage */}
        <div className="flex-1 px-5 sm:px-8 py-6 sm:py-8 flex flex-col items-center justify-center text-center space-y-6">
          {/* Partner Circular Avatar Portrait */}
          <div className="relative">
            <div
              className={`w-28 h-28 sm:w-32 sm:h-32 rounded-full overflow-hidden border-[3px] transition-colors duration-200 ${
                isSpeaking
                  ? 'border-[#7CC8FF] shadow-[0_0_40px_rgba(124,200,255,0.3)]'
                  : isListening
                    ? 'border-fp-inverse-primary shadow-[0_0_40px_rgba(137,219,87,0.32)]'
                    : 'border-white/20'
              }`}
            >
              <img
                src={scenario.image}
                alt={partnerName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="space-y-1">
            <h3 className="font-display text-xl sm:text-2xl font-black text-white tracking-tight">
              {partnerName}
            </h3>
            <p className="text-xs text-fp-inverse-ink/70">
              {CATEGORY_META[scenario.category].label} · 你的角色：{scenario.role}
            </p>
          </div>

          {/* Reactive 16-Bar Voice Waveform */}
          <div
            aria-hidden="true"
            className="h-14 flex items-center justify-center gap-1.5 w-full max-w-xs"
          >
            {audioLevels.map((lvl, idx) => (
              <span
                key={idx}
                className={`w-1.5 rounded-full transition-transform duration-75 ${waveColorClass}`}
                style={{
                  height: '48px',
                  transform: `scaleY(${Math.max(0.14, Math.min(1, lvl))})`,
                }}
              />
            ))}
          </div>

          {/* Explicit Status Text */}
          <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-fp-inverse-ink">
            {isThinking && (
              <Loader2 className="w-4 h-4 animate-spin text-[#7CC8FF]" />
            )}
            <span>{callStateText}</span>
          </div>

          {/* Live Subtitles / User Speech Capture Area */}
          <div className="w-full max-w-xl space-y-3">
            {/* Live User Speech Subtitle when speaking */}
            {interimTranscript && (
              <div className="rounded-2xl bg-fp-primary/25 border-2 border-fp-inverse-primary/40 px-4 py-3 text-left flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-fp-inverse-primary">
                    你正在说：
                  </p>
                  <p className="mt-0.5 text-sm text-white leading-relaxed">
                    {interimTranscript}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => stopListening(true)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-fp-primary-container border-2 border-fp-primary border-b-4 text-white font-display text-xs font-extrabold hover:bg-fp-primary active:border-b-2 active:translate-y-[1px] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  说完发送
                </button>
              </div>
            )}

            {/* Partner Latest Spoken Subtitle (hidden in Blind Listening Mode) */}
            {!blindAudioMode && latestAssistant && (
              <div className="rounded-2xl bg-black/25 border-2 border-white/10 px-5 py-4 text-left space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] text-fp-inverse-ink/65">
                  <span className="font-semibold">{partnerName} 刚刚说</span>
                  {latestAssistant.translationZh && (
                    <button
                      type="button"
                      onClick={() => setShowZhSubtitle((v) => !v)}
                      className="font-bold text-[#7CC8FF] hover:text-white cursor-pointer"
                    >
                      {showZhSubtitle ? '隐藏译文' : '显示译文'}
                    </button>
                  )}
                </div>
                <p className="text-sm sm:text-base text-white leading-relaxed">
                  {latestAssistant.content}
                </p>
                {showZhSubtitle && latestAssistant.translationZh && (
                  <p className="text-xs text-fp-inverse-ink/70 pt-2 border-t border-white/10">
                    {latestAssistant.translationZh}
                  </p>
                )}
              </div>
            )}

            {/* Compact Instant Coaching Whisper */}
            {latestCoaching && !interimTranscript && (
              <div className="rounded-2xl bg-white/5 border border-white/15 px-4 py-3 text-left text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 text-fp-inverse-ink/85">
                    <span className="font-mono-num font-bold text-fp-inverse-primary">
                      上轮地道度 {latestCoaching.naturalnessScore}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{latestCoaching.praiseZh}</span>
                  </div>
                  {latestCoaching.betterExpression && (
                    <p className="text-white font-semibold">
                      升级表达：{latestCoaching.betterExpression}
                    </p>
                  )}
                </div>
                {latestCoaching.betterExpression && (
                  <button
                    type="button"
                    onClick={() => speak(latestCoaching.betterExpression || '')}
                    className="inline-flex items-center gap-1 font-bold text-[#7CC8FF] hover:text-white whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>听示范</span>
                  </button>
                )}
              </div>
            )}

            {/* Error Notices */}
            {(sttError || error) && (
              <div className="rounded-2xl bg-fp-tertiary-container/15 border-2 border-amber-400/40 px-4 py-2.5 text-xs text-amber-200 text-left">
                {error || sttError}
              </div>
            )}

            {/* Collapsible Spoken Reply Hints */}
            {showHints &&
              latestAssistant?.suggestedReplies &&
              latestAssistant.suggestedReplies.length > 0 && (
                <div className="rounded-2xl bg-black/30 border-2 border-white/15 p-4 text-left space-y-2">
                  <div className="flex items-center justify-between text-xs text-fp-inverse-ink/75">
                    <span className="font-bold">卡壳灵感（点击听示范或直接发送）</span>
                    <button
                      type="button"
                      onClick={() => setShowHints(false)}
                      className="text-fp-inverse-ink/70 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="space-y-2">
                    {latestAssistant.suggestedReplies.map((hint, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white/10 px-3 py-2 text-xs text-white"
                      >
                        <span className="leading-snug">{hint}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => speak(hint)}
                            aria-label="听示范读音"
                            className="p-1.5 rounded-lg text-fp-inverse-ink/80 hover:text-white hover:bg-white/15 cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void sendUtterance(hint)}
                            className="px-2.5 py-1 rounded-lg bg-fp-primary-container border border-fp-primary text-white font-display font-bold hover:bg-fp-primary cursor-pointer"
                          >
                            说出这句
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {/* Optional Slide-in Keyboard Fallback */}
            {showKeyboard && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendUtterance(inputText);
                }}
                className="flex items-center gap-2 pt-1"
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  disabled={isThinking}
                  placeholder="不便开麦时，可直接输入英文回复..."
                  className="flex-1 min-h-[46px] rounded-2xl bg-black/30 border-2 border-white/20 px-4 py-2 text-sm text-white placeholder:text-fp-inverse-ink/45 focus:outline-none focus:border-fp-inverse-primary"
                />
                <button
                  type="submit"
                  disabled={isThinking || !inputText.trim()}
                  className="min-h-[46px] px-4 rounded-2xl bg-fp-primary-container border-2 border-fp-primary border-b-4 text-white font-display text-sm font-extrabold inline-flex items-center gap-1.5 hover:bg-fp-primary disabled:opacity-40 shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>发送</span>
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Bottom Phone Call Control Dock */}
        <div className="px-4 sm:px-6 py-5 border-t border-white/10 bg-black/25 pb-safe">
          <div className="flex items-center justify-center gap-3 sm:gap-5">
            {/* Replay Last Line */}
            <button
              type="button"
              onClick={() => latestAssistant && speak(latestAssistant.content)}
              disabled={!latestAssistant}
              className="flex flex-col items-center gap-1.5 min-w-[52px] text-fp-inverse-ink/80 hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
            >
              <span className="w-12 h-12 rounded-2xl bg-white/10 border-2 border-white/15 border-b-4 hover:bg-white/15 flex items-center justify-center transition-colors">
                <Volume2 className="w-5 h-5" />
              </span>
              <span className="text-[11px] font-semibold whitespace-nowrap">重听</span>
            </button>

            {/* Hints Toggle */}
            <button
              type="button"
              onClick={() => setShowHints((v) => !v)}
              className={`flex flex-col items-center gap-1.5 min-w-[52px] transition-colors cursor-pointer ${
                showHints
                  ? 'text-fp-inverse-primary'
                  : 'text-fp-inverse-ink/80 hover:text-white'
              }`}
            >
              <span
                className={`w-12 h-12 rounded-2xl border-2 border-b-4 flex items-center justify-center transition-colors ${
                  showHints
                    ? 'bg-fp-inverse-primary/20 border-fp-inverse-primary/60'
                    : 'bg-white/10 border-white/15 hover:bg-white/15'
                }`}
              >
                <Lightbulb className="w-5 h-5" />
              </span>
              <span className="text-[11px] font-semibold whitespace-nowrap">提示</span>
            </button>

            {/* Primary Center Speak / Listening Button */}
            <button
              type="button"
              onClick={handleMicAction}
              disabled={isThinking}
              className="flex flex-col items-center gap-1.5 min-w-[68px] text-white disabled:opacity-50 cursor-pointer"
            >
              <span
                className={`w-16 h-16 rounded-full border-2 border-b-4 flex items-center justify-center transition-all active:scale-95 ${
                  isListening
                    ? 'bg-fp-primary-container border-fp-primary shadow-[0_0_28px_rgba(137,219,87,0.45)]'
                    : isSpeaking
                      ? 'bg-fp-secondary border-[#085A91] hover:brightness-110'
                      : isMuted
                        ? 'bg-white/15 border-white/25 hover:bg-white/20'
                        : 'bg-fp-primary-container border-fp-primary hover:bg-fp-primary'
                }`}
              >
                {isMuted ? (
                  <MicOff className="w-7 h-7" />
                ) : (
                  <Mic className="w-7 h-7" />
                )}
              </span>
              <span className="font-display text-[11px] font-extrabold whitespace-nowrap">
                {isListening
                  ? interimTranscript
                    ? '点击发送'
                    : '聆听中'
                  : isSpeaking
                    ? '打断发言'
                    : isMuted
                      ? '已静音'
                      : '开口说话'}
              </span>
            </button>

            {/* Keyboard Fallback Toggle */}
            <button
              type="button"
              onClick={() => setShowKeyboard((v) => !v)}
              className={`flex flex-col items-center gap-1.5 min-w-[52px] transition-colors cursor-pointer ${
                showKeyboard
                  ? 'text-[#7CC8FF]'
                  : 'text-fp-inverse-ink/80 hover:text-white'
              }`}
            >
              <span
                className={`w-12 h-12 rounded-2xl border-2 border-b-4 flex items-center justify-center transition-colors ${
                  showKeyboard
                    ? 'bg-[#7CC8FF]/20 border-[#7CC8FF]/60'
                    : 'bg-white/10 border-white/15 hover:bg-white/15'
                }`}
              >
                <Keyboard className="w-5 h-5" />
              </span>
              <span className="text-[11px] font-semibold whitespace-nowrap">键盘</span>
            </button>

            {/* Hang Up & Score */}
            <button
              type="button"
              onClick={() => void hangUpAndEvaluate()}
              className="flex flex-col items-center gap-1.5 min-w-[56px] text-red-300 hover:text-red-200 transition-colors cursor-pointer"
            >
              <span className="w-12 h-12 rounded-2xl bg-fp-error border-2 border-[#8C1111] border-b-4 hover:brightness-110 text-white flex items-center justify-center transition-all active:scale-95">
                <PhoneOff className="w-5 h-5" />
              </span>
              <span className="font-display text-[11px] font-extrabold whitespace-nowrap">
                {userTurnCount > 0 ? '挂断评分' : '挂断'}
              </span>
            </button>
          </div>

          {/* Mobile Transcript Accordion Trigger */}
          <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-fp-inverse-ink/70 lg:hidden">
            <button
              type="button"
              onClick={handleToggleMute}
              className="py-1 text-fp-inverse-ink/80 hover:text-white font-semibold"
            >
              {isMuted ? '取消静音' : '暂时静音'}
            </button>
            <button
              type="button"
              onClick={() => setShowMobileTranscript((v) => !v)}
              className="inline-flex items-center gap-1.5 py-1 text-white font-display font-extrabold"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>通话实录 ({messages.length})</span>
              {showMobileTranscript ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Live Call Transcript & Real-Time Coaching Side Deck (Desktop always visible; Mobile collapsible) */}
      <aside
        className={`lg:col-span-4 space-y-5 ${
          showMobileTranscript ? 'block' : 'hidden lg:block'
        }`}
      >
        <div className="rounded-3xl bg-fp-surface-lowest border-2 border-fp-outline-variant border-b-4 overflow-hidden flex flex-col max-h-[640px]">
          <div className="px-5 py-4 border-b-2 border-fp-surface-container flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-extrabold text-fp-ink">
                实时通话实录与润色
              </h3>
              <p className="text-xs text-fp-ink-variant mt-0.5">
                边聊边自动记录逐句改进建议与高频生词
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-xl bg-fp-secondary-container text-fp-on-secondary-container border border-fp-secondary/30 px-2.5 py-1 text-xs font-mono-num font-extrabold shrink-0">
              <BookOpen className="w-3.5 h-3.5" />+{savedVocabCount}
            </span>
          </div>

          <div
            ref={transcriptScrollRef}
            className="flex-1 overflow-y-auto p-4 space-y-4 min-h-[260px]"
          >
            {messages.map((msg) => (
              <div key={msg.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-fp-outline">
                  <span className="font-bold text-fp-ink-variant">
                    {msg.role === 'user' ? '你' : partnerName}
                  </span>
                  {msg.role === 'assistant' && (
                    <button
                      type="button"
                      onClick={() => speak(msg.content)}
                      className="inline-flex items-center gap-1 font-semibold text-fp-outline hover:text-fp-secondary cursor-pointer"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>重听</span>
                    </button>
                  )}
                </div>

                <div
                  className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-fp-primary-container text-fp-on-primary-container font-medium border-2 border-fp-primary'
                      : 'bg-fp-surface-low text-fp-ink border-2 border-fp-outline-variant/80'
                  }`}
                >
                  <p>{msg.content}</p>
                  {msg.role === 'assistant' && msg.translationZh && !blindAudioMode && (
                    <p className="mt-1.5 pt-1.5 border-t border-fp-outline-variant/70 text-[11px] text-fp-ink-variant">
                      {msg.translationZh}
                    </p>
                  )}
                </div>

                {msg.coaching && (
                  <div className="rounded-2xl bg-fp-secondary-container/45 border-2 border-fp-secondary/25 px-3 py-2 text-[11px] space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-fp-on-secondary-container">
                        地道度点评
                      </span>
                      <span className="font-mono-num font-extrabold text-fp-secondary">
                        {msg.coaching.naturalnessScore} 分
                      </span>
                    </div>
                    {msg.coaching.betterExpression && (
                      <p className="text-fp-ink font-semibold">
                        更地道：{msg.coaching.betterExpression}
                      </p>
                    )}
                    {msg.coaching.explanationZh && (
                      <p className="text-fp-ink-variant">
                        {msg.coaching.explanationZh}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Speech Settings Footer in Side Panel */}
          <div className="px-4 py-3 border-t-2 border-fp-surface-container bg-fp-surface-low flex items-center justify-between gap-2 text-xs">
            <div className="inline-flex items-center rounded-xl bg-fp-surface-container p-0.5 border border-fp-outline-variant">
              {(['en-US', 'en-GB'] as const).map((acc) => (
                <button
                  key={acc}
                  type="button"
                  onClick={() => onUpdateProfile({speechAccent: acc})}
                  className={`px-2.5 py-1 rounded-lg font-display text-[11px] font-extrabold transition-colors cursor-pointer ${
                    profile.speechAccent === acc
                      ? 'bg-fp-surface-lowest text-fp-ink shadow-2xs'
                      : 'text-fp-ink-variant'
                  }`}
                >
                  {acc === 'en-US' ? '美音' : '英音'}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center rounded-xl bg-fp-surface-container p-0.5 border border-fp-outline-variant">
              {[0.8, 1.0, 1.15].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onUpdateProfile({speechRate: r})}
                  className={`px-2 py-1 rounded-lg font-mono-num text-[11px] font-bold transition-colors cursor-pointer ${
                    profile.speechRate === r
                      ? 'bg-fp-surface-lowest text-fp-ink shadow-2xs'
                      : 'text-fp-ink-variant'
                  }`}
                >
                  {r}x
                </button>
              ))}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
