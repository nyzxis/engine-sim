import React from 'react';
import {
  Flame,
  FolderOpen,
  Layers,
  Volume2,
  VolumeX,
  Wrench,
  ChevronLeft,
  Play,
} from 'lucide-react';
import { ENGINE_PRESETS, getMufflerBrandSpec } from '../engine/presets';
import type { DerivedEngineSpecs, EngineConfig } from '../engine/types';

interface TitleScreenProps {
  mode: 'title' | 'garage';
  config: EngineConfig;
  specs: DerivedEngineSpecs;
  audioUnlocked: boolean;
  audioMuted: boolean;
  onStartFromScratch: () => void;
  onOpenGarage: () => void;
  onBackToTitle: () => void;
  onSelectPreset: (presetId: string) => void;
  onCustomizeInStudio: () => void;
  onEnterDyno: () => void;
  onOpenSavedBuilds: () => void;
  onToggleAudio: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  mode,
  config,
  specs,
  audioUnlocked,
  audioMuted,
  onStartFromScratch,
  onOpenGarage,
  onBackToTitle,
  onSelectPreset,
  onCustomizeInStudio,
  onEnterDyno,
  onOpenSavedBuilds,
  onToggleAudio,
}) => {
  const brandSpec = getMufflerBrandSpec(config.exhaust.mufflerBrand);

  if (mode === 'garage') {
    return (
      <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between">
        {/* Left Backdrop Vignette keeping right 65% clear for 3D turntable */}
        <div className="pointer-events-none fixed inset-y-0 left-0 w-[520px] max-w-full bg-gradient-to-r from-[#0B0D11]/95 via-[#0B0D11]/75 to-transparent" />

        <div className="pointer-events-auto relative z-10 flex h-full w-full max-w-[440px] flex-col border-r border-[#262F3F]/80 bg-[#0E1219]/88 backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-[#262F3F] px-4 py-3">
            <button
              type="button"
              onClick={onBackToTitle}
              className="flex items-center gap-1.5 rounded border border-[#262F3F] bg-[#1B212C] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-amber-500/60 hover:text-amber-300"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Menu</span>
            </button>
            <div className="text-right">
              <div className="font-display text-sm font-bold tracking-wider text-amber-400">
                PRESET GARAGE
              </div>
              <div className="font-mono text-[10px] text-slate-400">
                {ENGINE_PRESETS.length} ENGINEERED BUILDS
              </div>
            </div>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {ENGINE_PRESETS.map((preset) => {
              const selected = preset.id === config.id;
              const pBrand = getMufflerBrandSpec(preset.exhaust.mufflerBrand);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset.id)}
                  className={`w-full rounded-lg border p-3 text-left transition ${
                    selected
                      ? 'border-amber-500 bg-amber-500/12 shadow-[0_0_20px_rgba(245,158,11,0.16)]'
                      : 'border-[#262F3F] bg-[#151A24]/85 hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-display text-xs font-bold tracking-wide text-slate-100">
                      {preset.name}
                    </div>
                    <span className="shrink-0 rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                      {preset.architecture.layout}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
                    {preset.description}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                    <span className="rounded bg-[#0B0D11]/90 px-1.5 py-0.5 text-sky-300">
                      {preset.induction.aspiration.replace(/_/g, ' ').toUpperCase()}
                    </span>
                    <span
                      className="rounded border px-1.5 py-0.5 font-semibold"
                      style={{
                        borderColor: `${pBrand.accentHex}66`,
                        color: '#e2e8f0',
                        backgroundColor: `${pBrand.accentHex}1f`,
                      }}
                    >
                      {pBrand.shortName}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="space-y-2 border-t border-[#262F3F] bg-[#0B0D11]/90 p-3">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>{specs.displacementL.toFixed(2)}L {config.architecture.layout}</span>
              <span>Exhaust: {brandSpec.shortName}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onCustomizeInStudio}
                className="flex items-center justify-center gap-1.5 rounded border border-[#262F3F] bg-[#1B212C] py-2.5 text-xs font-bold tracking-wider text-slate-100 transition hover:border-amber-500/60 hover:text-amber-300"
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>STUDIO</span>
              </button>
              <button
                type="button"
                onClick={onEnterDyno}
                className="flex items-center justify-center gap-1.5 rounded bg-amber-500 py-2.5 text-xs font-bold tracking-wider text-slate-950 transition hover:bg-amber-400"
              >
                <Play className="h-3.5 w-3.5" />
                <span>TEST ON DYNO</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-6 sm:p-10">
      {/* Left gradient scrim so 3D engine remains showcase hero */}
      <div className="pointer-events-none fixed inset-y-0 left-0 w-[560px] max-w-full bg-gradient-to-r from-[#0B0D11]/95 via-[#0B0D11]/70 to-transparent" />

      {/* Top Brand Pill */}
      <div className="pointer-events-auto relative z-10 flex items-center justify-between">
        <div className="inline-flex items-center gap-2.5 rounded-full border border-amber-500/35 bg-[#12161E]/85 px-3.5 py-1.5 backdrop-blur-md">
          <div className="h-2 w-2 animate-pulse rounded-full bg-amber-400 shadow-[0_0_10px_#f59e0b]" />
          <span className="font-mono text-[11px] font-bold tracking-widest text-amber-300">
            APEX DYNO 3D • MOTORSPORT WORKSHOP
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleAudio}
          className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold backdrop-blur-md transition ${
            !audioUnlocked
              ? 'border-amber-500/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
              : audioMuted
                ? 'border-[#262F3F] bg-[#12161E]/80 text-slate-400 hover:text-slate-200'
                : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
          }`}
        >
          {audioMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          <span>{!audioUnlocked ? 'Unlock Audio' : audioMuted ? 'Muted' : 'Live Idle Audio'}</span>
        </button>
      </div>

      {/* Left Main Game Menu */}
      <div className="pointer-events-auto relative z-10 my-auto max-w-md space-y-6">
        <div className="space-y-2">
          <h1 className="font-display text-4xl font-black tracking-tight text-white sm:text-5xl">
            BUILD. TUNE. <span className="text-amber-400">SCREAM.</span>
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Assemble a custom engine from bare block to titanium exhaust on the dyno test bed, swap
            aftermarket muffler systems, and push hardware to the redline.
          </p>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onStartFromScratch}
            className="flex w-full items-center justify-between rounded-lg border border-amber-400/60 bg-gradient-to-r from-amber-500 to-amber-400 px-5 py-3.5 text-left text-slate-950 shadow-[0_0_28px_rgba(245,158,11,0.3)] transition hover:brightness-105"
          >
            <div>
              <div className="font-display text-sm font-black tracking-wider">
                BUILD FROM SCRATCH
              </div>
              <div className="text-[11px] font-medium text-slate-900/80">
                Choose architecture, internals, valve cover & exhaust brand
              </div>
            </div>
            <Wrench className="h-5 w-5 shrink-0" />
          </button>

          <button
            type="button"
            onClick={onOpenGarage}
            className="flex w-full items-center justify-between rounded-lg border border-[#262F3F] bg-[#12161E]/88 px-5 py-3 text-left text-slate-100 backdrop-blur-md transition hover:border-amber-500/60 hover:bg-[#1B212C]/90"
          >
            <div>
              <div className="font-display text-sm font-bold tracking-wider">
                PRESET GARAGE
              </div>
              <div className="text-[11px] text-slate-400">
                10 signature builds from 450cc Thumper to 8.0L W16
              </div>
            </div>
            <Layers className="h-4.5 w-4.5 text-sky-400" />
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenSavedBuilds}
              className="flex items-center justify-center gap-2 rounded-lg border border-[#262F3F] bg-[#12161E]/85 px-4 py-2.5 text-xs font-bold tracking-wider text-slate-200 backdrop-blur-md transition hover:border-amber-500/60 hover:text-amber-300"
            >
              <FolderOpen className="h-4 w-4 text-amber-400" />
              <span>SAVED BUILDS</span>
            </button>

            <button
              type="button"
              onClick={onEnterDyno}
              className="flex items-center justify-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/15 px-4 py-2.5 text-xs font-bold tracking-wider text-sky-300 backdrop-blur-md transition hover:bg-sky-500/25"
            >
              <Flame className="h-4 w-4" />
              <span>QUICK DYNO RUN</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Active Showcase Indicator + Orbit Hint */}
      <div className="pointer-events-auto relative z-10 flex flex-wrap items-end justify-between gap-3">
        <div className="rounded-lg border border-[#262F3F] bg-[#12161E]/85 px-3.5 py-2 backdrop-blur-md">
          <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
            Currently On Turntable
          </div>
          <div className="font-display text-xs font-bold text-slate-100">
            {config.name}
          </div>
          <div className="font-mono text-[10px] text-amber-300">
            {specs.displacementL.toFixed(2)}L {config.architecture.layout} •{' '}
            {config.induction.aspiration.replace(/_/g, ' ').toUpperCase()} • {brandSpec.shortName}
          </div>
        </div>

        <div className="pointer-events-none rounded-full border border-[#262F3F]/80 bg-[#0B0D11]/70 px-3 py-1 font-mono text-[10px] text-slate-400 backdrop-blur">
          Drag to orbit • Scroll to zoom
        </div>
      </div>
    </div>
  );
};
