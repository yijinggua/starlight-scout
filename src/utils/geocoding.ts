import type { NominatimResult } from '../types';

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

export async function reverseGeocode(
  lat: number,
  lng: number,
  signal?: AbortSignal,
): Promise<string | null> {
  const params = new URLSearchParams({
    format: 'json',
    lat: lat.toFixed(5),
    lon: lng.toFixed(5),
    zoom: '11',
    'accept-language': 'zh-CN,en',
  });

  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`, {
      signal,
      headers: {
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const addr = data?.address;
    if (addr) {
      const parts = [
        addr.natural || addr.peak || addr.tourism || addr.park || addr.village || addr.town,
        addr.county || addr.city_district || addr.suburb,
        addr.city || addr.state || addr.province,
      ].filter(Boolean);
      if (parts.length > 0) {
        return Array.from(new Set(parts)).slice(0, 2).join(' · ');
      }
    }
    if (typeof data?.display_name === 'string') {
      return data.display_name.split(',').slice(0, 2).join(' · ').trim();
    }
    return null;
  } catch {
    return null;
  }
}
