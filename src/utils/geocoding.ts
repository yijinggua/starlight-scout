import type { NominatimResult } from '../types';

interface NominatimAddress {
  tourism?: string;
  leisure?: string;
  natural?: string;
  historic?: string;
  park?: string;
  peak?: string;
  water?: string;
  river?: string;
  bay?: string;
  beach?: string;
  mountain_pass?: string;
  nature_reserve?: string;
  protected_area?: string;
  village?: string;
  hamlet?: string;
  town?: string;
  suburb?: string;
  neighbourhood?: string;
  district?: string;
  city_district?: string;
  county?: string;
  city?: string;
  municipality?: string;
  state?: string;
  province?: string;
}

interface NominatimReverseResponse {
  name?: string;
  class?: string;
  type?: string;
  display_name?: string;
  address?: NominatimAddress;
}

const SCENIC_CLASSES = new Set(['tourism', 'leisure', 'natural', 'historic', 'waterway']);
const EXCLUDED_CLASSES = new Set(['highway', 'building', 'shop', 'office', 'amenity']);
const EXCLUDED_TYPES = new Set([
  'residential',
  'apartments',
  'house',
  'detached',
  'terrace',
  'road',
  'street',
  'footway',
  'path',
  'cycleway',
  'primary',
  'secondary',
  'tertiary',
  'motorway',
  'trunk',
  'service',
  'unclassified',
  'commercial',
  'industrial',
  'retail',
]);

const SCENIC_NAME_PATTERN =
  /(公园|景区|风景区|风景名胜|观景台|自然保护区|湿地|湖|海|湾|岛|山|峰|岭|峡|谷|滩|瀑布|草原|沙漠|戈壁|雅丹|丹霞|冰川|雪山|古镇|古村|暗空|天文台|遗址|长城|寺|庙|塔)/;
const EXCLUDED_NAME_PATTERN = /(小区|花园|公寓|大厦|广场|写字楼|工业园|街道办事处|路|大道|巷|弄|桥)$/;

function clean(value?: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isScenicTopLevelName(data: NominatimReverseResponse): boolean {
  const name = clean(data.name);
  if (!name) return false;

  const cls = (data.class ?? '').toLowerCase();
  const type = (data.type ?? '').toLowerCase();

  if (EXCLUDED_CLASSES.has(cls) || EXCLUDED_TYPES.has(type)) {
    return false;
  }

  if (SCENIC_CLASSES.has(cls)) {
    // Allow parks, viewpoints, peaks, water bodies, reserves, historic sites
    return true;
  }

  if (cls === 'boundary' && (type === 'national_park' || type === 'protected_area')) {
    return true;
  }

  // Fallback keyword match for scenic spots/parks while excluding residential/roads
  if (SCENIC_NAME_PATTERN.test(name) && !EXCLUDED_NAME_PATTERN.test(name)) {
    return true;
  }

  return false;
}

function extractPriority1Scenic(data: NominatimReverseResponse): string | null {
  const addr = data.address ?? {};
  const fromAddress =
    clean(addr.tourism) ||
    clean(addr.leisure) ||
    clean(addr.natural) ||
    clean(addr.historic) ||
    clean(addr.park) ||
    clean(addr.peak) ||
    clean(addr.water) ||
    clean(addr.nature_reserve) ||
    clean(addr.protected_area) ||
    clean(addr.bay) ||
    clean(addr.beach) ||
    clean(addr.river);

  if (fromAddress) return fromAddress;
  if (isScenicTopLevelName(data)) return clean(data.name);
  return null;
}

function extractPriority2Village(addr: NominatimAddress): string | null {
  return clean(addr.village) || clean(addr.hamlet);
}

function extractPriority3Fallback(addr: NominatimAddress): string | null {
  return (
    clean(addr.town) ||
    clean(addr.suburb) ||
    clean(addr.neighbourhood) ||
    clean(addr.county) ||
    clean(addr.city_district) ||
    clean(addr.district) ||
    clean(addr.city)
  );
}

function extractSubtitle(addr: NominatimAddress, primary: string): string | null {
  const candidates = [
    addr.district,
    addr.city_district,
    addr.county,
    addr.city,
    addr.municipality,
    addr.state,
    addr.province,
  ];
  for (const raw of candidates) {
    const val = clean(raw);
    if (!val) continue;
    if (val === primary || primary.includes(val)) continue;
    return val;
  }
  return null;
}

async function fetchNominatimReverse(
  lat: number,
  lng: number,
  extraParams?: Record<string, string>,
  signal?: AbortSignal,
): Promise<NominatimReverseResponse | null> {
  const params = new URLSearchParams({
    format: 'json',
    lat: lat.toFixed(6),
    lon: lng.toFixed(6),
    zoom: '18',
    addressdetails: '1',
    'accept-language': 'zh-CN',
    ...(extraParams ?? {}),
  });

  const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`, {
    signal,
    headers: {
      Accept: 'application/json',
    },
  });
  if (!res.ok) return null;
  return res.json();
}

export async function searchLocations(
  query: string,
  signal?: AbortSignal,
): Promise<NominatimResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const params = new URLSearchParams({
    format: 'json',
    q: trimmed,
    limit: '6',
    'accept-language': 'zh-CN,en',
  });

  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
    signal,
    headers: {
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`地点搜索失败 (HTTP ${res.status})`);
  }

  return res.json();
}

/**
 * High-precision reverse geocoding using OpenStreetMap Nominatim (zoom=18, addressdetails=1, zh-CN).
 * Priority:
 *  1. Scenic / natural landmarks (tourism, leisure, natural, historic, park, peak, water, or scenic top-level name)
 *  2. Village / hamlet (administrative or natural village)
 *  3. Town / suburb / neighbourhood fallback
 * Subtitle: parent administrative region (district / county / city), avoiding duplication.
 */
export async function reverseGeocode(
  lat: number,
  lng: number,
  signal?: AbortSignal,
): Promise<string | null> {
  try {
    const data = await fetchNominatimReverse(lat, lng, undefined, signal);
    if (!data) return null;

    const addr = data.address ?? {};

    // Priority 1: Scenic / Natural landmark
    let primary = extractPriority1Scenic(data);

    // Priority 2: Village / Hamlet
    if (!primary) {
      primary = extractPriority2Village(addr);
    }

    // Smart natural-layer lookup when zoom=18 landed on an unnamed node (e.g. unnamed viewpoint/footway inside a scenic area)
    if (!primary && !signal?.aborted) {
      try {
        const naturalData = await fetchNominatimReverse(
          lat,
          lng,
          { layer: 'natural' },
          signal,
        );
        if (naturalData) {
          primary = extractPriority1Scenic(naturalData);
        }
      } catch {
        // Ignore secondary lookup failure and proceed to Priority 3 fallback
      }
    }

    // Priority 3: Town / Suburb / Neighbourhood fallback
    if (!primary) {
      primary = extractPriority3Fallback(addr);
    }

    if (primary) {
      const subtitle = extractSubtitle(addr, primary);
      return subtitle ? `${primary} · ${subtitle}` : primary;
    }

    if (typeof data.display_name === 'string') {
      return data.display_name.split(',').slice(0, 2).join(' · ').trim();
    }
    return null;
  } catch {
    return null;
  }
}
