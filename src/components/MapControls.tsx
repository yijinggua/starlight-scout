import { useState } from 'react';
import {
  Aperture,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Layers,
  Loader2,
  LocateFixed,
  Minus,
  Plus,
  Sparkles,
} from 'lucide-react';
import type { BaseMapId } from '../types';
import { BASE_MAPS, BORTLE_SCALE_ITEMS } from '../utils/mapConfig';

interface MapControlsProps {
  baseMap: BaseMapId;
  onChangeBaseMap: (id: BaseMapId) => void;
  lightPollutionEnabled: boolean;
  onToggleLightPollution: () => void;
  lightPollutionOpacity: number;
  onChangeLightPollutionOpacity: (val: number) => void;
  isLocating: boolean;
  onLocateMe: () => void;
  onOpenCalculator: () => void;
  onOpenSpots: () => void;
  savedSpotsCount: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  drawerOpen: boolean;
}

export function MapControls({
  baseMap,
  onChangeBaseMap,
  lightPollutionEnabled,
  onToggleLightPollution,
  lightPollutionOpacity,
  onChangeLightPollutionOpacity,
  isLocating,
  onLocateMe,
  onOpenCalculator,
  onOpenSpots,
  savedSpotsCount,
  onZoomIn,
  onZoomOut,
  drawerOpen,
}: MapControlsProps) {
  const [layersOpen, setLayersOpen] = useState(false);
  const [bortleExpanded, setBortleExpanded] = useState(false);

  return (
    <>
      {/* Right-side thumb-friendly floating action rail */}
      <div className="fixed right-3 top-20 z-20 flex flex-col items-end gap-2.5 sm:right-4 sm:top-20">
        {/* Layer & Light Pollution Control Trigger */}
        <div className="relative">
          <button
            id="btn-layer-panel"
            type="button"
            onClick={() => setLayersOpen((v) => !v)}
            className={`flex h-11 w-11 items-center justify-center rounded-2xl border shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-xl transition active:scale-95 ${
              layersOpen
                ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                : 'border-slate-400/15 bg-[#0D1424]/88 text-slate-200 hover:border-slate-400/30 hover:text-white'
            }`}
            title="底图与光污染图层"
            aria-label="切换底图与光污染透明度"
          >
            <Layers className="h-5 w-5" />
          </button>

          {layersOpen && (
            <div
              id="layer-control-popover"
              className="absolute right-13 top-0 w-72 rounded-2xl border border-slate-400/18 bg-[#0D1424]/96 p-3.5 shadow-[0_18px_46px_rgba(0,0,0,0.7)] backdrop-blur-xl"
            >
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold tracking-wide text-slate-200">
                  底图选择 (WGS-84)
                </span>
                <span className="text-[11px] text-slate-500">无偏移</span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(Object.keys(BASE_MAPS) as BaseMapId[]).map((id) => {
                  const item = BASE_MAPS[id];
                  const active = baseMap === id;
                  return (
                    <button
                      key={id}
                      id={`basemap-${id}`}
                      type="button"
                      onClick={() => onChangeBaseMap(id)}
                      className={`rounded-xl border px-2 py-2 text-center text-xs font-medium transition ${
                        active
                          ? 'border-amber-400/60 bg-amber-500/18 text-amber-200'
                          : 'border-slate-700/60 bg-slate-900/60 text-slate-300 hover:border-slate-600 hover:text-white'
                      }`}
                    >
                      {item.shortName}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-400">{BASE_MAPS[baseMap].subtitle}</p>

              <div className="my-3 h-px bg-slate-800" />

              {/* NASA GIBS VIIRS Black Marble Light Pollution Controls */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                    <span className="text-xs font-semibold text-slate-200">NASA 光污染图层</span>
                  </div>
                  <button
                    id="toggle-light-pollution"
                    type="button"
                    onClick={onToggleLightPollution}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                      lightPollutionEnabled
                        ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {lightPollutionEnabled ? '已开启' : '已关闭'}
                  </button>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                    <span>夜间灯光透明度</span>
                    <span className="font-mono-num text-amber-300">
                      {lightPollutionEnabled ? lightPollutionOpacity : 0}%
                    </span>
                  </div>
                  <input
                    id="light-pollution-opacity-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={lightPollutionEnabled ? lightPollutionOpacity : 0}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!lightPollutionEnabled && val > 0) {
                        onToggleLightPollution();
                      }
                      onChangeLightPollutionOpacity(val);
                    }}
                    className="night-slider w-full"
                    aria-label="光污染图层透明度"
                  />
                  <div className="mt-1 flex justify-between text-[10px] text-slate-500">
                    <span>0%</span>
                    <span>VIIRS Black Marble</span>
                    <span>100%</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* One-tap GPS Location */}
        <button
          id="btn-gps-locate"
          type="button"
          onClick={onLocateMe}
          disabled={isLocating}
          className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-400/15 bg-[#0D1424]/88 text-slate-200 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-xl transition hover:border-sky-400/40 hover:text-sky-300 active:scale-95 disabled:opacity-60"
          title="定位到当前位置"
          aria-label="获取当前 GPS 定位"
        >
          {isLocating ? (
            <Loader2 className="h-5 w-5 animate-spin text-sky-400" />
          ) : (
            <LocateFixed className="h-5 w-5" />
          )}
        </button>

        {/* Star Exposure Calculator */}
        <button
          id="btn-exposure-calculator"
          type="button"
          onClick={onOpenCalculator}
          className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-400/15 bg-[#0D1424]/88 text-amber-300 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-xl transition hover:border-amber-400/45 hover:bg-amber-500/15 active:scale-95"
          title="星空曝光计算器 (500 / NPF 法则)"
          aria-label="打开星空曝光计算器"
        >
          <Aperture className="h-5 w-5" />
        </button>

        {/* Saved Spots Collection */}
        <button
          id="btn-saved-spots"
          type="button"
          onClick={onOpenSpots}
          className="relative flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-400/15 bg-[#0D1424]/88 text-slate-200 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-xl transition hover:border-emerald-400/40 hover:text-emerald-300 active:scale-95"
          title="我的机位收藏夹"
          aria-label="打开我的机位收藏夹"
        >
          <Bookmark className="h-5 w-5" />
          {savedSpotsCount > 0 && (
            <span className="font-mono-num absolute -right-1 -top-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-slate-950 shadow">
              {savedSpotsCount}
            </span>
          )}
        </button>

        {/* Compact Zoom Controls */}
        <div className="mt-1 hidden flex-col overflow-hidden rounded-2xl border border-slate-400/15 bg-[#0D1424]/85 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-xl sm:flex">
          <button
            type="button"
            onClick={onZoomIn}
            className="flex h-9 w-11 items-center justify-center text-slate-300 transition hover:bg-slate-800/80 hover:text-white"
            aria-label="放大地图"
          >
            <Plus className="h-4 w-4" />
          </button>
          <div className="h-px bg-slate-800" />
          <button
            type="button"
            onClick={onZoomOut}
            className="flex h-9 w-11 items-center justify-center text-slate-300 transition hover:bg-slate-800/80 hover:text-white"
            aria-label="缩小地图"
          >
            <Minus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom-left Bortle Dark-Sky Scale Legend + Quick Opacity Bar */}
      <div
        id="bortle-legend"
        className={`fixed bottom-4 left-3 z-20 transition-all duration-300 sm:left-4 ${
          drawerOpen ? 'pointer-events-none translate-y-6 opacity-0' : 'translate-y-0 opacity-100'
        }`}
      >
        <div className="w-56 rounded-2xl border border-slate-400/15 bg-[#0D1424]/88 p-2.5 shadow-[0_10px_30px_rgba(0,0,0,0.5)] backdrop-blur-xl sm:w-64">
          <button
            type="button"
            onClick={() => setBortleExpanded((v) => !v)}
            className="flex w-full items-center justify-between text-left"
          >
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              <span className="text-[11px] font-semibold text-slate-200">
                波特尔暗空等级参考
              </span>
            </div>
            <span className="text-slate-400">
              {bortleExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </span>
          </button>

          {/* Compact gradient scale bar */}
          <div className="mt-2">
            <div
              className="h-2 w-full rounded-full ring-1 ring-slate-700/80"
              style={{
                background:
                  'linear-gradient(90deg, #090D16 0%, #1F2D4A 28%, #8A692C 55%, #E69F38 80%, #FFF4D2 100%)',
              }}
            />
            <div className="font-mono-num mt-1 flex justify-between text-[10px] text-slate-400">
              <span>B1 暗空</span>
              <span>B5 郊区</span>
              <span>B9 城市</span>
            </div>
          </div>

          {bortleExpanded && (
            <div className="mt-2.5 space-y-1.5 border-t border-slate-800/80 pt-2">
              {BORTLE_SCALE_ITEMS.map((item) => (
                <div key={item.range} className="flex items-center gap-2 text-[11px]">
                  <span
                    className="h-3 w-3 shrink-0 rounded-sm ring-1 ring-slate-600/80"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="font-mono-num w-11 shrink-0 text-slate-300">{item.range}</span>
                  <span className="shrink-0 font-medium text-slate-200">{item.label}</span>
                  <span className="truncate text-[10px] text-slate-500">{item.desc}</span>
                </div>
              ))}
            </div>
          )}

          {/* Direct quick opacity bar for one-handed light-pollution peeking */}
          <div className="mt-2 flex items-center gap-2 border-t border-slate-800/80 pt-2">
            <span className="shrink-0 text-[10px] text-slate-400">光害</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={lightPollutionEnabled ? lightPollutionOpacity : 0}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (!lightPollutionEnabled && v > 0) onToggleLightPollution();
                onChangeLightPollutionOpacity(v);
              }}
              className="night-slider flex-1"
              aria-label="快捷调节光污染透明度"
            />
            <span className="font-mono-num w-7 text-right text-[10px] text-amber-300">
              {lightPollutionEnabled ? lightPollutionOpacity : 0}%
            </span>
          </div>
        </div>
      </div>

      {/* Subtle tap hint when no spot is selected yet */}
      {!drawerOpen && (
        <div className="pointer-events-none fixed bottom-4 right-3 z-10 hidden sm:block">
          <div className="rounded-xl border border-slate-400/12 bg-[#0D1424]/78 px-3 py-1.5 text-xs text-slate-400 backdrop-blur-md">
            点击地图任意点查看光影、云层与晚霞概率
          </div>
        </div>
      )}
    </>
  );
}
