import { useRef, useState } from 'react';
import { Bookmark, Download, MapPin, Trash2, Upload, X } from 'lucide-react';
import type { SavedSpot, SpotCategory } from '../types';
import { CATEGORY_META, exportSpotsToJson, parseImportedSpots } from '../utils/storage';

interface SavedSpotsModalProps {
  open: boolean;
  spots: SavedSpot[];
  onClose: () => void;
  onSelectSpot: (spot: SavedSpot) => void;
  onDeleteSpot: (id: string) => void;
  onImportSpots: (spots: SavedSpot[]) => void;
}

const FILTER_TABS: Array<'全部' | SpotCategory> = ['全部', '星空', '日出', '日落', '风光'];

export function SavedSpotsModal({
  open,
  spots,
  onClose,
  onSelectSpot,
  onDeleteSpot,
  onImportSpots,
}: SavedSpotsModalProps) {
  const [filter, setFilter] = useState<'全部' | SpotCategory>('全部');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const filtered = filter === '全部' ? spots : spots.filter((s) => s.category === filter);

  const handleExport = () => {
    if (spots.length === 0) {
      setFeedback({ type: 'err', text: '当前没有可导出的收藏机位' });
      return;
    }
    exportSpotsToJson(spots);
    setFeedback({ type: 'ok', text: `已导出 ${spots.length} 个机位至 JSON 备份文件` });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseImportedSpots(text);
      onImportSpots(parsed);
      setFeedback({ type: 'ok', text: `成功导入并合并 ${parsed.length} 个机位` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '导入失败，请检查 JSON 文件格式',
      });
    }
  };

  return (
    <div
      id="saved-spots-modal"
      role="dialog"
      aria-modal="true"
      aria-label="我的机位收藏夹"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pb-safe flex max-h-[88dvh] w-full max-w-lg flex-col rounded-t-3xl border border-slate-400/18 bg-[#0D1424] shadow-[0_24px_60px_rgba(0,0,0,0.8)] sm:rounded-3xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800/80 px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Bookmark className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                我的机位收藏夹 ({spots.length})
              </h2>
              <p className="text-[11px] text-slate-400">保存在本地设备 · 断网可随时查看</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-100"
            aria-label="关闭收藏夹"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category Filter + Backup Buttons */}
        <div className="shrink-0 space-y-2.5 border-b border-slate-800/80 px-5 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_TABS.map((tab) => {
              const active = filter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40'
                      : 'bg-slate-800/70 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              id="btn-export-spots"
              type="button"
              onClick={handleExport}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-amber-400/40 hover:text-amber-200"
            >
              <Download className="h-3.5 w-3.5" />
              <span>导出 JSON 备份</span>
            </button>
            <button
              id="btn-import-spots"
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-sky-400/40 hover:text-sky-200"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>导入 JSON 备份</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          {feedback && (
            <div
              className={`rounded-xl px-3 py-2 text-xs ${
                feedback.type === 'ok'
                  ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border border-red-500/30 bg-red-500/10 text-red-300'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>

        {/* Spots List */}
        <div className="night-scroll flex-1 space-y-2 overflow-y-auto px-5 py-3">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center text-slate-500">
              <MapPin className="mb-2 h-7 w-7 opacity-50" />
              <p className="text-sm text-slate-400">暂无已收藏机位</p>
              <p className="mt-1 text-xs">点击地图任意位置即可一键收藏并记录路况与前景</p>
            </div>
          ) : (
            filtered.map((spot) => {
              const meta = CATEGORY_META[spot.category];
              return (
                <div
                  key={spot.id}
                  className="group flex items-start gap-3 rounded-2xl border border-slate-800/90 bg-[#131C2E]/85 p-3 transition hover:border-slate-700"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSpot(spot);
                      onClose();
                    }}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                  >
                    <span
                      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm font-bold"
                      style={{
                        color: meta.color,
                        backgroundColor: meta.bg,
                        border: `1px solid ${meta.border}`,
                      }}
                    >
                      {meta.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-100 group-hover:text-amber-200">
                          {spot.name}
                        </span>
                        <span className="shrink-0 text-[10px] text-slate-400">{spot.category}</span>
                      </div>
                      <div className="font-mono-num mt-0.5 text-[11px] text-slate-500">
                        {spot.lat.toFixed(4)}°, {spot.lng.toFixed(4)}°
                      </div>
                      {spot.notes && (
                        <p className="mt-1 line-clamp-2 text-xs text-slate-400">{spot.notes}</p>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteSpot(spot.id)}
                    className="rounded-lg p-1.5 text-slate-500 transition hover:bg-red-500/10 hover:text-red-400"
                    title="删除该机位"
                    aria-label={`删除 ${spot.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
