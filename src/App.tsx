import React, { useCallback, useEffect, useRef, useState } from 'react';
import { EngineAudio } from './audio/EngineAudio';
import { BuilderDrawer } from './components/BuilderDrawer';
import { ControlDeck } from './components/ControlDeck';
import { SaveLoadModal } from './components/SaveLoadModal';
import { TelemetryDrawer } from './components/TelemetryDrawer';
import { TopBar } from './components/TopBar';
import { EngineSimulator } from './engine/physics/EngineSimulator';
import { getPresetById } from './engine/presets';
import type {
  AudioMixerLevels,
  CameraPreset,
  CutawayMode,
  DynoRun,
  EngineConfig,
  EngineDamageState,
  FaultInjectionState,
  GraphicsQuality,
  SimControls,
  TelemetryFrame,
} from './engine/types';
import { EngineViewport } from './scene/EngineViewport';

const CUTAWAY_ORDER: CutawayMode[] = ['solid', 'xray', 'cutaway', 'internals'];

export const App: React.FC = () => {
  const viewportHostRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<EngineSimulator | null>(null);
  const viewportRef = useRef<EngineViewport | null>(null);
  const audioRef = useRef<EngineAudio | null>(null);

  if (!simRef.current) {
    simRef.current = new EngineSimulator(getPresetById('i4-twincharged'));
  }
  if (!audioRef.current) {
    audioRef.current = new EngineAudio();
  }

  const sim = simRef.current;

  const [config, setConfig] = useState<EngineConfig>(() => sim.getConfig());
  const [specs, setSpecs] = useState(() => sim.getSpecs());
  const [controls, setControlsState] = useState<SimControls>(() => ({ ...sim.getControls() }));
  const [damage, setDamage] = useState<EngineDamageState>(() => ({ ...sim.getDamage() }));
  const [faults, setFaultsState] = useState<FaultInjectionState>(() => ({ ...sim.getFaults() }));
  const [telemetry, setTelemetry] = useState<TelemetryFrame>(() => ({ ...sim.step(0.001) }));
  const [dynoRuns, setDynoRuns] = useState<{ latest: DynoRun | null; baseline: DynoRun | null }>(
    () => sim.getDynoRuns()
  );

  const [cutawayMode, setCutawayMode] = useState<CutawayMode>('xray');
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>('high');
  const [flowVisible, setFlowVisible] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(true);
  const [telemetryOpen, setTelemetryOpen] = useState(true);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioMixer, setAudioMixer] = useState<AudioMixerLevels>(() => audioRef.current!.getMixer());

  const keyThrottleHeldRef = useRef(false);
  const throttleSourceRef = useRef<'keyboard' | 'slider'>('slider');

  const unlockAudio = useCallback(async (): Promise<void> => {
    if (!audioRef.current) return;
    if (!audioRef.current.isUnlocked()) {
      const ok = await audioRef.current.unlock();
      if (ok) setAudioUnlocked(true);
    }
  }, []);

  // Mount Three.js Viewport + 60fps loop
  useEffect(() => {
    const host = viewportHostRef.current;
    if (!host) return;

    const vp = new EngineViewport(host, sim.getConfig());
    viewportRef.current = vp;

    let rafId = 0;
    let lastTime = performance.now();
    let uiSyncAccum = 0;

    const tick = (now: number): void => {
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // Progressive foot-pedal throttle ramp for keyboard (W / Space)
      if (keyThrottleHeldRef.current) {
        throttleSourceRef.current = 'keyboard';
        const cur = sim.getControls().throttle;
        const next = Math.min(1, cur + dtSec * (1.35 + cur * 1.65));
        if (next !== cur) sim.setControls({ throttle: next });
      } else if (throttleSourceRef.current === 'keyboard') {
        const cur = sim.getControls().throttle;
        if (cur > 0) {
          const next = Math.max(0, cur - dtSec * 4.5);
          sim.setControls({ throttle: next });
        } else {
          throttleSourceRef.current = 'slider';
        }
      }

      const frame = sim.step(dtSec);
      vp.renderFrame(frame, dtSec);
      audioRef.current?.update(
        sim.getConfig(),
        sim.getSpecs(),
        frame,
        dtSec,
        vp.getCameraSpatialMic()
      );

      uiSyncAccum += dtSec;
      if (uiSyncAccum >= 0.04) {
        uiSyncAccum = 0;
        setTelemetry({ ...frame });
        setDamage({ ...sim.getDamage(), cylinders: [...sim.getDamage().cylinders], events: [...sim.getDamage().events] });
        setControlsState({ ...sim.getControls() });
        setDynoRuns(sim.getDynoRuns());
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      vp.dispose();
      viewportRef.current = null;
    };
  }, [sim]);

  useEffect(() => {
    return () => {
      audioRef.current?.dispose();
    };
  }, []);

  const handleChangeConfig = useCallback(
    (next: EngineConfig) => {
      void unlockAudio();
      sim.updateConfig(next);
      setConfig({ ...sim.getConfig() });
      setSpecs(sim.getSpecs());
      viewportRef.current?.rebuildEngine(next);
    },
    [sim, unlockAudio]
  );

  const handleSelectPreset = useCallback(
    (presetId: string) => {
      const preset = getPresetById(presetId);
      handleChangeConfig(preset);
      sim.rebuildEngine(false);
      viewportRef.current?.setCameraPreset('overview');
    },
    [handleChangeConfig, sim]
  );

  const handleSetCutaway = useCallback((mode: CutawayMode) => {
    setCutawayMode(mode);
    viewportRef.current?.setCutawayMode(mode);
  }, []);

  const handleSetCameraPreset = useCallback((preset: CameraPreset) => {
    viewportRef.current?.setCameraPreset(preset);
  }, []);

  const handleSetGraphicsQuality = useCallback((q: GraphicsQuality) => {
    setGraphicsQuality(q);
    viewportRef.current?.setGraphicsQuality(q);
  }, []);

  const handleToggleFlow = useCallback(() => {
    setFlowVisible((prev) => {
      const next = !prev;
      viewportRef.current?.setFlowVisible(next);
      return next;
    });
  }, []);

  const handleChangeMixer = useCallback(async (partial: Partial<AudioMixerLevels>) => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.isUnlocked()) {
      const ok = await audio.unlock();
      setAudioUnlocked(ok);
    }
    audio.setMixer(partial);
    setAudioMixer(audio.getMixer());
    if ((partial.master ?? 1) > 0 && audio.isMuted()) {
      audio.setMuted(false);
      setAudioMuted(false);
    }
  }, []);

  const handleResetMixer = useCallback(() => {
    if (!audioRef.current) return;
    setAudioMixer(audioRef.current.resetMixer());
  }, []);

  const handleToggleAudio = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.isUnlocked()) {
      const ok = await audio.unlock();
      setAudioUnlocked(ok);
      if (ok) {
        audio.setMuted(false);
        setAudioMuted(false);
      }
      return;
    }
    const nextMuted = !audio.isMuted();
    audio.setMuted(nextMuted);
    setAudioMuted(nextMuted);
  }, []);

  const handleSetControls = useCallback(
    (partial: Partial<SimControls>) => {
      void unlockAudio();
      if (partial.throttle !== undefined) {
        throttleSourceRef.current = 'slider';
      }
      sim.setControls(partial);
      setControlsState({ ...sim.getControls() });
    },
    [sim, unlockAudio]
  );

  const handleToggleEcuFlag = useCallback(
    (flag: 'revLimiterEnabled' | 'launchControlEnabled' | 'antiLag') => {
      const draft = JSON.parse(JSON.stringify(sim.getConfig())) as EngineConfig;
      if (flag === 'antiLag') {
        draft.induction.turbo.antiLag = !draft.induction.turbo.antiLag;
      } else {
        draft.ecu[flag] = !draft.ecu[flag];
      }
      sim.updateConfig(draft);
      setConfig(draft);
    },
    [sim]
  );

  // Global Motorsport Keyboard Bindings
  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null): boolean => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (isTypingTarget(e.target) || saveModalOpen) return;
      const key = e.key.toLowerCase();

      if (key === 'w' || key === ' ') {
        e.preventDefault();
        void unlockAudio();
        keyThrottleHeldRef.current = true;
      } else if (key === 'c') {
        sim.setControls({ clutch: 0 });
      } else if (key === 'q') {
        const g = sim.getControls().gear;
        sim.setControls({ gear: Math.max(0, g - 1) });
      } else if (key === 'e') {
        const g = sim.getControls().gear;
        sim.setControls({ gear: Math.min(6, g + 1) });
      } else if (key === 's') {
        void unlockAudio();
        sim.toggleIgnition();
      } else if (key === 'r') {
        sim.rebuildEngine(true);
        setFaultsState({ ...sim.getFaults() });
      } else if (key === 'x') {
        setCutawayMode((prev) => {
          const next = CUTAWAY_ORDER[(CUTAWAY_ORDER.indexOf(prev) + 1) % CUTAWAY_ORDER.length];
          viewportRef.current?.setCutawayMode(next);
          return next;
        });
      } else if (key === 'f') {
        handleToggleFlow();
      } else if (key >= '1' && key <= '6') {
        sim.setControls({ gear: Number(key) });
      } else if (key === '0' || key === 'n') {
        sim.setControls({ gear: 0 });
      }
    };

    const onKeyUp = (e: KeyboardEvent): void => {
      if (isTypingTarget(e.target)) return;
      const key = e.key.toLowerCase();
      if (key === 'w' || key === ' ') {
        keyThrottleHeldRef.current = false;
      } else if (key === 'c') {
        sim.setControls({ clutch: 1 });
      }
    };

    const onBlur = (): void => {
      keyThrottleHeldRef.current = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [handleToggleFlow, saveModalOpen, sim, unlockAudio]);

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden bg-[#0B0D11] text-slate-100"
      onPointerDown={() => void unlockAudio()}
    >
      <TopBar
        config={config}
        specs={specs}
        telemetry={telemetry}
        cutawayMode={cutawayMode}
        graphicsQuality={graphicsQuality}
        flowVisible={flowVisible}
        audioUnlocked={audioUnlocked}
        audioMuted={audioMuted}
        audioMixer={audioMixer}
        onSelectPreset={handleSelectPreset}
        onOpenSaveLoad={() => setSaveModalOpen(true)}
        onSetCutawayMode={handleSetCutaway}
        onSetCameraPreset={handleSetCameraPreset}
        onSetGraphicsQuality={handleSetGraphicsQuality}
        onToggleFlow={handleToggleFlow}
        onToggleAudio={() => void handleToggleAudio()}
        onChangeMixer={(partial) => void handleChangeMixer(partial)}
        onResetMixer={handleResetMixer}
      />

      {/* Main Workspace: Fullscreen 3D Dyno Cell flanked by Collapsible Drawers */}
      <div className="relative flex flex-1 overflow-hidden">
        {/* 3D WebGL Viewport Layer */}
        <div
          ref={viewportHostRef}
          className="absolute inset-0 z-0 cursor-grab active:cursor-grabbing"
        />

        {/* Floating Engine Identity & Alarm Badge over 3D Canvas */}
        <div className="pointer-events-none absolute left-1/2 top-3 z-10 flex -translate-x-1/2 flex-col items-center gap-1.5">
          <div className="rounded border border-[#262F3F]/80 bg-[#0B0D11]/75 px-3 py-1 text-center backdrop-blur-sm">
            <div className="font-display text-xs font-bold tracking-wider text-slate-200">
              {config.name}
            </div>
            <div className="font-mono text-[10px] text-slate-400">
              {specs.displacementL.toFixed(2)}L {config.architecture.layout} •{' '}
              {config.induction.aspiration.replace(/_/g, ' ').toUpperCase()} • Drag to orbit, scroll to zoom
            </div>
          </div>

          {telemetry.activeAlarms.length > 0 && (
            <div className="flex flex-wrap justify-center gap-1.5">
              {telemetry.activeAlarms.map((alarm) => (
                <span
                  key={alarm}
                  className="animate-pulse rounded border border-red-500 bg-red-600/30 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-red-200 shadow-[0_0_12px_rgba(239,68,68,0.45)]"
                >
                  {alarm}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Left & Right Drawers positioned above canvas edges */}
        <div className="pointer-events-none relative z-10 flex w-full justify-between">
          <div className="pointer-events-auto h-full">
            <BuilderDrawer
              config={config}
              specs={specs}
              open={builderOpen}
              onToggleOpen={() => setBuilderOpen((o) => !o)}
              onChangeConfig={handleChangeConfig}
            />
          </div>
          <div className="pointer-events-auto h-full">
            <TelemetryDrawer
              open={telemetryOpen}
              specs={specs}
              telemetry={telemetry}
              damage={damage}
              faults={faults}
              latestDynoRun={dynoRuns.latest}
              baselineDynoRun={dynoRuns.baseline}
              onToggleOpen={() => setTelemetryOpen((o) => !o)}
              onStartDynoPull={() => {
                void unlockAudio();
                sim.startDynoPull();
              }}
              onPinBaseline={() => {
                sim.pinBaselineDyno();
                setDynoRuns(sim.getDynoRuns());
              }}
              onClearBaseline={() => {
                sim.clearBaselineDyno();
                setDynoRuns(sim.getDynoRuns());
              }}
              onRebuildEngine={() => {
                sim.rebuildEngine(true);
                setFaultsState({ ...sim.getFaults() });
              }}
              onSetFault={(key, val) => {
                sim.setFaults({ [key]: val });
                setFaultsState({ ...sim.getFaults() });
              }}
              onRestoreFaults={() => {
                sim.restoreNormalFaults();
                setFaultsState({ ...sim.getFaults() });
              }}
            />
          </div>
        </div>
      </div>

      <ControlDeck
        config={config}
        specs={specs}
        controls={controls}
        telemetry={telemetry}
        onSetControls={handleSetControls}
        onToggleIgnition={() => {
          void unlockAudio();
          sim.toggleIgnition();
        }}
        onStartCranking={() => {
          void unlockAudio();
          sim.setControls({ ignitionOn: true, starterHeld: true });
        }}
        onStopCranking={() => sim.setControls({ starterHeld: false })}
        onToggleEcuFlag={handleToggleEcuFlag}
        onRebuildEngine={() => {
          sim.rebuildEngine(true);
          setFaultsState({ ...sim.getFaults() });
        }}
      />

      <SaveLoadModal
        open={saveModalOpen}
        currentConfig={config}
        onClose={() => setSaveModalOpen(false)}
        onLoadConfig={(cfg) => {
          handleChangeConfig(cfg);
          sim.rebuildEngine(false);
        }}
      />
    </div>
  );
};

export default App;
