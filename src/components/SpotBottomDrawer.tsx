import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Droplets,
  Eye,
  Flame,
  Loader2,
  Moon,
  Mountain,
  RefreshCw,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
import type {
  AstroSummary,
  GlowTier,
  HourlyWeatherPoint,
  SavedSpot,
  SelectedPoint,
  WeatherData,
} from '../types';
import {
  formatDuration,
  formatTime,
  getHourInZone,
  getTodayDateKey,
  shiftDateKey,
} from '../utils/astro';
import { calculateSunsetGlow } from '../utils/weather';
import { CATEGORY_META } from '../utils/storage';
import { estimateBortleFromNasaTile } from '../utils/lightPollution';
import { calculateStargazingGuide } from '../utils/stargazing';
import { StargazingGuideCard, type BortleMode } from './StargazingGuideCard';

interface SpotBottomDrawerProps {
  point: SelectedPoint;
  savedSpot: SavedSpot | null;
  selectedDate: string;
  onChangeDate: (dateKey: string) => void;
  astro: AstroSummary;
  timeZone?: string;
  timezoneLabel: string;
  weather: WeatherData | null;
  weatherLoading: boolean;
  weatherError: string | null;
  onRetryWeather: () => void;
  isOnline: boolean;
  onClose: () => void;
  onOpenSaveEditor: () => void;
}

function MoonPhaseSvg({ phase }: { phase: number }) {
  // Accurate visual disc for lunar phase: 0=new, 0.25=first quarter, 0.5=full, 0.75=last quarter
  const r = 16;
  const cx = 18;
  const cy = 18;
  const isWaxing = phase <= 0.5;
  // rx maps cosine of phase angle to inner terminator ellipse radius
  const angle = phase * 2 * Math.PI;
  const rx = Math.abs(Math.cos(angle)) * r;

  // Sweep flags for lit hemisphere
  let pathD = '';
  if (phase < 0.02 || phase > 0.98) {
    pathD = '';
  } else if (Math.abs(phase - 0.5) < 0.02) {
    pathD = `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r}`;
  } else if (isWaxing) {
    // Lit on right side
    const sweepInner = phase < 0.25 ? 0 : 1;
    pathD = `M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} A ${rx} ${r} 0 0 ${sweepInner} ${cx} ${cy - r}`;
  } else {
    // Waning: lit on left side
    const sweepInner = phase > 0.75 ? 1 : 0;
    pathD = `M ${cx} ${cy - r} A ${r} ${r} 0 0 0 ${cx} ${cy + r} A ${rx} ${r} 0 0 ${sweepInner} ${cx} ${cy - r}`;
  }

  return (
    <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true" className="shrink-0">
      <circle cx={cx} cy={cy} r={r} fill="#111827" stroke="#334155" strokeWidth="1.2" />
      {pathD && <path d={pathD} fill="#FDE68A" />}
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(253,230,138,0.22)" strokeWidth="1" />
    </svg>
  );
}

function getGlowStyle(tier: GlowTier): {
  badge: string;
  bar: string;
  scoreText: string;
} {
  switch (tier) {
    case 'excellent':
      return {
        badge: 'bg-orange-500/20 text-orange-300 ring-1 ring-orange-400/40',
        bar: 'bg-gradient-to-r from-amber-500 to-orange-500',
        scoreText: 'text-orange-300',
      };
    case 'good':
      return {
        badge: 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40',
        bar: 'bg-amber-400',
        scoreText: 'text-amber-300',
      };
    case 'moderate':
      return {
        badge: 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/35',
        bar: 'bg-sky-400',
        scoreText: 'text-sky-300',
      };
    case 'low':
      return {
        badge: 'bg-slate-700/70 text-slate-300 ring-1 ring-slate-600/70',
        bar: 'bg-slate-400',
        scoreText: 'text-slate-300',
      };
    default:
      return {
        badge: 'bg-slate-800 text-slate-400 ring-1 ring-slate-700',
        bar: 'bg-slate-500',
        scoreText: 'text-slate-400',
      };
  }
}

function DayTimelineBar({ astro, timeZone }: { astro: AstroSummary; timeZone?: string }) {
  const toPct = (d: Date | null) => {
    if (!d) return null;
    return Math.max(0, Math.min(100, (getHourInZone(d, timeZone) / 24) * 100));
  };

  const bMStart = toPct(astro.blueHourMorningStart);
  const sunrise = toPct(astro.sunrise);
  const gMEnd = toPct(astro.goldenHourMorningEnd);
  const gEStart = toPct(astro.goldenHourEveningStart);
  const sunset = toPct(astro.sunset);
  const bEEnd = toPct(astro.blueHourEveningEnd);

  return (
    <div className="space-y-1">
      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#090E1B] ring-1 ring-slate-800">
        {bMStart !== null && sunrise !== null && (
          <div
            className="absolute inset-y-0 bg-sky-500/65"
            style={{ left: `${bMStart}%`, width: `${Math.max(1, sunrise - bMStart)}%` }}
          />
        )}
        {sunrise !== null && gMEnd !== null && (
          <div
            className="absolute inset-y-0 bg-amber-400/80"
            style={{ left: `${sunrise}%`, width: `${Math.max(1, gMEnd - sunrise)}%` }}
          />
        )}
        {gMEnd !== null && gEStart !== null && gEStart > gMEnd && (
          <div
            className="absolute inset-y-0 bg-slate-300/22"
            style={{ left: `${gMEnd}%`, width: `${gEStart - gMEnd}%` }}
          />
        )}
        {gEStart !== null && sunset !== null && (
          <div
            className="absolute inset-y-0 bg-orange-400/85"
            style={{ left: `${gEStart}%`, width: `${Math.max(1, sunset - gEStart)}%` }}
          />
        )}
        {sunset !== null && bEEnd !== null && (
          <div
            className="absolute inset-y-0 bg-sky-500/65"
            style={{ left: `${sunset}%`, width: `${Math.max(1, bEEnd - sunset)}%` }}
          />
        )}
      </div>
      <div className="font-mono-num flex justify-between text-[10px] text-slate-500">
        <span>00:00</span>
        <span>06:00</span>
        <span>12:00</span>
        <span>18:00</span>
        <span>24:00</span>
      </div>
    </div>
  );
}

export function SpotBottomDrawer({
  point,
  savedSpot,
  selectedDate,
  onChangeDate,
  astro,
  timeZone,
  timezoneLabel,
  weather,
  weatherLoading,
  weatherError,
  onRetryWeather,
  isOnline,
  onClose,
  onOpenSaveEditor,
}: SpotBottomDrawerProps) {
  const [expanded, setExpanded] = useState(false);
  const [inspectedHour, setInspectedHour] = useState<number | null>(null);
  const [bortleLevel, setBortleLevel] = useState<number | null>(null);
  const [bortleMode, setBortleMode] = useState<BortleMode>('loading');
  const dragStartYRef = useRef<number | null>(null);

  // Automatically sample NASA VIIRS Black Marble 9x9 neighborhood pixels on coordinate change
  useEffect(() => {
    let cancelled = false;
    setBortleMode('loading');
    setBortleLevel(null);

    estimateBortleFromNasaTile(point.lat, point.lng).then((res) => {
      if (cancelled) return;
      if (res.status === 'ok' && res.bortle !== null) {
        setBortleLevel(res.bortle);
        setBortleMode('auto');
      } else {
        setBortleLevel(null);
        setBortleMode('failed');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [point.lat, point.lng]);

  const handleManualBortleChange = (level: number) => {
    setBortleLevel(level);
    setBortleMode('manual');
  };

  const todayKey = useMemo(() => getTodayDateKey(timeZone), [timeZone]);
  const tomorrowKey = useMemo(() => shiftDateKey(todayKey, 1), [todayKey]);
  const dayAfterKey = useMemo(() => shiftDateKey(todayKey, 2), [todayKey]);

  const stargazingGuide = useMemo(
    () =>
      calculateStargazingGuide({
        lat: point.lat,
        lng: point.lng,
        selectedDate,
        astro,
        weather,
        bortle: bortleLevel,
        timeZone,
      }),
    [point.lat, point.lng, selectedDate, astro, weather, bortleLevel, timeZone],
  );

  const dayHours: HourlyWeatherPoint[] = useMemo(() => {
    if (!weather) return [];
    return weather.hourly.filter((h) => h.dateKey === selectedDate);
  }, [weather, selectedDate]);

  const sunsetHourDefault = useMemo(() => {
    if (astro.sunset) {
      return Math.min(23, Math.max(0, Math.round(getHourInZone(astro.sunset, timeZone))));
    }
    return 18;
  }, [astro.sunset, timeZone]);

  const activeHourPoint: HourlyWeatherPoint | null = useMemo(() => {
    if (dayHours.length === 0) return null;
    const targetH = inspectedHour ?? sunsetHourDefault;
    return (
      dayHours.find((h) => h.hour === targetH) ??
      dayHours.reduce((prev, curr) =>
        Math.abs(curr.hour - targetH) < Math.abs(prev.hour - targetH) ? curr : prev,
      )
    );
  }, [dayHours, inspectedHour, sunsetHourDefault]);

  const sunsetGlow = useMemo(
    () => calculateSunsetGlow(dayHours, astro.sunset, timeZone),
    [dayHours, astro.sunset, timeZone],
  );

  // Nighttime dew risk check across 20:00–23:00 on selected day if active hour isn't high risk
  const nightMaxDewRisk = useMemo(() => {
    const nightPts = dayHours.filter((h) => h.hour >= 20 || h.hour <= 4);
    if (nightPts.length === 0) return null;
    return nightPts.reduce((worst, curr) => (curr.dewSpread < worst.dewSpread ? curr : worst));
  }, [dayHours]);

  const handleTouchStart = (e: React.TouchEvent) => {
    dragStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (dragStartYRef.current === null) return;
    const deltaY = e.changedTouches[0].clientY - dragStartYRef.current;
    dragStartYRef.current = null;
    if (deltaY < -36) {
      setExpanded(true);
    } else if (deltaY > 44) {
      if (expanded) setExpanded(false);
      else onClose();
    }
  };

  const title = savedSpot?.name || point.label || '选定踩点位置';
  const latStr = `${Math.abs(point.lat).toFixed(4)}°${point.lat >= 0 ? 'N' : 'S'}`;
  const lngStr = `${Math.abs(point.lng).toFixed(4)}°${point.lng >= 0 ? 'E' : 'W'}`;

  return (
    <section
      id="spot-bottom-drawer"
      aria-label="点位摄影信息抽屉"
      className={`fixed inset-x-0 bottom-0 z-30 mx-auto flex w-full max-w-2xl flex-col rounded-t-3xl border-t border-x border-slate-400/18 bg-[#0C1220]/96 shadow-[0_-18px_50px_rgba(0,0,0,0.72)] backdrop-blur-2xl transition-all duration-300 ease-out ${
        expanded ? 'h-[86dvh]' : 'h-[58dvh] sm:h-[62dvh]'
      }`}
    >
      {/* Drag Handle */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onClick={() => setExpanded((v) => !v)}
        className="flex shrink-0 cursor-pointer flex-col items-center pt-2.5 pb-1.5 select-none"
        title={expanded ? '收起抽屉高度' : '展开查看更多数据'}
      >
        <div className="h-1 w-11 rounded-full bg-slate-600/80" />
      </div>

      {/* Fixed Drawer Header */}
      <div className="shrink-0 border-b border-slate-800/85 px-4 pb-3 sm:px-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-semibold text-slate-100 sm:text-lg">
                {title}
              </h2>
              {savedSpot && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                  style={{
                    color: CATEGORY_META[savedSpot.category].color,
                    backgroundColor: CATEGORY_META[savedSpot.category].bg,
                    border: `1px solid ${CATEGORY_META[savedSpot.category].border}`,
                  }}
                >
                  {CATEGORY_META[savedSpot.category].emoji} {savedSpot.category}
                </span>
              )}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
              <span className="font-mono-num">
                {latStr}, {lngStr}
              </span>
              {weather && (
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <Mountain className="h-3 w-3 text-slate-400" />
                  <span className="font-mono-num">{weather.elevation}m</span>
                </span>
              )}
              <span className="rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] text-slate-400">
                {timezoneLabel}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              id="btn-save-current-spot"
              type="button"
              onClick={onOpenSaveEditor}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                savedSpot
                  ? 'border border-amber-400/40 bg-amber-500/18 text-amber-300 hover:bg-amber-500/25'
                  : 'border border-slate-700 bg-slate-800/80 text-slate-200 hover:border-amber-400/40 hover:text-amber-300'
              }`}
            >
              {savedSpot ? (
                <>
                  <BookmarkCheck className="h-3.5 w-3.5" />
                  <span>编辑机位</span>
                </>
              ) : (
                <>
                  <Bookmark className="h-3.5 w-3.5" />
                  <span>收藏机位</span>
                </>
              )}
            </button>
            <button
              id="btn-close-drawer"
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/80 text-slate-400 transition hover:text-slate-100"
              aria-label="关闭信息抽屉"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Saved Spot Notes Strip */}
        {savedSpot?.notes && (
          <div className="mt-2 rounded-xl border border-slate-700/60 bg-slate-900/70 px-3 py-2 text-xs text-slate-300">
            <span className="mr-1.5 font-medium text-amber-300/90">机位备注:</span>
            {savedSpot.notes}
          </div>
        )}

        {/* Date Selector Row */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {[
              { key: todayKey, label: '今天' },
              { key: tomorrowKey, label: '明天' },
              { key: dayAfterKey, label: '后天' },
            ].map((pill) => {
              const active = selectedDate === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => {
                    onChangeDate(pill.key);
                    setInspectedHour(null);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40'
                      : 'bg-slate-800/70 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onChangeDate(shiftDateKey(selectedDate, -1));
                setInspectedHour(null);
              }}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-800/80 text-slate-300 hover:bg-slate-700"
              aria-label="前一天"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <label className="relative flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-xs text-slate-200">
              <Calendar className="h-3.5 w-3.5 text-amber-400" />
              <input
                id="drawer-date-input"
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) {
                    onChangeDate(e.target.value);
                    setInspectedHour(null);
                  }
                }}
                className="font-mono-num bg-transparent text-xs text-slate-100 focus:outline-none [color-scheme:dark]"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                onChangeDate(shiftDateKey(selectedDate, 1));
                setInspectedHour(null);
              }}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-800/80 text-slate-300 hover:bg-slate-700"
              aria-label="后一天"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="night-scroll pb-safe flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-5">
        {/* HERO SECTION: 拍星指南（成片评级 + 推荐拍什么星） */}
        <StargazingGuideCard
          guide={stargazingGuide}
          bortle={bortleLevel}
          bortleMode={bortleMode}
          onChangeBortle={handleManualBortleChange}
        />

        {/* SECTION 1: 天文与光影 (SunCalc) */}
        <section id="section-astro" className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-300 uppercase">
              <Sun className="h-3.5 w-3.5 text-amber-400" />
              <span>天文与光影</span>
            </h3>
            <span className="text-[11px] text-slate-500">SunCalc 本地计算 · 离线可用</span>
          </div>

          {/* 24h Light Strip */}
          <DayTimelineBar astro={astro} timeZone={timeZone} />

          {/* Astronomical Twilight / Milky Way Full Dark Window */}
          <div
            id="astro-dark-window-card"
            className="rounded-2xl border border-sky-400/20 bg-[#101A2F]/90 p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-sky-400" />
                <span className="text-xs font-semibold text-sky-200">
                  银河 / 星空全黑窗口（天文暮光）
                </span>
              </div>
              {astro.astroDarkDurationMinutes && (
                <span className="font-mono-num rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                  共 {formatDuration(astro.astroDarkDurationMinutes)}
                </span>
              )}
            </div>

            {astro.astroDarkNote ? (
              <p className="mt-2 text-xs text-slate-300">{astro.astroDarkNote}</p>
            ) : (
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <div className="font-mono-num text-lg font-semibold tracking-tight text-slate-100">
                  {formatTime(astro.astroDarkStart, timeZone)}
                  <span className="mx-2 text-xs font-normal text-slate-500">→ 次日</span>
                  {formatTime(astro.astroDarkEnd, timeZone)}
                </div>
                <span className="text-[11px] text-slate-400">太阳低于 -18°</span>
              </div>
            )}
          </div>

          {/* Sunrise / Sunset / Golden / Blue Hours Grid */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800/90 bg-[#131C2E]/85 p-2.5">
              <div className="flex items-center gap-1 text-[11px] text-slate-400">
                <Sunrise className="h-3.5 w-3.5 text-amber-400" />
                <span>日出</span>
              </div>
              <div id="astro-sunrise" className="font-mono-num mt-1 text-base font-semibold text-slate-100">
                {formatTime(astro.sunrise, timeZone)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-[#131C2E]/85 p-2.5">
              <div className="flex items-center gap-1 text-[11px] text-slate-400">
                <Sunset className="h-3.5 w-3.5 text-orange-400" />
                <span>日落</span>
              </div>
              <div id="astro-sunset" className="font-mono-num mt-1 text-base font-semibold text-slate-100">
                {formatTime(astro.sunset, timeZone)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-[#131C2E]/85 p-2.5">
              <div className="text-[11px] text-amber-300/90">晨黄金时刻</div>
              <div className="font-mono-num mt-1 text-xs font-medium text-slate-200">
                {formatTime(astro.goldenHourMorningStart, timeZone)} –{' '}
                {formatTime(astro.goldenHourMorningEnd, timeZone)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-[#131C2E]/85 p-2.5">
              <div className="text-[11px] text-orange-300/90">暮黄金时刻</div>
              <div className="font-mono-num mt-1 text-xs font-medium text-slate-200">
                {formatTime(astro.goldenHourEveningStart, timeZone)} –{' '}
                {formatTime(astro.goldenHourEveningEnd, timeZone)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-[#131C2E]/85 p-2.5">
              <div className="text-[11px] text-sky-300/90">晨蓝调时刻</div>
              <div className="font-mono-num mt-1 text-xs font-medium text-slate-200">
                {formatTime(astro.blueHourMorningStart, timeZone)} –{' '}
                {formatTime(astro.blueHourMorningEnd, timeZone)}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-[#131C2E]/85 p-2.5">
              <div className="text-[11px] text-sky-300/90">暮蓝调时刻</div>
              <div className="font-mono-num mt-1 text-xs font-medium text-slate-200">
                {formatTime(astro.blueHourEveningStart, timeZone)} –{' '}
                {formatTime(astro.blueHourEveningEnd, timeZone)}
              </div>
            </div>
          </div>

          {/* Moon Phase & Moonrise / Moonset */}
          <div
            id="astro-moon-card"
            className="flex items-center gap-3 rounded-2xl border border-slate-800/90 bg-[#131C2E]/85 p-3"
          >
            <MoonPhaseSvg phase={astro.moonPhaseValue} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-100">{astro.moonPhaseName}</span>
                <span className="font-mono-num rounded-md bg-amber-500/15 px-1.5 py-0.5 text-xs font-medium text-amber-200">
                  照明 {astro.moonIlluminationPct}%
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">{astro.moonDarkSkyTip}</p>
              {astro.moonNote && (
                <p className="mt-0.5 text-[11px] text-slate-500">{astro.moonNote}</p>
              )}
            </div>
            <div className="shrink-0 space-y-1 text-right text-xs">
              <div className="flex items-center justify-end gap-1 text-slate-400">
                <Moon className="h-3 w-3 text-amber-200" />
                <span>月出</span>
                <span className="font-mono-num font-medium text-slate-200">
                  {formatTime(astro.moonrise, timeZone)}
                </span>
              </div>
              <div className="flex items-center justify-end gap-1 text-slate-400">
                <span>月落</span>
                <span className="font-mono-num font-medium text-slate-200">
                  {formatTime(astro.moonset, timeZone)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: 观星天气与晚霞概率 (Open-Meteo) */}
        <section id="section-weather" className="space-y-3 border-t border-slate-800/80 pt-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-slate-300 uppercase">
              <Cloud className="h-3.5 w-3.5 text-sky-400" />
              <span>观星天气与晚霞概率</span>
            </h3>
            <span className="text-[11px] text-slate-500">Open-Meteo 未来 3 天逐小时</span>
          </div>

          {weatherLoading && (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-[#131C2E]/70 py-8 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
              <span>正在拉取 Open-Meteo 分层云量与气象数据…</span>
            </div>
          )}

          {!weatherLoading && weatherError && (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-slate-800 bg-[#131C2E]/70 px-4 py-6 text-center">
              <p className="text-xs text-slate-400">
                {!isOnline
                  ? '当前无网络连接，气象数据暂不可用（天文时间与曝光计算器仍可离线使用）'
                  : weatherError}
              </p>
              {isOnline && (
                <button
                  type="button"
                  onClick={onRetryWeather}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>重新加载</span>
                </button>
              )}
            </div>
          )}

          {!weatherLoading && !weatherError && weather && dayHours.length === 0 && (
            <div className="rounded-2xl border border-slate-800 bg-[#131C2E]/70 px-4 py-5 text-center text-xs text-slate-400">
              Open-Meteo 免费逐小时预报仅覆盖未来 3 天（{todayKey} 至 {dayAfterKey}）。
              <br />
              当前所选日期 <span className="font-mono-num text-slate-200">{selectedDate}</span> 仅展示本地 SunCalc 天文数据。
            </div>
          )}

          {!weatherLoading && !weatherError && weather && dayHours.length > 0 && (
            <>
              {/* Sunset Glow Assessment Card */}
              {sunsetGlow && (
                <div
                  id="sunset-glow-card"
                  className="rounded-2xl border border-slate-800/90 bg-[#131C2E]/90 p-3.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <Flame className="h-4 w-4 text-orange-400" />
                        <span className="text-xs font-semibold text-slate-200">
                          晚霞（火烧云）出现概率
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        基于日落前后 1 小时（<span className="font-mono-num">{sunsetGlow.windowLabel}</span>）云层与能见度评估
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-right">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${getGlowStyle(sunsetGlow.tier).badge}`}
                      >
                        {sunsetGlow.label}
                      </span>
                      <span
                        id="sunset-glow-score"
                        className={`font-mono-num text-2xl font-bold leading-none ${getGlowStyle(sunsetGlow.tier).scoreText}`}
                      >
                        {sunsetGlow.score}%
                      </span>
                    </div>
                  </div>

                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-900">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${getGlowStyle(sunsetGlow.tier).bar}`}
                      style={{ width: `${sunsetGlow.score}%` }}
                    />
                  </div>

                  <p id="sunset-glow-reason" className="mt-2.5 text-xs leading-relaxed text-slate-300">
                    {sunsetGlow.reason}
                  </p>
                </div>
              )}

              {/* Hourly Cloud Layers Breakdown + Interactive 24h Bar Chart */}
              {activeHourPoint && (
                <div className="rounded-2xl border border-slate-800/90 bg-[#131C2E]/85 p-3.5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-200">
                      分云层监测 ·{' '}
                      <span className="font-mono-num text-amber-300">
                        {activeHourPoint.hourLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {[
                        { label: '日落时刻', hour: sunsetHourDefault },
                        { label: '星空 22:00', hour: 22 },
                        { label: '午夜 02:00', hour: 2 },
                      ].map((preset) => {
                        const isSelected = activeHourPoint.hour === preset.hour;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => setInspectedHour(preset.hour)}
                            className={`rounded-lg px-2 py-0.5 text-[11px] transition ${
                              isSelected
                                ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/35'
                                : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Three Cloud Layer Progress Bars */}
                  <div className="space-y-2.5">
                    {[
                      {
                        label: '高云 (High)',
                        hint: '卷云 · 30–80% 易染晚霞',
                        value: activeHourPoint.cloudHigh,
                        barColor: 'bg-sky-400',
                      },
                      {
                        label: '中云 (Mid)',
                        hint: '高积云 · 适中易出火烧云',
                        value: activeHourPoint.cloudMid,
                        barColor: 'bg-amber-400',
                      },
                      {
                        label: '低云 (Low)',
                        hint: '层云/雾 · <30% 不挡地平线',
                        value: activeHourPoint.cloudLow,
                        barColor:
                          activeHourPoint.cloudLow >= 30 ? 'bg-orange-500' : 'bg-emerald-400',
                      },
                    ].map((layer) => (
                      <div key={layer.label} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-200">{layer.label}</span>
                            <span className="text-[11px] text-slate-500">{layer.hint}</span>
                          </div>
                          <span className="font-mono-num font-semibold text-slate-100">
                            {layer.value}%
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-900/90">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${layer.barColor}`}
                            style={{ width: `${layer.value}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Interactive 24h Total Cloud Timeline */}
                  <div className="pt-1">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
                      <span>24 小时总云量趋势（点击柱条切换查看时段）</span>
                      <span className="font-mono-num">总云量 {activeHourPoint.cloudTotal}%</span>
                    </div>
                    <div className="flex h-16 items-end gap-1 rounded-xl bg-[#0A0F1C] px-2 pt-2 pb-1">
                      {dayHours.map((pt) => {
                        const isSelected = pt.hour === activeHourPoint.hour;
                        const isSunset = pt.hour === sunsetHourDefault;
                        const heightPct = Math.max(8, pt.cloudTotal);
                        return (
                          <button
                            key={pt.isoTime}
                            type="button"
                            onClick={() => setInspectedHour(pt.hour)}
                            className="group relative flex h-full flex-1 flex-col items-center justify-end"
                            title={`${pt.hourLabel} · 总云量 ${pt.cloudTotal}% (高${pt.cloudHigh}% 中${pt.cloudMid}% 低${pt.cloudLow}%)`}
                          >
                            <div
                              className={`w-full rounded-t-sm transition-all ${
                                isSelected
                                  ? 'bg-amber-400'
                                  : isSunset
                                    ? 'bg-orange-400/70'
                                    : pt.cloudTotal <= 25
                                      ? 'bg-emerald-400/50 group-hover:bg-emerald-400/80'
                                      : 'bg-sky-400/40 group-hover:bg-sky-400/70'
                              }`}
                              style={{ height: `${heightPct}%` }}
                            />
                          </button>
                        );
                      })}
                    </div>
                    <div className="font-mono-num mt-1 flex justify-between px-1 text-[10px] text-slate-500">
                      <span>00h</span>
                      <span>06h</span>
                      <span>12h</span>
                      <span>18h</span>
                      <span>23h</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Auxiliary Meteorology + Lens Dew Warning */}
              {activeHourPoint && (
                <div className="space-y-2.5">
                  {/* Dew Warning Banner */}
                  {activeHourPoint.dewRisk === 'high' ? (
                    <div
                      id="dew-warning-banner"
                      className="flex items-start gap-2.5 rounded-2xl border border-orange-500/40 bg-orange-500/12 p-3 text-xs text-orange-200"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-orange-400" />
                      <div>
                        <div className="font-semibold text-orange-300">镜头易结露提醒</div>
                        <p className="mt-0.5 text-orange-200/90">
                          {activeHourPoint.hourLabel} 气温（{activeHourPoint.temperature}°C）非常接近露点（
                          {activeHourPoint.dewPoint}°C），温露差仅{' '}
                          <span className="font-mono-num font-semibold">
                            {activeHourPoint.dewSpread}°C
                          </span>
                          ，长时间曝光极易起雾结露，请备好镜头除雾加热带。
                        </p>
                      </div>
                    </div>
                  ) : activeHourPoint.dewRisk === 'medium' ? (
                    <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      <div>
                        <span className="font-semibold text-amber-300">轻微结露风险：</span>
                        温露差 <span className="font-mono-num">{activeHourPoint.dewSpread}°C</span>，湿度{' '}
                        <span className="font-mono-num">{activeHourPoint.humidity}%</span>，建议随身携带镜头加热带或干燥布。
                      </div>
                    </div>
                  ) : nightMaxDewRisk && nightMaxDewRisk.dewRisk === 'high' ? (
                    <div className="flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      <div>
                        <span className="font-semibold text-amber-300">夜间结露预警：</span>
                        当日 <span className="font-mono-num">{nightMaxDewRisk.hourLabel}</span> 温露差将降至{' '}
                        <span className="font-mono-num">{nightMaxDewRisk.dewSpread}°C</span>，深夜拍星请注意镜头防结露。
                      </div>
                    </div>
                  ) : null}

                  {/* 4-column Meteo Metrics */}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-800/90 bg-[#131C2E]/85 p-2.5">
                      <div className="flex items-center gap-1 text-[11px] text-slate-400">
                        <Thermometer className="h-3.5 w-3.5 text-amber-400" />
                        <span>气温 / 露点</span>
                      </div>
                      <div className="font-mono-num mt-1 text-sm font-semibold text-slate-100">
                        {activeHourPoint.temperature}°C
                        <span className="ml-1 text-xs font-normal text-slate-400">
                          / {activeHourPoint.dewPoint}°C
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-800/90 bg-[#131C2E]/85 p-2.5">
                      <div className="flex items-center gap-1 text-[11px] text-slate-400">
                        <Droplets className="h-3.5 w-3.5 text-sky-400" />
                        <span>相对湿度</span>
                      </div>
                      <div className="font-mono-num mt-1 text-sm font-semibold text-slate-100">
                        {activeHourPoint.humidity}%
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-800/90 bg-[#131C2E]/85 p-2.5">
                      <div className="flex items-center gap-1 text-[11px] text-slate-400">
                        <Wind className="h-3.5 w-3.5 text-emerald-400" />
                        <span>风速</span>
                      </div>
                      <div className="font-mono-num mt-1 text-sm font-semibold text-slate-100">
                        {activeHourPoint.windSpeedMs} m/s
                        <span className="ml-1 text-[11px] font-normal text-slate-500">
                          ({activeHourPoint.windSpeedKmh}km/h)
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-800/90 bg-[#131C2E]/85 p-2.5">
                      <div className="flex items-center gap-1 text-[11px] text-slate-400">
                        <Eye className="h-3.5 w-3.5 text-slate-300" />
                        <span>能见度</span>
                      </div>
                      <div className="font-mono-num mt-1 text-sm font-semibold text-slate-100">
                        {activeHourPoint.visibilityKm} km
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </section>
  );
}
