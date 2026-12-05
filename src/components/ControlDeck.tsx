import React, { useState } from 'react';
import {
  Flame,
  Gauge,
  HelpCircle,
  Power,
  RotateCcw,
  Zap,
} from 'lucide-react';
import type {
  DerivedEngineSpecs,
  EngineConfig,
  SimControls,
  TelemetryFrame,
} from '../engine/types';

interface ControlDeckProps {
  config: EngineConfig;
  specs: DerivedEngineSpecs;
  controls: SimControls;
  telemetry: TelemetryFrame;
  onSetControls: (partial: Partial<SimControls>) => void;
  onToggleIgnition: () => void;
  onStartCranking: () => void;
  onStopCranking: () => void;
  onToggleEcuFlag: (flag: 'revLimiterEnabled' | 'launchControlEnabled' | 'antiLag') => void;
  onRebuildEngine: () => void;
}

function polarPt(cx: number, cy: number, r: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number
): string {
  const s = polarPt(cx, cy, r, startDeg);
  const e = polarPt(cx, cy, r, endDeg);
  const large = endDeg - startDeg <= 180 ? '0' : '1';
  return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${e.x.toFixed(1)} ${e.y.toFixed(1)}`;
}

export const ControlDeck: React.FC<ControlDeckProps> = ({
  config,
  specs,
  controls,
  telemetry,
  onSetControls,
  onToggleIgnition,
  onStartCranking,
  onStopCranking,
  onToggleEcuFlag,
  onRebuildEngine,
}) => {
  const [showHelp, setShowHelp] = useState(false);

  // Tachometer dynamic scaling
  const maxScaleRpm = Math.max(
    9000,
    Math.ceil((Math.max(specs.valveFloatRpm, config.ecu.revLimiterRpm) + 1200) / 1000) * 1000
  );
  const startAngle = 140;
  const sweepAngle = 260;
  const rpmToDeg = (rpmVal: number): number =>
    startAngle + Math.max(0, Math.min(1, rpmVal / maxScaleRpm)) * sweepAngle;

  const needleDeg = rpmToDeg(telemetry.rpm);
  const redlineDeg = rpmToDeg(specs.safeRedlineRpm);
  const floatDeg = rpmToDeg(specs.valveFloatRpm);

  const cx = 92;
  const cy = 86;
  const r = 68;
  const needleTip = polarPt(cx, cy, r - 8, needleDeg);

  // Shift lights (8 LEDs)
  const shiftStart = specs.safeRedlineRpm * 0.72;
  const shiftNorm = Math.max(
    0,
    Math.min(1, (telemetry.rpm - shiftStart) / Math.max(500, specs.safeRedlineRpm - shiftStart))
  );

  const boostRange = 35;
  const boostRatio = Math.max(-0.4, Math.min(1, telemetry.boostPsi / boostRange));

  return (
    <footer className="relative z-20 border-t border-[#262F3F] bg-[#12161E]/94 px-3 py-2 backdrop-blur-md">
      {/* Keyboard Shortcut Help Popover */}
      {showHelp && (
        <div className="absolute bottom-full right-4 mb-2 w-72 rounded border border-[#262F3F] bg-[#12161E] p-3 text-xs shadow-2xl">
          <div className="mb-2 flex items-center justify-between font-display font-bold uppercase tracking-wider text-amber-400">
            <span>Controls & Shortcuts</span>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="text-slate-400 hover:text-white"
            >
              ×
            </button>
          </div>
          <div className="space-y-1 font-mono text-[11px] text-slate-300">
            <div className="flex justify-between">
              <span className="text-slate-400">Hold Throttle</span>
              <span className="text-amber-300">W / Space</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Shift Down / Up</span>
              <span className="text-amber-300">Q / E</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Clutch Pedal</span>
              <span className="text-amber-300">Hold C</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Ignition Toggle</span>
              <span className="text-amber-300">S</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Cycle Cutaway</span>
              <span className="text-amber-300">X</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Rebuild Engine</span>
              <span className="text-amber-300">R</span>
            </div>
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
        {/* Left: Ignition, Drive Mode, Live ECU Flags */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleIgnition}
            onPointerDown={() => {
              if (!telemetry.running) onStartCranking();
            }}
            onPointerUp={onStopCranking}
            onPointerLeave={onStopCranking}
            className={`flex h-16 w-20 flex-col items-center justify-center gap-1 rounded border font-display text-[11px] font-bold uppercase tracking-wider transition ${
              telemetry.seized
                ? 'animate-pulse border-red-500 bg-red-600/25 text-red-200'
                : telemetry.running
                  ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.2)]'
                  : telemetry.cranking
                    ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                    : 'border-[#262F3F] bg-[#1B212C] text-slate-300 hover:border-amber-500/60'
            }`}
          >
            <Power className="h-5 w-5" />
            <span>
              {telemetry.seized
                ? 'SEIZED'
                : telemetry.running
                  ? 'STOP'
                  : telemetry.cranking
                    ? 'CRANK'
                    : 'START'}
            </span>
          </button>

          {telemetry.seized && (
            <button
              type="button"
              onClick={onRebuildEngine}
              className="flex h-16 items-center gap-1.5 rounded border border-emerald-500 bg-emerald-500/20 px-3 font-display text-xs font-bold uppercase tracking-wider text-emerald-200 transition hover:bg-emerald-500/30"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Rebuild [R]</span>
            </button>
          )}

          <div className="flex flex-col gap-1.5">
            {/* Dyno vs Gearbox Mode Switch */}
            <div className="flex rounded border border-[#262F3F] bg-[#0B0D11] p-0.5">
              <button
                type="button"
                onClick={() => onSetControls({ mode: 'dyno' })}
                className={`rounded px-2.5 py-1 font-display text-[11px] font-semibold uppercase tracking-wider transition ${
                  controls.mode === 'dyno'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Dyno Bench
              </button>
              <button
                type="button"
                onClick={() => onSetControls({ mode: 'gearbox' })}
                className={`rounded px-2.5 py-1 font-display text-[11px] font-semibold uppercase tracking-wider transition ${
                  controls.mode === 'gearbox'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                6-Spd Gearbox
              </button>
            </div>

            {/* Live ECU Quick Toggles */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onToggleEcuFlag('revLimiterEnabled')}
                className={`flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-semibold transition ${
                  config.ecu.revLimiterEnabled
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                    : 'border-red-500/60 bg-red-500/15 text-red-300'
                }`}
                title="Toggle ECU Rev Limiter (Turn OFF to test Over-Rev)"
              >
                <Zap className="h-3 w-3" />
                <span>{config.ecu.revLimiterEnabled ? 'LIMIT ON' : 'NO LIMIT'}</span>
              </button>

              {specs.hasTurbo && (
                <button
                  type="button"
                  onClick={() => onToggleEcuFlag('antiLag')}
                  className={`flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-semibold transition ${
                    config.induction.turbo.antiLag
                      ? 'border-orange-500/60 bg-orange-500/20 text-orange-300'
                      : 'border-[#262F3F] bg-[#1B212C] text-slate-400'
                  }`}
                >
                  <Flame className="h-3 w-3" />
                  <span>ALS</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onToggleEcuFlag('launchControlEnabled')}
                className={`rounded border px-2 py-1 text-[10px] font-semibold transition ${
                  config.ecu.launchControlEnabled
                    ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                    : 'border-[#262F3F] bg-[#1B212C] text-slate-400'
                }`}
              >
                <span>LC</span>
              </button>
            </div>
          </div>
        </div>

        {/* Center: Analog Tachometer + Boost & Vital Telemetry */}
        <div className="flex items-center gap-3">
          {/* SVG Analog Tachometer */}
          <div className="relative flex flex-col items-center">
            {/* Shift LED strip */}
            <div className="mb-0.5 flex gap-1">
              {Array.from({ length: 8 }).map((_, idx) => {
                const thresh = (idx + 1) / 8;
                const lit = shiftNorm >= thresh && telemetry.running;
                const ledColor =
                  idx < 4
                    ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]'
                    : idx < 6
                      ? 'bg-amber-400 shadow-[0_0_6px_#fbbf24]'
                      : 'bg-red-500 shadow-[0_0_8px_#ef4444]';
                return (
                  <span
                    key={idx}
                    className={`h-1.5 w-3 rounded-sm transition ${
                      lit ? ledColor : 'bg-[#1B212C]'
                    }`}
                  />
                );
              })}
            </div>

            <svg width="184" height="122" viewBox="0 0 184 128" className="overflow-visible">
              {/* Background Track */}
              <path
                d={describeArc(cx, cy, r, startAngle, startAngle + sweepAngle)}
                fill="none"
                stroke="#1B212C"
                strokeWidth="9"
                strokeLinecap="round"
              />
              {/* Safe Redline -> Float Danger Arc */}
              <path
                d={describeArc(cx, cy, r, redlineDeg, startAngle + sweepAngle)}
                fill="none"
                stroke="#ef4444"
                strokeOpacity={0.7}
                strokeWidth="9"
              />
              {/* Valve Float Extreme Arc */}
              <path
                d={describeArc(cx, cy, r, floatDeg, startAngle + sweepAngle)}
                fill="none"
                stroke="#dc2626"
                strokeWidth="10"
              />
              {/* Tick Labels (0..maxK) */}
              {Array.from({ length: Math.round(maxScaleRpm / 1000) + 1 }).map((_, k) => {
                const ang = rpmToDeg(k * 1000);
                const pOut = polarPt(cx, cy, r + 4, ang);
                const pIn = polarPt(cx, cy, r - 5, ang);
                const pTxt = polarPt(cx, cy, r - 17, ang);
                return (
                  <g key={k}>
                    <line
                      x1={pIn.x}
                      y1={pIn.y}
                      x2={pOut.x}
                      y2={pOut.y}
                      stroke={k * 1000 >= specs.safeRedlineRpm ? '#ef4444' : '#64748b'}
                      strokeWidth={k % 2 === 0 ? 2 : 1}
                    />
                    {k % 2 === 0 && (
                      <text
                        x={pTxt.x}
                        y={pTxt.y + 3}
                        textAnchor="middle"
                        className="fill-slate-400 font-mono text-[9px] font-semibold"
                      >
                        {k}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Needle */}
              <line
                x1={cx}
                y1={cy}
                x2={needleTip.x}
                y2={needleTip.y}
                stroke={telemetry.revLimiterActive ? '#ef4444' : '#f59e0b'}
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <circle cx={cx} cy={cy} r="5.5" fill="#1B212C" stroke="#f59e0b" strokeWidth="2" />

              {/* Digital Center Readout */}
              <text
                x={cx}
                y={cy + 26}
                textAnchor="middle"
                className="fill-slate-100 font-mono text-[15px] font-bold tabular-nums"
              >
                {Math.round(telemetry.rpm)}
              </text>
              <text
                x={cx}
                y={cy + 37}
                textAnchor="middle"
                className="fill-slate-500 font-mono text-[8px] uppercase tracking-widest"
              >
                {controls.mode === 'gearbox'
                  ? `GEAR ${controls.gear === 0 ? 'N' : controls.gear} • ${Math.round(telemetry.speedKmh)} KM/H`
                  : 'RPM • DYNO'}
              </text>
            </svg>
          </div>

          {/* Boost / Vacuum & Twincharge Split */}
          <div className="hidden w-40 space-y-1.5 rounded border border-[#262F3F] bg-[#0B0D11]/90 p-2 sm:block">
            <div className="flex items-center justify-between text-[10px]">
              <span className="flex items-center gap-1 font-semibold uppercase tracking-wider text-sky-400">
                <Gauge className="h-3 w-3" /> Boost / Vac
              </span>
              <span className="font-mono font-bold tabular-nums text-slate-100">
                {telemetry.boostPsi >= 0
                  ? `+${telemetry.boostPsi.toFixed(1)} PSI`
                  : `-${telemetry.vacuumInHg.toFixed(0)} inHg`}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#1B212C]">
              <div
                className={`h-full transition-all ${
                  telemetry.boostPsi >= 0 ? 'bg-sky-400' : 'bg-slate-500'
                }`}
                style={{ width: `${Math.max(4, (boostRatio + 0.4) * 70)}%` }}
              />
            </div>
            <div className="grid grid-cols-2 gap-1 font-mono text-[10px] tabular-nums text-slate-400">
              <span>
                TRB:{' '}
                <strong className="text-sky-300">
                  {specs.hasTurbo ? `${Math.round(telemetry.turboRpm / 1000)}k` : '—'}
                </strong>
              </span>
              <span>
                SC:{' '}
                <strong className="text-amber-300">
                  {specs.hasSupercharger ? `+${telemetry.superchargerBoostPsi.toFixed(1)}` : '—'}
                </strong>
              </span>
            </div>
            <div className="flex justify-between border-t border-[#262F3F] pt-1 font-mono text-[10px] tabular-nums">
              <span className="text-amber-400">{Math.round(telemetry.powerHp)} HP</span>
              <span className="text-slate-300">{Math.round(telemetry.torqueNm)} Nm</span>
            </div>
          </div>

          {/* Oil / Coolant / EGT Quick Vitals */}
          <div className="hidden w-40 space-y-1 rounded border border-[#262F3F] bg-[#0B0D11]/90 p-2 font-mono text-[10px] tabular-nums lg:block">
            <div className="flex justify-between">
              <span className="text-slate-400">OIL PRESS</span>
              <span
                className={
                  telemetry.oilPressurePsi < 15 && telemetry.rpm > 500
                    ? 'font-bold text-red-400'
                    : 'text-emerald-400'
                }
              >
                {telemetry.oilPressurePsi.toFixed(0)} PSI
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">COOLANT</span>
              <span
                className={
                  telemetry.coolantTempC > 108 ? 'font-bold text-red-400' : 'text-slate-200'
                }
              >
                {telemetry.coolantTempC.toFixed(0)} °C
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">OIL TEMP</span>
              <span
                className={
                  telemetry.oilTempC > 130 ? 'font-bold text-orange-400' : 'text-slate-200'
                }
              >
                {telemetry.oilTempC.toFixed(0)} °C
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">EGT / AFR</span>
              <span className="text-orange-300">
                {telemetry.egtC.toFixed(0)}° / {telemetry.afr.toFixed(1)}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Throttle, Dyno Brake OR 6-Speed Gearbox Shifter & Clutch */}
        <div className="flex items-center gap-3">
          <div className="w-40 space-y-2">
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="font-semibold uppercase tracking-wider text-slate-300">
                  Throttle [W]
                </span>
                <span className="font-mono font-bold tabular-nums text-amber-400">
                  {Math.round(controls.throttle * 100)}%
                </span>
              </div>
              <input
                aria-label="Throttle"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={controls.throttle}
                onChange={(e) => onSetControls({ throttle: Number(e.target.value) })}
                className="dyno-slider w-full"
              />
            </div>

            {controls.mode === 'dyno' ? (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="font-semibold uppercase tracking-wider text-slate-400">
                    Dyno Brake Load
                  </span>
                  <span className="font-mono tabular-nums text-sky-300">
                    {Math.round(controls.dynoBrakeLoad * 100)}%
                  </span>
                </div>
                <input
                  aria-label="Dyno Brake Load"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={controls.dynoBrakeLoad}
                  onChange={(e) => onSetControls({ dynoBrakeLoad: Number(e.target.value) })}
                  className="dyno-slider blue-slider w-full"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="font-semibold uppercase tracking-wider text-slate-400">
                    Clutch [C] ({controls.clutch < 0.3 ? 'PRESSED' : 'ENGAGED'})
                  </span>
                </div>
                <input
                  aria-label="Clutch"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={controls.clutch}
                  onChange={(e) => onSetControls({ clutch: Number(e.target.value) })}
                  className="dyno-slider blue-slider w-full"
                />
              </div>
            )}
          </div>

          {controls.mode === 'gearbox' && (
            <div className="flex flex-col gap-1">
              <div className="grid grid-cols-7 gap-0.5 rounded border border-[#262F3F] bg-[#0B0D11] p-0.5">
                {[0, 1, 2, 3, 4, 5, 6].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onSetControls({ gear: g })}
                    className={`h-7 w-6 rounded font-mono text-xs font-bold transition ${
                      controls.gear === g
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:bg-[#1B212C] hover:text-slate-100'
                    }`}
                  >
                    {g === 0 ? 'N' : g}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span>GRADE {controls.roadGradePct}%</span>
                <input
                  type="range"
                  min={-10}
                  max={15}
                  step={1}
                  value={controls.roadGradePct}
                  onChange={(e) => onSetControls({ roadGradePct: Number(e.target.value) })}
                  className="dyno-slider w-20"
                />
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowHelp((s) => !s)}
            className="flex h-9 w-9 items-center justify-center rounded border border-[#262F3F] bg-[#1B212C] text-slate-400 transition hover:border-amber-500/60 hover:text-amber-300"
            title="Keyboard Controls"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        </div>
      </div>
    </footer>
  );
};
