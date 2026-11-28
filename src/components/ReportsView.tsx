import React, {useMemo, useState} from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  FileText,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import {CATEGORY_META, CEFR_LEVELS, LEVEL_ORDER} from '../data/scenarios';
import {useSpeech} from '../hooks/useSpeech';
import type {DailySessionReport, UserProfile} from '../types';

interface ReportsViewProps {
  profile: UserProfile;
  reports: DailySessionReport[];
  onStartPractice: () => void;
}

type MetricKey = 'overall' | 'fluency' | 'vocabulary' | 'grammar' | 'expression';

const METRIC_LABELS: Record<MetricKey, string> = {
  overall: '综合评分',
  fluency: '流利度',
  vocabulary: '词汇量',
  grammar: '语法准确度',
  expression: '地道表达',
};

export const ReportsView: React.FC<ReportsViewProps> = ({
  profile,
  reports,
  onStartPractice,
}) => {
  const [selectedMetric, setSelectedMetric] = useState<MetricKey>('overall');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(
    reports[0]?.id ?? null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const {speak} = useSpeech(profile.speechAccent, profile.speechRate);

  const activeReport =
    reports.find((r) => r.id === selectedReportId) ?? reports[0] ?? null;

  const avgScore = useMemo(() => {
    if (reports.length === 0) return profile.placementResult?.overallScore ?? 0;
    const sum = reports.reduce((acc, r) => acc + r.overallScore, 0);
    return Math.round(sum / reports.length);
  }, [reports, profile.placementResult]);

  const avgDimensions = useMemo(() => {
    if (reports.length === 0) {
      return (
        profile.placementResult?.scores ?? {
          fluency: 0,
          vocabulary: 0,
          grammar: 0,
          expression: 0,
        }
      );
    }
    const recent = reports.slice(0, 7);
    const calc = (key: 'fluency' | 'vocabulary' | 'grammar' | 'expression') =>
      Math.round(recent.reduce((a, r) => a + r.scores[key], 0) / recent.length);
    return {
      fluency: calc('fluency'),
      vocabulary: calc('vocabulary'),
      grammar: calc('grammar'),
      expression: calc('expression'),
    };
  }, [reports, profile.placementResult]);

  // Build chronological data points for trajectory SVG chart (oldest -> newest, max 12 points)
  const chartPoints = useMemo(() => {
    const basePoints: Array<{label: string; value: number; level: string}> = [];

    if (profile.placementResult) {
      const p = profile.placementResult;
      const val =
        selectedMetric === 'overall' ? p.overallScore : p.scores[selectedMetric];
      basePoints.push({
        label: '定级',
        value: val,
        level: p.level,
      });
    }

    const chronological = [...reports].reverse().slice(-11);
    for (const r of chronological) {
      const val =
        selectedMetric === 'overall' ? r.overallScore : r.scores[selectedMetric];
      basePoints.push({
        label: r.date.slice(5),
        value: val,
        level: r.levelUsed,
      });
    }

    return basePoints;
  }, [reports, profile.placementResult, selectedMetric]);

  const scoreDelta = useMemo(() => {
    if (chartPoints.length < 2) return null;
    return chartPoints[chartPoints.length - 1].value - chartPoints[0].value;
  }, [chartPoints]);

  const copyMarkdownReport = async (report: DailySessionReport) => {
    const lines = [
      `# FluencyPulse 学习报告 (${report.date})`,
      `- 场景：${report.scenarioTitle} (${CATEGORY_META[report.category].label})`,
      `- 难度等级：CEFR ${report.levelUsed} · 综合得分：${report.overallScore}/100`,
      `- 四维分项：流利度 ${report.scores.fluency} / 词汇 ${report.scores.vocabulary} / 语法 ${report.scores.grammar} / 地道表达 ${report.scores.expression}`,
      '',
      `## AI 教练复盘`,
      report.summaryZh,
      '',
      report.corrections.length > 0
        ? `## 关键表达优化\n` +
          report.corrections
            .map((c) => `- 原句：${c.original}\n  润色：${c.improved}（${c.reasonZh}）`)
            .join('\n')
        : '',
      '',
      `## 明日练习重点`,
      report.nextFocusZh,
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedId(report.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard failure in restricted contexts
    }
  };

  const renderChart = () => {
    if (chartPoints.length === 0) {
      return (
        <div className="h-52 flex flex-col items-center justify-center text-center px-4">
          <p className="text-sm font-medium text-slate-700">尚无口语进步轨迹数据</p>
          <p className="mt-1 text-xs text-slate-500">
            完成首次定级或任意一场情景对话后，这里将自动绘制你的每日得分变化曲线。
          </p>
        </div>
      );
    }

    const width = 680;
    const height = 220;
    const padX = 40;
    const padY = 26;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;

    const coords = chartPoints.map((pt, idx) => {
      const x =
        chartPoints.length === 1
          ? width / 2
          : padX + (idx / (chartPoints.length - 1)) * innerW;
      const clamped = Math.max(0, Math.min(100, pt.value));
      const y = padY + innerH - (clamped / 100) * innerH;
      return {...pt, x, y};
    });

    const linePath = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');

    const areaPath =
      coords.length > 1
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
            padY + innerH
          ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`
        : '';

    return (
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-56 min-w-[420px]"
          role="img"
          aria-label="每日英语口语进步轨迹折线图"
        >
          <defs>
            <linearGradient id="fpAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {[25, 50, 75, 100].map((tick) => {
            const y = padY + innerH - (tick / 100) * innerH;
            return (
              <g key={tick}>
                <line
                  x1={padX}
                  x2={width - padX}
                  y1={y}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray="3 4"
                />
                <text
                  x={padX - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px]"
                  style={{fontFamily: 'var(--font-mono)'}}
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {areaPath && <path d={areaPath} fill="url(#fpAreaGrad)" />}

          {coords.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke="#1D4ED8"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {coords.map((c, idx) => (
            <g key={idx}>
              <circle
                cx={c.x}
                cy={c.y}
                r="4.5"
                fill="#FFFFFF"
                stroke="#1D4ED8"
                strokeWidth="2.5"
              />
              <text
                x={c.x}
                y={c.y - 10}
                textAnchor="middle"
                className="fill-slate-800 text-[11px] font-semibold"
                style={{fontFamily: 'var(--font-mono)'}}
              >
                {c.value}
              </text>
              <text
                x={c.x}
                y={height - 6}
                textAnchor="middle"
                className="fill-slate-500 text-[10px]"
                style={{fontFamily: 'var(--font-mono)'}}
              >
                {c.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      {/* Top 4 KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <p className="text-xs text-slate-500">当前 CEFR 等级</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-num text-3xl font-bold text-[#1D4ED8]">
              {profile.currentLevel}
            </span>
            <span className="text-xs text-slate-600">
              {CEFR_LEVELS[profile.currentLevel].labelZh}
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <p className="text-xs text-slate-500">连续口语打卡</p>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono-num text-3xl font-bold text-slate-900">
              {profile.streakDays}
            </span>
            <span className="text-xs text-slate-500">天</span>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <p className="text-xs text-slate-500">已完成评分对话</p>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-mono-num text-3xl font-bold text-slate-900">
              {reports.length}
            </span>
            <span className="text-xs text-slate-500">
              场 · {profile.totalMinutes} 分钟
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5">
          <p className="text-xs text-slate-500">综合平均分</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-num text-3xl font-bold text-slate-900">
              {avgScore || '—'}
            </span>
            {scoreDelta !== null && (
              <span
                className={`font-mono-num text-xs font-medium ${
                  scoreDelta >= 0 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {scoreDelta >= 0 ? `+${scoreDelta}` : scoreDelta} 趋势
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Trajectory Chart + Four-Dimension Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 rounded-3xl bg-white border border-slate-200 p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">每日进步轨迹</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                追踪每次评分对话的得分变化，直观见证口语成长曲线
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
              {(Object.keys(METRIC_LABELS) as MetricKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedMetric(key)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedMetric === key
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {METRIC_LABELS[key]}
                </button>
              ))}
            </div>
          </div>

          {renderChart()}
        </div>

        <div className="lg:col-span-4 rounded-3xl bg-white border border-slate-200 p-6 flex flex-col justify-between space-y-6">
          <div>
            <h2 className="text-base font-bold text-slate-900">近 7 场四维能力画像</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              识别你的优势能力与最值得突破的薄弱环节
            </p>

            <div className="mt-5 space-y-4">
              {(
                [
                  ['fluency', '流利度 Fluency'],
                  ['vocabulary', '词汇量 Vocabulary'],
                  ['grammar', '语法准确度 Grammar'],
                  ['expression', '地道表达 Expression'],
                ] as const
              ).map(([key, label]) => {
                const score = avgDimensions[key];
                return (
                  <div key={key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 font-medium">{label}</span>
                      <span className="font-mono-num font-semibold text-slate-900">
                        {score || '—'}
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
          </div>

          <div className="pt-4 border-t border-slate-100">
            <p className="text-xs text-slate-500 mb-2">CEFR 进阶阶梯</p>
            <div className="grid grid-cols-5 gap-1.5">
              {LEVEL_ORDER.map((lvl) => {
                const idx = LEVEL_ORDER.indexOf(lvl);
                const curIdx = LEVEL_ORDER.indexOf(profile.currentLevel);
                const isCurrent = lvl === profile.currentLevel;
                const isPassed = idx < curIdx;
                return (
                  <div
                    key={lvl}
                    className={`rounded-lg py-2 text-center font-mono-num text-xs font-semibold ${
                      isCurrent
                        ? 'bg-[#1D4ED8] text-white'
                        : isPassed
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {lvl}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Daily Learning Reports Archive */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">每日学习报告档案</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              点击任意场次查看逐句润色建议、AI 复盘与明日练习方向
            </p>
          </div>
        </div>

        {reports.length === 0 ? (
          <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                还没有已生成的每日学习报告
              </h3>
              <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
                选择一个日常生活或职场场景开口练习几轮，点击「结束并评分」即可生成你的第一份专属学习报告。
              </p>
            </div>
            <button
              type="button"
              onClick={onStartPractice}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors"
            >
              <span>开始今日首次对话</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Session List */}
            <div className="lg:col-span-5 rounded-3xl bg-white border border-slate-200 divide-y divide-slate-100 overflow-hidden">
              {reports.map((rep) => {
                const isSelected = activeReport?.id === rep.id;
                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => setSelectedReportId(rep.id)}
                    className={`w-full text-left p-4 sm:p-5 transition-colors flex items-center justify-between gap-4 ${
                      isSelected ? 'bg-[#F7F9FC]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {rep.scenarioTitle}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono-num">{rep.date}</span>
                        <span aria-hidden="true">·</span>
                        <span>{CATEGORY_META[rep.category].label}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{rep.levelUsed}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`font-mono-num text-xl font-bold ${
                          isSelected ? 'text-[#1D4ED8]' : 'text-slate-900'
                        }`}
                      >
                        {rep.overallScore}
                      </span>
                      <p className="text-[11px] text-slate-400 font-mono-num">
                        {rep.turnsCount} 轮
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Report Detail */}
            {activeReport && (
              <div className="lg:col-span-7 rounded-3xl bg-white border border-slate-200 p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono-num">{activeReport.date}</span>
                      <span aria-hidden="true">·</span>
                      <span>{CATEGORY_META[activeReport.category].label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        CEFR {activeReport.levelUsed}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-xl font-bold text-slate-900">
                      {activeReport.scenarioTitle}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => void copyMarkdownReport(activeReport)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    {copiedId === activeReport.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>已复制 Markdown</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>复制报告</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {(
                    [
                      ['fluency', '流利度'],
                      ['vocabulary', '词汇'],
                      ['grammar', '语法'],
                      ['expression', '地道表达'],
                    ] as const
                  ).map(([k, label]) => (
                    <div key={k} className="rounded-2xl bg-[#F7F9FC] p-3.5">
                      <p className="text-xs text-slate-500">{label}</p>
                      <p className="mt-1 font-mono-num text-xl font-bold text-slate-900">
                        {activeReport.scores[k]}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="space-y-4">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">复盘总结</h4>
                    <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">
                      {activeReport.summaryZh}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <h5 className="text-xs font-semibold text-emerald-700">本场亮点</h5>
                      <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                        {activeReport.highlightsZh.map((item, i) => (
                          <li key={i} className="leading-relaxed">
                            · {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h5 className="text-xs font-semibold text-amber-700">重点打磨</h5>
                      <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                        {activeReport.improvementsZh.map((item, i) => (
                          <li key={i} className="leading-relaxed">
                            · {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                {activeReport.corrections.length > 0 && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-100">
                    <h4 className="text-sm font-semibold text-slate-900">
                      表达对比与地道润色
                    </h4>
                    <div className="space-y-3">
                      {activeReport.corrections.map((c, idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl bg-[#F7F9FC] p-4 space-y-1.5"
                        >
                          <p className="text-xs text-slate-500 line-through">
                            {c.original}
                          </p>
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900">
                              {c.improved}
                            </p>
                            <button
                              type="button"
                              onClick={() => speak(c.improved)}
                              aria-label="朗读地道表达"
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

                <div className="rounded-2xl bg-slate-900 text-white p-4 flex items-start gap-3">
                  <TrendingUp className="w-4 h-4 text-blue-300 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs text-slate-300">明日口语突破建议</p>
                    <p className="mt-0.5 text-sm font-medium">{activeReport.nextFocusZh}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
