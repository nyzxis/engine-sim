import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Pin,
  Play,
  RotateCcw,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import type {
  CylinderStatus,
  DerivedEngineSpecs,
  DynoRun,
  EngineDamageState,
  FaultInjectionState,
  TelemetryFrame,
} from '../engine/types';

interface TelemetryDrawerProps {
  open: boolean;
  specs: DerivedEngineSpecs;
  telemetry: TelemetryFrame;
  damage: EngineDamageState;
  faults: FaultInjectionState;
  latestDynoRun: DynoRun | null;
  baselineDynoRun: DynoRun | null;
  onToggleOpen: () => void;
  onStartDynoPull: () => void;
  onPinBaseline: () => void;
  onClearBaseline: () => void;
  onRebuildEngine: () => void;
  onSetFault: (key: keyof FaultInjectionState, value: boolean) => void;
  onRestoreFaults: () => void;
}

type TelemetryTab = 'dyno' | 'health' | 'faults';

function buildPolyline(
  samples: Array<{ rpm: number; val: number }>,
  minRpm: number,
  maxRpm: number,
  maxVal: number,
  w: number,
  h: number
): string {
  if (samples.length < 2) return '';
  return samples
    .map((s) => {
      const x = ((s.rpm - minRpm) / Math.max(100, maxRpm - minRpm)) * w;
      const y = h - (Math.max(0, s.val) / Math.max(10, maxVal)) * h;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

function statusColor(status: CylinderStatus): string {
  switch (status) {
    case 'intact':
      return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300';
    case 'knocking':
      return 'border-amber-500/60 bg-amber-500/15 text-amber-300';
    case 'bent_valve':
    case 'apex_blown':
    case 'melted_piston':
      return 'border-orange-500/70 bg-orange-500/20 text-orange-300';
    case 'thrown_rod':
      return 'border-red-500 bg-red-500/25 text-red-200';
  }
}

function statusLabel(status: CylinderStatus): string {
  switch (status) {
    case 'intact':
      return 'OK';
    case 'knocking':
      return 'KNOCK';
    case 'bent_valve':
      return 'VALVE';
    case 'apex_blown':
      return 'APEX';
    case 'melted_piston':
      return 'MELT';
    case 'thrown_rod':
      return 'ROD!';
  }
}

const HealthBar: React.FC<{ label: string; value: number }> = ({ label, value }) => {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  const color =
    pct > 70 ? 'bg-emerald-400' : pct > 35 ? 'bg-amber-400' : 'bg-red-500';
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[11px]">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono font-semibold tabular-nums text-slate-200">{pct}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0B0D11]">
        <div className={`h-full transition-all ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};

export const TelemetryDrawer: React.FC<TelemetryDrawerProps> = ({
  open,
  specs,
  telemetry,
  damage,
  faults,
  latestDynoRun,
  baselineDynoRun,
  onToggleOpen,
  onStartDynoPull,
  onPinBaseline,
  onClearBaseline,
  onRebuildEngine,
  onSetFault,
  onRestoreFaults,
}) => {
  const [tab, setTab] = useState<TelemetryTab>('dyno');

  const W = 290;
  const H = 165;
  const allSamples = [
    ...(latestDynoRun?.samples ?? []),
    ...(baselineDynoRun?.samples ?? []),
  ];
  const minRpm =
    allSamples.length > 0 ? Math.min(...allSamples.map((s) => s.rpm)) : 1800;
  const maxRpm =
    allSamples.length > 0 ? Math.max(...allSamples.map((s) => s.rpm)) : 8500;
  const maxPwrTq =
    allSamples.length > 0
      ? Math.max(
          150,
          ...allSamples.map((s) => Math.max(s.powerHp, s.torqueNm))
        ) * 1.12
      : 450;

  const faultList: Array<{
    key: keyof FaultInjectionState;
    label: string;
    desc: string;
  }> = [
    {
      key: 'oilDrain',
      label: 'Drain Engine Oil (0 PSI)',
      desc: 'Causes immediate oil starvation, bearing wear, and crankshaft seizure.',
    },
    {
      key: 'coolingDisabled',
      label: 'Disable Cooling System',
      desc: 'Cuts radiator cooling; forces coolant boil-over, head gasket blow, and thermal seizure.',
    },
    {
      key: 'wastegateStuckClosed',
      label: 'Lock Wastegate Shut',
      desc: 'Runaway turbo boost overpressure; induces knock, melted pistons, or blown gasket.',
    },
    {
      key: 'bypassRevLimiter',
      label: 'Bypass ECU Rev Limiter',
      desc: 'Lets engine spin past valve float and rod tensile limits at WOT.',
    },
    {
      key: 'extremeLean',
      label: 'Force Extreme Lean AFR (18.5:1)',
      desc: 'Spikes EGT and severe detonation under load.',
    },
    {
      key: 'badFuel',
      label: 'Contaminated Low-Octane Fuel',
      desc: 'Drops knock limit sharply; induces destructive spark knock.',
    },
  ];

  const hasAnyFault = Object.values(faults).some(Boolean);

  return (
    <aside className="relative z-10 flex h-full items-start">
      {/* Collapse Handle */}
      <button
        type="button"
        onClick={onToggleOpen}
        className="mt-3 flex h-10 w-6 items-center justify-center rounded-l border border-r-0 border-[#262F3F] bg-[#12161E]/90 text-slate-400 backdrop-blur transition hover:text-amber-400"
        title={open ? 'Collapse Telemetry' : 'Expand Telemetry'}
      >
        {open ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
      </button>

      {open && (
        <div className="flex h-full w-[348px] flex-col border-l border-[#262F3F] bg-[#12161E]/92 backdrop-blur-md">
          {/* 3-Tab Header */}
          <div className="grid grid-cols-3 border-b border-[#262F3F] bg-[#0B0D11]/80">
            <button
              type="button"
              onClick={() => setTab('dyno')}
              className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 text-xs font-semibold transition ${
                tab === 'dyno'
                  ? 'border-amber-400 bg-[#1B212C] text-amber-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              <span>Dyno</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('health')}
              className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 text-xs font-semibold transition ${
                tab === 'health'
                  ? 'border-amber-400 bg-[#1B212C] text-amber-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Wrench className="h-3.5 w-3.5" />
              <span>Health</span>
              {(damage.seized || damage.events.some((e) => e.severity !== 'info')) && (
                <span className="h-2 w-2 rounded-full bg-red-500" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('faults')}
              className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 text-xs font-semibold transition ${
                tab === 'faults'
                  ? 'border-red-400 bg-[#1B212C] text-red-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>Fault Lab</span>
              {hasAnyFault && <span className="h-2 w-2 rounded-full bg-amber-400" />}
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3">
            {tab === 'dyno' && (
              <>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={telemetry.seized || telemetry.dynoPullActive}
                    onClick={onStartDynoPull}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded bg-amber-500 px-3 py-2 font-display text-xs font-bold uppercase tracking-wider text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>
                      {telemetry.dynoPullActive
                        ? `Sweeping ${Math.round(telemetry.dynoPullProgress * 100)}%`
                        : 'Run Auto Dyno Pull'}
                    </span>
                  </button>

                  {latestDynoRun && (
                    <button
                      type="button"
                      onClick={baselineDynoRun ? onClearBaseline : onPinBaseline}
                      className={`flex items-center gap-1 rounded border px-2.5 py-2 text-xs font-medium transition ${
                        baselineDynoRun
                          ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                          : 'border-[#262F3F] bg-[#1B212C] text-slate-300 hover:border-slate-500'
                      }`}
                      title="Pin current dyno curve as comparison baseline"
                    >
                      <Pin className="h-3.5 w-3.5" />
                      <span>{baselineDynoRun ? 'Clear' : 'Pin'}</span>
                    </button>
                  )}
                </div>

                {/* SVG Dyno Chart */}
                <div className="rounded border border-[#262F3F] bg-[#0B0D11] p-2.5">
                  <div className="mb-1.5 flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <div className="flex items-center gap-2.5">
                      <span className="flex items-center gap-1 text-amber-400">
                        <span className="h-1.5 w-3 rounded bg-amber-400" /> HP
                      </span>
                      <span className="flex items-center gap-1 text-sky-400">
                        <span className="h-1.5 w-3 rounded bg-sky-400" /> Nm
                      </span>
                      {baselineDynoRun && (
                        <span className="text-slate-400">--- Baseline</span>
                      )}
                    </div>
                    <span>0 – {Math.round(maxPwrTq)}</span>
                  </div>

                  <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible">
                    {[0.25, 0.5, 0.75, 1].map((g) => (
                      <line
                        key={g}
                        x1={0}
                        y1={H * g}
                        x2={W}
                        y2={H * g}
                        stroke="#1e293b"
                        strokeDasharray="2 3"
                      />
                    ))}
                    {[0.25, 0.5, 0.75].map((g) => (
                      <line
                        key={g}
                        x1={W * g}
                        y1={0}
                        x2={W * g}
                        y2={H}
                        stroke="#1e293b"
                        strokeDasharray="2 3"
                      />
                    ))}

                    {baselineDynoRun && (
                      <>
                        <polyline
                          fill="none"
                          stroke="#f59e0b"
                          strokeOpacity={0.45}
                          strokeWidth={1.5}
                          strokeDasharray="4 3"
                          points={buildPolyline(
                            baselineDynoRun.samples.map((s) => ({
                              rpm: s.rpm,
                              val: s.powerHp,
                            })),
                            minRpm,
                            maxRpm,
                            maxPwrTq,
                            W,
                            H
                          )}
                        />
                        <polyline
                          fill="none"
                          stroke="#38bdf8"
                          strokeOpacity={0.45}
                          strokeWidth={1.5}
                          strokeDasharray="4 3"
                          points={buildPolyline(
                            baselineDynoRun.samples.map((s) => ({
                              rpm: s.rpm,
                              val: s.torqueNm,
                            })),
                            minRpm,
                            maxRpm,
                            maxPwrTq,
                            W,
                            H
                          )}
                        />
                      </>
                    )}

                    {latestDynoRun && (
                      <>
                        <polyline
                          fill="none"
                          stroke="#38bdf8"
                          strokeWidth={2.2}
                          points={buildPolyline(
                            latestDynoRun.samples.map((s) => ({
                              rpm: s.rpm,
                              val: s.torqueNm,
                            })),
                            minRpm,
                            maxRpm,
                            maxPwrTq,
                            W,
                            H
                          )}
                        />
                        <polyline
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth={2.4}
                          points={buildPolyline(
                            latestDynoRun.samples.map((s) => ({
                              rpm: s.rpm,
                              val: s.powerHp,
                            })),
                            minRpm,
                            maxRpm,
                            maxPwrTq,
                            W,
                            H
                          )}
                        />
                      </>
                    )}
                  </svg>

                  <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-500">
                    <span>{minRpm} RPM</span>
                    <span>{Math.round((minRpm + maxRpm) * 0.5)}</span>
                    <span>{maxRpm} RPM</span>
                  </div>
                </div>

                {latestDynoRun ? (
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded border border-[#262F3F] bg-[#1B212C]/70 p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        Peak Power
                      </div>
                      <div className="font-mono text-lg font-bold tabular-nums text-amber-400">
                        {latestDynoRun.peakHp} HP
                      </div>
                      <div className="font-mono text-[10px] text-slate-400">
                        @ {latestDynoRun.peakHpRpm} RPM
                      </div>
                    </div>
                    <div className="rounded border border-[#262F3F] bg-[#1B212C]/70 p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        Peak Torque
                      </div>
                      <div className="font-mono text-lg font-bold tabular-nums text-sky-400">
                        {latestDynoRun.peakTorqueNm} Nm
                      </div>
                      <div className="font-mono text-[10px] text-slate-400">
                        @ {latestDynoRun.peakTorqueRpm} RPM ({latestDynoRun.peakBoostPsi} PSI)
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded border border-dashed border-[#262F3F] p-3 text-center text-xs text-slate-400">
                    Click <strong className="text-amber-400">Run Auto Dyno Pull</strong> to sweep from idle to redline and capture full HP/Torque curves.
                  </div>
                )}

                {/* Instant Mechanical Forces Readout */}
                <div className="grid grid-cols-2 gap-2 rounded border border-[#262F3F] bg-[#0B0D11]/80 p-2.5 font-mono text-[11px] tabular-nums">
                  <div>
                    <div className="text-[10px] text-slate-500">ROD LOAD</div>
                    <div className="font-semibold text-slate-200">
                      {telemetry.rodLoadKn.toFixed(1)} / {specs.rodMaxLoadKn} kN
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">PEAK PRESS</div>
                    <div className="font-semibold text-slate-200">
                      {telemetry.peakCylinderPressureBar.toFixed(0)} bar
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">BACKPRESSURE</div>
                    <div className="font-semibold text-slate-200">
                      {telemetry.backpressurePsi.toFixed(1)} PSI
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">IAT / VE</div>
                    <div className="font-semibold text-slate-200">
                      {telemetry.iatC.toFixed(0)}°C / {Math.round(telemetry.volumetricEfficiency * 100)}%
                    </div>
                  </div>
                </div>
              </>
            )}

            {tab === 'health' && (
              <>
                {damage.seized && (
                  <div className="rounded border border-red-500 bg-red-500/15 p-3">
                    <div className="flex items-center gap-2 font-display text-xs font-bold uppercase tracking-wider text-red-300">
                      <AlertTriangle className="h-4 w-4 text-red-400" />
                      <span>CRANKSHAFT SEIZED — LOCKED AT 0 RPM</span>
                    </div>
                    <p className="mt-1 text-xs text-red-200">{damage.seizeReason}</p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onRebuildEngine}
                  className="flex w-full items-center justify-center gap-2 rounded border border-emerald-500/50 bg-emerald-500/15 px-3 py-2 font-display text-xs font-bold uppercase tracking-wider text-emerald-300 transition hover:bg-emerald-500/25"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Rebuild Engine (Clear Damage & Seizure) [R]</span>
                </button>

                {/* Subsystem Health Bars */}
                <div className="space-y-2 rounded border border-[#262F3F] bg-[#1B212C]/50 p-2.5">
                  <HealthBar label="Main & Rod Bearings" value={damage.bearings} />
                  {!specs.isRotary && (
                    <HealthBar label="Connecting Rods" value={damage.rods} />
                  )}
                  <HealthBar
                    label={specs.isRotary ? 'Rotors & Side Seals' : 'Pistons & Ringlands'}
                    value={damage.pistons}
                  />
                  <HealthBar
                    label={specs.isRotary ? 'Apex Seals' : 'Valvetrain & Springs'}
                    value={damage.valvetrain}
                  />
                  <HealthBar
                    label={specs.isRotary ? 'Coolant Jacket Seals' : 'Head Gasket'}
                    value={damage.headGasket}
                  />
                  {specs.hasTurbo && <HealthBar label="Turbocharger Bearings" value={damage.turbo} />}
                </div>

                {/* Per-Cylinder / Rotor Status Grid */}
                <div>
                  <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {specs.isRotary ? 'Rotor Status' : 'Cylinder Status'}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {damage.cylinders.map((st, idx) => (
                      <div
                        key={idx}
                        className={`rounded border px-1.5 py-1 text-center font-mono text-[10px] font-semibold ${statusColor(
                          st
                        )}`}
                      >
                        #{idx + 1} {statusLabel(st)}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Diagnostic Autopsy Log */}
                <div>
                  <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Failure Autopsy Log
                  </div>
                  <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                    {damage.events.length === 0 ? (
                      <div className="rounded border border-[#262F3F] bg-[#0B0D11] p-2.5 text-xs text-slate-500">
                        No mechanical faults recorded. Push RPM, boost, or test Fault Lab triggers to observe real failure modes.
                      </div>
                    ) : (
                      damage.events.map((evt) => (
                        <div
                          key={evt.id}
                          className={`rounded border p-2 text-xs ${
                            evt.severity === 'catastrophic'
                              ? 'border-red-500/70 bg-red-500/15'
                              : evt.severity === 'critical'
                                ? 'border-orange-500/60 bg-orange-500/10'
                                : evt.severity === 'warn'
                                  ? 'border-amber-500/50 bg-amber-500/10'
                                  : 'border-emerald-500/40 bg-emerald-500/10'
                          }`}
                        >
                          <div className="flex items-center justify-between font-mono text-[10px]">
                            <span className="font-bold text-slate-100">{evt.title}</span>
                            <span className="text-slate-400">
                              {evt.rpmAtEvent} RPM
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-300">{evt.detail}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}

            {tab === 'faults' && (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-300">
                    Inject live mechanical / tuning failures:
                  </span>
                  <button
                    type="button"
                    onClick={onRestoreFaults}
                    className="rounded border border-[#262F3F] bg-[#1B212C] px-2 py-1 text-[11px] text-slate-300 hover:border-emerald-500/60 hover:text-emerald-300"
                  >
                    Restore Normal
                  </button>
                </div>

                <div className="space-y-2">
                  {faultList.map((f) => {
                    const active = faults[f.key];
                    return (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => onSetFault(f.key, !active)}
                        className={`w-full rounded border p-2.5 text-left transition ${
                          active
                            ? 'border-red-500 bg-red-500/15'
                            : 'border-[#262F3F] bg-[#1B212C]/60 hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`text-xs font-semibold ${
                              active ? 'text-red-300' : 'text-slate-200'
                            }`}
                          >
                            {f.label}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                              active
                                ? 'bg-red-500 text-white'
                                : 'bg-[#0B0D11] text-slate-400'
                            }`}
                          >
                            {active ? 'ACTIVE' : 'OFF'}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400">{f.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
