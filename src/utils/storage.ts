import type { SavedSpot, SpotCategory } from '../types';

const SPOTS_STORAGE_KEY = 'starlight_scout_spots_v1';

const VALID_CATEGORIES: SpotCategory[] = ['星空', '日出', '日落', '风光'];

export const CATEGORY_META: Record<
  SpotCategory,
  { color: string; bg: string; border: string; emoji: string }
> = {
  星空: {
    color: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.35)',
    emoji: '✦',
  },
  日出: {
    color: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.14)',
    border: 'rgba(245, 158, 11, 0.35)',
    emoji: '☀',
  },
  日落: {
    color: '#F97316',
    bg: 'rgba(249, 115, 22, 0.15)',
    border: 'rgba(249, 115, 22, 0.35)',
    emoji: '◐',
  },
  风光: {
    color: '#34D399',
    bg: 'rgba(52, 211, 153, 0.14)',
    border: 'rgba(52, 211, 153, 0.35)',
    emoji: '▲',
  },
};

export function loadSavedSpots(): SavedSpot[] {
  try {
    const raw = localStorage.getItem(SPOTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidSpot);
  } catch {
    return [];
  }
}

export function persistSavedSpots(spots: SavedSpot[]): void {
  try {
    localStorage.setItem(SPOTS_STORAGE_KEY, JSON.stringify(spots));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function isValidSpot(item: unknown): item is SavedSpot {
  if (!item || typeof item !== 'object') return false;
  const obj = item as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    typeof obj.name === 'string' &&
    typeof obj.lat === 'number' &&
    Number.isFinite(obj.lat) &&
    typeof obj.lng === 'number' &&
    Number.isFinite(obj.lng) &&
    typeof obj.category === 'string' &&
    VALID_CATEGORIES.includes(obj.category as SpotCategory)
  );
}

export function createSpotId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `spot_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function exportSpotsToJson(spots: SavedSpot[]): void {
  const payload = {
    app: '星光踩点助手',
    version: 1,
    exportedAt: new Date().toISOString(),
    spots,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `starlight-spots-backup-${today}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseImportedSpots(jsonText: string): SavedSpot[] {
  const parsed = JSON.parse(jsonText);
  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && Array.isArray(parsed.spots)
      ? parsed.spots
      : null;

  if (!rawList) {
    throw new Error('JSON 格式无效：未找到机位数组');
  }

  const normalized: SavedSpot[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const lat = Number(obj.lat);
    const lng = Number(obj.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      continue;
    }
    const category = VALID_CATEGORIES.includes(obj.category as SpotCategory)
      ? (obj.category as SpotCategory)
      : '星空';
    const nowIso = new Date().toISOString();
    normalized.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : createSpotId(),
      name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : '未命名机位',
      lat,
      lng,
      category,
      notes: typeof obj.notes === 'string' ? obj.notes : '',
      createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : nowIso,
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : nowIso,
    });
  }

  if (normalized.length === 0) {
    throw new Error('未在文件中解析到有效机位');
  }
  return normalized;
}
