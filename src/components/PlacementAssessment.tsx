import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Volume2,
} from 'lucide-react';
import {CATEGORY_META, CEFR_LEVELS} from '../data/scenarios';
import {useSpeech} from '../hooks/useSpeech';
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
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<PlacementResult | null>(
    profile.placementResult
  );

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

  const userTurns = messages.filter((m) => m.role === 'user').length;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const callPlacementAPI = async (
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
        throw new Error(data?.error || '定级对话服务暂时不可用，请稍后重试。');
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

      if (profile.autoSpeak && aiMsg.content) {
        speak(aiMsg.content);
      }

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
            vocabulary: Math.max(20, Math.min(100, Number(raw.scores?.vocabulary) || 68)),
            grammar: Math.max(20, Math.min(100, Number(raw.scores?.grammar) || 70)),
            expression: Math.max(20, Math.min(100, Number(raw.scores?.expression) || 72)),
          },
          diagnosisZh: String(
            raw.diagnosisZh || '整体沟通意图明确，建议从高频生活与职场短对话开始稳步提升表达地道度。'
          ),
          strengthsZh: Array.isArray(raw.strengthsZh)
            ? raw.strengthsZh.map(String).slice(0, 3)
            : ['敢于主动表达完整想法'],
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
        setTimeout(() => setStage('result'), 900);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '网络连接异常，请重试。');
    } finally {
      setIsLoading(false);
    }
  };

  const beginAssessment = async () => {
    stopSpeaking();
    setMessages([]);
    setStage('active');
    await callPlacementAPI([], false);
  };

  const sendReply = async (text: string) => {
    const cleaned = text.trim();
    if (!cleaned || isLoading) return;

    stopSpeaking();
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

  if (stage === 'intro') {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-10">
          <p className="text-xs font-medium text-[#1D4ED8] tracking-wide">
            CEFR 口语能力定级 · 约 3 分钟
          </p>
          <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight headline-balance">
            通过 4 轮自然对话，精准定位你的当前英语口语等级
          </h1>
          <p className="mt-3 text-base text-slate-600 leading-relaxed max-w-2xl">
            无需枯燥的选择题。AI 考官 Claire 会用轻松的日常与职场话题与你展开 4 轮真实问答，实时根据你的回答调整深度，并从流利度、词汇、语法、地道表达四个维度为你生成专属起始级别（A1–C1）。
          </p>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-6 border-t border-slate-100 pt-8">
            <div>
              <p className="font-mono-num text-sm font-semibold text-slate-900">01. 动态难度探测</p>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                每轮问题随你的回答表现自适应升降，避免太简单或听不懂。
              </p>
            </div>
            <div>
              <p className="font-mono-num text-sm font-semibold text-slate-900">02. 语音 / 文字自由切换</p>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                支持直接点击麦克风开口说英文，也支持安静环境下文字输入。
              </p>
            </div>
            <div>
              <p className="font-mono-num text-sm font-semibold text-slate-900">03. 定制每日路线</p>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                定级完成后自动匹配难度对话场景，并写入首批个性化复习词汇。
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={beginAssessment}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
            >
              <span>开始首次口语定级</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <span className="text-xs text-slate-500">
              定级结果仅保存在本地设备，随时可重新测试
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
                <span>定级已完成</span>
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
                  <span>进入 {latestResult.level} 难度对话练习</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={beginAssessment}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>重新定级测试</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant');

  return (
    <div className="max-w-4xl mx-auto">
      <div className="rounded-3xl bg-white border border-slate-200 overflow-hidden flex flex-col min-h-[540px] max-h-[78vh]">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              首次水平定级对话 · Coach Claire
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              用自然英文回答即可，系统会在第 4 轮结束后自动生成 CEFR 评级报告
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="font-mono-num text-xs font-semibold text-[#1D4ED8]">
              进度 {Math.min(userTurns, TOTAL_TURNS)} / {TOTAL_TURNS}
            </span>
          </div>
        </div>

        <div className="h-1 bg-slate-100">
          <div
            className="h-full bg-[#1D4ED8] transition-all duration-300"
            style={{width: `${(Math.min(userTurns, TOTAL_TURNS) / TOTAL_TURNS) * 100}%`}}
          />
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#1D4ED8] text-white'
                    : 'bg-[#F7F9FC] text-slate-900 border border-slate-200/80'
                }`}
              >
                <p>{msg.content}</p>
                {msg.role === 'assistant' && msg.translationZh && (
                  <p className="mt-2 pt-2 border-t border-slate-200/70 text-xs text-slate-500">
                    {msg.translationZh}
                  </p>
                )}
              </div>
              {msg.role === 'assistant' && (
                <button
                  type="button"
                  onClick={() => speak(msg.content)}
                  className="mt-1.5 inline-flex items-center gap-1.5 px-2 py-1 text-xs text-slate-500 hover:text-[#1D4ED8] transition-colors"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>朗读原声</span>
                </button>
              )}
            </div>
          ))}

          {isLoading && (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
              <span>
                {userTurns >= TOTAL_TURNS
                  ? '正在分析你的口语表现并生成 CEFR 评级报告...'
                  : 'Claire 正在思考下一个问题...'}
              </span>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
        </div>

        <div className="border-t border-slate-100 bg-[#F7F9FC]/60 p-4 sm:p-5 space-y-3">
          {lastAssistantMsg?.suggestedReplies &&
            lastAssistantMsg.suggestedReplies.length > 0 &&
            !isLoading &&
            userTurns < TOTAL_TURNS && (
              <div className="space-y-1.5">
                <p className="text-xs text-slate-500">灵感参考（点击可直接填入修改）：</p>
                <div className="flex flex-wrap gap-2">
                  {lastAssistantMsg.suggestedReplies.map((hint, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setInputText(hint)}
                      className="text-left text-xs px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-[#1D4ED8] hover:text-[#1D4ED8] transition-colors"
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
                <p className="text-[#1D4ED8]">正在识别：{interimTranscript}</p>
              )}
              {sttError && <p className="text-amber-700">{sttError}</p>}
            </div>
          )}

          <div className="flex items-center gap-2.5">
            {sttSupported && (
              <button
                type="button"
                onClick={handleVoiceToggle}
                disabled={isLoading}
                aria-label={isListening ? '停止语音输入' : '开始语音输入'}
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                  isListening
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-white border border-slate-200 text-slate-700 hover:border-[#1D4ED8] hover:text-[#1D4ED8]'
                }`}
              >
                {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
            )}

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendReply(inputText);
                }
              }}
              disabled={isLoading}
              placeholder={
                isListening ? '请开始说英语...' : '输入或说出你的英文回答...'
              }
              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
            />

            <button
              type="button"
              onClick={() => void sendReply(inputText)}
              disabled={isLoading || !inputText.trim()}
              aria-label="发送回答"
              className="min-h-[44px] px-4 rounded-xl bg-[#1D4ED8] text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#1E40AF] disabled:opacity-40 transition-colors shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">发送</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
