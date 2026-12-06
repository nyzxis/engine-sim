import React, { useState } from 'react';
import {
  Activity,
  Camera,
  FolderOpen,
  Home,
  Layers,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Wind,
  Wrench,
} from 'lucide-react';
import { getMufflerBrandSpec } from '../engine/presets';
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
  builderOpen: boolean;
  telemetryOpen: boolean;
  onBackToMenu: () => void;
  onOpenStudio: () => void;
  onOpenSaveLoad: () => void;
  onSetCutawayMode: (mode: CutawayMode) => void;
  onSetCameraPreset: (preset: CameraPreset) => void;
  onSetGraphicsQuality: (q: GraphicsQuality) => void;
  onToggleFlow: () => void;
  onToggleAudio: () => void;
  onChangeMixer: (partial: Partial<AudioMixerLevels>) => void;
  onResetMixer: () => void;
  onToggleBuilder: () => void;
  onToggleTelemetry: () => void;
}

const CUTAWAY_OPTIONS: Array<{ id: CutawayMode; label: string }> = [
  { id: 'solid', label: 'Solid' },
  { id: 'xray', label: 'X-Ray' },
  { id: 'cutaway', label: 'Cutaway' },
  { id: 'internals', label: 'Internals' },
];

const CAMERA_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'overview', label: '3/4 Overview' },
  { id: 'internals', label: 'Core X-Ray' },
  { id: 'valvetrain', label: 'Valvetrain' },
  { id: 'induction', label: 'Boost / Front' },
  { id: 'exhaust', label: 'Exhaust Muffler' },
  { id: 'front', label: 'Timing Drive' },
];

const QUALITY_OPTIONS: Array<{ id: GraphicsQuality; label: string }> = [
  { id: 'high', label: 'High' },
  { id: 'balanced', label: 'Balanced' },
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
  builderOpen,
  telemetryOpen,
  onBackToMenu,
  onOpenStudio,
  onOpenSaveLoad,
  onSetCutawayMode,
  onSetCameraPreset,
  onSetGraphicsQuality,
  onToggleFlow,
  onToggleAudio,
  onChangeMixer,
  onResetMixer,
  onToggleBuilder,
  onToggleTelemetry,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const brandSpec = getMufflerBrandSpec(config.exhaust.mufflerBrand);

  return (
    <header className="relative z-20 flex h-12 shrink-0 flex-nowrap items-center justify-between gap-2 border-b border-[#262F3F] bg-[#12161E]/95 px-2.5 backdrop-blur-md">
      {/* Left: Menu, Studio, Build Badge & Saved Builds */}
      <div className="flex min-w-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onBackToMenu}
          className="flex h-8 shrink-0 items-center gap-1 rounded border border-[#262F3F] bg-[#1B212C] px-2 text-xs font-medium text-slate-200 transition hover:border-amber-500/60 hover:text-amber-300"
          title="Back to Main Menu"
        >
          <Home className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">Menu</span>
        </button>

        <button
          type="button"
          onClick={onOpenStudio}
          className="flex h-8 shrink-0 items-center gap-1.5 rounded border border-amber-500/40 bg-amber-500/12 px-2.5 text-xs font-bold text-amber-300 transition hover:bg-amber-500/22"
          title="Open Step-by-Step Build Studio"
        >
          <Wrench className="h-3.5 w-3.5" />
          <span>Studio</span>
        </button>

        <div className="hidden min-w-0 items-center gap-2 rounded border border-[#262F3F] bg-[#0B0D11]/90 px-2.5 py-1 xl:flex">
          <div
            className={`h-2 w-2 shrink-0 rounded-full ${
              telemetry.seized
                ? 'animate-ping bg-red-500'
                : telemetry.running
                  ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                  : 'bg-slate-500'
            }`}
          />
          <span className="max-w-[200px] truncate font-display text-xs font-bold text-slate-100">
            {config.name}
          </span>
          <span className="shrink-0 font-mono text-[10px] text-amber-300">
            {specs.displacementL.toFixed(2)}L {config.architecture.layout} • {brandSpec.shortName}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenSaveLoad}
          className="flex h-8 shrink-0 items-center gap-1 rounded border border-[#262F3F] bg-[#1B212C] px-2 text-xs font-medium text-slate-300 transition hover:border-amber-500/60 hover:text-amber-300"
          title="Save / Load Engine Builds"
        >
          <FolderOpen className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Builds</span>
        </button>
      </div>

      {/* Right: Cutaway, Camera, Flow, Audio & Drawer Toggles */}
      <div className="flex shrink-0 items-center gap-1.5">
        <div className="hidden items-center rounded border border-[#262F3F] bg-[#0B0D11] p-0.5 sm:flex">
          <span className="hidden px-1 text-slate-500 lg:inline">
            <Layers className="h-3 w-3" />
          </span>
          {CUTAWAY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSetCutawayMode(opt.id)}
              className={`rounded px-2 py-1 text-[11px] font-medium transition ${
                cutawayMode === opt.id
                  ? 'bg-amber-500 font-semibold text-slate-950'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative flex items-center">
          <Camera className="pointer-events-none absolute left-2 h-3 w-3 text-slate-400" />
          <select
            aria-label="Camera View"
            value=""
            onChange={(e) => {
              if (e.target.value) onSetCameraPreset(e.target.value as CameraPreset);
            }}
            className="h-8 rounded border border-[#262F3F] bg-[#0B0D11] pl-6 pr-2 text-[11px] font-medium text-slate-200 outline-none focus:border-amber-500"
          >
            <option value="">Cam View</option>
            {CAMERA_OPTIONS.map((cam) => (
              <option key={cam.id} value={cam.id}>
                {cam.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onToggleFlow}
          className={`flex h-8 items-center gap-1 rounded border px-2 text-[11px] font-medium transition ${
            flowVisible
              ? 'border-sky-500/70 bg-sky-500/20 text-sky-300'
              : 'border-[#262F3F] bg-[#0B0D11] text-slate-400 hover:text-slate-100'
          }`}
          title="Toggle Intake/Exhaust Flow [F]"
        >
          <Wind className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Flow</span>
        </button>

        {/* Audio & Unified Settings / Sound Mixer Popover */}
        <div
          className="relative flex items-center gap-0.5 rounded border border-[#262F3F] bg-[#0B0D11] p-0.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onToggleAudio}
            className={`flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium transition ${
              !audioUnlocked
                ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                : audioMuted
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
            }`}
            title="Toggle Engine Audio"
          >
            {audioMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            <span className="hidden lg:inline">
              {!audioUnlocked ? 'Audio On' : audioMuted ? 'Muted' : 'Audio'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen((o) => !o)}
            className={`flex h-7 w-7 items-center justify-center rounded transition ${
              settingsOpen
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-400 hover:bg-[#1B212C] hover:text-slate-100'
            }`}
            title="Sound Mixer & Graphics Quality"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>

          {settingsOpen && (
            <div className="absolute right-0 top-full z-50 mt-2 w-64 space-y-3 rounded border border-[#262F3F] bg-[#12161E] p-3 shadow-2xl">
              <div className="space-y-1.5">
                <div className="font-display text-[11px] font-bold uppercase tracking-wider text-sky-400">
                  Graphics Quality
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {QUALITY_OPTIONS.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => onSetGraphicsQuality(q.id)}
                      className={`rounded border py-1 text-[10px] font-semibold transition ${
                        graphicsQuality === q.id
                          ? 'border-sky-400 bg-sky-500 text-slate-950'
                          : 'border-[#262F3F] bg-[#0B0D11] text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 border-t border-[#262F3F] pt-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-display text-[11px] font-bold uppercase tracking-wider text-amber-400">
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
                        onChange={(e) => onChangeMixer({ [row.key]: Number(e.target.value) })}
                        className="dyno-slider w-full"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleBuilder}
          className={`flex h-8 items-center gap-1 rounded border px-2.5 text-[11px] font-semibold transition ${
            builderOpen
              ? 'border-amber-500 bg-amber-500 text-slate-950'
              : 'border-[#262F3F] bg-[#1B212C] text-slate-200 hover:border-amber-500/60'
          }`}
        >
          <Wrench className="h-3 w-3" />
          <span className="hidden sm:inline">Quick Tune</span>
        </button>

        <button
          type="button"
          onClick={onToggleTelemetry}
          className={`flex h-8 items-center gap-1 rounded border px-2.5 text-[11px] font-semibold transition ${
            telemetryOpen
              ? 'border-sky-500 bg-sky-500 text-slate-950'
              : 'border-[#262F3F] bg-[#1B212C] text-slate-200 hover:border-sky-500/60'
          }`}
        >
          <Activity className="h-3 w-3" />
          <span className="hidden sm:inline">Dyno & Health</span>
        </button>
      </div>
    </header>
  );
};
