import { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Search, Sparkles, WifiOff, X } from 'lucide-react';
import type { NominatimResult } from '../types';
import { searchLocations } from '../utils/geocoding';

interface TopSearchBarProps {
  isOnline: boolean;
  onSelectSearchResult: (lat: number, lng: number, label: string) => void;
}

export function TopSearchBar({ isOnline, onSelectSearchResult }: TopSearchBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<NominatimResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openDropdown, setOpenDropdown] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const onOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenDropdown(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const runSearch = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) {
      setResults([]);
      setError(null);
      setOpenDropdown(false);
      return;
    }

    if (!isOnline) {
      setError('当前处于离线模式，地点搜索暂不可用');
      setResults([]);
      setOpenDropdown(true);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsSearching(true);
    setError(null);
    setOpenDropdown(true);

    try {
      const items = await searchLocations(trimmed, controller.signal);
      setResults(items);
      if (items.length === 0) {
        setError('未找到匹配地点，可尝试输入地名、山峰或经纬度');
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError('搜索服务响应较慢，请稍后再试');
      }
    } finally {
      setIsSearching(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    // Also allow direct "lat, lng" coordinate input!
    const coordMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*[,，\s]\s*(-?\d+(?:\.\d+)?)$/);
    if (coordMatch) {
      const lat = Number(coordMatch[1]);
      const lng = Number(coordMatch[2]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        setOpenDropdown(false);
        onSelectSearchResult(lat, lng, `${lat.toFixed(4)}, ${lng.toFixed(4)}`);
        return;
      }
    }
    void runSearch(trimmed);
  };

  return (
    <header
      ref={containerRef}
      className="pointer-events-none fixed top-0 left-0 right-0 z-30 flex justify-center px-3 pt-3 sm:px-4 sm:pt-4"
    >
      <div className="pointer-events-auto relative w-full max-w-xl">
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 rounded-2xl border border-slate-400/15 bg-[#0D1424]/88 px-3 py-2 shadow-[0_10px_32px_rgba(0,0,0,0.48)] backdrop-blur-xl transition-colors focus-within:border-amber-400/40"
        >
          <div className="flex shrink-0 items-center gap-1.5 pr-1">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <Sparkles className="h-4 w-4" />
            </span>
            <h1 className="hidden text-sm font-semibold tracking-wide text-slate-100 sm:block">
              星光踩点助手
            </h1>
          </div>

          <div className="h-4 w-px shrink-0 bg-slate-700/70 hidden sm:block" />

          <div className="relative flex flex-1 items-center">
            <Search className="pointer-events-none h-4 w-4 shrink-0 text-slate-400" />
            <input
              id="location-search-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => {
                if (results.length > 0 || error) setOpenDropdown(true);
              }}
              placeholder="搜索山峰、暗空公园、城市或经纬度…"
              className="w-full bg-transparent px-2.5 py-1 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
              autoComplete="off"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setResults([]);
                  setError(null);
                  setOpenDropdown(false);
                }}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                aria-label="清空搜索"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            id="location-search-submit"
            type="submit"
            disabled={isSearching}
            className="shrink-0 rounded-xl bg-amber-500/90 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
          >
            {isSearching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : '搜索'}
          </button>
        </form>

        {!isOnline && (
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-[#141A29]/95 px-3 py-1 text-xs text-amber-300 shadow-lg backdrop-blur-md">
            <WifiOff className="h-3.5 w-3.5" />
            <span>离线模式 · 本地天文计算、曝光计算器与机位收藏可用</span>
          </div>
        )}

        {openDropdown && (results.length > 0 || error || isSearching) && (
          <div
            id="search-results-dropdown"
            className="night-scroll mt-2 max-h-72 overflow-y-auto rounded-2xl border border-slate-400/15 bg-[#0E1627]/96 p-1.5 shadow-[0_16px_42px_rgba(0,0,0,0.65)] backdrop-blur-xl"
          >
            {isSearching && (
              <div className="flex items-center gap-2 px-3 py-3 text-xs text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                <span>正在检索 OpenStreetMap 地点…</span>
              </div>
            )}

            {!isSearching && error && (
              <div className="px-3 py-2.5 text-xs text-slate-400">{error}</div>
            )}

            {!isSearching &&
              results.map((item) => {
                const parts = item.display_name.split(',');
                const primary = parts[0]?.trim() || item.display_name;
                const secondary = parts.slice(1, 4).join(' · ').trim();
                const lat = Number(item.lat);
                const lng = Number(item.lon);

                return (
                  <button
                    key={item.place_id}
                    type="button"
                    onClick={() => {
                      setOpenDropdown(false);
                      setQuery(primary);
                      onSelectSearchResult(lat, lng, primary);
                    }}
                    className="flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-800/80"
                  >
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-slate-100">{primary}</div>
                      {secondary && (
                        <div className="truncate text-xs text-slate-400">{secondary}</div>
                      )}
                    </div>
                    <span className="font-mono-num shrink-0 text-[11px] text-slate-500">
                      {lat.toFixed(2)}, {lng.toFixed(2)}
                    </span>
                  </button>
                );
              })}
          </div>
        )}
      </div>
    </header>
  );
}
