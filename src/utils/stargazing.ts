import * as SunCalc from 'suncalc';
import type { AstroSummary, HourlyWeatherPoint, WeatherData } from '../types';
import { formatTime, getHourInZone, shiftDateKey } from './astro';

export type StargazingGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export interface SeasonalStarTarget {
  seasonLabel: string;
  targets: string[];
  highlight: string;
}

export interface StargazingGuideResult {
  grade: StargazingGrade;
  score: number;
  badgeTitle: string;
  reason: string;
  bortle: number;
  hasWeatherData: boolean;
  darkWindowCloud: {
    avgTotal: number;
    avgLow: number;
    avgMid: number;
    avgHigh: number;
  } | null;
  moonAnalysis: {
    illuminationPct: number;
    moonUpFraction: number;
    moonFreeMinutes: number;
    moonFreeWindowLabel: string | null;
    effectiveMoonImpact: number; // 0 - 100
  };
  advisories: Array<{
    type: 'cloud' | 'dew' | 'wind' | 'moon' | 'light';
    level: 'warn' | 'info';
    text: string;
  }>;
  seasonal: SeasonalStarTarget;
  recommendedSubjects: string[];
  shootingAdvice: string;
}

const BORTLE_PENALTY: Record<number, number> = {
  1: 0,
  2: 0,
  3: 4,
  4: 8,
  5: 15,
  6: 24,
  7: 33,
  8: 42,
  9: 50,
};

export const BORTLE_SHORT_DESC: Record<number, string> = {
  1: '极致暗空',
  2: '典型暗空',
  3: '乡村星空',
  4: '乡郊过渡',
  5: '郊区天空',
  6: '亮郊光害',
  7: '城郊过渡',
  8: '城市光害',
  9: '市中心',
};

/**
 * Sample SunCalc moon altitude every 20 minutes across the astronomical dark window
 * to determine exact moon-free duration and moonlight impact.
 */
function analyzeMoonInDarkWindow(
  lat: number,
  lng: number,
  astro: AstroSummary,
  timeZone?: string,
): StargazingGuideResult['moonAnalysis'] {
  const illum = astro.moonIlluminationPct;
  const start = astro.astroDarkStart;
  const end = astro.astroDarkEnd;

  if (!start || !end || end.getTime() <= start.getTime()) {
    return {
      illuminationPct: illum,
      moonUpFraction: illum > 5 ? 0.5 : 0,
      moonFreeMinutes: 0,
      moonFreeWindowLabel: null,
      effectiveMoonImpact: Math.round(illum * 0.5),
    };
  }

  const stepMs = 20 * 60 * 1000;
  const totalSteps = Math.max(1, Math.floor((end.getTime() - start.getTime()) / stepMs));
  let upCount = 0;
  let longestFreeStart: Date | null = null;
  let longestFreeEnd: Date | null = null;
  let currentFreeStart: Date | null = null;
  let longestFreeSteps = 0;
  let currentFreeSteps = 0;

  for (let i = 0; i <= totalSteps; i++) {
    const t = new Date(start.getTime() + i * stepMs);
    const pos = SunCalc.getMoonPosition(t, lat, lng);
    const isUp = pos.altitude > -1; // moon above horizon (including slight horizon glow)

    if (isUp) {
      upCount += 1;
      if (currentFreeSteps > longestFreeSteps) {
        longestFreeSteps = currentFreeSteps;
        longestFreeStart = currentFreeStart;
        longestFreeEnd = new Date(start.getTime() + (i - 1) * stepMs);
      }
      currentFreeSteps = 0;
      currentFreeStart = null;
    } else {
      if (currentFreeStart === null) currentFreeStart = t;
      currentFreeSteps += 1;
    }
  }

  if (currentFreeSteps > longestFreeSteps) {
    longestFreeSteps = currentFreeSteps;
    longestFreeStart = currentFreeStart;
    longestFreeEnd = end;
  }

  const moonUpFraction = upCount / (totalSteps + 1);
  const moonFreeMinutes = Math.round(longestFreeSteps * 20);
  const effectiveMoonImpact = Math.round(illum * moonUpFraction);

  let moonFreeWindowLabel: string | null = null;
  if (longestFreeStart && longestFreeEnd && moonFreeMinutes >= 60) {
    if (moonUpFraction < 0.05) {
      moonFreeWindowLabel = '整夜几乎无月光干扰';
    } else {
      moonFreeWindowLabel = `${formatTime(longestFreeStart, timeZone)}–${formatTime(longestFreeEnd, timeZone)} 无月干扰`;
    }
  }

  return {
    illuminationPct: illum,
    moonUpFraction,
    moonFreeMinutes,
    moonFreeWindowLabel,
    effectiveMoonImpact,
  };
}

/**
 * Extract hourly weather points overlapping tonight's astronomical dark window
 * (evening of selectedDate -> dawn of next day).
 */
function extractDarkWindowWeather(
  weather: WeatherData | null,
  selectedDate: string,
  astro: AstroSummary,
  timeZone?: string,
): HourlyWeatherPoint[] {
  if (!weather || weather.hourly.length === 0) return [];

  const nextDate = shiftDateKey(selectedDate, 1);
  const startHour = astro.astroDarkStart
    ? Math.floor(getHourInZone(astro.astroDarkStart, timeZone))
    : 20;
  const endHour = astro.astroDarkEnd
    ? Math.ceil(getHourInZone(astro.astroDarkEnd, timeZone))
    : 5;

  return weather.hourly.filter((pt) => {
    if (pt.dateKey === selectedDate && pt.hour >= startHour) return true;
    if (pt.dateKey === nextDate && pt.hour <= endHour) return true;
    return false;
  });
}

function getSeasonalTargets(month: number, lat: number): SeasonalStarTarget {
  const isSouth = lat < 0;

  if (!isSouth) {
    if (month >= 3 && month <= 5) {
      return {
        seasonLabel: '春季星空（3–5月）',
        targets: ['凌晨银心升起', '春季银河拱桥', '夏季大三角初现'],
        highlight: '后半夜东方地平线升起银河核心与低仰角春季银拱，极适合搭配山脊/建筑拍拱桥全景。',
      };
    }
    if (month >= 6 && month <= 8) {
      return {
        seasonLabel: '夏季黄金银河季（6–8月）',
        targets: ['入夜即见银河核心', '高耸银拱', '天蝎座 / 人马座'],
        highlight: '全年最佳银河季！入夜后南偏东方向即可清晰拍摄明亮银心与天蝎座暗星云。',
      };
    }
    if (month >= 9 && month <= 10) {
      return {
        seasonLabel: '秋季星空（9–10月）',
        targets: ['傍晚西沉银河', '秋季银河拱桥', '仙女座星系 (M31)'],
        highlight: '入夜后抓紧拍西偏南方向的“落日竖银河”或低拱桥，中天高挂仙女座星系与英仙座。',
      };
    }
    return {
      seasonLabel: '冬季星空（11–2月）',
      targets: ['冬季暗弱银河', '猎户座 (M42)', '冬季大三角', '昴星团 (M45)'],
      highlight: '亮星最密集的季节！猎户座大星云、天狼星与昴星团极为醒目，大气通透度通常最高。',
    };
  }

  // Southern hemisphere seasonal equivalent
  if (month >= 3 && month <= 9) {
    return {
      seasonLabel: '南半球最佳银心季',
      targets: ['天顶银河核心', '南十字座', '大小麦哲伦星云'],
      highlight: '银河核心高挂天顶，结构极其壮观，可同步拍摄南天极星轨与大小麦哲伦星云。',
    };
  }
  return {
    seasonLabel: '南半球夏夜星空',
    targets: ['猎户座 (M42)', '大小麦哲伦星云', '船底座大星云'],
    highlight: '银河沿地平线舒展，大小麦哲伦星云高悬夜空，适合广域深空与星野地景。',
  };
}

/**
 * Pure frontend Stargazing Guide engine combining SunCalc astronomy, Open-Meteo dark-window
 * cloud/dew/wind forecast, and user-adjustable Bortle 1-9 light pollution class.
 */
export function calculateStargazingGuide(params: {
  lat: number;
  lng: number;
  selectedDate: string;
  astro: AstroSummary;
  weather: WeatherData | null;
  bortle: number;
  timeZone?: string;
}): StargazingGuideResult {
  const { lat, lng, selectedDate, astro, weather, timeZone } = params;
  const bortle = Math.max(1, Math.min(9, Math.round(params.bortle)));
  const month = Number(selectedDate.split('-')[1]) || 1;
  const seasonal = getSeasonalTargets(month, lat);
  const moonAnalysis = analyzeMoonInDarkWindow(lat, lng, astro, timeZone);

  const darkHours = extractDarkWindowWeather(weather, selectedDate, astro, timeZone);
  const hasWeatherData = darkHours.length > 0;

  let darkWindowCloud: StargazingGuideResult['darkWindowCloud'] = null;
  const advisories: StargazingGuideResult['advisories'] = [];

  let cloudPenalty = 0;
  let maxWindMs = 0;
  let minDewSpread = 99;
  let maxHumidity = 0;

  if (hasWeatherData) {
    const avgTotal = Math.round(darkHours.reduce((s, h) => s + h.cloudTotal, 0) / darkHours.length);
    const avgLow = Math.round(darkHours.reduce((s, h) => s + h.cloudLow, 0) / darkHours.length);
    const avgMid = Math.round(darkHours.reduce((s, h) => s + h.cloudMid, 0) / darkHours.length);
    const avgHigh = Math.round(darkHours.reduce((s, h) => s + h.cloudHigh, 0) / darkHours.length);
    darkWindowCloud = { avgTotal, avgLow, avgMid, avgHigh };

    maxWindMs = Math.max(...darkHours.map((h) => h.windSpeedMs));
    minDewSpread = Math.min(...darkHours.map((h) => h.dewSpread));
    maxHumidity = Math.max(...darkHours.map((h) => h.humidity));

    // Weighted cloud obstruction (low & mid block stars severely; thin high cirrus reduces transparency)
    const effectiveObstruction = Math.min(100, avgLow * 1.0 + avgMid * 0.85 + avgHigh * 0.35);
    // Cloud cover carries the highest weight (up to 68 points deduction)
    cloudPenalty = Math.round(effectiveObstruction * 0.68);
    if (avgLow >= 55 || avgMid >= 65 || avgTotal >= 80) {
      cloudPenalty = Math.max(cloudPenalty, 56);
    }

    if (avgHigh > 30) {
      advisories.push({
        type: 'cloud',
        level: avgHigh >= 60 ? 'warn' : 'info',
        text: `高云（薄卷云）约 ${avgHigh}%，可能降低银河对比度与天空通透度`,
      });
    }

    if (minDewSpread <= 2.5 || (minDewSpread <= 3.5 && maxHumidity >= 86)) {
      advisories.push({
        type: 'dew',
        level: 'warn',
        text: `全黑窗口温露差低至 ${minDewSpread.toFixed(1)}°C，镜头易起雾结露，请备除雾加热带`,
      });
    }

    if (maxWindMs >= 6.0) {
      advisories.push({
        type: 'wind',
        level: maxWindMs >= 9.0 ? 'warn' : 'info',
        text: `夜间阵风达 ${maxWindMs.toFixed(1)} m/s，长曝光请注意三脚架挂重防抖`,
      });
    }
  }

  // Moonlight penalty (0 - 30 pts): 0 when moon-free; scaled by effective moon impact during dark window
  let moonPenalty = 0;
  if (moonAnalysis.effectiveMoonImpact <= 5) {
    moonPenalty = 0;
  } else if (moonAnalysis.effectiveMoonImpact <= 25) {
    moonPenalty = Math.round(((moonAnalysis.effectiveMoonImpact - 5) / 20) * 8);
  } else if (moonAnalysis.effectiveMoonImpact <= 55) {
    moonPenalty = Math.round(8 + ((moonAnalysis.effectiveMoonImpact - 25) / 30) * 14);
  } else {
    moonPenalty = Math.round(22 + ((moonAnalysis.effectiveMoonImpact - 55) / 45) * 10);
  }

  // Light pollution penalty (0 - 50 pts)
  const bortlePenalty = BORTLE_PENALTY[bortle] ?? 10;

  // Auxiliary weather minor penalty (dew + strong wind)
  const auxPenalty = (minDewSpread <= 2.0 ? 4 : 0) + (maxWindMs >= 8.0 ? 4 : 0);

  // Polar summer white-night penalty if no astronomical darkness exists
  const noDarkWindowPenalty =
    !astro.astroDarkStart || !astro.astroDarkEnd ? 40 : 0;

  const rawScore = 100 - cloudPenalty - moonPenalty - bortlePenalty - auxPenalty - noDarkWindowPenalty;
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));

  // Determine grade & headline
  let grade: StargazingGrade;
  let badgeTitle: string;
  if (score >= 85 && bortle <= 4 && cloudPenalty < 15) {
    grade = 'S';
    badgeTitle = 'S级 · 绝佳暗空出片夜';
  } else if (score >= 70 && bortle <= 5 && cloudPenalty < 28) {
    grade = 'A';
    badgeTitle = 'A级 · 适合拍银河';
  } else if (score >= 50 && cloudPenalty < 45) {
    grade = 'B';
    badgeTitle = 'B级 · 适合星轨 / 亮星';
  } else if (score >= 30) {
    grade = 'C';
    badgeTitle = 'C级 · 云厚或光害重，建议放弃';
  } else {
    grade = 'D';
    badgeTitle = 'D级 · 极不利于拍星，建议改期';
  }

  // Determine primary limiting factor for concise 1-sentence reason
  const isCloudHeavy = hasWeatherData && (cloudPenalty >= 38 || (darkWindowCloud?.avgTotal ?? 0) >= 65);
  const isStrongMoon = moonAnalysis.effectiveMoonImpact > 40 || (moonAnalysis.illuminationPct > 40 && moonAnalysis.moonUpFraction > 0.55);
  const isSoftMoon =
    !isStrongMoon &&
    moonAnalysis.illuminationPct >= 10 &&
    moonAnalysis.illuminationPct <= 35 &&
    moonAnalysis.moonUpFraction > 0.2;
  const isUrbanLight = bortle >= 6;

  let reason: string;
  if (noDarkWindowPenalty > 0) {
    reason = '当前纬度与日期处于白夜季，太阳未降至 -18° 以下，难以获得纯黑夜空。';
  } else if (isCloudHeavy && darkWindowCloud) {
    reason = `全黑窗口中低云偏厚（低云 ${darkWindowCloud.avgLow}% / 中云 ${darkWindowCloud.avgMid}%），遮挡星空严重。`;
  } else if (isUrbanLight && isStrongMoon) {
    reason = `Bortle ${bortle} 级光害叠加 ${moonAnalysis.illuminationPct}% 月光干扰，暗弱银河难以显现。`;
  } else if (isUrbanLight) {
    reason = `当前处于 Bortle ${bortle} 级光害区，天空背景较亮，更适合拍星轨或亮星。`;
  } else if (isStrongMoon) {
    reason = `当晚月相 ${moonAnalysis.illuminationPct}% 且全黑窗口内月光干扰较长，银河对比度偏低。`;
  } else if (grade === 'S') {
    reason = hasWeatherData
      ? `暗空（Bortle ${bortle}）+ 低云清透${moonAnalysis.moonFreeWindowLabel ? ` + ${moonAnalysis.moonFreeWindowLabel}` : ''}，抓紧全黑窗口出大片！`
      : `Bortle ${bortle} 级暗空且月光干扰极低（超出 3 天预报范围，临近出发请复查云量）。`;
  } else if (grade === 'A') {
    reason = hasWeatherData
      ? `整体晴朗度与暗空条件良好（Bortle ${bortle}），${moonAnalysis.moonFreeWindowLabel ?? '可稳定拍摄银河与星野'}。`
      : `Bortle ${bortle} 级暗空适合拍银河与星野（超出 3 天云量预报窗口，建议临近查看天气）。`;
  } else {
    reason = `综合条件中等（Bortle ${bortle}，月相 ${moonAnalysis.illuminationPct}%），建议聚焦亮星星座、星轨或月光地景。`;
  }

  // Dynamic shooting subjects & advice
  let recommendedSubjects: string[];
  let shootingAdvice: string;

  if (grade === 'C' || grade === 'D' || isCloudHeavy) {
    recommendedSubjects = ['延时摄影（星云穿梭）', '改蹲日出 / 晚霞', '局部云隙探星'];
    shootingAdvice = isCloudHeavy
      ? '云层遮挡较多不适合拍纯星空，可尝试大光圈延时记录云海与星光穿梭，或转战日出/晚霞。'
      : '光害或月光条件受限，建议改拍城市夜景星轨堆栈，或驱车前往地图上更暗的 Bortle 3–4 级区域。';
  } else if (isStrongMoon || isUrbanLight) {
    recommendedSubjects = ['北极星 / 赤道星轨堆栈', '悬月 / 月景风光', '亮星星座'];
    shootingAdvice = isUrbanLight
      ? `Bortle ${bortle} 级环境下不推荐强拍银河，改用间隔拍摄堆栈星轨（如对准北极星）或捕捉猎户/天蝎等亮星星座效果更佳。`
      : `月相 ${moonAnalysis.illuminationPct}% 月光较强，不推荐拍银河；但月光能自然照亮山峰前景，非常适合拍月光雪山/地景与星轨堆栈。`;
  } else if (isSoftMoon) {
    recommendedSubjects =
      bortle <= 4
        ? ['月光补光星空地景', '亮星星座', '银河拱桥 / 广域星野']
        : ['月光补光星空地景', '亮星星座', '星轨堆栈'];
    shootingAdvice =
      '微弱月光（10%–35%）是最天然的前景补光灯！无需手动打光即可拍出细节柔和的地景与星空合影。';
  } else {
    // S / A dark sky & moon-free (or low moon)
    recommendedSubjects = ['银河核心 / 银拱', '深空广域', '纯星空地景'];
    shootingAdvice =
      moonAnalysis.moonFreeWindowLabel
        ? `当前暗空无月干扰（${moonAnalysis.moonFreeWindowLabel}），推荐直接主攻${seasonal.targets[0]}与纯星空地景。`
        : `绝佳暗空条件，建议主攻${seasonal.targets[0]}，搭配长焦赤道仪亦可挑战深空广域。`;
  }

  return {
    grade,
    score,
    badgeTitle,
    reason,
    bortle,
    hasWeatherData,
    darkWindowCloud,
    moonAnalysis,
    advisories,
    seasonal,
    recommendedSubjects,
    shootingAdvice,
  };
}
