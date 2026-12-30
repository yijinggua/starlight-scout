import { NASA_LIGHT_POLLUTION_LAYER } from './mapConfig';

export type BortleSource = 'gibs' | 'mirror';

export interface BortleEstimateResult {
  status: 'ok' | 'failed';
  bortle: number | null;
  source?: BortleSource;
  /** Combined artificial light index in [0, 1] for diagnostics */
  lightIndex?: number;
}

const SAMPLE_ZOOM = 8;
const SAMPLE_RADIUS = 4; // 9x9 pixel neighborhood (~5km x 5km at mid/low latitudes)

// Cache decoded 256x256 tile pixels in memory for instant repeated sampling
const tileImageDataCache = new Map<string, ImageData>();
let preferMirror = false;

function latLngToTilePixel(
  lat: number,
  lng: number,
  zoom: number,
): { tx: number; ty: number; px: number; py: number } {
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const n = Math.pow(2, zoom);
  const xFloat = ((lng + 180) / 360) * n;
  const latRad = (clampedLat * Math.PI) / 180;
  const yFloat =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;

  const tx = ((Math.floor(xFloat) % n) + n) % n;
  const ty = Math.max(0, Math.min(n - 1, Math.floor(yFloat)));
  const px = Math.max(0, Math.min(255, Math.floor((xFloat - Math.floor(xFloat)) * 256)));
  const py = Math.max(0, Math.min(255, Math.floor((yFloat - Math.floor(yFloat)) * 256)));

  return { tx, ty, px, py };
}

function buildTileUrl(template: string, z: number, y: number, x: number): string {
  return template
    .replace('{z}', String(z))
    .replace('{y}', String(y))
    .replace('{x}', String(x));
}

function loadTileImageData(
  url: string,
  cacheKey: string,
  timeoutMs = 5500,
): Promise<ImageData> {
  const cached = tileImageDataCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      img.src = '';
      reject(new Error('NASA tile load timeout'));
    }, timeoutMs);

    img.onload = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          reject(new Error('Canvas 2D context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, 256, 256);
        const imageData = ctx.getImageData(0, 0, 256, 256);
        tileImageDataCache.set(cacheKey, imageData);
        resolve(imageData);
      } catch (err) {
        // SecurityError when CORS headers are missing
        reject(err);
      }
    };

    img.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      reject(new Error('NASA tile load failed'));
    };

    img.src = url;
  });
}

/**
 * Convert a single RGB pixel from NASA Black Marble into normalized artificial light [0, 1].
 * Unlit ocean and moonlit terrain appear cool dark blue (B > R), whereas artificial city
 * lights appear warm golden-yellow to white (high R & G).
 */
function pixelArtificialLight(r: number, g: number, b: number, source: BortleSource): number {
  const warmLum = 0.45 * r + 0.45 * g + 0.1 * b;
  if (source === 'gibs') {
    if (b > r + 10 && warmLum < 48) return 0;
    return Math.max(0, Math.min(1, (warmLum - 28) / (255 - 28)));
  }
  // Esri Earth at Night 2016 CloudFront mirror has a slightly lifted gamma curve on unlit land
  if (b > r + 12 && warmLum < 105) return 0;
  return Math.max(0, Math.min(1, (warmLum - 78) / (255 - 78)));
}

function lightIndexToBortle(index: number): number {
  if (index < 0.02) return 1;
  if (index < 0.06) return 2;
  if (index < 0.14) return 3;
  if (index < 0.26) return 4;
  if (index < 0.42) return 5;
  if (index < 0.58) return 6;
  if (index < 0.74) return 7;
  if (index < 0.88) return 8;
  return 9;
}

function sampleNeighborhoodBortle(
  imageData: ImageData,
  px: number,
  py: number,
  source: BortleSource,
): { bortle: number; lightIndex: number } {
  const data = imageData.data;
  let weightedSum = 0;
  let weightTotal = 0;
  let maxVal = 0;

  for (let dy = -SAMPLE_RADIUS; dy <= SAMPLE_RADIUS; dy++) {
    for (let dx = -SAMPLE_RADIUS; dx <= SAMPLE_RADIUS; dx++) {
      const xx = Math.max(0, Math.min(255, px + dx));
      const yy = Math.max(0, Math.min(255, py + dy));
      const offset = (yy * 256 + xx) * 4;
      const v = pixelArtificialLight(data[offset], data[offset + 1], data[offset + 2], source);

      const dist = Math.hypot(dx, dy);
      const weight = 1 / (1 + dist * 0.4);
      weightedSum += v * weight;
      weightTotal += weight;
      if (v > maxVal) maxVal = v;
    }
  }

  const weightedMean = weightTotal > 0 ? weightedSum / weightTotal : 0;
  // Blend 60% distance-weighted mean + 40% neighborhood peak to capture coastal/park skyglow diffusion
  const lightIndex = Math.max(0, Math.min(1, 0.6 * weightedMean + 0.4 * maxVal));

  return {
    bortle: lightIndexToBortle(lightIndex),
    lightIndex: Number(lightIndex.toFixed(3)),
  };
}

/**
 * Automatically estimate Bortle 1-9 light pollution class for any WGS-84 coordinate
 * by reading a 9x9 pixel neighborhood on the NASA VIIRS Black Marble tile via offscreen canvas.
 */
export async function estimateBortleFromNasaTile(
  lat: number,
  lng: number,
): Promise<BortleEstimateResult> {
  const { tx, ty, px, py } = latLngToTilePixel(lat, lng, SAMPLE_ZOOM);

  const attempts: Array<{ source: BortleSource; template: string }> = preferMirror
    ? [
        { source: 'mirror', template: NASA_LIGHT_POLLUTION_LAYER.fallbackUrl },
        { source: 'gibs', template: NASA_LIGHT_POLLUTION_LAYER.url },
      ]
    : [
        { source: 'gibs', template: NASA_LIGHT_POLLUTION_LAYER.url },
        { source: 'mirror', template: NASA_LIGHT_POLLUTION_LAYER.fallbackUrl },
      ];

  for (const attempt of attempts) {
    const url = buildTileUrl(attempt.template, SAMPLE_ZOOM, ty, tx);
    const cacheKey = `${attempt.source}:${SAMPLE_ZOOM}:${ty}:${tx}`;
    try {
      const imageData = await loadTileImageData(url, cacheKey);
      if (attempt.source === 'mirror') {
        preferMirror = true;
      }
      const { bortle, lightIndex } = sampleNeighborhoodBortle(imageData, px, py, attempt.source);
      return {
        status: 'ok',
        bortle,
        source: attempt.source,
        lightIndex,
      };
    } catch {
      // Try next source
    }
  }

  return {
    status: 'failed',
    bortle: null,
  };
}
