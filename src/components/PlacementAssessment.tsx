import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Keyboard,
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RotateCcw,
  Send,
  Volume2,
} from 'lucide-react';
import {CATEGORY_META, CEFR_LEVELS, HERO_IMAGE} from '../data/scenarios';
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
      <div className="max-w-4xl mx-auto">
        <div className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-10">
          <p className="text-xs font-medium text-[#1D4ED8] tracking-wide">
            CEFR 语音通话定级 · 约 3 分钟
          </p>
          <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight headline-balance">
            接通 AI 考官 Claire 的 4 轮语音通话，精准定位你的口语等级
          </h1>
          <p className="mt-3 text-base text-slate-600 leading-relaxed max-w-2xl">
            像真实英语通话一样自然对话。Claire 会提出 4 个由浅入深的问题，全程自动语音互动并实时自适应难度，通话结束立即出具 CEFR 级别（A1–C1）与四维诊断。
          </p>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-6 border-t border-slate-100 pt-8">
            <div>
              <p className="font-mono-num text-sm font-semibold text-slate-900">
                01. 免提连续语音互动
              </p>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                考官说完自动开启收音，说完停顿片刻即可自动进入下一轮。
              </p>
            </div>
            <div>
              <p className="font-mono-num text-sm font-semibold text-slate-900">
                02. 动态难度探测
              </p>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                根据你每轮回答的流利度与句式复杂度，实时校准题目深度。
              </p>
            </div>
            <div>
              <p className="font-mono-num text-sm font-semibold text-slate-900">
                03. 定制每日路线
              </p>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                定级完成后自动匹配难度场景，并写入首批个性化复习词汇。
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => void beginAssessment()}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500 transition-colors whitespace-nowrap"
            >
              <Phone className="w-4 h-4" />
              <span>拨通首次定级通话</span>
            </button>
            <span className="text-xs text-slate-500">
              不便开麦时也可在通话中切换键盘输入
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (stage === 'result' && latestResult) {
    const levelInfo = CEFR_LEVELS[latestResult.level];
    const recCat = CATEGORY_META[latestResult.recommendedCategory];

    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>语音定级已完成</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">
                  {new Date(latestResult.assessedAt).toLocaleDateString('zh-CN')}
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-4">
                <span className="font-mono-num text-4xl sm:text-5xl font-bold text-[#1D4ED8]">
                  {latestResult.level}
                </span>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">{levelInfo.labelZh}</h2>
                  <p className="text-sm text-slate-600">{levelInfo.subtitleZh}</p>
                </div>
              </div>
            </div>

            <div className="flex items-baseline gap-2 md:text-right">
              <span className="text-xs text-slate-500">综合基准分</span>
              <span className="font-mono-num text-3xl font-bold text-slate-900">
                {latestResult.overallScore}
              </span>
              <span className="text-xs text-slate-400 font-mono-num">/ 100</span>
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
                    <span className="text-slate-600">{label}</span>
                    <span className="font-mono-num font-semibold text-slate-900">
                      {score}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#1D4ED8] transition-all duration-300"
                      style={{width: `${score}%`}}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6 pt-6 border-t border-slate-100">
            <div className="lg:col-span-2 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">考官综合诊断</h3>
                <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">
                  {latestResult.diagnosisZh}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <h4 className="text-xs font-semibold text-emerald-700">当前优势</h4>
                  <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
                    {latestResult.strengthsZh.map((item, i) => (
                      <li key={i} className="leading-snug">
                        · {item}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-amber-700">优先提升点</h4>
                  <ul className="mt-2 space-y-1.5 text-sm text-slate-700">
                    {latestResult.focusAreasZh.map((item, i) => (
                      <li key={i} className="leading-snug">
                        · {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl bg-[#F7F9FC] p-5">
              <div>
                <p className="text-xs text-slate-500">推荐起步主题</p>
                <p className="mt-1 text-base font-semibold text-slate-900">
                  {recCat.label} · {latestResult.level} 难度
                </p>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  {recCat.summary}
                </p>
              </div>

              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => onStartPractice(latestResult.recommendedCategory)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors"
                >
                  <span>进入 {latestResult.level} 语音场景练习</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void beginAssessment()}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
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
    ? 'bg-emerald-400'
    : isSpeaking
      ? 'bg-blue-400'
      : 'bg-slate-600';

  return (
    <div className="max-w-3xl mx-auto">
      <div className="rounded-3xl bg-[#0F172A] text-white border border-slate-800 overflow-hidden flex flex-col min-h-[580px] justify-between">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-emerald-400 font-mono-num">
              定级通话进行中 · 第 {Math.min(userTurns + 1, TOTAL_TURNS)} / {TOTAL_TURNS} 轮
            </p>
            <h2 className="mt-0.5 text-base font-semibold text-white">
              Coach Claire · CEFR 口语定级考官
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              cleanup();
              setStage(profile.hasCompletedPlacement ? 'result' : 'intro');
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-red-600/20 border border-red-500/40 text-xs font-medium text-red-200 hover:bg-red-600/30 inline-flex items-center gap-1.5"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span>挂断</span>
          </button>
        </div>

        <div className="h-1 bg-slate-800">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{width: `${(Math.min(userTurns, TOTAL_TURNS) / TOTAL_TURNS) * 100}%`}}
          />
        </div>

        <div className="flex-1 px-6 py-8 flex flex-col items-center justify-center text-center space-y-6">
          <div
            className={`w-24 h-24 rounded-full overflow-hidden border-2 transition-colors ${
              isSpeaking
                ? 'border-blue-400'
                : isListening
                  ? 'border-emerald-400'
                  : 'border-slate-700'
            }`}
          >
            <img
              src={HERO_IMAGE}
              alt="Coach Claire"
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

          <div className="text-xs sm:text-sm text-slate-300 flex items-center gap-2">
            {isLoading && <Loader2 className="w-4 h-4 animate-spin text-blue-400" />}
            <span>
              {isLoading
                ? userTurns >= TOTAL_TURNS
                  ? '正在分析 4 轮通话表现并生成 CEFR 评级报告…'
                  : 'Claire 正在思考下一个问题…'
                : isSpeaking
                  ? 'Claire 正在提问…'
                  : isListening
                    ? '正在聆听你的英文回答…'
                    : '点击下方麦克风开始回答'}
            </span>
          </div>

          <div className="w-full max-w-xl space-y-3">
            {interimTranscript && (
              <div className="rounded-2xl bg-emerald-950/60 border border-emerald-500/30 px-4 py-3 text-left flex items-center justify-between gap-3">
                <p className="text-sm text-white">{interimTranscript}</p>
                <button
                  type="button"
                  onClick={() => stopListening(true)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white shrink-0"
                >
                  说完发送
                </button>
              </div>
            )}

            {lastAssistantMsg && (
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 text-left space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Claire 的提问</span>
                  <button
                    type="button"
                    onClick={() => speak(lastAssistantMsg.content)}
                    className="inline-flex items-center gap-1 text-blue-300 hover:text-blue-200"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>重听</span>
                  </button>
                </div>
                <p className="text-sm sm:text-base text-slate-100 leading-relaxed">
                  {lastAssistantMsg.content}
                </p>
                {lastAssistantMsg.translationZh && (
                  <p className="text-xs text-slate-400 pt-1.5 border-t border-slate-800">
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
                      className="text-xs px-3 py-1.5 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-200 hover:border-blue-400 transition-colors text-left"
                    >
                      {hint}
                    </button>
                  ))}
                </div>
              )}

            {(error || sttError) && (
              <div className="rounded-xl bg-amber-950/60 border border-amber-500/40 px-4 py-2.5 text-xs text-amber-200 text-left">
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
                  className="flex-1 min-h-[44px] rounded-xl bg-slate-900 border border-slate-700 px-4 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-400"
                />
                <button
                  type="submit"
                  disabled={isLoading || !inputText.trim()}
                  className="min-h-[44px] px-4 rounded-xl bg-[#1D4ED8] text-white text-sm font-medium inline-flex items-center gap-1.5 hover:bg-blue-600 disabled:opacity-40 shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span>发送</span>
                </button>
              </form>
            )}
          </div>
        </div>

        <div className="px-5 py-5 border-t border-slate-800 bg-slate-950/60 flex items-center justify-center gap-6">
          <button
            type="button"
            onClick={() => lastAssistantMsg && speak(lastAssistantMsg.content)}
            disabled={!lastAssistantMsg}
            className="flex flex-col items-center gap-1.5 text-slate-300 hover:text-white disabled:opacity-40"
          >
            <span className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center">
              <Volume2 className="w-5 h-5" />
            </span>
            <span className="text-[11px]">重听题目</span>
          </button>

          <button
            type="button"
            onClick={handleMicPress}
            disabled={isLoading}
            className="flex flex-col items-center gap-1.5 text-white disabled:opacity-40"
          >
            <span
              className={`w-16 h-16 rounded-full flex items-center justify-center transition-all ${
                isListening
                  ? 'bg-emerald-500 shadow-[0_0_24px_rgba(16,185,129,0.45)]'
                  : 'bg-[#1D4ED8] hover:bg-blue-600'
              }`}
            >
              {isListening ? <Mic className="w-7 h-7" /> : <MicOff className="w-7 h-7" />}
            </span>
            <span className="text-[11px] font-medium">
              {isListening ? '聆听中' : '点击开口回答'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowKeyboard((v) => !v)}
            className={`flex flex-col items-center gap-1.5 ${
              showKeyboard ? 'text-blue-300' : 'text-slate-300 hover:text-white'
            }`}
          >
            <span className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center">
              <Keyboard className="w-5 h-5" />
            </span>
            <span className="text-[11px]">键盘输入</span>
          </button>
        </div>
      </div>
    </div>
  );
};
