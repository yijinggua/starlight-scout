import { useMemo, useState } from 'react';
import { Aperture, Info, X } from 'lucide-react';
import type { ExposureRule, SensorFormatId } from '../types';
import {
  APERTURE_PRESETS,
  FOCAL_PRESETS,
  MEGAPIXEL_PRESETS,
  SENSOR_SPECS,
  calculateStarExposure,
} from '../utils/exposure';

interface ExposureCalculatorModalProps {
  open: boolean;
  onClose: () => void;
}

export function ExposureCalculatorModal({ open, onClose }: ExposureCalculatorModalProps) {
  const [rule, setRule] = useState<ExposureRule>('500');
  const [sensorId, setSensorId] = useState<SensorFormatId>('ff');
  const [focalLengthMm, setFocalLengthMm] = useState<number>(20);
  const [aperture, setAperture] = useState<number>(1.8);
  const [megapixels, setMegapixels] = useState<number>(24);
  const [declinationDeg, setDeclinationDeg] = useState<number>(0);

  const result = useMemo(
    () =>
      calculateStarExposure({
        sensorId,
        focalLengthMm,
        aperture,
        megapixels,
        declinationDeg,
      }),
    [sensorId, focalLengthMm, aperture, megapixels, declinationDeg],
  );

  if (!open) return null;

  const primarySeconds = rule === '500' ? result.rule500Seconds : result.npfStrictSeconds;
  const recommendedStop = rule === '500' ? result.recommendedStop500 : result.recommendedStopNpf;

  const handleSelectSensor = (id: SensorFormatId) => {
    setSensorId(id);
    setMegapixels(SENSOR_SPECS[id].defaultMp);
  };

  return (
    <div
      id="exposure-calculator-modal"
      role="dialog"
      aria-modal="true"
      aria-label="星空曝光计算器"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="night-scroll pb-safe max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-400/18 bg-[#0D1424] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.8)] sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Aperture className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-100">星空曝光计算器</h2>
              <p className="text-[11px] text-slate-400">计算不拖尾最长快门 · 完全离线可用</p>
            </div>
          </div>
          <button
            id="btn-close-calculator"
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-100"
            aria-label="关闭曝光计算器"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Rule Switcher: 500 vs NPF */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#090E1A] p-1 ring-1 ring-slate-800">
          <button
            id="rule-tab-500"
            type="button"
            onClick={() => setRule('500')}
            className={`rounded-xl py-2 text-xs font-semibold transition ${
              rule === '500'
                ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            500 法则（快速估算）
          </button>
          <button
            id="rule-tab-npf"
            type="button"
            onClick={() => setRule('npf')}
            className={`rounded-xl py-2 text-xs font-semibold transition ${
              rule === 'npf'
                ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            NPF 法则（精准防拖尾）
          </button>
        </div>

        {/* Main Result Display */}
        <div className="mt-4 rounded-2xl border border-slate-800 bg-[#121B2E] p-4 text-center">
          <div className="text-xs text-slate-400">建议最长快门时间（避免星星拖尾）</div>
          <div className="mt-1.5 flex items-baseline justify-center gap-1.5">
            <span
              id="exposure-result-seconds"
              className={`font-mono-num text-4xl font-bold tracking-tight ${
                rule === '500' ? 'text-amber-300' : 'text-sky-300'
              }`}
            >
              {primarySeconds.toFixed(1)}
            </span>
            <span className="text-sm font-medium text-slate-400">秒</span>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-xs">
            <span className="font-mono-num rounded-full bg-slate-800/90 px-2.5 py-0.5 text-slate-200">
              推荐机身档位：{recommendedStop}&quot;
            </span>
            <span className="font-mono-num rounded-full bg-slate-800/70 px-2.5 py-0.5 text-slate-400">
              等效 {result.equivalentFocalMm.toFixed(0)}mm
            </span>
            {rule === 'npf' && (
              <span className="font-mono-num rounded-full bg-slate-800/70 px-2.5 py-0.5 text-slate-400">
                像元 {result.pixelPitchUm.toFixed(2)}μm
              </span>
            )}
          </div>

          {/* Comparison hint */}
          <div className="mt-3 border-t border-slate-800/80 pt-2.5 text-[11px] text-slate-400">
            {rule === '500' ? (
              <span>
                同等参数下更严格的 NPF 法则建议{' '}
                <strong className="font-mono-num text-sky-300">
                  {result.npfStrictSeconds.toFixed(1)} 秒
                </strong>
                （高像素机身放大 100% 观感更锐利）
              </span>
            ) : (
              <span>
                严格无拖尾 <strong className="font-mono-num text-sky-300">{result.npfStrictSeconds.toFixed(1)}s</strong> · 宽松网络发图{' '}
                <strong className="font-mono-num text-slate-200">{result.npfRelaxedSeconds.toFixed(1)}s</strong> · 500法则{' '}
                <strong className="font-mono-num text-amber-300">{result.rule500Seconds.toFixed(1)}s</strong>
              </span>
            )}
          </div>
        </div>

        {/* Inputs */}
        <div className="mt-4 space-y-4">
          {/* Sensor Format */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">相机画幅</label>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(SENSOR_SPECS) as SensorFormatId[]).map((id) => {
                const spec = SENSOR_SPECS[id];
                const active = sensorId === id;
                return (
                  <button
                    key={id}
                    id={`sensor-${id}`}
                    type="button"
                    onClick={() => handleSelectSensor(id)}
                    className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition ${
                      active
                        ? 'border-amber-400/55 bg-amber-500/15 text-amber-200'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {spec.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Focal Length */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="focal-length-input" className="text-xs font-medium text-slate-300">
                镜头实际焦距 (mm)
              </label>
              <div className="flex items-center gap-1">
                <input
                  id="focal-length-input"
                  type="number"
                  min={8}
                  max={400}
                  step={1}
                  value={focalLengthMm}
                  onChange={(e) => setFocalLengthMm(Math.max(8, Number(e.target.value) || 8))}
                  className="font-mono-num w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-right text-xs text-slate-100 focus:border-amber-400/60 focus:outline-none"
                />
                <span className="text-xs text-slate-400">mm</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {FOCAL_PRESETS.map((mm) => (
                <button
                  key={mm}
                  type="button"
                  onClick={() => setFocalLengthMm(mm)}
                  className={`font-mono-num rounded-lg px-2.5 py-1 text-xs transition ${
                    focalLengthMm === mm
                      ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/45'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {mm}mm
                </button>
              ))}
            </div>
          </div>

          {/* NPF Extra Parameters */}
          {rule === 'npf' && (
            <div className="space-y-3.5 rounded-2xl border border-slate-800/90 bg-[#0F1729] p-3.5">
              {/* Aperture */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="aperture-input" className="text-xs font-medium text-slate-300">
                    镜头光圈 (f/)
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-xs text-slate-400">f/</span>
                    <input
                      id="aperture-input"
                      type="number"
                      min={1.0}
                      max={16}
                      step={0.1}
                      value={aperture}
                      onChange={(e) => setAperture(Math.max(1.0, Number(e.target.value) || 1.4))}
                      className="font-mono-num w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-right text-xs text-slate-100 focus:border-sky-400/60 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {APERTURE_PRESETS.map((fVal) => (
                    <button
                      key={fVal}
                      type="button"
                      onClick={() => setAperture(fVal)}
                      className={`font-mono-num rounded-lg px-2.5 py-1 text-xs transition ${
                        aperture === fVal
                          ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/45'
                          : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      f/{fVal}
                    </button>
                  ))}
                </div>
              </div>

              {/* Camera Megapixels */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="megapixels-input" className="text-xs font-medium text-slate-300">
                    相机有效像素 (MP)
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      id="megapixels-input"
                      type="number"
                      min={8}
                      max={150}
                      step={1}
                      value={megapixels}
                      onChange={(e) => setMegapixels(Math.max(8, Number(e.target.value) || 24))}
                      className="font-mono-num w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-right text-xs text-slate-100 focus:border-sky-400/60 focus:outline-none"
                    />
                    <span className="text-xs text-slate-400">MP</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MEGAPIXEL_PRESETS.map((mp) => (
                    <button
                      key={mp}
                      type="button"
                      onClick={() => setMegapixels(mp)}
                      className={`font-mono-num rounded-lg px-2.5 py-1 text-xs transition ${
                        megapixels === mp
                          ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/45'
                          : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {mp}MP
                    </button>
                  ))}
                </div>
              </div>

              {/* Celestial Declination */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">拍摄天区赤纬</span>
                  <span className="text-[11px] text-slate-500">0° 天赤道拖尾最快</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { deg: 0, label: '0° 严格' },
                    { deg: 30, label: '30°' },
                    { deg: 45, label: '45°' },
                    { deg: 60, label: '60° 近极' },
                  ].map((opt) => (
                    <button
                      key={opt.deg}
                      type="button"
                      onClick={() => setDeclinationDeg(opt.deg)}
                      className={`rounded-lg py-1 text-[11px] transition ${
                        declinationDeg === opt.deg
                          ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40'
                          : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Formula Reference */}
          <div className="flex items-start gap-2 rounded-xl bg-slate-900/70 px-3 py-2 text-[11px] text-slate-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span>
              {rule === '500'
                ? '500 法则公式：t = 500 ÷ (实际焦距 × 裁切系数)。适合快速上手估算。'
                : 'NPF 法则公式：t = (35 × 光圈 + 30 × 像元间距μm) ÷ (焦距 × cos δ)。兼顾衍射与传感器像素密度，适合高像素单张银河。'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
