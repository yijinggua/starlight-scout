import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExposureCalculatorModal } from './components/ExposureCalculatorModal';
import { MapCanvas } from './components/MapCanvas';
import { MapControls } from './components/MapControls';
import { SavedSpotsModal } from './components/SavedSpotsModal';
import { SpotBottomDrawer } from './components/SpotBottomDrawer';
import { SpotEditorModal } from './components/SpotEditorModal';
import { TopSearchBar } from './components/TopSearchBar';
import type {
  BaseMapId,
  SavedSpot,
  SelectedPoint,
  SpotCategory,
  WeatherData,
} from './types';
import {
  calculateAstroSummary,
  estimateLocationTimezone,
  getTodayDateKey,
} from './utils/astro';
import { reverseGeocode } from './utils/geocoding';
import {
  createSpotId,
  loadSavedSpots,
  persistSavedSpots,
} from './utils/storage';
import { fetchOpenMeteoWeather } from './utils/weather';

export function App() {
  const [baseMap, setBaseMap] = useState<BaseMapId>('dark');
  const [lightPollutionEnabled, setLightPollutionEnabled] = useState(true);
  const [lightPollutionOpacity, setLightPollutionOpacity] = useState(70);

  const [selectedPoint, setSelectedPoint] = useState<SelectedPoint | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayDateKey());

  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [weatherRetrySeq, setWeatherRetrySeq] = useState(0);

  const [savedSpots, setSavedSpots] = useState<SavedSpot[]>(() => loadSavedSpots());
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [spotsModalOpen, setSpotsModalOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);

  const [isLocating, setIsLocating] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [toast, setToast] = useState<string | null>(null);

  const [flyToRequest, setFlyToRequest] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    seq: number;
  } | null>(null);
  const [zoomDeltaRequest, setZoomDeltaRequest] = useState<{
    delta: number;
    seq: number;
  } | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  // Track online/offline status for mountain/field usage
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      showToast('网络已恢复，可拉取最新云量预报');
    };
    const onOffline = () => {
      setIsOnline(false);
      showToast('已进入离线模式 · 本地天文、曝光计算与机位仍可用');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [showToast]);

  // Persist spots to localStorage
  useEffect(() => {
    persistSavedSpots(savedSpots);
  }, [savedSpots]);

  // Escape key closes active overlay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (editorOpen) setEditorOpen(false);
      else if (calculatorOpen) setCalculatorOpen(false);
      else if (spotsModalOpen) setSpotsModalOpen(false);
      else if (selectedPoint) setSelectedPoint(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editorOpen, calculatorOpen, spotsModalOpen, selectedPoint]);

  const activeSavedSpot = useMemo(() => {
    if (!selectedPoint) return null;
    if (selectedPoint.spotId) {
      return savedSpots.find((s) => s.id === selectedPoint.spotId) ?? null;
    }
    return (
      savedSpots.find(
        (s) =>
          Math.abs(s.lat - selectedPoint.lat) < 0.0002 &&
          Math.abs(s.lng - selectedPoint.lng) < 0.0002,
      ) ?? null
    );
  }, [selectedPoint, savedSpots]);

  // Fetch Open-Meteo 3-day hourly forecast whenever selected point changes
  useEffect(() => {
    if (!selectedPoint) {
      setWeather(null);
      setWeatherError(null);
      setWeatherLoading(false);
      return;
    }

    const controller = new AbortController();
    setWeatherLoading(true);
    setWeatherError(null);

    fetchOpenMeteoWeather(selectedPoint.lat, selectedPoint.lng, controller.signal)
      .then((data) => {
        setWeather(data);
        setWeatherLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name === 'AbortError') return;
        setWeather(null);
        setWeatherError(err instanceof Error ? err.message : '气象数据加载失败');
        setWeatherLoading(false);
      });

    return () => controller.abort();
  }, [selectedPoint?.lat, selectedPoint?.lng, weatherRetrySeq]);

  // Reverse geocode unnamed map clicks cleanly
  useEffect(() => {
    if (!selectedPoint || selectedPoint.label || selectedPoint.spotId || !isOnline) return;
    const controller = new AbortController();
    const { lat, lng } = selectedPoint;

    reverseGeocode(lat, lng, controller.signal).then((placeName) => {
      if (!placeName) return;
      setSelectedPoint((curr) => {
        if (!curr || curr.lat !== lat || curr.lng !== lng || curr.label) return curr;
        return { ...curr, label: placeName };
      });
    });

    return () => controller.abort();
  }, [selectedPoint?.lat, selectedPoint?.lng, selectedPoint?.label, selectedPoint?.spotId, isOnline]);

  const effectiveTimezone = useMemo(() => {
    if (weather) {
      return {
        timeZone: weather.timezone,
        utcOffsetSeconds: weather.utcOffsetSeconds,
        label: `${weather.timezoneAbbreviation} · 当地时区`,
      };
    }
    if (!selectedPoint) return null;
    return estimateLocationTimezone(selectedPoint.lat, selectedPoint.lng);
  }, [weather, selectedPoint]);

  const astroSummary = useMemo(() => {
    if (!selectedPoint) return null;
    return calculateAstroSummary(
      selectedPoint.lat,
      selectedPoint.lng,
      selectedDate,
      effectiveTimezone?.utcOffsetSeconds,
    );
  }, [selectedPoint, selectedDate, effectiveTimezone?.utcOffsetSeconds]);

  const handleMapSelect = useCallback((lat: number, lng: number) => {
    setSelectedPoint({ lat, lng });
  }, []);

  const handleSelectSearchResult = useCallback((lat: number, lng: number, label?: string) => {
    setSelectedPoint({ lat, lng, label });
    setFlyToRequest((prev) => ({ lat, lng, zoom: 13, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleSelectSavedSpot = useCallback((spot: SavedSpot) => {
    setSelectedPoint({ lat: spot.lat, lng: spot.lng, label: spot.name, spotId: spot.id });
    setFlyToRequest((prev) => ({
      lat: spot.lat,
      lng: spot.lng,
      zoom: 12,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const handleLocateMe = useCallback(() => {
    if (!navigator.geolocation) {
      showToast('当前浏览器不支持 GPS 定位');
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setIsLocating(false);
        setSelectedPoint({ lat, lng, label: '当前 GPS 位置' });
        setFlyToRequest((prev) => ({ lat, lng, zoom: 12, seq: (prev?.seq ?? 0) + 1 }));
        showToast('已定位到当前位置');
      },
      (err) => {
        setIsLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          showToast('定位权限被拒绝，请在浏览器设置中允许位置权限');
        } else {
          showToast('暂时无法获取 GPS 信号，请稍后重试');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }, [showToast]);

  const handleSaveSpot = useCallback(
    (data: { name: string; category: SpotCategory; notes: string }) => {
      if (!selectedPoint) return;
      const nowIso = new Date().toISOString();

      if (activeSavedSpot) {
        setSavedSpots((prev) =>
          prev.map((s) =>
            s.id === activeSavedSpot.id
              ? { ...s, name: data.name, category: data.category, notes: data.notes, updatedAt: nowIso }
              : s,
          ),
        );
        setSelectedPoint((curr) =>
          curr ? { ...curr, label: data.name, spotId: activeSavedSpot.id } : curr,
        );
        showToast(`已更新机位「${data.name}」`);
      } else {
        const newSpot: SavedSpot = {
          id: createSpotId(),
          name: data.name,
          lat: selectedPoint.lat,
          lng: selectedPoint.lng,
          category: data.category,
          notes: data.notes,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setSavedSpots((prev) => [newSpot, ...prev]);
        setSelectedPoint((curr) =>
          curr ? { ...curr, label: data.name, spotId: newSpot.id } : curr,
        );
        showToast(`已收藏机位「${data.name}」`);
      }
      setEditorOpen(false);
    },
    [selectedPoint, activeSavedSpot, showToast],
  );

  const handleDeleteSpot = useCallback(
    (id: string) => {
      setSavedSpots((prev) => prev.filter((s) => s.id !== id));
      setSelectedPoint((curr) => (curr?.spotId === id ? { ...curr, spotId: undefined } : curr));
      setEditorOpen(false);
      showToast('已删除收藏机位');
    },
    [showToast],
  );

  const handleImportSpots = useCallback(
    (incoming: SavedSpot[]) => {
      setSavedSpots((prev) => {
        const byId = new Map<string, SavedSpot>();
        for (const s of prev) byId.set(s.id, s);
        for (const s of incoming) byId.set(s.id, s);
        return Array.from(byId.values());
      });
      showToast(`已导入 ${incoming.length} 个机位`);
    },
    [showToast],
  );

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#0B101B]">
      {/* Fullscreen Interactive WGS-84 Map */}
      <MapCanvas
        baseMap={baseMap}
        lightPollutionEnabled={lightPollutionEnabled}
        lightPollutionOpacity={lightPollutionOpacity}
        selectedPoint={selectedPoint}
        savedSpots={savedSpots}
        flyToRequest={flyToRequest}
        zoomDeltaRequest={zoomDeltaRequest}
        onMapSelect={handleMapSelect}
        onSelectSavedSpot={handleSelectSavedSpot}
      />

      {/* Top Search & Offline Status */}
      <TopSearchBar isOnline={isOnline} onSelectSearchResult={handleSelectSearchResult} />

      {/* Right Floating Action Controls & Bottom-Left Bortle Legend */}
      <MapControls
        baseMap={baseMap}
        onChangeBaseMap={setBaseMap}
        lightPollutionEnabled={lightPollutionEnabled}
        onToggleLightPollution={() => setLightPollutionEnabled((v) => !v)}
        lightPollutionOpacity={lightPollutionOpacity}
        onChangeLightPollutionOpacity={setLightPollutionOpacity}
        isLocating={isLocating}
        onLocateMe={handleLocateMe}
        onOpenCalculator={() => setCalculatorOpen(true)}
        onOpenSpots={() => setSpotsModalOpen(true)}
        savedSpotsCount={savedSpots.length}
        onZoomIn={() => setZoomDeltaRequest((p) => ({ delta: 1, seq: (p?.seq ?? 0) + 1 }))}
        onZoomOut={() => setZoomDeltaRequest((p) => ({ delta: -1, seq: (p?.seq ?? 0) + 1 }))}
        drawerOpen={Boolean(selectedPoint)}
      />

      {/* Bottom Drawer for Selected Map Point */}
      {selectedPoint && astroSummary && (
        <SpotBottomDrawer
          point={selectedPoint}
          savedSpot={activeSavedSpot}
          selectedDate={selectedDate}
          onChangeDate={setSelectedDate}
          astro={astroSummary}
          timeZone={effectiveTimezone?.timeZone}
          timezoneLabel={effectiveTimezone?.label ?? '本地时区'}
          weather={weather}
          weatherLoading={weatherLoading}
          weatherError={weatherError}
          onRetryWeather={() => setWeatherRetrySeq((n) => n + 1)}
          isOnline={isOnline}
          onClose={() => setSelectedPoint(null)}
          onOpenSaveEditor={() => setEditorOpen(true)}
        />
      )}

      {/* Star Exposure Calculator Modal (500 & NPF) */}
      <ExposureCalculatorModal open={calculatorOpen} onClose={() => setCalculatorOpen(false)} />

      {/* Saved Spots Collection Modal */}
      <SavedSpotsModal
        open={spotsModalOpen}
        spots={savedSpots}
        onClose={() => setSpotsModalOpen(false)}
        onSelectSpot={handleSelectSavedSpot}
        onDeleteSpot={handleDeleteSpot}
        onImportSpots={handleImportSpots}
      />

      {/* Save / Edit Spot Modal */}
      <SpotEditorModal
        open={editorOpen}
        point={selectedPoint}
        existingSpot={activeSavedSpot}
        onClose={() => setEditorOpen(false)}
        onSave={handleSaveSpot}
        onDelete={handleDeleteSpot}
      />

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="pointer-events-none fixed left-1/2 top-18 z-50 -translate-x-1/2 rounded-full border border-slate-400/20 bg-[#0D1424]/95 px-4 py-2 text-xs font-medium text-slate-100 shadow-[0_12px_32px_rgba(0,0,0,0.6)] backdrop-blur-xl"
        >
          {toast}
        </div>
      )}
    </main>
  );
}

export default App;
