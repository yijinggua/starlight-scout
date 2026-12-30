import {
  AlertTriangle,
  Cloud,
  Compass,
  Loader2,
  MapPin,
  Moon,
  Sparkles,
  Telescope,
  Wind,
} from 'lucide-react';
import type {
  DiagnosticTone,
  StargazingGrade,
  StargazingGuideResult,
} from '../utils/stargazing';
import { BORTLE_SHORT_DESC } from '../utils/stargazing';

export type BortleMode = 'loading' | 'auto' | 'manual' | 'failed';

interface StargazingGuideCardProps {
  guide: StargazingGuideResult;
  bortle: number | null;
  bortleMode: BortleMode;
  onChangeBortle: (level: number) => void;
}

const BORTLE_DOT_COLORS: Record<number, string> = {
  1: '#0F172A',
  2: '#172554',
  3: '#1E3A5F',
  4: '#2A4E6C',
  5: '#6B5B2E',
  6: '#9A6F28',
  7: '#C9832B',
  8: '#EA9F36',
  9: '#FDE68A',
};

function getGradeStyles(grade: StargazingGrade | null): {
  pillBg: string;
  letterBg: string;
  scoreColor: string;
  barColor: string;
} {
  switch (grade) {
    case 'S':
      return {
        pillBg: 'border-amber-400/35 bg-amber-500/12 text-amber-200',
        letterBg: 'bg-amber-400 text-slate-950',
        scoreColor: 'text-amber-300',
        barColor: 'bg-gradient-to-r from-amber-400 to-yellow-300',
      };
    case 'A':
      return {
        pillBg: 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200',
        letterBg: 'bg-emerald-400 text-slate-950',
        scoreColor: 'text-emerald-300',
        barColor: 'bg-emerald-400',
      };
    case 'B':
      return {
        pillBg: 'border-sky-400/30 bg-sky-500/12 text-sky-200',
        letterBg: 'bg-sky-400 text-slate-950',
        scoreColor: 'text-sky-300',
        barColor: 'bg-sky-400',
      };
    case 'C':
      return {
        pillBg: 'border-orange-400/30 bg-orange-500/12 text-orange-200',
        letterBg: 'bg-orange-400 text-slate-950',
        scoreColor: 'text-orange-300',
        barColor: 'bg-orange-400',
      };
    case 'D':
      return {
        pillBg: 'border-red-400/30 bg-red-500/10 text-red-200',
        letterBg: 'bg-red-400 text-slate-950',
        scoreColor: 'text-red-300',
        barColor: 'bg-red-400',
      };
    default:
      return {
        pillBg: 'border-slate-700/80 bg-slate-900/80 text-slate-200',
        letterBg: 'bg-slate-700 text-slate-200',
        scoreColor: 'text-slate-300',
        barColor: 'bg-slate-600',
      };
  }
}

function getToneBadgeClass(tone: DiagnosticTone): string {
  switch (tone) {
    case 'good':
      return 'border-emerald-400/25 bg-emerald-500/12 text-emerald-200';
    case 'moderate':
      return 'border-amber-400/25 bg-amber-500/12 text-amber-200';
    case 'bad':
      return 'border-orange-500/35 bg-orange-500/14 text-orange-200';
    default:
      return 'border-slate-700/80 bg-slate-900/80 text-slate-300';
  }
}

export function StargazingGuideCard({
  guide,
  bortle,
  bortleMode,
  onChangeBortle,
}: StargazingGuideCardProps) {
  const styles = getGradeStyles(guide.grade);

  return (
    <section
      id="section-stargazing-guide"
      className="space-y-3 rounded-2xl border border-slate-700/70 bg-[#101829]/95 p-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-200 uppercase">
          <Telescope className="h-3.5 w-3.5 text-amber-400" />
          <span>拍星指南 · 成片评级</span>
        </h3>
        <span className="text-[11px] text-slate-500">
          {guide.hasWeatherData ? 'NASA 光害 + 全黑云量 + 月相' : 'NASA 光害 + 天文月相'}
        </span>
      </div>

      {/* Main Grade Banner + Score + Two-Dimension Diagnostic Tags */}
      <div className={`rounded-xl border p-3 ${styles.pillBg}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              id="stargazing-grade-letter"
              className={`font-mono-num flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg font-extrabold shadow-sm ${styles.letterBg}`}
            >
              {bortleMode === 'loading' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                (guide.grade ?? '?')
              )}
            </span>
            <div className="min-w-0">
              <div id="stargazing-grade-title" className="truncate text-sm font-semibold">
                {bortleMode === 'loading' ? '正在识别光污染并评估…' : guide.badgeTitle}
              </div>
              <div className="mt-0.5 text-[11px] opacity-85">
                {guide.moonAnalysis.moonFreeWindowLabel ??
                  `月相照明 ${guide.moonAnalysis.illuminationPct}%`}
              </div>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <div className="flex items-baseline justify-end gap-0.5">
              <span
                id="stargazing-score-value"
                className={`font-mono-num text-2xl font-bold leading-none ${styles.scoreColor}`}
              >
                {guide.score !== null ? guide.score : '--'}
              </span>
              <span className="text-[11px] text-slate-400">/100</span>
            </div>
          </div>
        </div>

        {/* Score progress bar */}
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-950/70">
          <div
            className={`h-full rounded-full transition-all duration-300 ${styles.barColor}`}
            style={{ width: `${guide.score ?? 0}%` }}
          />
        </div>

        {/* Dual-axis diagnostic pills: Site Light Pollution vs Tonight's Sky */}
        <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          <div
            id="diag-site-light"
            className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] ${getToneBadgeClass(guide.siteLightTag.tone)}`}
          >
            <span className="inline-flex items-center gap-1 opacity-80 shrink-0">
              <MapPin className="h-3 w-3" />
              {guide.siteLightTag.label}
            </span>
            <span className="font-medium truncate">
              {bortleMode === 'loading' ? '识别中…' : guide.siteLightTag.value}
            </span>
          </div>

          <div
            id="diag-sky-condition"
            className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] ${getToneBadgeClass(guide.skyConditionTag.tone)}`}
          >
            <span className="inline-flex items-center gap-1 opacity-80 shrink-0">
              <Cloud className="h-3 w-3" />
              {guide.skyConditionTag.label}
            </span>
            <span className="font-medium truncate">{guide.skyConditionTag.value}</span>
          </div>
        </div>

        {/* Core bottleneck conclusion */}
        <p id="stargazing-grade-reason" className="mt-2.5 text-xs leading-relaxed text-slate-100/95">
          {bortleMode === 'loading'
            ? '正在读取 NASA VIIRS 夜间灯光瓦片周边 9×9 区域亮度以自动估算光污染等级…'
            : guide.reason}
        </p>
      </div>

      {/* Interactive Bortle 1-9 Quick Selector */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0B111E]/90 p-2.5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-300 font-medium">环境光害</span>
            {bortleMode === 'loading' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                <Loader2 className="h-2.5 w-2.5 animate-spin text-amber-400" />
                识别中
              </span>
            )}
            {bortleMode === 'auto' && (
              <span
                id="bortle-mode-badge"
                className="rounded-full border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-300"
              >
                自动估算
              </span>
            )}
            {bortleMode === 'manual' && (
              <span
                id="bortle-mode-badge"
                className="rounded-full border border-amber-400/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300"
              >
                手动微调
              </span>
            )}
            {bortleMode === 'failed' && (
              <span
                id="bortle-mode-badge"
                className="rounded-full border border-orange-400/35 bg-orange-500/15 px-2 py-0.5 text-[10px] font-medium text-orange-300"
              >
                未能自动识别光害，请对照地图手动选择
              </span>
            )}
          </div>

          <span id="stargazing-bortle-label" className="font-mono-num font-semibold text-amber-300">
            {bortle !== null ? `Bortle ${bortle} · ${BORTLE_SHORT_DESC[bortle]}` : '待手动选择'}
          </span>
        </div>

        <div className="grid grid-cols-9 gap-1" role="group" aria-label="选择波特尔暗空等级 1 到 9">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((level) => {
            const active = bortle === level;
            return (
              <button
                key={level}
                id={`bortle-btn-${level}`}
                type="button"
                onClick={() => onChangeBortle(level)}
                className={`flex flex-col items-center justify-center rounded-lg py-1.5 transition active:scale-95 ${
                  active
                    ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/70'
                    : 'bg-slate-900/80 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
                title={`Bortle ${level} · ${BORTLE_SHORT_DESC[level]}`}
              >
                <span
                  className="mb-1 h-1.5 w-3 rounded-full ring-1 ring-slate-600/70"
                  style={{ backgroundColor: BORTLE_DOT_COLORS[level] }}
                />
                <span className="font-mono-num text-[11px] font-semibold leading-none">
                  {level}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dark Window Quick Metrics & Advisories */}
      {(guide.darkWindowCloud || guide.advisories.length > 0) && (
        <div className="space-y-1.5">
          {guide.darkWindowCloud && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-[#0B111E]/75 px-3 py-2 text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1 text-slate-400">
                <Cloud className="h-3.5 w-3.5 text-sky-400" />
                全黑窗口均云：
              </span>
              <span className="font-mono-num">
                总 <strong className="text-slate-100">{guide.darkWindowCloud.avgTotal}%</strong>
              </span>
              <span className="font-mono-num text-slate-400">
                高 {guide.darkWindowCloud.avgHigh}% / 中 {guide.darkWindowCloud.avgMid}% / 低{' '}
                {guide.darkWindowCloud.avgLow}%
              </span>
            </div>
          )}

          {guide.advisories.map((adv, idx) => (
            <div
              key={`${adv.type}-${idx}`}
              className={`flex items-start gap-2 rounded-xl px-3 py-2 text-[11px] ${
                adv.level === 'warn'
                  ? 'border border-orange-500/30 bg-orange-500/10 text-orange-200'
                  : 'border border-slate-800 bg-slate-900/70 text-slate-300'
              }`}
            >
              {adv.type === 'wind' ? (
                <Wind className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" />
              ) : adv.type === 'moon' ? (
                <Moon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-400" />
              )}
              <span>{adv.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Tonight's Star Targets & Recommended Shooting Subjects */}
      <div className="space-y-2.5 border-t border-slate-800/80 pt-3">
        {/* Seasonal Targets */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span>今晚可拍星空目标</span>
            </span>
            <span id="stargazing-season-label" className="text-[11px] text-amber-300/90">
              {guide.seasonal.seasonLabel}
            </span>
          </div>
          <div id="stargazing-seasonal-targets" className="mt-1.5 flex flex-wrap gap-1.5">
            {guide.seasonal.targets.map((target) => (
              <span
                key={target}
                className="rounded-lg border border-sky-400/20 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-200"
              >
                {target}
              </span>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
            {guide.seasonal.highlight}
          </p>
        </div>

        {/* Dynamic Recommended Subjects */}
        <div className="rounded-xl border border-slate-800/90 bg-[#0B111E]/80 p-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Compass className="h-3.5 w-3.5 text-emerald-400" />
            <span>推荐拍摄题材</span>
          </div>
          <div id="stargazing-recommended-subjects" className="mt-1.5 flex flex-wrap gap-1.5">
            {guide.recommendedSubjects.map((subject) => (
              <span
                key={subject}
                className="rounded-lg border border-amber-400/25 bg-amber-500/12 px-2 py-0.5 text-[11px] font-medium text-amber-200"
              >
                {subject}
              </span>
            ))}
          </div>
          <p
            id="stargazing-shooting-advice"
            className="mt-1.5 text-[11px] leading-relaxed text-slate-300"
          >
            {guide.shootingAdvice}
          </p>
        </div>
      </div>
    </section>
  );
}
