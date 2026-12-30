import * as SunCalc from 'suncalc';
import type { AstroSummary } from '../types';

function validDate(d: Date | undefined | null): Date | null {
  if (!d || Number.isNaN(d.getTime())) return null;
  return d;
}

/**
 * Estimate a spot's local timezone offline from WGS-84 coordinates so SunCalc
 * immediately shows local solar times even before Open-Meteo loads or offline.
 */
export function estimateLocationTimezone(
  lat: number,
  lng: number,
): { timeZone: string; utcOffsetSeconds: number; label: string } {
  // Greater China region uses unified UTC+8
  if (lat >= 18 && lat <= 54 && lng >= 73 && lng <= 135.5) {
    return {
      timeZone: 'Asia/Shanghai',
      utcOffsetSeconds: 8 * 3600,
      label: 'GMT+8 · 离线估算',
    };
  }
  const offsetHours = Math.max(-12, Math.min(14, Math.round(lng / 15)));
  // Note: IANA Etc/GMT signs are inverted (UTC+8 => Etc/GMT-8)
  const etcZone =
    offsetHours === 0
      ? 'UTC'
      : offsetHours > 0
        ? `Etc/GMT-${offsetHours}`
        : `Etc/GMT+${Math.abs(offsetHours)}`;
  const sign = offsetHours >= 0 ? '+' : '';
  return {
    timeZone: etcZone,
    utcOffsetSeconds: offsetHours * 3600,
    label: `GMT${sign}${offsetHours} · 离线估算`,
  };
}

export function getTodayDateKey(timeZone?: string): string {
  const now = new Date();
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(now);
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      const d = parts.find((p) => p.type === 'day')?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    } catch {
      // Fallback to device local date
    }
  }
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function formatTime(date: Date | null, timeZone?: string): string {
  if (!date || Number.isNaN(date.getTime())) return '--:--';
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      ...(timeZone ? { timeZone } : {}),
    }).format(date);
  } catch {
    return date.toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }
}

export function formatDuration(minutes: number | null): string {
  if (minutes === null || minutes <= 0) return '--';
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}分钟`;
  return `${h}小时${m > 0 ? `${m}分` : ''}`;
}

export function getDateKeyInZone(date: Date, timeZone?: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      ...(timeZone ? { timeZone } : {}),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getHourInZone(date: Date, timeZone?: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      ...(timeZone ? { timeZone } : {}),
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    return (h === 24 ? 0 : h) + m / 60;
  } catch {
    return date.getHours() + date.getMinutes() / 60;
  }
}

function getMoonPhaseMeta(phase: number): { name: string; tip: string } {
  if (phase < 0.04 || phase >= 0.96) {
    return { name: '新月', tip: '几乎无月光干扰，极佳银河窗口' };
  }
  if (phase < 0.22) {
    return { name: '蛾眉月', tip: '月光微弱且早落，利于拍摄深空与银河' };
  }
  if (phase < 0.28) {
    return { name: '上弦月', tip: '前半夜有月光，下半夜适合银河拍摄' };
  }
  if (phase < 0.46) {
    return { name: '盈凸月', tip: '月光较亮，适合拍月光照亮前景的星野' };
  }
  if (phase < 0.54) {
    return { name: '满月', tip: '月光强烈，银河对比度低，可拍月光地景' };
  }
  if (phase < 0.72) {
    return { name: '亏凸月', tip: '月出较晚，可抓紧前半夜全黑窗口' };
  }
  if (phase < 0.78) {
    return { name: '下弦月', tip: '上半夜无月光干扰，适合拍摄银河' };
  }
  return { name: '残月', tip: '黎明前升起，整夜大部分时间暗空极佳' };
}

/**
 * Compute SunCalc v2 astronomical summary for a calendar dateKey (YYYY-MM-DD)
 * at any WGS-84 location (lat, lng). Works 100% locally offline.
 */
export function calculateAstroSummary(
  lat: number,
  lng: number,
  dateKey: string,
  utcOffsetSeconds?: number,
): AstroSummary {
  const [y, m, d] = dateKey.split('-').map(Number);

  // Determine UTC offset in minutes (positive east of UTC)
  // Prefer Open-Meteo's exact IANA utc_offset_seconds; offline fallback uses device timezone offset
  const utcOffsetMin =
    typeof utcOffsetSeconds === 'number'
      ? Math.round(utcOffsetSeconds / 60)
      : -new Date().getTimezoneOffset();

  // Midday of the target civil dateKey in the target timezone
  const localNoonUtcMs = Date.UTC(y, m - 1, d, 12, 0, 0) - utcOffsetMin * 60_000;
  const noonDate = new Date(localNoonUtcMs);
  const nextNoonDate = new Date(localNoonUtcMs + 86_400_000);

  const times = SunCalc.getTimes(noonDate, lat, lng, 0, utcOffsetMin);
  const nextTimes = SunCalc.getTimes(nextNoonDate, lat, lng, 0, utcOffsetMin);

  const sunrise = validDate(times.sunrise);
  const sunset = validDate(times.sunset);

  // Golden hour: sunrise -> goldenHourEnd (morning), goldenHour -> sunset (evening)
  const goldenHourMorningStart = sunrise;
  const goldenHourMorningEnd = validDate(times.goldenHourEnd);
  const goldenHourEveningStart = validDate(times.goldenHour);
  const goldenHourEveningEnd = sunset;

  // Blue hour: civil dawn -> sunrise (morning), sunset -> civil dusk (evening)
  const blueHourMorningStart = validDate(times.dawn);
  const blueHourMorningEnd = sunrise;
  const blueHourEveningStart = sunset;
  const blueHourEveningEnd = validDate(times.dusk);

  // Tonight's full astronomical darkness: tonight's `night` (-18 deg evening) to tomorrow's `nightEnd` (-18 deg morning)
  const astroDarkStart = validDate(times.night);
  const astroDarkEnd = validDate(nextTimes.nightEnd);

  let astroDarkDurationMinutes: number | null = null;
  let astroDarkNote: string | undefined;

  if (astroDarkStart && astroDarkEnd) {
    const diffMin = Math.round((astroDarkEnd.getTime() - astroDarkStart.getTime()) / 60_000);
    if (diffMin > 0 && diffMin < 24 * 60) {
      astroDarkDurationMinutes = diffMin;
    }
  } else {
    // SunCalc v2 getPosition returns altitude directly in degrees
    const midnightPos = SunCalc.getPosition(new Date(localNoonUtcMs + 12 * 3600_000), lat, lng);
    if (midnightPos.altitude < -18) {
      astroDarkNote = '极夜期间，全天处于天文暗空';
      astroDarkDurationMinutes = 24 * 60;
    } else {
      astroDarkNote = '白夜/高纬夏至季，太阳未降至 -18° 以下，无完全天文全黑窗口';
    }
  }

  // Evaluate moon illumination at local evening (~22:00 local time)
  const eveningRef = astroDarkStart ?? sunset ?? new Date(localNoonUtcMs + 10 * 3600_000);
  const moonIllum = SunCalc.getMoonIllumination(eveningRef);
  const moonIlluminationPct = Math.round(moonIllum.fraction * 100);
  const phaseMeta = getMoonPhaseMeta(moonIllum.phase);

  // SunCalc v2 getMoonTimes supports civil day directly via utcOffset (minutes east of UTC)
  const mt = SunCalc.getMoonTimes(noonDate, lat, lng, utcOffsetMin);
  const moonrise = validDate(mt.rise);
  const moonset = validDate(mt.set);

  let moonNote: string | undefined;
  if (mt.alwaysUp) moonNote = '当日月亮全天在地平线以上';
  else if (mt.alwaysDown) moonNote = '当日月亮全天在地平线以下';
  else if (!moonrise && moonset) moonNote = '当日无月出（次日凌晨升起）';
  else if (moonrise && !moonset) moonNote = '当日无月落（次日落下）';

  return {
    dateKey,
    sunrise,
    sunset,
    goldenHourMorningStart,
    goldenHourMorningEnd,
    goldenHourEveningStart,
    goldenHourEveningEnd,
    blueHourMorningStart,
    blueHourMorningEnd,
    blueHourEveningStart,
    blueHourEveningEnd,
    astroDarkStart,
    astroDarkEnd,
    astroDarkDurationMinutes,
    astroDarkNote,
    moonIlluminationPct,
    moonPhaseValue: moonIllum.phase,
    moonPhaseName: phaseMeta.name,
    moonDarkSkyTip: phaseMeta.tip,
    moonrise,
    moonset,
    moonNote,
  };
}
