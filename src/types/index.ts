export type BaseMapId = 'dark' | 'satellite' | 'topo';

export type SpotCategory = '星空' | '日出' | '日落' | '风光';

export interface SavedSpot {
  id: string;
  name: string;
  lat: number;
  lng: number;
  category: SpotCategory;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SelectedPoint {
  lat: number;
  lng: number;
  label?: string;
  spotId?: string;
}

export interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  type?: string;
  class?: string;
}

export interface AstroSummary {
  dateKey: string;
  sunrise: Date | null;
  sunset: Date | null;
  goldenHourMorningStart: Date | null;
  goldenHourMorningEnd: Date | null;
  goldenHourEveningStart: Date | null;
  goldenHourEveningEnd: Date | null;
  blueHourMorningStart: Date | null;
  blueHourMorningEnd: Date | null;
  blueHourEveningStart: Date | null;
  blueHourEveningEnd: Date | null;
  astroDarkStart: Date | null;
  astroDarkEnd: Date | null;
  astroDarkDurationMinutes: number | null;
  astroDarkNote?: string;
  moonIlluminationPct: number;
  moonPhaseValue: number;
  moonPhaseName: string;
  moonDarkSkyTip: string;
  moonrise: Date | null;
  moonset: Date | null;
  moonNote?: string;
}

export type DewRiskLevel = 'high' | 'medium' | 'low';

export interface HourlyWeatherPoint {
  isoTime: string;
  dateKey: string;
  hour: number;
  hourLabel: string;
  temperature: number;
  humidity: number;
  dewPoint: number;
  dewSpread: number;
  dewRisk: DewRiskLevel;
  cloudTotal: number;
  cloudLow: number;
  cloudMid: number;
  cloudHigh: number;
  visibilityKm: number;
  windSpeedKmh: number;
  windSpeedMs: number;
}

export type GlowTier = 'excellent' | 'good' | 'moderate' | 'low' | 'poor';

export interface SunsetGlowAssessment {
  score: number;
  label: string;
  tier: GlowTier;
  reason: string;
  windowLabel: string;
  avgHigh: number;
  avgMid: number;
  avgLow: number;
  avgVisibilityKm: number;
}

export interface WeatherData {
  latitude: number;
  longitude: number;
  elevation: number;
  timezone: string;
  timezoneAbbreviation: string;
  utcOffsetSeconds: number;
  hourly: HourlyWeatherPoint[];
  fetchedAt: number;
}

export type SensorFormatId = 'ff' | 'apsc' | 'canon_apsc' | 'm43';

export type ExposureRule = '500' | 'npf';
