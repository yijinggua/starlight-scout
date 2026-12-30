import type {
  DewRiskLevel,
  GlowTier,
  HourlyWeatherPoint,
  SunsetGlowAssessment,
  WeatherData,
} from '../types';
import { getHourInZone } from './astro';

interface OpenMeteoResponse {
  latitude: number;
  longitude: number;
  elevation: number;
  timezone: string;
  timezone_abbreviation: string;
  utc_offset_seconds: number;
  hourly: {
    time: string[];
    temperature_2m: number[];
    relative_humidity_2m: number[];
    dew_point_2m: number[];
    cloud_cover: number[];
    cloud_cover_low: number[];
    cloud_cover_mid: number[];
    cloud_cover_high: number[];
    visibility: number[];
    wind_speed_10m: number[];
  };
}

const weatherMemoryCache = new Map<string, WeatherData>();
const CACHE_TTL_MS = 15 * 60 * 1000;
const WEATHER_STORAGE_PREFIX = 'starlight_weather_v1_';

function cacheKey(lat: number, lng: number): string {
  return `${lat.toFixed(2)},${lng.toFixed(2)}`;
}

function readCachedWeather(key: string): WeatherData | null {
  const mem = weatherMemoryCache.get(key);
  if (mem && Date.now() - mem.fetchedAt < CACHE_TTL_MS) {
    return mem;
  }
  try {
    const raw = localStorage.getItem(WEATHER_STORAGE_PREFIX + key);
    if (!raw) return null;
    const parsed: WeatherData = JSON.parse(raw);
    if (parsed && Date.now() - parsed.fetchedAt < CACHE_TTL_MS) {
      weatherMemoryCache.set(key, parsed);
      return parsed;
    }
  } catch {
    // ignore storage read errors
  }
  return null;
}

function writeCachedWeather(key: string, data: WeatherData): void {
  weatherMemoryCache.set(key, data);
  try {
    localStorage.setItem(WEATHER_STORAGE_PREFIX + key, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

function classifyDewRisk(temp: number, dewPoint: number, humidity: number): DewRiskLevel {
  const spread = temp - dewPoint;
  if (spread <= 2.2 || (spread <= 3.0 && humidity >= 88)) return 'high';
  if (spread <= 4.2 || humidity >= 80) return 'medium';
  return 'low';
}

export async function fetchOpenMeteoWeather(
  lat: number,
  lng: number,
  signal?: AbortSignal,
): Promise<WeatherData> {
  const key = cacheKey(lat, lng);
  const cached = readCachedWeather(key);
  if (cached) {
    return cached;
  }

  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lng.toFixed(4),
    hourly: [
      'temperature_2m',
      'relative_humidity_2m',
      'dew_point_2m',
      'cloud_cover',
      'cloud_cover_low',
      'cloud_cover_mid',
      'cloud_cover_high',
      'visibility',
      'wind_speed_10m',
    ].join(','),
    forecast_days: '3',
    timezone: 'auto',
  });

  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const timeoutController = new AbortController();
  const timeoutId = window.setTimeout(() => timeoutController.abort(), 10_000);
  const onExternalAbort = () => timeoutController.abort();
  signal?.addEventListener('abort', onExternalAbort, { once: true });

  let response: Response;
  try {
    response = await fetch(url, { signal: timeoutController.signal });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new Error('Open-Meteo 响应超时或网络异常，请点击重试');
  } finally {
    window.clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onExternalAbort);
  }

  if (!response.ok) {
    throw new Error(`Open-Meteo 请求失败 (HTTP ${response.status})`);
  }

  const raw: OpenMeteoResponse = await response.json();
  const h = raw.hourly;

  const hourly: HourlyWeatherPoint[] = h.time.map((isoTime, idx) => {
    const [dateKey, timePart = '00:00'] = isoTime.split('T');
    const hour = Number(timePart.slice(0, 2));
    const temperature = Number((h.temperature_2m[idx] ?? 0).toFixed(1));
    const humidity = Math.round(h.relative_humidity_2m[idx] ?? 0);
    const dewPoint = Number((h.dew_point_2m[idx] ?? 0).toFixed(1));
    const dewSpread = Number((temperature - dewPoint).toFixed(1));
    const visibilityMeters = h.visibility[idx] ?? 15000;
    const windSpeedKmh = Number((h.wind_speed_10m[idx] ?? 0).toFixed(1));

    return {
      isoTime,
      dateKey,
      hour,
      hourLabel: `${String(hour).padStart(2, '0')}:00`,
      temperature,
      humidity,
      dewPoint,
      dewSpread,
      dewRisk: classifyDewRisk(temperature, dewPoint, humidity),
      cloudTotal: Math.round(h.cloud_cover[idx] ?? 0),
      cloudLow: Math.round(h.cloud_cover_low[idx] ?? 0),
      cloudMid: Math.round(h.cloud_cover_mid[idx] ?? 0),
      cloudHigh: Math.round(h.cloud_cover_high[idx] ?? 0),
      visibilityKm: Number((visibilityMeters / 1000).toFixed(1)),
      windSpeedKmh,
      windSpeedMs: Number((windSpeedKmh / 3.6).toFixed(1)),
    };
  });

  const data: WeatherData = {
    latitude: raw.latitude,
    longitude: raw.longitude,
    elevation: Math.round(raw.elevation ?? 0),
    timezone: raw.timezone,
    timezoneAbbreviation: raw.timezone_abbreviation,
    utcOffsetSeconds: raw.utc_offset_seconds,
    hourly,
    fetchedAt: Date.now(),
  };

  writeCachedWeather(key, data);
  return data;
}

/**
 * Evaluate sunset glow (晚霞/火烧云) probability (0-100%) using hourly weather
 * within ±1 hour of sunset on the selected date.
 *
 * High score when:
 * - High/Mid cloud combined coverage is between 30% and 80%
 * - Low cloud coverage is < 30%
 * - Visibility is good (>= 12-15 km)
 */
export function calculateSunsetGlow(
  dayHours: HourlyWeatherPoint[],
  sunsetDate: Date | null,
  timeZone?: string,
): SunsetGlowAssessment | null {
  if (dayHours.length === 0) return null;

  const sunsetDecimalHour = sunsetDate ? getHourInZone(sunsetDate, timeZone) : 18;
  const centerHour = Math.round(sunsetDecimalHour);

  // Pick hours within ±1 hour around sunset
  const targetHours = dayHours.filter((pt) => Math.abs(pt.hour - sunsetDecimalHour) <= 1.25);
  const samples =
    targetHours.length > 0
      ? targetHours
      : dayHours.filter((pt) => Math.abs(pt.hour - centerHour) <= 1);

  const used = samples.length > 0 ? samples : [dayHours[Math.min(18, dayHours.length - 1)]];

  const avgHigh = Math.round(used.reduce((s, p) => s + p.cloudHigh, 0) / used.length);
  const avgMid = Math.round(used.reduce((s, p) => s + p.cloudMid, 0) / used.length);
  const avgLow = Math.round(used.reduce((s, p) => s + p.cloudLow, 0) / used.length);
  const avgVisibilityKm = Number(
    (used.reduce((s, p) => s + p.visibilityKm, 0) / used.length).toFixed(1),
  );

  // Effective upper cloud canvas (high + mid combined coverage)
  const upperCanvas = Math.round(100 * (1 - (1 - avgHigh / 100) * (1 - avgMid / 100)));

  // 1. Upper cloud canvas score (0-60)
  let upperScore: number;
  if (upperCanvas >= 30 && upperCanvas <= 80) {
    // Sweet spot around 55%, all 30-80% values score strongly (52-60)
    const distFromIdeal = Math.abs(upperCanvas - 55);
    upperScore = Math.round(60 - (distFromIdeal / 25) * 8);
  } else if (upperCanvas < 30) {
    // Too clear: lacks cloud canvas to catch sunset light
    upperScore = Math.round((upperCanvas / 30) * 46);
  } else {
    // Overcast >80%: too thick, blocks sunlight
    upperScore = Math.max(8, Math.round(52 - ((upperCanvas - 80) / 20) * 42));
  }

  // 2. Low cloud clearance score (0-25)
  let lowScore: number;
  if (avgLow < 30) {
    lowScore = Math.round(25 - (avgLow / 30) * 4);
  } else {
    lowScore = Math.max(0, Math.round(21 * (1 - (avgLow - 30) / 55)));
  }

  // 3. Visibility score (0-15)
  let visScore: number;
  if (avgVisibilityKm >= 15) {
    visScore = 15;
  } else if (avgVisibilityKm >= 8) {
    visScore = Math.round(8 + ((avgVisibilityKm - 8) / 7) * 7);
  } else {
    visScore = Math.max(0, Math.round((avgVisibilityKm / 8) * 8));
  }

  let rawScore = upperScore + lowScore + visScore;

  // Heavy low clouds block low-angle sunset light even when upper clouds are ideal
  if (avgLow >= 65) {
    rawScore = Math.round(rawScore * 0.45);
  } else if (avgLow >= 45) {
    rawScore = Math.round(rawScore * 0.72);
  }

  // Completely cloudless sky cannot produce fiery clouds
  if (upperCanvas < 8 && avgLow < 10) {
    rawScore = Math.min(rawScore, 15);
  }

  const score = Math.max(0, Math.min(100, rawScore));

  let label: string;
  let tier: GlowTier;
  if (score >= 80) {
    label = '极易出大片';
    tier = 'excellent';
  } else if (score >= 60) {
    label = '概率较高';
    tier = 'good';
  } else if (score >= 40) {
    label = '中等机会';
    tier = 'moderate';
  } else if (score >= 20) {
    label = '概率偏低';
    tier = 'low';
  } else {
    label = '基本无霞';
    tier = 'poor';
  }

  // Craft clear reason string
  let reason: string;
  if (upperCanvas >= 30 && upperCanvas <= 80 && avgLow < 30 && avgVisibilityKm >= 12) {
    reason = `中高层云量适中（中高云合成 ${upperCanvas}%），低云少（${avgLow}%）且能见度良好，易出火烧云`;
  } else if (avgLow >= 50) {
    reason = `低云占比过高（${avgLow}%），易遮挡地平线落日余晖，较难烧出通透晚霞`;
  } else if (upperCanvas < 15) {
    reason = `天空过于晴朗（高云 ${avgHigh}% / 中云 ${avgMid}%），缺乏反射云幕，更适合直接拍星空`;
  } else if (upperCanvas < 30) {
    reason = `中高云偏少（高云 ${avgHigh}% / 中云 ${avgMid}%），可能有局部淡霞，通透度较好`;
  } else if (upperCanvas > 80) {
    reason = `中高层云层偏厚（合成 ${upperCanvas}%），若地平线留有缝隙仍有机会出晚霞`;
  } else if (avgVisibilityKm < 8) {
    reason = `云层结构尚可，但能见度偏低（${avgVisibilityKm} km），霾或水汽可能削弱霞光色彩`;
  } else if (avgLow >= 30) {
    reason = `存在一定低云（${avgLow}%）可能部分遮挡低空光线，建议关注西方地平线云隙`;
  } else {
    reason = `中高云与低云条件中等，日落前可现场观察西方低空是否透光`;
  }

  const firstH = used[0].hourLabel;
  const lastH = used[used.length - 1].hourLabel;
  const windowLabel = firstH === lastH ? firstH : `${firstH}–${lastH}`;

  return {
    score,
    label,
    tier,
    reason,
    windowLabel,
    avgHigh,
    avgMid,
    avgLow,
    avgVisibilityKm,
  };
}
