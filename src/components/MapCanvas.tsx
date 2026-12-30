import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { BaseMapId, SavedSpot, SelectedPoint } from '../types';
import {
  BASE_MAPS,
  INITIAL_CENTER,
  INITIAL_ZOOM,
  NASA_LIGHT_POLLUTION_LAYER,
} from '../utils/mapConfig';
import { CATEGORY_META } from '../utils/storage';

interface MapCanvasProps {
  baseMap: BaseMapId;
  lightPollutionEnabled: boolean;
  lightPollutionOpacity: number;
  selectedPoint: SelectedPoint | null;
  savedSpots: SavedSpot[];
  flyToRequest: { lat: number; lng: number; zoom?: number; seq: number } | null;
  zoomDeltaRequest: { delta: number; seq: number } | null;
  onMapSelect: (lat: number, lng: number) => void;
  onSelectSavedSpot: (spot: SavedSpot) => void;
}

function normalizeLongitude(lng: number): number {
  let n = (((lng + 180) % 360) + 360) % 360 - 180;
  if (n === -180 && lng > 0) n = 180;
  return n;
}

/**
 * Custom TileLayer for NASA GIBS WMTS that wraps x modulo 2^z and clamps y
 * so global panning never sends out-of-range TileCol/TileRow (which returns HTTP 400).
 */
class NasaBlackMarbleLayer extends L.TileLayer {
  private urlTemplate: string;

  constructor(urlTemplate: string, options?: L.TileLayerOptions) {
    super(urlTemplate, options);
    this.urlTemplate = urlTemplate;
  }

  switchTemplate(nextTemplate: string): void {
    this.urlTemplate = nextTemplate;
    this.setUrl(nextTemplate, false);
  }

  getTileUrl(coords: L.Coords): string {
    const z = this._getZoomForUrl();
    const maxIndex = Math.pow(2, z);
    const wrappedX = ((coords.x % maxIndex) + maxIndex) % maxIndex;
    if (coords.y < 0 || coords.y >= maxIndex) {
      return L.Util.emptyImageUrl;
    }
    return L.Util.template(this.urlTemplate, {
      z,
      y: coords.y,
      x: wrappedX,
    });
  }
}

export function MapCanvas({
  baseMap,
  lightPollutionEnabled,
  lightPollutionOpacity,
  selectedPoint,
  savedSpots,
  flyToRequest,
  zoomDeltaRequest,
  onMapSelect,
  onSelectSavedSpot,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const refLayerRef = useRef<L.TileLayer | null>(null);
  const nasaLayerRef = useRef<L.TileLayer | null>(null);
  const selectedMarkerRef = useRef<L.Marker | null>(null);
  const spotsLayerRef = useRef<L.LayerGroup | null>(null);
  const onMapSelectRef = useRef(onMapSelect);
  const onSelectSavedSpotRef = useRef(onSelectSavedSpot);

  onMapSelectRef.current = onMapSelect;
  onSelectSavedSpotRef.current = onSelectSavedSpot;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: INITIAL_CENTER,
      zoom: INITIAL_ZOOM,
      minZoom: 2,
      maxZoom: 18,
      zoomControl: false,
      worldCopyJump: true,
      attributionControl: true,
    });

    map.attributionControl.setPrefix(false);

    const spotsLayer = L.layerGroup().addTo(map);
    spotsLayerRef.current = spotsLayer;

    map.on('click', (e: L.LeafletMouseEvent) => {
      const lat = Number(Math.max(-85, Math.min(85, e.latlng.lat)).toFixed(5));
      const lng = Number(normalizeLongitude(e.latlng.lng).toFixed(5));
      onMapSelectRef.current(lat, lng);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      baseLayerRef.current = null;
      refLayerRef.current = null;
      nasaLayerRef.current = null;
      selectedMarkerRef.current = null;
      spotsLayerRef.current = null;
    };
  }, []);

  // Switch base map layer (and optional reference labels overlay for Dark Gray Canvas)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (baseLayerRef.current) {
      map.removeLayer(baseLayerRef.current);
      baseLayerRef.current = null;
    }
    if (refLayerRef.current) {
      map.removeLayer(refLayerRef.current);
      refLayerRef.current = null;
    }

    const cfg = BASE_MAPS[baseMap];
    const layer = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
      ...(cfg.maxNativeZoom ? { maxNativeZoom: cfg.maxNativeZoom } : {}),
      ...(cfg.subdomains ? { subdomains: cfg.subdomains } : {}),
      zIndex: 10,
    });

    layer.addTo(map);
    layer.bringToBack();
    baseLayerRef.current = layer;

    if (cfg.referenceUrl) {
      const refLayer = L.tileLayer(cfg.referenceUrl, {
        maxZoom: cfg.maxZoom,
        ...(cfg.maxNativeZoom ? { maxNativeZoom: cfg.maxNativeZoom } : {}),
        zIndex: 300,
        opacity: 0.85,
      });
      refLayer.addTo(map);
      refLayerRef.current = refLayer;
    }

    // Update NASA blend mode class depending on basemap luminance
    const nasaContainer = nasaLayerRef.current?.getContainer();
    if (nasaContainer) {
      if (baseMap === 'topo') {
        nasaContainer.classList.remove('nasa-light-pollution-screen');
      } else {
        nasaContainer.classList.add('nasa-light-pollution-screen');
      }
    }
  }, [baseMap]);

  // Manage NASA GIBS VIIRS_Black_Marble overlay
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!lightPollutionEnabled || lightPollutionOpacity <= 0) {
      if (nasaLayerRef.current && map.hasLayer(nasaLayerRef.current)) {
        map.removeLayer(nasaLayerRef.current);
      }
      return;
    }

    if (!nasaLayerRef.current) {
      let loadedCount = 0;
      let errorCount = 0;
      let usingFallback = false;

      const nasaLayer = new NasaBlackMarbleLayer(NASA_LIGHT_POLLUTION_LAYER.url, {
        attribution: NASA_LIGHT_POLLUTION_LAYER.attribution,
        maxNativeZoom: NASA_LIGHT_POLLUTION_LAYER.maxNativeZoom,
        maxZoom: NASA_LIGHT_POLLUTION_LAYER.maxZoom,
        tileSize: 256,
        opacity: lightPollutionOpacity / 100,
        zIndex: 250,
        className: baseMap === 'topo' ? '' : 'nasa-light-pollution-screen',
      });

      nasaLayer.on('tileload', () => {
        loadedCount += 1;
        if (containerRef.current) {
          containerRef.current.dataset.nasaLoaded = String(loadedCount);
          containerRef.current.dataset.nasaSource = usingFallback ? 'fallback-mirror' : 'nasa-gibs';
        }
      });

      nasaLayer.on('tileerror', (ev: L.TileErrorEvent) => {
        errorCount += 1;
        if (containerRef.current) {
          containerRef.current.dataset.nasaErrors = String(errorCount);
          containerRef.current.dataset.nasaLastError = ev.tile?.src ?? 'unknown';
        }
        // Automatically switch to NASA Black Marble 2016 CloudFront mirror if primary GIBS endpoint fails
        if (!usingFallback && loadedCount === 0 && errorCount >= 3) {
          usingFallback = true;
          nasaLayer.switchTemplate(NASA_LIGHT_POLLUTION_LAYER.fallbackUrl);
        }
      });

      nasaLayerRef.current = nasaLayer;
    }

    if (!map.hasLayer(nasaLayerRef.current)) {
      nasaLayerRef.current.addTo(map);
    }

    nasaLayerRef.current.setOpacity(lightPollutionOpacity / 100);
    const container = nasaLayerRef.current.getContainer();
    if (container) {
      if (baseMap === 'topo') {
        container.classList.remove('nasa-light-pollution-screen');
      } else {
        container.classList.add('nasa-light-pollution-screen');
      }
    }
  }, [lightPollutionEnabled, lightPollutionOpacity, baseMap]);

  // Render active clicked point marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (selectedMarkerRef.current) {
      map.removeLayer(selectedMarkerRef.current);
      selectedMarkerRef.current = null;
    }

    if (!selectedPoint) return;

    if (selectedPoint.spotId) return;

    const icon = L.divIcon({
      className: '',
      html: `<div class="selected-point-pin"><span class="selected-point-ring"></span><span class="selected-point-dot"></span></div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    selectedMarkerRef.current = L.marker([selectedPoint.lat, selectedPoint.lng], {
      icon,
      interactive: false,
      zIndexOffset: 600,
    }).addTo(map);
  }, [selectedPoint]);

  // Render saved photography spots markers
  useEffect(() => {
    const group = spotsLayerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const spot of savedSpots) {
      const meta = CATEGORY_META[spot.category];
      const isActive = selectedPoint?.spotId === spot.id;
      const icon = L.divIcon({
        className: '',
        html: `<div class="saved-spot-marker ${isActive ? 'is-active' : ''}" style="--spot-color:${meta.color}" title="${spot.name.replace(/"/g, '&quot;')}">${meta.emoji}</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });

      const marker = L.marker([spot.lat, spot.lng], {
        icon,
        zIndexOffset: isActive ? 700 : 400,
      });

      marker.bindTooltip(`${spot.name} · ${spot.category}`, {
        direction: 'top',
        offset: [0, -16],
        opacity: 0.94,
      });

      marker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        onSelectSavedSpotRef.current(spot);
      });

      marker.addTo(group);
    }
  }, [savedSpots, selectedPoint?.spotId]);

  // Handle imperative flyTo requests
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToRequest) return;
    const targetZoom = flyToRequest.zoom ?? Math.max(map.getZoom(), 9);
    map.flyTo([flyToRequest.lat, flyToRequest.lng], targetZoom, {
      duration: 0.9,
      easeLinearity: 0.25,
    });
  }, [flyToRequest]);

  // Handle custom zoom buttons
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !zoomDeltaRequest) return;
    map.setZoom(map.getZoom() + zoomDeltaRequest.delta);
  }, [zoomDeltaRequest]);

  return (
    <div
      id="starlight-map"
      ref={containerRef}
      className="fixed inset-0 h-full w-full z-0"
      aria-label="星光踩点交互地图"
    />
  );
}
