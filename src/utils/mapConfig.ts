import type { BaseMapId } from '../types';

export interface BaseMapConfig {
  id: BaseMapId;
  name: string;
  shortName: string;
  subtitle: string;
  url: string;
  referenceUrl?: string;
  attribution: string;
  maxNativeZoom?: number;
  maxZoom: number;
  subdomains?: string;
}

export const INITIAL_CENTER: [number, number] = [35.86, 104.19];
export const INITIAL_ZOOM = 4;

export const BASE_MAPS: Record<BaseMapId, BaseMapConfig> = {
  dark: {
    id: 'dark',
    name: '暗色暗空底图',
    shortName: '暗色',
    subtitle: 'Esri Dark Gray Canvas · 免 Key 暗黑底图，适合看光污染',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    referenceUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
    maxNativeZoom: 16,
    maxZoom: 18,
  },
  satellite: {
    id: 'satellite',
    name: '卫星影像',
    shortName: '卫星',
    subtitle: 'Esri World Imagery · 查地形地貌与停车点',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    maxNativeZoom: 18,
    maxZoom: 18,
  },
  topo: {
    id: 'topo',
    name: '地形等高线',
    shortName: '等高线',
    subtitle: 'OpenTopoMap · 查山体遮挡与海拔',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap, SRTM | &copy; OpenTopoMap',
    maxNativeZoom: 17,
    maxZoom: 17,
    subdomains: 'abc',
  },
};

export const NASA_LIGHT_POLLUTION_LAYER = {
  name: 'NASA VIIRS 夜间灯光 (光污染)',
  // Primary: official NASA GIBS WMTS EPSG:3857 ({z}/{y}/{x}), native up to level 8
  url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png',
  // Automatic fallback: NASA Black Marble 2016 (500m) hosted on Esri Living Atlas CloudFront CDN (free, no key)
  fallbackUrl:
    'https://tiles.arcgis.com/tiles/P3ePLMYs2RVChkJx/arcgis/rest/services/Earth_at_Night_2016/MapServer/tile/{z}/{y}/{x}',
  attribution: 'Imagery &copy; NASA GIBS / Earth Observatory VIIRS Black Marble',
  maxNativeZoom: 8,
  maxZoom: 18,
};

export interface BortleLevelItem {
  range: string;
  label: string;
  desc: string;
  color: string;
}

export const BORTLE_SCALE_ITEMS: BortleLevelItem[] = [
  { range: '1–2 级', label: '极致暗空', desc: '银河清晰投射地景阴影', color: '#090D16' },
  { range: '3–4 级', label: '乡村暗空', desc: '银河结构丰富，地平线微光', color: '#1F2D4A' },
  { range: '5–6 级', label: '郊区过渡', desc: '天顶可见银河，低空受光害', color: '#8A692C' },
  { range: '7–8 级', label: '城市光害', desc: '仅见亮星，需滤镜或窄带', color: '#E69F38' },
  { range: '9 级', label: '市中心', desc: '严重光污染，银河不可见', color: '#FFF4D2' },
];
