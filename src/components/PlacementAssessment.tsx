import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Keyboard,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  RotateCcw,
  Send,
  Volume2,
} from 'lucide-react';
import {CATEGORY_META, CEFR_LEVELS, COACH_MASCOT_IMAGE} from '../data/scenarios';
import {useVoiceCall} from '../hooks/useVoiceCall';
import type {
  CEFRLevel,
  PlacementResult,
  ScenarioCategory,
  UserProfile,
  VocabItemDraft,
} from '../types';

interface AssessmentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  translationZh?: string;
  suggestedReplies?: string[];
}

interface PlacementAssessmentProps {
  profile: UserProfile;
  onComplete: (result: PlacementResult, starterVocab: VocabItemDraft[]) => void;
  onStartPractice: (category: ScenarioCategory) => void;
}

const TOTAL_TURNS = 4;

const ASSESSMENT_STEPS = [
  {
    num: 1,
    title: '轻松破冰寒暄',
    desc: '聊聊日常与兴趣，快速进入英文对话状态。',
    accent: 'secondary' as const,
  },
  {
    num: 2,
    title: '日常情境应变',
    desc: '模拟点单、问路或改期，测试实用表达能力。',
    accent: 'secondary' as const,
  },
  {
    num: 3,
    title: '观点表达与追问',
    desc: 'AI 动态调整追问深度，精准探测能力上限。',
    accent: 'secondary' as const,
  },
  {
    num: 4,
    title: '生成 CEFR 段位报告',
    desc: '解锁 A1–C1 定级徽章与首周专属练习路径。',
    accent: 'tertiary' as const,
  },
];

export const PlacementAssessment: React.FC<PlacementAssessmentProps> = ({
  profile,
  onComplete,
  onStartPractice,
}) => {
  const [stage, setStage] = useState<'intro' | 'active' | 'result'>(
    profile.hasCompletedPlacement && profile.placementResult ? 'result' : 'intro'
  );
  const [messages, setMessages] = useState<AssessmentMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<PlacementResult | null>(
    profile.placementResult
  );

  const stageRef = useRef(stage);
  stageRef.current = stage;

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

  const userTurns = messages.filter((m) => m.role === 'user').length;
  const sendReplyRef = useRef<(text: string) => Promise<void>>(async () => {});

  const listenNext = useCallback(() => {
    if (stageRef.current !== 'active' || !sttSupported) return;
    startListening((transcript) => {
      void sendReplyRef.current(transcript);
    });
  }, [startListening, sttSupported]);

  useEffect(() => {
    return () => cleanup();
  }, [cleanup]);

  const callPlacementAPI = useCallback(
    async (
      history: Array<{role: 'user' | 'assistant'; content: string}>,
      finalize = false
    ) => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/ai/placement', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({history, finalize}),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || '定级语音通话服务暂时不可用，请重试。');
        }

        const aiMsg: AssessmentMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: String(data.reply || ''),
          translationZh: data.translationZh ? String(data.translationZh) : undefined,
          suggestedReplies: Array.isArray(data.suggestedReplies)
            ? data.suggestedReplies.map(String)
            : undefined,
        };
        setMessages((prev) => [...prev, aiMsg]);
        setIsLoading(false);

        if (data.done && data.assessment) {
          const raw = data.assessment;
          const validLevels: CEFRLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1'];
          const level: CEFRLevel = validLevels.includes(raw.level) ? raw.level : 'B1';
          const validCats: ScenarioCategory[] = ['daily', 'workplace', 'travel'];
          const recommendedCategory: ScenarioCategory = validCats.includes(
            raw.recommendedCategory
          )
            ? raw.recommendedCategory
            : 'daily';

          const result: PlacementResult = {
            assessedAt: new Date().toISOString(),
            level,
            overallScore: Math.max(20, Math.min(100, Number(raw.overallScore) || 70)),
            scores: {
              fluency: Math.max(20, Math.min(100, Number(raw.scores?.fluency) || 70)),
              vocabulary: Math.max(
                20,
                Math.min(100, Number(raw.scores?.vocabulary) || 68)
              ),
              grammar: Math.max(20, Math.min(100, Number(raw.scores?.grammar) || 70)),
              expression: Math.max(
                20,
                Math.min(100, Number(raw.scores?.expression) || 72)
              ),
            },
            diagnosisZh: String(
              raw.diagnosisZh ||
                '整体沟通意图明确，建议从高频生活与职场短通话开始稳步提升表达地道度。'
            ),
            strengthsZh: Array.isArray(raw.strengthsZh)
              ? raw.strengthsZh.map(String).slice(0, 3)
              : ['敢于主动开口表达完整想法'],
            focusAreasZh: Array.isArray(raw.focusAreasZh)
              ? raw.focusAreasZh.map(String).slice(0, 3)
              : ['加强时态一致性与高频短语积累'],
            recommendedCategory,
          };

          const starterVocab: VocabItemDraft[] = Array.isArray(data.starterVocab)
            ? data.starterVocab
            : [];

          setLatestResult(result);
          onComplete(result, starterVocab);
          playEndCallTone();

          if (aiMsg.content) {
            speak(aiMsg.content, () => setStage('result'));
          } else {
            setStage('result');
          }
          return;
        }

        if (aiMsg.content) {
          speak(aiMsg.content, () => {
            if (stageRef.current === 'active' && sttSupported) {
              window.setTimeout(() => listenNext(), 260);
            }
          });
        }
      } catch (err) {
        setIsLoading(false);
        setError(err instanceof Error ? err.message : '网络连接异常，请重试。');
      }
    },
    [listenNext, onComplete, playEndCallTone, speak, sttSupported]
  );

  const sendReply = useCallback(
    async (text: string) => {
      const cleaned = text.trim();
      if (!cleaned || isLoading) return;

      stopSpeaking();
      stopListening(false);
      clearSttError();

      const userMsg: AssessmentMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: cleaned,
      };

      const nextMessages = [...messages, userMsg];
      setMessages(nextMessages);
      setInputText('');

      const historyPayload = nextMessages.map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const nextUserCount = nextMessages.filter((m) => m.role === 'user').length;
      await callPlacementAPI(historyPayload, nextUserCount >= TOTAL_TURNS);
    },
    [callPlacementAPI, clearSttError, isLoading, messages, stopListening, stopSpeaking]
  );

  sendReplyRef.current = sendReply;

  const beginAssessment = async () => {
    cleanup();
    setMessages([]);
    setStage('active');
    stageRef.current = 'active';
    playConnectTone();
    await callPlacementAPI([], false);
  };

  const handleMicPress = () => {
    clearSttError();
    if (isSpeaking) {
      stopSpeaking();
      listenNext();
      return;
    }
    if (isListening) {
      stopListening(Boolean(interimTranscript.trim()));
      return;
    }
    listenNext();
  };

  if (stage === 'intro') {
    return (
      <div className="max-w-4xl mx-auto flex flex-col gap-5 sm:gap-6">
        {/* AI Coach Mascot Hero */}
        <section className="rounded-3xl bg-fp-inverse-surface text-fp-inverse-ink border-2 border-fp-inverse-surface border-b-4 p-5 sm:p-8 flex items-center gap-4 sm:gap-6">
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden border-2 border-fp-inverse-primary shrink-0 bg-fp-inverse-surface">
            <img
              src={COACH_MASCOT_IMAGE}
              alt="AI 口语定级考官卡通形象"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-display text-xs sm:text-sm font-extrabold text-fp-inverse-primary">
              AI 定级考官 · Alex
            </span>
            <h1 className="font-display text-[24px] leading-[32px] sm:text-[34px] sm:leading-[42px] font-extrabold text-fp-inverse-ink headline-balance">
              3 分钟测出你的 CEFR 段位
            </h1>
          </div>
        </section>

        {/* Primary Launch Card */}
        <section className="rounded-3xl bg-fp-surface-lowest border-2 border-fp-outline-variant border-b-4 p-5 sm:p-8 flex flex-col gap-4 sm:gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-fp-secondary-container text-fp-on-secondary-container font-display text-xs font-extrabold tabular-nums">
              4 轮真实语音
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-fp-tertiary-container text-fp-on-tertiary-container font-display text-xs font-extrabold">
              {sttSupported ? '麦克风已就绪' : '支持键盘快速作答'}
            </span>
          </div>

          <p className="text-sm sm:text-base text-fp-ink-variant leading-relaxed">
            从轻松破冰到情境问答，AI 会实时评估你的流利度、词汇、语法与地道表达，精准匹配起始难度。
          </p>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => void beginAssessment()}
              className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-7 py-3 rounded-2xl bg-fp-primary-container text-fp-on-primary-container border-2 border-fp-primary border-b-4 hover:bg-fp-primary active:border-b-2 active:translate-y-[2px] transition-all duration-100 ease-out font-display text-sm font-extrabold whitespace-nowrap cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                call
              </span>
              <span>开始语音定级通话</span>
            </button>
            <span className="text-xs text-fp-ink-variant text-center sm:text-left">
              不便开麦时也可在通话中切换键盘输入
            </span>
          </div>
        </section>

        {/* 4 Steps Flow */}
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-base sm:text-lg font-extrabold text-fp-ink">
            定级通话流程
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            {ASSESSMENT_STEPS.map((step) => (
              <div
                key={step.num}
                className="rounded-2xl bg-fp-surface-lowest border-2 border-fp-outline-variant border-b-4 p-4 sm:p-5 flex items-start gap-3.5"
              >
                <span
                  className={`w-8 h-8 rounded-xl font-display text-xs font-extrabold inline-flex items-center justify-center shrink-0 tabular-nums ${
                    step.accent === 'tertiary'
                      ? 'bg-fp-tertiary-container text-fp-on-tertiary-container'
                      : 'bg-fp-secondary-container text-fp-on-secondary-container'
                  }`}
                >
                  {step.num}
                </span>
                <div className="flex flex-col gap-0.5">
                  <h3 className="font-display text-sm sm:text-base font-extrabold text-fp-ink">
                    {step.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-fp-ink-variant leading-relaxed">
                    {step.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (stage === 'result' && latestResult) {
    const levelInfo = CEFR_LEVELS[latestResult.level];
    const recCat = CATEGORY_META[latestResult.recommendedCategory];

    return (
      <div className="max-w-5xl mx-auto flex flex-col gap-6">
        <div className="rounded-3xl bg-fp-surface-lowest border-2 border-fp-outline-variant border-b-4 p-5 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b-2 border-fp-surface-container">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-fp-ink-variant">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-fp-secondary-container text-fp-on-secondary-container font-display font-extrabold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>语音定级已完成</span>
                </span>
                <span className="font-mono-num">
                  {new Date(latestResult.assessedAt).toLocaleDateString('zh-CN')}
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-4">
                <span className="font-display text-4xl sm:text-5xl font-black text-fp-primary tabular-nums">
                  {latestResult.level}
                </span>
                <div>
                  <h2 className="font-display text-xl font-extrabold text-fp-ink">
                    {levelInfo.labelZh}
                  </h2>
                  <p className="text-sm text-fp-ink-variant">{levelInfo.subtitleZh}</p>
                </div>
              </div>
            </div>

            <div className="flex items-baseline gap-2 md:text-right">
              <span className="text-xs font-display font-bold text-fp-ink-variant">
                综合基准分
              </span>
              <span className="font-mono-num text-3xl font-bold text-fp-ink">
                {latestResult.overallScore}
              </span>
              <span className="text-xs text-fp-outline font-mono-num">/ 100</span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-5">
            {(
              [
                ['fluency', '流利度'],
                ['vocabulary', '词汇量'],
                ['grammar', '语法准确度'],
                ['expression', '地道表达'],
              ] as const
            ).map(([key, label]) => {
              const score = latestResult.scores[key];
              return (
                <div key={key} className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-fp-ink-variant font-medium">{label}</span>
                    <span className="font-mono-num font-bold text-fp-ink">{score}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-fp-surface-container overflow-hidden">
                    <div
                      className="h-full rounded-full bg-fp-secondary transition-all duration-300"
                      style={{width: `${score}%`}}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6 pt-6 border-t-2 border-fp-surface-container">
            <div className="lg:col-span-2 space-y-4">
              <div>
                <h3 className="font-display text-sm font-extrabold text-fp-ink">
                  考官综合诊断
                </h3>
                <p className="mt-1.5 text-sm text-fp-ink-variant leading-relaxed">
                  {latestResult.diagnosisZh}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="rounded-2xl bg-fp-surface-low border-2 border-fp-outline-variant p-4">
                  <h4 className="font-display text-xs font-extrabold text-fp-primary">
                    当前优势
                  </h4>
                  <ul className="mt-2 space-y-1.5 text-sm text-fp-ink">
                    {latestResult.strengthsZh.map((item, i) => (
                      <li key={i} className="leading-snug">
                        · {item}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl bg-fp-tertiary-container/50 border-2 border-fp-tertiary-container p-4">
                  <h4 className="font-display text-xs font-extrabold text-fp-tertiary">
                    优先提升点
                  </h4>
                  <ul className="mt-2 space-y-1.5 text-sm text-fp-ink">
                    {latestResult.focusAreasZh.map((item, i) => (
                      <li key={i} className="leading-snug">
                        · {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl bg-fp-surface-low border-2 border-fp-outline-variant p-5">
              <div>
                <p className="font-display text-xs font-extrabold text-fp-secondary">
                  推荐起步主题
                </p>
                <p className="mt-1 font-display text-base font-extrabold text-fp-ink">
                  {recCat.label} · {latestResult.level} 难度
                </p>
                <p className="mt-1.5 text-xs text-fp-ink-variant leading-relaxed">
                  {recCat.summary}
                </p>
              </div>

              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => onStartPractice(latestResult.recommendedCategory)}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl bg-fp-primary-container text-fp-on-primary-container border-2 border-fp-primary border-b-4 hover:bg-fp-primary active:border-b-2 active:translate-y-[2px] px-4 py-2.5 font-display text-sm font-extrabold transition-all duration-100 cursor-pointer"
                >
                  <span>进入 {latestResult.level} 语音场景练习</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void beginAssessment()}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl bg-fp-surface-lowest text-fp-secondary border-2 border-fp-outline-variant border-b-4 hover:bg-fp-secondary-container active:border-b-2 active:translate-y-[2px] px-4 py-2 font-display text-sm font-extrabold transition-all duration-100 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>重新语音定级</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant');
  const waveColor = isListening
    ? 'bg-fp-inverse-primary'
    : isSpeaking
      ? 'bg-[#7CC8FF]'
      : 'bg-fp-outline/60';

  return (
    <div className="max-w-3xl mx-auto">
      <div className="rounded-3xl bg-fp-inverse-surface text-fp-inverse-ink border-2 border-fp-inverse-surface border-b-4 overflow-hidden flex flex-col min-h-[580px] justify-between">
        <div className="px-5 sm:px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-fp-inverse-primary font-mono-num font-bold">
              定级通话进行中 · 第 {Math.min(userTurns + 1, TOTAL_TURNS)} / {TOTAL_TURNS} 轮
            </p>
            <h2 className="mt-0.5 font-display text-base font-extrabold text-fp-inverse-ink">
              AI 定级考官 · Alex
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              cleanup();
              setStage(profile.hasCompletedPlacement ? 'result' : 'intro');
            }}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-fp-error/25 border-2 border-fp-error/60 text-xs font-display font-bold text-[#FFDAD6] hover:bg-fp-error/40 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span>挂断</span>
          </button>
        </div>

        <div className="h-1.5 bg-white/10">
          <div
            className="h-full bg-fp-inverse-primary transition-all duration-300"
            style={{width: `${(Math.min(userTurns, TOTAL_TURNS) / TOTAL_TURNS) * 100}%`}}
          />
        </div>

        <div className="flex-1 px-5 sm:px-6 py-8 flex flex-col items-center justify-center text-center space-y-6">
          <div
            className={`w-24 h-24 rounded-full overflow-hidden border-2 transition-colors ${
              isSpeaking
                ? 'border-[#7CC8FF]'
                : isListening
                  ? 'border-fp-inverse-primary'
                  : 'border-white/25'
            }`}
          >
            <img
              src={COACH_MASCOT_IMAGE}
              alt="AI 定级考官 Alex"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div
            aria-hidden="true"
            className="h-12 flex items-center justify-center gap-1.5 w-full max-w-xs"
          >
            {audioLevels.map((lvl, idx) => (
              <span
                key={idx}
                className={`w-1.5 rounded-full transition-transform duration-75 ${waveColor}`}
                style={{
                  height: '44px',
                  transform: `scaleY(${Math.max(0.14, Math.min(1, lvl))})`,
                }}
              />
            ))}
          </div>

          <div className="text-xs sm:text-sm text-fp-inverse-ink/90 flex items-center gap-2 font-medium">
            {isLoading && <Loader2 className="w-4 h-4 animate-spin text-fp-inverse-primary" />}
            <span>
              {isLoading
                ? userTurns >= TOTAL_TURNS
                  ? '正在分析 4 轮通话表现并生成 CEFR 评级报告…'
                  : 'Alex 正在思考下一个问题…'
                : isSpeaking
                  ? 'Alex 正在提问…'
                  : isListening
                    ? '正在聆听你的英文回答…'
                    : '点击下方麦克风开始回答'}
            </span>
          </div>

          <div className="w-full max-w-xl space-y-3">
            {interimTranscript && (
              <div className="rounded-2xl bg-fp-primary/30 border-2 border-fp-inverse-primary/50 px-4 py-3 text-left flex items-center justify-between gap-3">
                <p className="text-sm text-white">{interimTranscript}</p>
                <button
                  type="button"
                  onClick={() => stopListening(true)}
                  className="px-3.5 py-1.5 rounded-xl bg-fp-primary-container border-2 border-fp-primary text-xs font-display font-extrabold text-white shrink-0 cursor-pointer"
                >
                  说完发送
                </button>
              </div>
            )}

            {lastAssistantMsg && (
              <div className="rounded-2xl bg-white/8 border-2 border-white/12 p-4 text-left space-y-2">
                <div className="flex items-center justify-between text-[11px] text-fp-outline-variant">
                  <span>Alex 的提问</span>
                  <button
                    type="button"
                    onClick={() => speak(lastAssistantMsg.content)}
                    className="inline-flex items-center gap-1 text-fp-inverse-primary hover:underline cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>重听</span>
                  </button>
                </div>
                <p className="text-sm sm:text-base text-fp-inverse-ink leading-relaxed">
                  {lastAssistantMsg.content}
                </p>
                {lastAssistantMsg.translationZh && (
                  <p className="text-xs text-fp-outline-variant pt-1.5 border-t border-white/10">
                    {lastAssistantMsg.translationZh}
                  </p>
                )}
              </div>
            )}

            {lastAssistantMsg?.suggestedReplies &&
              lastAssistantMsg.suggestedReplies.length > 0 &&
              !isLoading &&
              userTurns < TOTAL_TURNS && (
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  {lastAssistantMsg.suggestedReplies.map((hint, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => void sendReply(hint)}
                      className="text-xs px-3 py-1.5 rounded-xl bg-white/10 border border-white/20 text-fp-inverse-ink hover:border-fp-inverse-primary transition-colors text-left cursor-pointer"
                    >
                      {hint}
                    </button>
                  ))}
                </div>
              )}

            {(error || sttError) && (
              <div className="rounded-xl bg-[#7A3600]/60 border border-[#FFB870]/50 px-4 py-2.5 text-xs text-[#FFF3D6] text-left">
                {error || sttError}
              </div>
            )}

            {showKeyboard && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendReply(inputText);
                }}
                className="flex items-center gap-2 pt-1"
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  disabled={isLoading}
                  placeholder="输入你的英文回答..."
                  className="flex-1 min-h-[44px] rounded-2xl bg-black/30 border-2 border-white/20 px-4 py-2 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-fp-inverse-primary"
                />
                <button
                  type="submit"
                  disabled={isLoading || !inputText.trim()}
                  className="min-h-[44px] px-4 rounded-2xl bg-fp-primary-container border-2 border-fp-primary text-white font-display text-sm font-extrabold inline-flex items-center gap-1.5 hover:bg-fp-primary disabled:opacity-40 shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>发送</span>
                </button>
              </form>
            )}
          </div>
        </div>

        <div className="px-5 py-5 border-t border-white/10 bg-black/25 flex items-center justify-center gap-6">
          <button
            type="button"
            onClick={() => lastAssistantMsg && speak(lastAssistantMsg.content)}
            disabled={!lastAssistantMsg}
            className="flex flex-col items-center gap-1.5 text-fp-inverse-ink/80 hover:text-white disabled:opacity-40 cursor-pointer"
          >
            <span className="w-12 h-12 rounded-full bg-white/12 flex items-center justify-center">
              <Volume2 className="w-5 h-5" />
            </span>
            <span className="text-[11px] font-display font-bold">重听题目</span>
          </button>

          <button
            type="button"
            onClick={handleMicPress}
            disabled={isLoading}
            className="flex flex-col items-center gap-1.5 text-white disabled:opacity-40 cursor-pointer"
          >
            <span
              className={`w-16 h-16 rounded-full flex items-center justify-center border-2 border-b-4 transition-all active:border-b-2 active:translate-y-[2px] ${
                isListening
                  ? 'bg-fp-primary-container border-fp-primary shadow-[0_0_24px_rgba(137,219,87,0.45)]'
                  : 'bg-fp-secondary border-[#004B7A] hover:bg-[#0964A0]'
              }`}
            >
              {isListening ? <Mic className="w-7 h-7" /> : <MicOff className="w-7 h-7" />}
            </span>
            <span className="text-[11px] font-display font-extrabold">
              {isListening ? '聆听中' : '点击开口回答'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowKeyboard((v) => !v)}
            className={`flex flex-col items-center gap-1.5 cursor-pointer ${
              showKeyboard
                ? 'text-fp-inverse-primary'
                : 'text-fp-inverse-ink/80 hover:text-white'
            }`}
          >
            <span className="w-12 h-12 rounded-full bg-white/12 flex items-center justify-center">
              <Keyboard className="w-5 h-5" />
            </span>
            <span className="text-[11px] font-display font-bold">键盘输入</span>
          </button>
        </div>
      </div>
    </div>
  );
};
