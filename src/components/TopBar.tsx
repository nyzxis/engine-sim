import React, { useState } from 'react';
import {
  AlertOctagon,
  Camera,
  Eye,
  FolderOpen,
  Layers,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { ENGINE_PRESETS } from '../engine/presets';
import type {
  AudioMixerLevels,
  CameraPreset,
  CutawayMode,
  DerivedEngineSpecs,
  EngineConfig,
  GraphicsQuality,
  TelemetryFrame,
} from '../engine/types';

interface TopBarProps {
  config: EngineConfig;
  specs: DerivedEngineSpecs;
  telemetry: TelemetryFrame;
  cutawayMode: CutawayMode;
  graphicsQuality: GraphicsQuality;
  flowVisible: boolean;
  audioUnlocked: boolean;
  audioMuted: boolean;
  audioMixer: AudioMixerLevels;
  onSelectPreset: (presetId: string) => void;
  onOpenSaveLoad: () => void;
  onSetCutawayMode: (mode: CutawayMode) => void;
  onSetCameraPreset: (preset: CameraPreset) => void;
  onSetGraphicsQuality: (q: GraphicsQuality) => void;
  onToggleFlow: () => void;
  onToggleAudio: () => void;
  onChangeMixer: (partial: Partial<AudioMixerLevels>) => void;
  onResetMixer: () => void;
}

const CUTAWAY_OPTIONS: Array<{ id: CutawayMode; label: string }> = [
  { id: 'solid', label: 'Solid' },
  { id: 'xray', label: 'X-Ray' },
  { id: 'cutaway', label: 'Cutaway' },
  { id: 'internals', label: 'Internals' },
];

const CAMERA_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'overview', label: '3/4' },
  { id: 'internals', label: 'Core' },
  { id: 'valvetrain', label: 'Top' },
  { id: 'induction', label: 'Boost' },
  { id: 'exhaust', label: 'Exhaust' },
  { id: 'front', label: 'Front' },
];

const QUALITY_OPTIONS: Array<{ id: GraphicsQuality; label: string }> = [
  { id: 'high', label: 'High' },
  { id: 'balanced', label: 'Bal' },
  { id: 'performance', label: 'Perf' },
];

const MIXER_ROWS: Array<{ key: keyof AudioMixerLevels; label: string }> = [
  { key: 'master', label: 'Master' },
  { key: 'exhaust', label: 'Exhaust' },
  { key: 'intake', label: 'Intake' },
  { key: 'boost', label: 'Turbo / SC' },
  { key: 'mechanical', label: 'Mechanical' },
  { key: 'room', label: 'Dyno Room' },
];

export const TopBar: React.FC<TopBarProps> = ({
  config,
  specs,
  telemetry,
  cutawayMode,
  graphicsQuality,
  flowVisible,
  audioUnlocked,
  audioMuted,
  audioMixer,
  onSelectPreset,
  onOpenSaveLoad,
  onSetCutawayMode,
  onSetCameraPreset,
  onSetGraphicsQuality,
  onToggleFlow,
  onToggleAudio,
  onChangeMixer,
  onResetMixer,
}) => {
  const [mixerOpen, setMixerOpen] = useState(false);

  const boostText =
    telemetry.boostPsi >= 0
      ? `+${telemetry.boostPsi.toFixed(1)} PSI`
      : `-${telemetry.vacuumInHg.toFixed(0)} inHg`;

  const isHealthy = !telemetry.seized && telemetry.activeAlarms.length === 0;

  return (
    <header className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b border-[#262F3F] bg-[#12161E]/92 px-3 py-2 backdrop-blur-md">
      {/* Left: Brand & Preset Picker */}
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-2 rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1">
          <div className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_#f59e0b]" />
          <span className="font-display text-sm font-bold tracking-wider text-amber-400">
            APEX DYNO 3D
          </span>
        </div>

        <select
          aria-label="Engine Preset"
          value={ENGINE_PRESETS.some((p) => p.id === config.id) ? config.id : ''}
          onChange={(e) => {
            if (e.target.value) onSelectPreset(e.target.value);
          }}
          className="h-8 max-w-[220px] rounded border border-[#262F3F] bg-[#1B212C] px-2 text-xs font-medium text-slate-100 outline-none focus:border-amber-500"
        >
          {!ENGINE_PRESETS.some((p) => p.id === config.id) && (
            <option value="">Custom: {config.name}</option>
          )}
          {ENGINE_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={onOpenSaveLoad}
          className="flex h-8 items-center gap-1.5 rounded border border-[#262F3F] bg-[#1B212C] px-2.5 text-xs font-medium text-slate-200 transition hover:border-amber-500/60 hover:text-amber-300"
        >
          <FolderOpen className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Builds</span>
        </button>
      </div>

      {/* Center: Compact Live Telemetry Ribbon */}
      <div className="hidden items-center gap-1.5 2xl:flex">
        <div className="flex items-center gap-3 rounded border border-[#262F3F] bg-[#0B0D11]/85 px-3 py-1 font-mono text-[11px] tabular-nums">
          <div>
            <span className="text-slate-500">DISP </span>
            <span className="font-semibold text-slate-200">
              {specs.displacementL.toFixed(2)}L {config.architecture.layout}
            </span>
          </div>
          <span className="text-[#262F3F]">|</span>
          <div>
            <span className="text-slate-500">PWR </span>
            <span className="font-semibold text-amber-400">
              {Math.round(telemetry.powerHp)} HP
            </span>
          </div>
          <div>
            <span className="text-slate-500">TQ </span>
            <span className="font-semibold text-slate-200">
              {Math.round(telemetry.torqueNm)} Nm
            </span>
          </div>
          <div>
            <span className="text-slate-500">MAP </span>
            <span
              className={`font-semibold ${
                telemetry.boostPsi >= 0 ? 'text-sky-400' : 'text-slate-300'
              }`}
            >
              {boostText}
            </span>
          </div>
          <div>
            <span className="text-slate-500">AFR </span>
            <span
              className={`font-semibold ${
                telemetry.afr > 15.5 ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {telemetry.afr.toFixed(1)}
            </span>
          </div>
          <div>
            <span className="text-slate-500">OIL </span>
            <span
              className={`font-semibold ${
                telemetry.oilPressurePsi < 15 && telemetry.rpm > 500
                  ? 'text-red-400'
                  : 'text-slate-200'
              }`}
            >
              {telemetry.oilPressurePsi.toFixed(0)} psi
            </span>
          </div>
          <div>
            <span className="text-slate-500">CLT </span>
            <span
              className={`font-semibold ${
                telemetry.coolantTempC > 108 ? 'text-red-400' : 'text-slate-200'
              }`}
            >
              {telemetry.coolantTempC.toFixed(0)}°C
            </span>
          </div>
          <div>
            <span className="text-slate-500">EGT </span>
            <span
              className={`font-semibold ${
                telemetry.egtC > 860 ? 'text-orange-400' : 'text-slate-200'
              }`}
            >
              {telemetry.egtC.toFixed(0)}°C
            </span>
          </div>
        </div>

        <div
          className={`flex h-7 items-center gap-1.5 rounded border px-2.5 font-mono text-[11px] font-semibold ${
            telemetry.seized
              ? 'animate-pulse border-red-500 bg-red-500/20 text-red-300'
              : !isHealthy
                ? 'border-orange-500/70 bg-orange-500/15 text-orange-300'
                : telemetry.running
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-[#262F3F] bg-[#1B212C] text-slate-400'
          }`}
        >
          {telemetry.seized ? (
            <>
              <AlertOctagon className="h-3.5 w-3.5 text-red-400" />
              <span>SEIZED</span>
            </>
          ) : !isHealthy ? (
            <span>{telemetry.activeAlarms[0]}</span>
          ) : telemetry.running ? (
            <span>RUNNING</span>
          ) : (
            <span>STANDBY</span>
          )}
        </div>
      </div>

      {/* Right: Cutaway, Flow, Quality, Camera Presets, Audio & Mixer */}
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex items-center rounded border border-[#262F3F] bg-[#0B0D11] p-0.5">
          <span className="hidden items-center gap-1 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 sm:flex">
            <Layers className="h-3 w-3" />
          </span>
          {CUTAWAY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSetCutawayMode(opt.id)}
              className={`rounded px-2 py-1 text-[11px] font-medium transition ${
                cutawayMode === opt.id
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleFlow}
          className={`flex h-8 items-center gap-1 rounded border px-2 text-[11px] font-medium transition ${
            flowVisible
              ? 'border-sky-500/70 bg-sky-500/20 text-sky-300'
              : 'border-[#262F3F] bg-[#0B0D11] text-slate-400 hover:text-slate-100'
          }`}
          title="Toggle 3D Intake & Exhaust Airflow Streamlines [F]"
        >
          <Wind className="h-3.5 w-3.5" />
          <span>Flow</span>
        </button>

        <div
          className="hidden items-center rounded border border-[#262F3F] bg-[#0B0D11] p-0.5 lg:flex"
          title="Graphics Quality (Bloom & Shadows)"
        >
          <span className="px-1 text-slate-500">
            <Sparkles className="h-3 w-3" />
          </span>
          {QUALITY_OPTIONS.map((q) => (
            <button
              key={q.id}
              type="button"
              onClick={() => onSetGraphicsQuality(q.id)}
              className={`rounded px-1.5 py-1 text-[10px] font-semibold transition ${
                graphicsQuality === q.id
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {q.label}
            </button>
          ))}
        </div>

        <div className="hidden items-center rounded border border-[#262F3F] bg-[#0B0D11] p-0.5 md:flex">
          <span className="px-1.5 text-slate-500">
            <Camera className="h-3 w-3" />
          </span>
          {CAMERA_OPTIONS.map((cam) => (
            <button
              key={cam.id}
              type="button"
              onClick={() => onSetCameraPreset(cam.id)}
              className="rounded px-1.5 py-1 text-[11px] font-medium text-slate-400 transition hover:bg-[#1B212C] hover:text-slate-100"
            >
              {cam.label}
            </button>
          ))}
        </div>

        {/* Audio & Sound Mixer Popover */}
        <div
          className="relative flex items-center gap-1 rounded border border-[#262F3F] bg-[#0B0D11] p-0.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onToggleAudio}
            className={`flex h-7 items-center gap-1.5 rounded px-2 text-xs font-medium transition ${
              !audioUnlocked
                ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                : audioMuted
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
            }`}
            title="Toggle Procedural Engine Audio"
          >
            {audioMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">
              {!audioUnlocked ? 'Enable Audio' : audioMuted ? 'Muted' : 'Audio'}
            </span>
          </button>

          <input
            aria-label="Audio Volume"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={audioMuted ? 0 : audioMixer.master}
            onChange={(e) => onChangeMixer({ master: Number(e.target.value) })}
            className="dyno-slider hidden w-14 sm:block"
            title={`Master Volume: ${Math.round(audioMixer.master * 100)}%`}
          />

          <button
            type="button"
            onClick={() => setMixerOpen((o) => !o)}
            className={`flex h-7 w-7 items-center justify-center rounded transition ${
              mixerOpen
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:bg-[#1B212C] hover:text-slate-100'
            }`}
            title="Open Audio Channel Mixer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>

          {mixerOpen && (
            <div className="absolute right-0 top-full z-50 mt-2 w-60 rounded border border-[#262F3F] bg-[#12161E] p-3 shadow-2xl">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-display text-xs font-bold uppercase tracking-wider text-amber-400">
                  Sound Mixer
                </span>
                <button
                  type="button"
                  onClick={onResetMixer}
                  className="rounded border border-[#262F3F] bg-[#1B212C] px-2 py-0.5 text-[10px] text-slate-300 hover:border-amber-500/60"
                >
                  Reset
                </button>
              </div>
              <div className="space-y-2">
                {MIXER_ROWS.map((row) => {
                  const val = audioMixer[row.key];
                  const maxVal = row.key === 'master' ? 1 : 1.5;
                  return (
                    <div key={row.key} className="space-y-0.5">
                      <div className="flex justify-between font-mono text-[10px]">
                        <span className="text-slate-300">{row.label}</span>
                        <span className="tabular-nums text-amber-300">
                          {Math.round(val * 100)}%
                        </span>
                      </div>
                      <input
                        aria-label={`Mixer ${row.label}`}
                        type="range"
                        min={0}
                        max={maxVal}
                        step={0.05}
                        value={val}
                        onChange={(e) =>
                          onChangeMixer({ [row.key]: Number(e.target.value) })
                        }
                        className="dyno-slider w-full"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 rounded border border-[#262F3F] bg-[#1B212C] px-2 py-1 text-[11px] font-mono text-slate-300 2xl:hidden">
          <Eye className="h-3 w-3 text-amber-400" />
          <span>{specs.displacementL.toFixed(1)}L</span>
        </div>
      </div>
    </header>
  );
};
