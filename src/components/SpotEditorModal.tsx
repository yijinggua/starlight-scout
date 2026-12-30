import { useEffect, useState } from 'react';
import { Bookmark, Trash2, X } from 'lucide-react';
import type { SavedSpot, SelectedPoint, SpotCategory } from '../types';
import { CATEGORY_META } from '../utils/storage';

interface SpotEditorModalProps {
  open: boolean;
  point: SelectedPoint | null;
  existingSpot: SavedSpot | null;
  onClose: () => void;
  onSave: (data: { name: string; category: SpotCategory; notes: string }) => void;
  onDelete?: (id: string) => void;
}

const CATEGORIES: SpotCategory[] = ['星空', '日出', '日落', '风光'];

export function SpotEditorModal({
  open,
  point,
  existingSpot,
  onClose,
  onSave,
  onDelete,
}: SpotEditorModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<SpotCategory>('星空');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (existingSpot) {
      setName(existingSpot.name);
      setCategory(existingSpot.category);
      setNotes(existingSpot.notes);
    } else if (point) {
      setName(point.label || `机位 ${point.lat.toFixed(2)}, ${point.lng.toFixed(2)}`);
      setCategory('星空');
      setNotes('');
    }
  }, [open, existingSpot, point]);

  if (!open || !point) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      name: name.trim() || '未命名机位',
      category,
      notes: notes.trim(),
    });
  };

  return (
    <div
      id="spot-editor-modal"
      role="dialog"
      aria-modal="true"
      aria-label={existingSpot ? '编辑机位' : '收藏新机位'}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="pb-safe w-full max-w-md rounded-t-3xl border border-slate-400/18 bg-[#0D1424] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.8)] sm:rounded-3xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Bookmark className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                {existingSpot ? '编辑我的机位' : '收藏为我的机位'}
              </h2>
              <p className="font-mono-num text-[11px] text-slate-400">
                WGS-84: {point.lat.toFixed(5)}, {point.lng.toFixed(5)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-100"
            aria-label="关闭机位编辑窗"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3.5">
          <div>
            <label htmlFor="spot-name-input" className="mb-1.5 block text-xs font-medium text-slate-300">
              机位名称
            </label>
            <input
              id="spot-name-input"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：冷湖赛什腾山 3 号观景台"
              className="w-full rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-300">分类标签</span>
            <div className="grid grid-cols-4 gap-1.5">
              {CATEGORIES.map((cat) => {
                const meta = CATEGORY_META[cat];
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className="rounded-xl border py-2 text-xs font-medium transition"
                    style={
                      active
                        ? {
                            color: meta.color,
                            backgroundColor: meta.bg,
                            borderColor: meta.border,
                          }
                        : {
                            color: '#94A3B8',
                            backgroundColor: 'rgba(15, 23, 42, 0.7)',
                            borderColor: 'rgba(51, 65, 85, 0.6)',
                          }
                    }
                  >
                    {meta.emoji} {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="spot-notes-input" className="mb-1.5 block text-xs font-medium text-slate-300">
              踩点备注（路况 / 停车 / 前景构图）
            </label>
            <textarea
              id="spot-notes-input"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="例如：轿车可直达路边空地，西向无遮挡，前景有孤树与水洼倒影…"
              className="w-full resize-none rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          {existingSpot && onDelete ? (
            <button
              type="button"
              onClick={() => onDelete(existingSpot.id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-xs font-medium text-red-300 hover:bg-red-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>删除</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2.5 text-xs font-medium text-slate-300 hover:text-white"
            >
              取消
            </button>
            <button
              id="btn-confirm-save-spot"
              type="submit"
              className="rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
            >
              保存机位
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
