import * as SunCalc from 'suncalc';
import type { AstroSummary, HourlyWeatherPoint, WeatherData } from '../types';
import { formatTime, getHourInZone, shiftDateKey } from './astro';

export type StargazingGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export type DiagnosticTone = 'good' | 'moderate' | 'bad' | 'neutral';

export interface DiagnosticTag {
  label: string;
  value: string;
  tone: DiagnosticTone;
}

export interface SeasonalStarTarget {
  seasonLabel: string;
  targets: string[];
  highlight: string;
}

export interface StargazingGuideResult {
  grade: StargazingGrade | null;
  score: number | null;
  badgeTitle: string;
  reason: string;
  bortle: number | null;
  hasWeatherData: boolean;
  siteLightTag: DiagnosticTag;
  skyConditionTag: DiagnosticTag;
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
  4: 9,
  5: 17,
  6: 28,
  7: 40,
  8: 50,
  9: 58,
};

export const BORTLE_SHORT_DESC: Record<number, string> = {
  1: '极致暗空',
  2: '典型暗空',
  3: '乡村星空',
  4: '乡郊过渡',
  5: '郊区天空',
  6: '亮郊光害',
  7: '城郊光害',
  8: '城市光害',
  9: '市中心极亮',
};

function getSiteLightTag(bortle: number | null): DiagnosticTag {
  if (bortle === null) {
    return {
      label: '场地光害',
      value: '未识别 · 请手动点选',
      tone: 'neutral',
    };
  }
  if (bortle >= 7) {
    return {
      label: '场地光害',
      value: `Bortle ${bortle}级（极重）`,
      tone: 'bad',
    };
  }
  if (bortle >= 5) {
    return {
      label: '场地光害',
      value: `Bortle ${bortle}级（中等）`,
      tone: 'moderate',
    };
  }
  return {
    label: '场地光害',
    value: `Bortle ${bortle}级（${bortle <= 2 ? '极致' : '优秀'}）`,
    tone: 'good',
  };
}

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
    const isUp = pos.altitude > -1;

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
 * Pure frontend Stargazing Guide engine with dual-axis diagnosis:
 * distinguishes permanent site light pollution ("换机位") from tonight's cloud/moon ("换一天").
 */
export function calculateStargazingGuide(params: {
  lat: number;
  lng: number;
  selectedDate: string;
  astro: AstroSummary;
  weather: WeatherData | null;
  bortle: number | null;
  timeZone?: string;
}): StargazingGuideResult {
  const { lat, lng, selectedDate, astro, weather, timeZone } = params;
  const bortle =
    params.bortle !== null ? Math.max(1, Math.min(9, Math.round(params.bortle))) : null;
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

    const effectiveObstruction = Math.min(100, avgLow * 1.0 + avgMid * 0.85 + avgHigh * 0.35);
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

  const isCloudHeavy =
    hasWeatherData && (cloudPenalty >= 34 || (darkWindowCloud?.avgTotal ?? 0) >= 60);
  const isPartlyCloudy =
    hasWeatherData && !isCloudHeavy && (cloudPenalty >= 16 || (darkWindowCloud?.avgTotal ?? 0) >= 35);
  const isStrongMoon =
    moonAnalysis.effectiveMoonImpact > 40 ||
    (moonAnalysis.illuminationPct > 40 && moonAnalysis.moonUpFraction > 0.55);
  const isSoftMoon =
    !isStrongMoon &&
    moonAnalysis.illuminationPct >= 10 &&
    moonAnalysis.illuminationPct <= 35 &&
    moonAnalysis.moonUpFraction > 0.2;

  const siteLightTag = getSiteLightTag(bortle);

  // Build "今日天时" tag independently of site light pollution
  let skyConditionTag: DiagnosticTag;
  if (!astro.astroDarkStart || !astro.astroDarkEnd) {
    skyConditionTag = {
      label: '今日天时',
      value: '白夜季 · 无天文全黑',
      tone: 'bad',
    };
  } else if (isCloudHeavy && darkWindowCloud) {
    skyConditionTag = {
      label: '今日天时',
      value: `多云遮挡（均云 ${darkWindowCloud.avgTotal}%）`,
      tone: 'bad',
    };
  } else if (isStrongMoon) {
    skyConditionTag = {
      label: '今日天时',
      value: `${hasWeatherData ? (isPartlyCloudy ? '少云' : '晴朗') : '天文'} · 强月光 (${moonAnalysis.illuminationPct}%)`,
      tone: 'moderate',
    };
  } else if (isPartlyCloudy && darkWindowCloud) {
    skyConditionTag = {
      label: '今日天时',
      value: `局部有云 (${darkWindowCloud.avgTotal}%) · ${moonAnalysis.effectiveMoonImpact <= 10 ? '无月干扰' : `月相 ${moonAnalysis.illuminationPct}%`}`,
      tone: 'moderate',
    };
  } else if (hasWeatherData) {
    skyConditionTag = {
      label: '今日天时',
      value: `晴朗通透 · ${moonAnalysis.effectiveMoonImpact <= 10 ? '无月干扰' : `弱月光 (${moonAnalysis.illuminationPct}%)`}`,
      tone: 'good',
    };
  } else {
    skyConditionTag = {
      label: '今日天时',
      value: `${moonAnalysis.effectiveMoonImpact <= 10 ? '无月干扰' : `月相 ${moonAnalysis.illuminationPct}%`} · 暂无云量预报`,
      tone: 'neutral',
    };
  }

  // If Bortle could not be auto-detected and user hasn't chosen one yet, don't fabricate Bortle 4
  if (bortle === null) {
    return {
      grade: null,
      score: null,
      badgeTitle: '待确认光害等级',
      reason: '未能自动识别该点位的光污染等级，请对照地图夜间灯光颜色在下方手动点选 Bortle 1–9，以生成精准的拍星评级。',
      bortle: null,
      hasWeatherData,
      siteLightTag,
      skyConditionTag,
      darkWindowCloud,
      moonAnalysis,
      advisories,
      seasonal,
      recommendedSubjects: isCloudHeavy
        ? ['延时摄影（星云穿梭）', '改蹲日出 / 晚霞']
        : ['点选 Bortle 后生成题材建议'],
      shootingAdvice: '完成 Bortle 等级选择后，将结合当前天时自动区分「换机位」或「换一天」建议。',
    };
  }

  const bortlePenalty = BORTLE_PENALTY[bortle] ?? 10;
  const auxPenalty = (minDewSpread <= 2.0 ? 4 : 0) + (maxWindMs >= 8.0 ? 4 : 0);
  const noDarkWindowPenalty = !astro.astroDarkStart || !astro.astroDarkEnd ? 40 : 0;

  const rawScore = 100 - cloudPenalty - moonPenalty - bortlePenalty - auxPenalty - noDarkWindowPenalty;
  const score = Math.max(0, Math.min(100, Math.round(rawScore)));

  // Determine grade with explicit site-light & cloud caps
  let grade: StargazingGrade;
  let badgeTitle: string;
  if (score >= 85 && bortle <= 4 && cloudPenalty < 15) {
    grade = 'S';
    badgeTitle = 'S级 · 绝佳暗空出片夜';
  } else if (score >= 70 && bortle <= 5 && cloudPenalty < 28) {
    grade = 'A';
    badgeTitle = 'A级 · 适合拍银河';
  } else if (score >= 50 && bortle <= 7 && cloudPenalty < 42) {
    grade = 'B';
    badgeTitle = 'B级 · 适合星轨 / 亮星';
  } else if (score >= 30) {
    grade = 'C';
    badgeTitle =
      bortle >= 7 && !isCloudHeavy
        ? 'C级 · 城市光害极重，建议换暗空机位'
        : bortle <= 5 && isCloudHeavy
          ? 'C级 · 场地优秀但云层厚，建议改期'
          : 'C级 · 云厚或光害重，建议放弃';
  } else {
    grade = 'D';
    badgeTitle =
      bortle >= 7 && isCloudHeavy
        ? 'D级 · 光害与云量双重不利，建议换机位并改期'
        : 'D级 · 极不利于拍星，建议改期';
  }

  // Dual-axis core bottleneck one-liner ("换机位" vs "换一天")
  let reason: string;
  if (noDarkWindowPenalty > 0) {
    reason = '核心瓶颈：当前纬度与日期处于白夜季，太阳未降至 -18° 以下，无法获得纯黑夜空。';
  } else if (bortle >= 7 && !isCloudHeavy) {
    reason = `核心瓶颈：城市光害极重（Bortle ${bortle}级），即使晴天也无法拍出银河/满天繁星，建议更换暗空机位（或仅拍星轨堆栈）。`;
  } else if (bortle >= 7 && isCloudHeavy && darkWindowCloud) {
    reason = `双重不利：场地光害极重（Bortle ${bortle}级，不适合常规拍星），且今晚云层较厚（总云量 ${darkWindowCloud.avgTotal}%），建议更换暗空机位并改期。`;
  } else if (bortle <= 5 && (isCloudHeavy || isStrongMoon)) {
    const skyIssue =
      isCloudHeavy && isStrongMoon
        ? '厚云遮挡与强月光'
        : isCloudHeavy
          ? `云层遮挡（均云 ${darkWindowCloud?.avgTotal ?? 0}%）`
          : `强月光（照明 ${moonAnalysis.illuminationPct}%）`;
    reason = `场地暗空条件不错（Bortle ${bortle}级），但今晚受${skyIssue}影响较大，建议改期再拍。`;
  } else if (bortle === 6 && isCloudHeavy) {
    reason = `场地光害偏重（Bortle 6级）且今晚云层较厚，建议改期并尽量远离市区寻找更暗机位。`;
  } else if (bortle === 6) {
    reason = `核心瓶颈：亮郊光害偏重（Bortle 6级），晴夜适合拍星轨堆栈或亮星星座，想拍清晰银河建议更换更暗机位。`;
  } else if (grade === 'S') {
    reason = hasWeatherData
      ? `天时地利俱佳！Bortle ${bortle}级暗空 + 晴朗通透${moonAnalysis.moonFreeWindowLabel ? ` + ${moonAnalysis.moonFreeWindowLabel}` : ''}，抓紧全黑窗口出大片！`
      : `场地暗空条件极佳（Bortle ${bortle}级）且月光干扰极低（超出 3 天云量预报，出发前请复查天气）。`;
  } else if (grade === 'A') {
    reason = hasWeatherData
      ? `场地暗空（Bortle ${bortle}级）与今日天时均良好，${moonAnalysis.moonFreeWindowLabel ?? '适合拍摄银河与星野地景'}。`
      : `Bortle ${bortle}级暗空适合拍银河与星野（超出 3 天云量预报窗口，临近请复查云量）。`;
  } else {
    reason = `综合条件中等（Bortle ${bortle}级，月相 ${moonAnalysis.illuminationPct}%），建议聚焦亮星星座、星轨堆栈或月光地景。`;
  }

  // Dynamic shooting subjects & advice
  const isUrbanLight = bortle >= 6;
  let recommendedSubjects: string[];
  let shootingAdvice: string;

  if (isCloudHeavy) {
    recommendedSubjects = ['延时摄影（星云穿梭）', '改蹲日出 / 晚霞', '局部云隙探星'];
    shootingAdvice =
      bortle >= 7
        ? '市区光害叠加厚云不适合拍星，建议另寻 Bortle 3–4 级以下暗空机位并挑选晴朗夜晚。'
        : '场地暗空底子不错，仅今晚云量偏多，可尝试大光圈延时拍云海或改蹲明晨日出/晚霞。';
  } else if (isUrbanLight || isStrongMoon) {
    recommendedSubjects = ['北极星 / 赤道星轨堆栈', '悬月 / 月景风光', '亮星星座'];
    shootingAdvice = isUrbanLight
      ? `Bortle ${bortle} 级光害下不推荐强拍银河，可改用间隔连拍堆栈星轨（如对准北极星），或驱车前往地图暗色区域（Bortle 1–4级）。`
      : `月相 ${moonAnalysis.illuminationPct}% 月光较强，不推荐拍银河；但柔和月光可自然照亮山体前景，适合拍月光地景与星轨堆栈。`;
  } else if (isSoftMoon) {
    recommendedSubjects =
      bortle <= 4
        ? ['月光补光星空地景', '亮星星座', '银河拱桥 / 广域星野']
        : ['月光补光星空地景', '亮星星座', '星轨堆栈'];
    shootingAdvice =
      '微弱月光（10%–35%）是最天然的前景补光灯！无需手动打光即可拍出细节柔和的地景与星空合影。';
  } else {
    recommendedSubjects = ['银河核心 / 银拱', '深空广域', '纯星空地景'];
    shootingAdvice = moonAnalysis.moonFreeWindowLabel
      ? `当前暗空无月干扰（${moonAnalysis.moonFreeWindowLabel}），推荐直接主攻${seasonal.targets[0]}与纯星空地景。`
      : `绝佳暗空条件，建议主攻${seasonal.targets[0]}，搭配赤道仪亦可挑战深空广域。`;
  }

  return {
    grade,
    score,
    badgeTitle,
    reason,
    bortle,
    hasWeatherData,
    siteLightTag,
    skyConditionTag,
    darkWindowCloud,
    moonAnalysis,
    advisories,
    seasonal,
    recommendedSubjects,
    shootingAdvice,
  };
}
