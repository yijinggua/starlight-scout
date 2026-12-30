import type { SensorFormatId } from '../types';

export interface SensorSpec {
  id: SensorFormatId;
  label: string;
  shortLabel: string;
  cropFactor: number;
  widthMm: number;
  heightMm: number;
  defaultMp: number;
}

export const SENSOR_SPECS: Record<SensorFormatId, SensorSpec> = {
  ff: {
    id: 'ff',
    label: '全画幅 (1.0×)',
    shortLabel: '全画幅',
    cropFactor: 1.0,
    widthMm: 36.0,
    heightMm: 24.0,
    defaultMp: 24,
  },
  apsc: {
    id: 'apsc',
    label: 'APS-C (1.5×)',
    shortLabel: 'APS-C 1.5×',
    cropFactor: 1.5,
    widthMm: 23.5,
    heightMm: 15.6,
    defaultMp: 26,
  },
  canon_apsc: {
    id: 'canon_apsc',
    label: '佳能 APS-C (1.6×)',
    shortLabel: '佳能 1.6×',
    cropFactor: 1.6,
    widthMm: 22.3,
    heightMm: 14.9,
    defaultMp: 24,
  },
  m43: {
    id: 'm43',
    label: 'M43 (2.0×)',
    shortLabel: 'M43 2.0×',
    cropFactor: 2.0,
    widthMm: 17.3,
    heightMm: 13.0,
    defaultMp: 20,
  },
};

export const FOCAL_PRESETS = [14, 16, 20, 24, 35, 50];
export const APERTURE_PRESETS = [1.4, 1.8, 2.0, 2.8, 4.0];
export const MEGAPIXEL_PRESETS = [20, 24, 33, 45, 61];

const STANDARD_SHUTTER_STOPS = [
  0.5, 0.6, 0.8, 1, 1.3, 1.6, 2, 2.5, 3.2, 4, 5, 6, 8, 10, 13, 15, 20, 25, 30,
];

export interface ExposureResult {
  rule500Seconds: number;
  npfStrictSeconds: number;
  npfRelaxedSeconds: number;
  pixelPitchUm: number;
  equivalentFocalMm: number;
  recommendedStop500: number;
  recommendedStopNpf: number;
}

/**
 * Calculate pixel pitch (in microns) from sensor dimensions and megapixel count.
 */
export function computePixelPitchUm(sensor: SensorSpec, megapixels: number): number {
  const safeMp = Math.max(4, Math.min(200, megapixels));
  const aspect = sensor.widthMm / sensor.heightMm;
  const horizontalPixels = Math.sqrt(safeMp * 1_000_000 * aspect);
  return (sensor.widthMm * 1000) / horizontalPixels;
}

function nearestSafeStop(seconds: number): number {
  if (seconds >= 30) return 30;
  let best = STANDARD_SHUTTER_STOPS[0];
  for (const stop of STANDARD_SHUTTER_STOPS) {
    if (stop <= seconds) {
      best = stop;
    } else {
      break;
    }
  }
  return best;
}

/**
 * Compute maximum shutter speed to avoid star trails using:
 * - 500 Rule: t = 500 / (focalLength * cropFactor)
 * - NPF Rule (Frédéric Michaud): t = (35 * N + 30 * p) / (f * cos(declination))
 *   (strict: 1× pixel tolerance, relaxed: 2× / slight trail acceptable on web viewing)
 */
export function calculateStarExposure(params: {
  sensorId: SensorFormatId;
  focalLengthMm: number;
  aperture: number;
  megapixels: number;
  declinationDeg?: number;
}): ExposureResult {
  const sensor = SENSOR_SPECS[params.sensorId];
  const f = Math.max(6, Math.min(600, params.focalLengthMm || 14));
  const N = Math.max(0.95, Math.min(22, params.aperture || 2.8));
  const declRad = ((params.declinationDeg ?? 0) * Math.PI) / 180;
  const cosDecl = Math.max(0.15, Math.cos(declRad));

  const equivalentFocalMm = f * sensor.cropFactor;
  const rule500Seconds = 500 / equivalentFocalMm;

  const pixelPitchUm = computePixelPitchUm(sensor, params.megapixels);
  // NPF exact simplified formula: (35*N + 30*p) / (f * cos(delta))
  const npfStrictSeconds = (35 * N + 30 * pixelPitchUm) / (f * cosDecl);
  const npfRelaxedSeconds = npfStrictSeconds * 1.5;

  return {
    rule500Seconds,
    npfStrictSeconds,
    npfRelaxedSeconds,
    pixelPitchUm,
    equivalentFocalMm,
    recommendedStop500: nearestSafeStop(rule500Seconds),
    recommendedStopNpf: nearestSafeStop(npfStrictSeconds),
  };
}
