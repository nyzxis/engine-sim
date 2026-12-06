import React from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Cog,
  Cpu,
  Flame,
  Gauge,
  Layers,
  Play,
  Volume2,
  Wrench,
} from 'lucide-react';
import { defaultVAngleForLayout, isRotaryLayout } from '../engine/physics/kinematics';
import {
  MUFFLER_BRAND_CATALOG,
  VALVE_COVER_FINISHES,
  getMufflerBrandSpec,
} from '../engine/presets';
import type {
  BuildStage,
  CutawayMode,
  DerivedEngineSpecs,
  EngineConfig,
  EngineLayout,
} from '../engine/types';

interface BuildStudioProps {
  stage: BuildStage;
  config: EngineConfig;
  specs: DerivedEngineSpecs;
  cutawayMode: CutawayMode;
  revCheckActive: boolean;
  onChangeStage: (stage: BuildStage) => void;
  onChangeConfig: (next: EngineConfig) => void;
  onSetCutawayMode: (mode: CutawayMode) => void;
  onTriggerRevCheck: () => void;
  onBackToMenu: () => void;
  onFinishToDyno: () => void;
}

const STAGE_ORDER: Array<{ id: BuildStage; num: string; label: string; icon: React.ReactNode }> = [
  { id: 'block', num: '1', label: 'Block', icon: <Layers className="h-3.5 w-3.5" /> },
  { id: 'internals', num: '2', label: 'Internals', icon: <Cog className="h-3.5 w-3.5" /> },
  { id: 'head', num: '3', label: 'Head & Cover', icon: <Wrench className="h-3.5 w-3.5" /> },
  { id: 'induction', num: '4', label: 'Induction', icon: <Gauge className="h-3.5 w-3.5" /> },
  { id: 'exhaust', num: '5', label: 'Exhaust Brand', icon: <Flame className="h-3.5 w-3.5" /> },
  { id: 'ecu', num: '6', label: 'ECU & Fluids', icon: <Cpu className="h-3.5 w-3.5" /> },
];

const LAYOUT_GROUPS: Array<{ label: string; items: EngineLayout[] }> = [
  { label: 'Inline', items: ['I1', 'I2', 'I3', 'I4', 'I5', 'I6'] },
  { label: 'V & W', items: ['V6', 'V8', 'V10', 'V12', 'V16', 'W16'] },
  { label: 'Boxer & Rotary', items: ['F4', 'F6', 'R2', 'R3', 'R4'] },
];

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  accent?: 'amber' | 'blue' | 'red';
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, unit = '', accent = 'amber', onChange }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="font-medium uppercase tracking-wider text-slate-400">{label}</span>
      <span className="font-mono font-semibold tabular-nums text-slate-100">
        {Number.isInteger(step) ? value.toFixed(0) : value.toFixed(2)}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className={`dyno-slider w-full ${
        accent === 'blue' ? 'blue-slider' : accent === 'red' ? 'red-slider' : ''
      }`}
    />
  </div>
);

const SelectRow: React.FC<{
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (v: string) => void;
}> = ({ label, value, options, onChange }) => (
  <label className="block space-y-1">
    <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
      {label}
    </span>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-8 w-full rounded border border-[#262F3F] bg-[#1B212C] px-2 text-xs text-slate-100 outline-none focus:border-amber-500"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  </label>
);

export const BuildStudio: React.FC<BuildStudioProps> = ({
  stage,
  config,
  specs,
  cutawayMode,
  revCheckActive,
  onChangeStage,
  onChangeConfig,
  onSetCutawayMode,
  onTriggerRevCheck,
  onBackToMenu,
  onFinishToDyno,
}) => {
  const stageIdx = STAGE_ORDER.findIndex((s) => s.id === stage);
  const rotary = specs.isRotary;

  const update = (mutator: (draft: EngineConfig) => void): void => {
    const draft = JSON.parse(JSON.stringify(config)) as EngineConfig;
    mutator(draft);
    onChangeConfig(draft);
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between">
      {/* Top 6-Stage Progress Bar */}
      <header className="pointer-events-auto flex items-center justify-between gap-2 border-b border-[#262F3F] bg-[#12161E]/92 px-3 py-2 backdrop-blur-md">
        <button
          type="button"
          onClick={onBackToMenu}
          className="flex h-8 shrink-0 items-center gap-1 rounded border border-[#262F3F] bg-[#1B212C] px-2.5 text-xs font-medium text-slate-200 transition hover:border-amber-500/60 hover:text-amber-300"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Menu</span>
        </button>

        <nav className="flex flex-1 items-center justify-center gap-1 overflow-x-auto px-2">
          {STAGE_ORDER.map((s, idx) => {
            const active = s.id === stage;
            const done = idx < stageIdx;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onChangeStage(s.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  active
                    ? 'border-amber-500 bg-amber-500 text-slate-950'
                    : done
                      ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300 hover:border-emerald-400'
                      : 'border-[#262F3F] bg-[#0B0D11]/80 text-slate-400 hover:text-slate-200'
                }`}
              >
                {done ? <Check className="h-3 w-3" /> : <span className="font-mono">{s.num}.</span>}
                <span className="hidden md:inline">{s.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden rounded border border-[#262F3F] bg-[#0B0D11] px-2.5 py-1 font-mono text-[11px] text-slate-300 lg:block">
            {specs.displacementL.toFixed(2)}L {config.architecture.layout} •{' '}
            <span className="text-amber-400">{specs.safeRedlineRpm} RPM</span>
          </div>
          <button
            type="button"
            onClick={onFinishToDyno}
            className="flex h-8 items-center gap-1.5 rounded bg-sky-500 px-3 text-xs font-bold text-slate-950 transition hover:bg-sky-400"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Dyno Cell</span>
          </button>
        </div>
      </header>

      {/* Main Studio Body: Single Focused Left Panel (keeps 72%+ open for 3D Showcase) */}
      <div className="flex flex-1 items-stretch justify-between overflow-hidden p-3">
        <section className="pointer-events-auto flex h-full w-[368px] max-w-[92vw] flex-col rounded-lg border border-[#262F3F] bg-[#12161E]/90 shadow-2xl backdrop-blur-md">
          <div className="border-b border-[#262F3F] px-3.5 py-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-400">
                {STAGE_ORDER[stageIdx]?.icon}
                <h2 className="font-display text-xs font-bold uppercase tracking-widest">
                  Step {stageIdx + 1}: {STAGE_ORDER[stageIdx]?.label}
                </h2>
              </div>
              <span className="font-mono text-[11px] text-slate-400">
                {specs.displacementCc} cc
              </span>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
            {stage === 'block' && (
              <>
                <div className="space-y-2">
                  <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Cylinder Architecture ({config.architecture.layout})
                  </span>
                  {LAYOUT_GROUPS.map((grp) => (
                    <div key={grp.label} className="space-y-1">
                      <div className="text-[10px] text-slate-500">{grp.label}</div>
                      <div className="grid grid-cols-6 gap-1">
                        {grp.items.map((l) => (
                          <button
                            key={l}
                            type="button"
                            onClick={() =>
                              update((d) => {
                                d.architecture.layout = l;
                                d.architecture.vAngleDeg = defaultVAngleForLayout(l);
                                if (isRotaryLayout(l) && d.ecu.revLimiterRpm < 9000) {
                                  d.ecu.revLimiterRpm = 9500;
                                }
                              })
                            }
                            className={`rounded border py-1 font-mono text-[11px] font-semibold transition ${
                              config.architecture.layout === l
                                ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                                : 'border-[#262F3F] bg-[#1B212C] text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            {l}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {(config.architecture.layout === 'I2' || config.architecture.layout === 'V8') && (
                  <SelectRow
                    label="Crankshaft Plane"
                    value={config.architecture.crankPlane}
                    options={
                      config.architecture.layout === 'I2'
                        ? [
                            { value: 'crossplane', label: '270° Cross-Plane Twin' },
                            { value: 'flatplane', label: '180° Flat-Plane Twin' },
                          ]
                        : [
                            { value: 'crossplane', label: '90° Cross-Plane (Muscle)' },
                            { value: 'flatplane', label: '180° Flat-Plane (Exotic)' },
                          ]
                    }
                    onChange={(v) =>
                      update((d) => {
                        d.architecture.crankPlane = v as 'crossplane' | 'flatplane';
                      })
                    }
                  />
                )}

                {(config.architecture.layout.startsWith('V') ||
                  config.architecture.layout === 'W16') && (
                  <SliderRow
                    label="V-Bank Angle"
                    value={config.architecture.vAngleDeg}
                    min={15}
                    max={120}
                    step={5}
                    unit="°"
                    onChange={(v) =>
                      update((d) => {
                        d.architecture.vAngleDeg = v;
                      })
                    }
                  />
                )}

                <SelectRow
                  label={rotary ? 'Housing / Plate Alloy' : 'Block Casting'}
                  value={config.architecture.blockMaterial}
                  options={[
                    { value: 'cast_iron', label: 'Cast Iron (Heavy Duty)' },
                    { value: 'aluminum_sleeved', label: 'Aluminum w/ Iron Sleeves' },
                    { value: 'billet_aluminum', label: 'CNC Billet Aluminum' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.architecture.blockMaterial =
                        v as EngineConfig['architecture']['blockMaterial'];
                    })
                  }
                />

                <SliderRow
                  label={rotary ? 'Rotor Scale' : 'Cylinder Bore'}
                  value={config.architecture.boreMm}
                  min={68}
                  max={112}
                  step={1}
                  unit=" mm"
                  onChange={(v) =>
                    update((d) => {
                      d.architecture.boreMm = v;
                    })
                  }
                />
                <SliderRow
                  label={rotary ? 'Housing Width' : 'Crankshaft Stroke'}
                  value={config.architecture.strokeMm}
                  min={56}
                  max={115}
                  step={1}
                  unit=" mm"
                  onChange={(v) =>
                    update((d) => {
                      d.architecture.strokeMm = v;
                    })
                  }
                />
                {!rotary && (
                  <SliderRow
                    label={`Conrod Length (R/S ${specs.rodStrokeRatio.toFixed(2)})`}
                    value={config.architecture.rodLengthMm}
                    min={110}
                    max={175}
                    step={1}
                    unit=" mm"
                    onChange={(v) =>
                      update((d) => {
                        d.architecture.rodLengthMm = v;
                      })
                    }
                  />
                )}
                <SliderRow
                  label="Compression Ratio"
                  value={config.architecture.compressionRatio}
                  min={7.5}
                  max={14.0}
                  step={0.1}
                  unit=":1"
                  onChange={(v) =>
                    update((d) => {
                      d.architecture.compressionRatio = v;
                    })
                  }
                />
              </>
            )}

            {stage === 'internals' && (
              <>
                <div className="rounded border border-sky-500/35 bg-sky-500/10 px-2.5 py-2 text-[11px] text-sky-200">
                  Live X-Ray enabled: inspect rotating forged crank webs, pistons, and connecting rods.
                </div>
                <SelectRow
                  label="Crankshaft Forging"
                  value={config.bottomEnd.crankshaft}
                  options={[
                    { value: 'cast_iron', label: 'Cast Nodular Iron' },
                    { value: 'forged_steel', label: 'Forged 4340 Chromoly' },
                    { value: 'billet_steel', label: 'CNC Billet Steel' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.bottomEnd.crankshaft = v as EngineConfig['bottomEnd']['crankshaft'];
                    })
                  }
                />
                <SelectRow
                  label="Connecting Rods"
                  value={config.bottomEnd.conrods}
                  options={[
                    { value: 'cast_iron', label: 'Cast Rods (38 kN)' },
                    { value: 'powdered_metal', label: 'Powdered Metal (52 kN)' },
                    { value: 'forged_h_beam', label: 'Forged H-Beam (88 kN)' },
                    { value: 'titanium_i_beam', label: 'Titanium I-Beam (102 kN)' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.bottomEnd.conrods = v as EngineConfig['bottomEnd']['conrods'];
                    })
                  }
                />
                <SelectRow
                  label="Pistons"
                  value={config.bottomEnd.pistons}
                  options={[
                    { value: 'cast_aluminum', label: 'Cast Aluminum (90 bar)' },
                    { value: 'hypereutectic', label: 'Hypereutectic (130 bar)' },
                    { value: 'forged_2618', label: 'Forged 2618 Racing (215 bar)' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.bottomEnd.pistons = v as EngineConfig['bottomEnd']['pistons'];
                    })
                  }
                />
                <SelectRow
                  label="Main & Rod Bearings"
                  value={config.bottomEnd.bearings}
                  options={[
                    { value: 'oem_babbitt', label: 'OEM Babbitt' },
                    { value: 'tri_metal_race', label: 'Tri-Metal Race ACL' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.bottomEnd.bearings = v as EngineConfig['bottomEnd']['bearings'];
                    })
                  }
                />
                <SliderRow
                  label="Flywheel Inertia Mass"
                  value={config.bottomEnd.flywheelWeightKg}
                  min={2.8}
                  max={14.0}
                  step={0.2}
                  unit=" kg"
                  onChange={(v) =>
                    update((d) => {
                      d.bottomEnd.flywheelWeightKg = v;
                    })
                  }
                />
              </>
            )}

            {stage === 'head' && (
              <>
                {!rotary && (
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      Valve Cover Finish
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {VALVE_COVER_FINISHES.map((fin) => {
                        const active = (config.valvetrain.valveCoverFinish ?? 'carbon_weave') === fin.id;
                        return (
                          <button
                            key={fin.id}
                            type="button"
                            onClick={() =>
                              update((d) => {
                                d.valvetrain.valveCoverFinish = fin.id;
                              })
                            }
                            className={`flex items-center gap-2 rounded border px-2 py-1.5 text-left transition ${
                              active
                                ? 'border-amber-500 bg-amber-500/15 text-amber-200'
                                : 'border-[#262F3F] bg-[#1B212C] text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            <span
                              className="h-4 w-4 shrink-0 rounded border border-white/25"
                              style={{ backgroundColor: fin.swatchHex }}
                            />
                            <span className="truncate text-[11px] font-semibold">{fin.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {rotary ? (
                  <>
                    <SelectRow
                      label="Rotary Intake Porting"
                      value={config.valvetrain.rotaryPorting}
                      options={[
                        { value: 'stock_side', label: 'Stock Side Port' },
                        { value: 'street_port', label: 'Street Port' },
                        { value: 'bridge_port', label: 'Bridge Port (Brap Idle)' },
                        { value: 'peripheral_port', label: 'Peripheral Port (Le Mans)' },
                      ]}
                      onChange={(v) =>
                        update((d) => {
                          d.valvetrain.rotaryPorting = v as EngineConfig['valvetrain']['rotaryPorting'];
                        })
                      }
                    />
                    <SelectRow
                      label="Apex Seals"
                      value={config.valvetrain.apexSeals}
                      options={[
                        { value: 'cast_oem', label: 'OEM Iron Seals' },
                        { value: 'carbon_race', label: 'Carbon Race Seals' },
                        { value: 'ceramic_3mm', label: 'Ceramic 3mm' },
                      ]}
                      onChange={(v) =>
                        update((d) => {
                          d.valvetrain.apexSeals = v as EngineConfig['valvetrain']['apexSeals'];
                        })
                      }
                    />
                  </>
                ) : (
                  <>
                    <SelectRow
                      label="Cylinder Head Layout"
                      value={config.valvetrain.headType}
                      options={[
                        { value: 'dohc', label: 'DOHC Dual Cam' },
                        { value: 'sohc', label: 'SOHC Single Cam' },
                        { value: 'ohv_pushrod', label: 'OHV Pushrod' },
                      ]}
                      onChange={(v) =>
                        update((d) => {
                          d.valvetrain.headType = v as EngineConfig['valvetrain']['headType'];
                        })
                      }
                    />
                    <SelectRow
                      label="Camshaft Profile"
                      value={config.valvetrain.camProfile}
                      options={[
                        { value: 'economy', label: 'Economy (4,200 RPM)' },
                        { value: 'street', label: 'Street Performance (5,600 RPM)' },
                        { value: 'sport', label: 'Sport Aggressive (6,700 RPM)' },
                        { value: 'race_high_lift', label: 'Race High-Lift (8,100+ RPM)' },
                      ]}
                      onChange={(v) =>
                        update((d) => {
                          d.valvetrain.camProfile = v as EngineConfig['valvetrain']['camProfile'];
                        })
                      }
                    />
                    <SelectRow
                      label="Valve Springs"
                      value={config.valvetrain.valveSprings}
                      options={[
                        { value: 'stock', label: 'Stock (~7,400 RPM Float)' },
                        { value: 'stiff_dual', label: 'Stiff Dual (~9,300 RPM)' },
                        { value: 'titanium_pneumatic', label: 'Titanium / Pneumatic (~11,600 RPM)' },
                      ]}
                      onChange={(v) =>
                        update((d) => {
                          d.valvetrain.valveSprings = v as EngineConfig['valvetrain']['valveSprings'];
                        })
                      }
                    />
                    <SelectRow
                      label="Head Gasket"
                      value={config.valvetrain.headGasket}
                      options={[
                        { value: 'composite', label: 'Composite OEM' },
                        { value: 'mls_steel', label: 'MLS Multi-Layer Steel' },
                        { value: 'copper_oringed', label: 'Copper O-Ringed + ARP Studs' },
                      ]}
                      onChange={(v) =>
                        update((d) => {
                          d.valvetrain.headGasket = v as EngineConfig['valvetrain']['headGasket'];
                        })
                      }
                    />
                  </>
                )}
              </>
            )}

            {stage === 'induction' && (
              <>
                <SelectRow
                  label="Forced Induction / Aspiration"
                  value={config.induction.aspiration}
                  options={[
                    { value: 'na', label: 'Naturally Aspirated (NA)' },
                    { value: 'single_turbo', label: 'Single Turbocharger' },
                    { value: 'twin_turbo', label: 'Twin Turbochargers' },
                    { value: 'quad_turbo', label: 'Quad Turbochargers' },
                    { value: 'supercharger_roots', label: 'Roots Supercharger' },
                    { value: 'supercharger_twin_screw', label: 'Twin-Screw Supercharger' },
                    { value: 'supercharger_centrifugal', label: 'Centrifugal Supercharger' },
                    { value: 'twincharged', label: 'Twincharged (SC + Turbo)' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.induction.aspiration = v as EngineConfig['induction']['aspiration'];
                      if (v === 'supercharger_roots') d.induction.supercharger.type = 'roots';
                      if (v === 'supercharger_twin_screw') d.induction.supercharger.type = 'twin_screw';
                      if (v === 'supercharger_centrifugal') d.induction.supercharger.type = 'centrifugal';
                    })
                  }
                />

                <SelectRow
                  label="Intake Manifold"
                  value={config.induction.intakeManifold}
                  options={[
                    { value: 'plenum_long', label: 'Long-Runner Plenum' },
                    { value: 'plenum_short', label: 'Short-Runner Plenum' },
                    { value: 'itb', label: 'Individual Throttle Bodies (ITB)' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.induction.intakeManifold = v as EngineConfig['induction']['intakeManifold'];
                    })
                  }
                />

                {specs.hasTurbo && (
                  <>
                    <SliderRow
                      label="Turbo Inducer"
                      value={config.induction.turbo.sizeMm}
                      min={42}
                      max={92}
                      step={1}
                      unit=" mm"
                      accent="blue"
                      onChange={(v) =>
                        update((d) => {
                          d.induction.turbo.sizeMm = v;
                        })
                      }
                    />
                    <SliderRow
                      label="Wastegate Target"
                      value={config.induction.turbo.wastegateTargetPsi}
                      min={4}
                      max={45}
                      step={0.5}
                      unit=" PSI"
                      accent="blue"
                      onChange={(v) =>
                        update((d) => {
                          d.induction.turbo.wastegateTargetPsi = v;
                        })
                      }
                    />
                    <SelectRow
                      label="Blow-Off Valve"
                      value={config.induction.turbo.bovType}
                      options={[
                        { value: 'atmospheric_whoosh', label: 'Atmospheric BOV (Whoosh)' },
                        { value: 'recirculating', label: 'Recirculating Diverter' },
                        { value: 'none_flutter', label: 'No BOV (Turbo Flutter)' },
                      ]}
                      onChange={(v) =>
                        update((d) => {
                          d.induction.turbo.bovType = v as EngineConfig['induction']['turbo']['bovType'];
                        })
                      }
                    />
                  </>
                )}

                {specs.hasSupercharger && (
                  <SliderRow
                    label="Blower Pulley Ratio"
                    value={config.induction.supercharger.pulleyRatio}
                    min={1.4}
                    max={3.2}
                    step={0.05}
                    unit=":1"
                    onChange={(v) =>
                      update((d) => {
                        d.induction.supercharger.pulleyRatio = v;
                      })
                    }
                  />
                )}

                {(specs.hasTurbo || specs.hasSupercharger) && (
                  <SelectRow
                    label="Intercooler"
                    value={config.induction.intercooler}
                    options={[
                      { value: 'none', label: 'None (Hot Charge Air)' },
                      { value: 'top_mount', label: 'Top-Mount (TMIC)' },
                      { value: 'front_mount_large', label: 'Front-Mount (FMIC)' },
                      { value: 'water_to_air', label: 'Water-to-Air Cooler' },
                    ]}
                    onChange={(v) =>
                      update((d) => {
                        d.induction.intercooler = v as EngineConfig['induction']['intercooler'];
                      })
                    }
                  />
                )}
              </>
            )}

            {stage === 'exhaust' && (
              <>
                <button
                  type="button"
                  onClick={onTriggerRevCheck}
                  className={`flex w-full items-center justify-center gap-2 rounded-lg border py-2.5 text-xs font-extrabold tracking-wider transition ${
                    revCheckActive
                      ? 'animate-pulse border-red-400 bg-red-500 text-white shadow-[0_0_20px_rgba(239,68,68,0.45)]'
                      : 'border-amber-400/70 bg-amber-500 text-slate-950 shadow-[0_0_16px_rgba(245,158,11,0.3)] hover:bg-amber-400'
                  }`}
                >
                  <Volume2 className="h-4 w-4" />
                  <span>{revCheckActive ? 'REVVING EXHAUST...' : 'REV / SOUND CHECK'}</span>
                </button>

                <div className="space-y-1.5">
                  <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Aftermarket Muffler Brand
                  </span>
                  <div className="space-y-1.5">
                    {MUFFLER_BRAND_CATALOG.map((brand) => {
                      const active =
                        (config.exhaust.mufflerBrand ?? 'hks') === brand.id;
                      return (
                        <button
                          key={brand.id}
                          type="button"
                          onClick={() =>
                            update((d) => {
                              d.exhaust.mufflerBrand = brand.id;
                              d.exhaust.muffler = brand.legacyMuffler;
                            })
                          }
                          className={`relative w-full overflow-hidden rounded border px-3 py-2 text-left transition ${
                            active
                              ? 'border-amber-400 bg-[#1B2230]'
                              : 'border-[#262F3F] bg-[#151A24] hover:border-slate-500'
                          }`}
                        >
                          <div
                            className="absolute inset-y-0 left-0 w-1"
                            style={{ backgroundColor: brand.accentHex }}
                          />
                          <div className="flex items-center justify-between pl-1.5">
                            <span className="font-display text-xs font-bold text-slate-100">
                              {brand.name}
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">
                              {(brand.backpressureFactor * 100 - 100).toFixed(0)}% res
                            </span>
                          </div>
                          <div className="pl-1.5 text-[10px] text-slate-400">
                            {brand.material} • {brand.soundNote}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <SelectRow
                  label="Headers / Manifold"
                  value={config.exhaust.headerType}
                  options={[
                    { value: 'cast_log', label: 'Cast Log Manifold' },
                    { value: 'shorty_tubular', label: 'Shorty Tubular' },
                    { value: 'long_tube_equal', label: 'Long-Tube Equal Length' },
                    { value: 'unequal_length', label: 'Unequal Length (UEL)' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.exhaust.headerType = v as EngineConfig['exhaust']['headerType'];
                    })
                  }
                />

                <SliderRow
                  label="Pipe Diameter"
                  value={config.exhaust.pipeDiameterIn}
                  min={1.75}
                  max={4.5}
                  step={0.25}
                  unit='"'
                  onChange={(v) =>
                    update((d) => {
                      d.exhaust.pipeDiameterIn = v;
                    })
                  }
                />

                <SelectRow
                  label="Catalytic Converter"
                  value={config.exhaust.catalyticConverter}
                  options={[
                    { value: 'stock_cat', label: 'Stock Cat (Quiet)' },
                    { value: 'high_flow_cat', label: '200-Cell High-Flow' },
                    { value: 'test_pipe_catless', label: 'Catless Test Pipe (Flames)' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.exhaust.catalyticConverter = v as EngineConfig['exhaust']['catalyticConverter'];
                    })
                  }
                />

                <SelectRow
                  label="Tailpipe Exit Layout"
                  value={config.exhaust.exhaustLayout}
                  options={[
                    { value: 'single_exit', label: 'Single Rear Exit' },
                    { value: 'dual_exit', label: 'Dual Split Exit' },
                    { value: 'quad_exit', label: 'Quad Tip Exit' },
                    { value: 'side_exit_hood_dump', label: 'Hood / Side Dump' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.exhaust.exhaustLayout = v as EngineConfig['exhaust']['exhaustLayout'];
                    })
                  }
                />
              </>
            )}

            {stage === 'ecu' && (
              <>
                <label className="block space-y-1">
                  <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Custom Engine Name
                  </span>
                  <input
                    type="text"
                    value={config.name}
                    onChange={(e) =>
                      update((d) => {
                        d.name = e.target.value;
                      })
                    }
                    className="h-8 w-full rounded border border-[#262F3F] bg-[#1B212C] px-2.5 text-xs text-slate-100 outline-none focus:border-amber-500"
                  />
                </label>

                <SelectRow
                  label="Fuel Delivery & Grade"
                  value={config.ecu.fuelType}
                  options={[
                    { value: 'octane_87', label: '87 Octane Regular' },
                    { value: 'octane_93', label: '93 Octane Premium' },
                    { value: 'octane_100_race', label: '100 Octane Unleaded Race' },
                    { value: 'e85', label: 'E85 Ethanol' },
                    { value: 'methanol', label: 'Methanol Race' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.ecu.fuelType = v as EngineConfig['ecu']['fuelType'];
                    })
                  }
                />

                <SliderRow
                  label="Rev Limiter Cut"
                  value={config.ecu.revLimiterRpm}
                  min={4500}
                  max={12500}
                  step={100}
                  unit=" RPM"
                  accent="red"
                  onChange={(v) =>
                    update((d) => {
                      d.ecu.revLimiterRpm = v;
                    })
                  }
                />

                <SelectRow
                  label="Limiter Cut Style"
                  value={config.ecu.revLimiterType}
                  options={[
                    { value: 'ignition_cut_pops', label: 'Two-Step Ignition Cut (Pops/Flames)' },
                    { value: 'fuel_cut', label: 'Soft Fuel Cut' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.ecu.revLimiterType = v as EngineConfig['ecu']['revLimiterType'];
                    })
                  }
                />

                <SelectRow
                  label="Oil & Cooling Package"
                  value={config.coolingOiling.oilPump}
                  options={[
                    { value: 'oem_gear', label: 'OEM Pump + Standard Rad' },
                    { value: 'high_volume', label: 'High-Volume Pump + Cooler' },
                    { value: 'dry_sump', label: 'Dry Sump Race System' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.coolingOiling.oilPump = v as EngineConfig['coolingOiling']['oilPump'];
                      d.coolingOiling.oilCooler = v !== 'oem_gear';
                      d.coolingOiling.radiatorSize = v === 'dry_sump' ? 'aluminum_race' : 'standard';
                    })
                  }
                />

                <div className="rounded border border-[#262F3F] bg-[#0B0D11] p-2.5 font-mono text-[11px] space-y-1">
                  <div className="text-slate-400">BUILD SUMMARY</div>
                  <div className="text-slate-200">
                    {specs.displacementL.toFixed(2)}L {config.architecture.layout} •{' '}
                    {config.induction.aspiration.replace(/_/g, ' ').toUpperCase()}
                  </div>
                  <div className="text-amber-300">
                    Exhaust: {getMufflerBrandSpec(config.exhaust.mufflerBrand).name}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Panel Footer Action */}
          <div className="border-t border-[#262F3F] bg-[#0B0D11]/90 p-3">
            {stageIdx < STAGE_ORDER.length - 1 ? (
              <button
                type="button"
                onClick={() => onChangeStage(STAGE_ORDER[stageIdx + 1].id)}
                className="flex w-full items-center justify-center gap-1.5 rounded bg-amber-500 py-2.5 text-xs font-extrabold tracking-wider text-slate-950 transition hover:bg-amber-400"
              >
                <span>NEXT: {STAGE_ORDER[stageIdx + 1].label.toUpperCase()}</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onFinishToDyno}
                className="flex w-full items-center justify-center gap-2 rounded bg-emerald-500 py-2.5 text-xs font-black tracking-wider text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.35)] transition hover:bg-emerald-400"
              >
                <Flame className="h-4 w-4" />
                <span>FIRE IT UP ON DYNO</span>
              </button>
            )}
          </div>
        </section>

        {/* Bottom-Right Floating View Quick Controls */}
        <div className="pointer-events-auto mt-auto flex items-center gap-1.5 rounded-lg border border-[#262F3F] bg-[#12161E]/85 p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={() => onSetCutawayMode(cutawayMode === 'solid' ? 'xray' : 'solid')}
            className={`rounded px-2.5 py-1.5 text-[11px] font-semibold transition ${
              cutawayMode === 'xray'
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-300 hover:bg-[#1B212C]'
            }`}
          >
            {cutawayMode === 'xray' ? 'X-Ray View' : 'Solid View'}
          </button>
          {stageIdx > 0 && (
            <button
              type="button"
              onClick={() => onChangeStage(STAGE_ORDER[stageIdx - 1].id)}
              className="rounded border border-[#262F3F] bg-[#1B212C] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-slate-500"
            >
              Prev
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
