import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Cog,
  Cpu,
  Droplets,
  Flame,
  Gauge,
  Layers,
  Wrench,
} from 'lucide-react';
import { defaultVAngleForLayout, isRotaryLayout } from '../engine/physics/kinematics';
import {
  MUFFLER_BRAND_CATALOG,
  VALVE_COVER_FINISHES,
  inferMufflerBrand,
} from '../engine/presets';
import type {
  DerivedEngineSpecs,
  EngineConfig,
  EngineLayout,
  MufflerBrand,
  ValveCoverFinish,
} from '../engine/types';

interface BuilderDrawerProps {
  config: EngineConfig;
  specs: DerivedEngineSpecs;
  open: boolean;
  onToggleOpen: () => void;
  onChangeConfig: (next: EngineConfig) => void;
}

type BuilderTab =
  | 'block'
  | 'internals'
  | 'head'
  | 'boost'
  | 'ecu'
  | 'fluids'
  | 'exhaust';

const LAYOUT_GROUPS: Array<{ label: string; items: EngineLayout[] }> = [
  { label: 'Inline', items: ['I1', 'I2', 'I3', 'I4', 'I5', 'I6'] },
  { label: 'V & W', items: ['V6', 'V8', 'V10', 'V12', 'V16', 'W16'] },
  { label: 'Boxer & Rotary', items: ['F4', 'F6', 'R2', 'R3', 'R4'] },
];

const SelectField: React.FC<{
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

const SliderField: React.FC<{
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

const ToggleField: React.FC<{
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}> = ({ label, hint, checked, onChange }) => (
  <label className="flex cursor-pointer items-center justify-between rounded border border-[#262F3F] bg-[#1B212C]/70 px-2.5 py-2">
    <div>
      <div className="text-xs font-medium text-slate-200">{label}</div>
      {hint && <div className="text-[10px] text-slate-400">{hint}</div>}
    </div>
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="h-4 w-4 accent-amber-500"
    />
  </label>
);

export const BuilderDrawer: React.FC<BuilderDrawerProps> = ({
  config,
  specs,
  open,
  onToggleOpen,
  onChangeConfig,
}) => {
  const [tab, setTab] = useState<BuilderTab>('block');
  const rotary = specs.isRotary;

  const update = (mutator: (draft: EngineConfig) => void): void => {
    const draft = JSON.parse(JSON.stringify(config)) as EngineConfig;
    mutator(draft);
    onChangeConfig(draft);
  };

  const tabs: Array<{ id: BuilderTab; label: string; icon: React.ReactNode }> = [
    { id: 'block', label: 'Block', icon: <Layers className="h-3.5 w-3.5" /> },
    { id: 'internals', label: 'Bottom', icon: <Cog className="h-3.5 w-3.5" /> },
    { id: 'head', label: rotary ? 'Porting' : 'Head', icon: <Wrench className="h-3.5 w-3.5" /> },
    { id: 'boost', label: 'Boost', icon: <Gauge className="h-3.5 w-3.5" /> },
    { id: 'ecu', label: 'ECU', icon: <Cpu className="h-3.5 w-3.5" /> },
    { id: 'fluids', label: 'Fluids', icon: <Droplets className="h-3.5 w-3.5" /> },
    { id: 'exhaust', label: 'Exhaust', icon: <Flame className="h-3.5 w-3.5" /> },
  ];

  return (
    <aside className="relative z-10 flex h-full items-start">
      {open && (
        <div className="flex h-full w-[336px] flex-col border-r border-[#262F3F] bg-[#12161E]/92 backdrop-blur-md">
          {/* Header & Derived Spec Bar */}
          <div className="border-b border-[#262F3F] px-3 py-2">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xs font-bold uppercase tracking-widest text-amber-400">
                Engine Builder
              </h2>
              <span className="font-mono text-[11px] font-semibold text-slate-300 tabular-nums">
                {specs.displacementCc} cc ({specs.displacementL.toFixed(2)}L)
              </span>
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded border border-[#262F3F] bg-[#0B0D11] px-2 py-1.5 font-mono text-[10px] tabular-nums">
              <div>
                <div className="text-slate-500">SAFE REDLINE</div>
                <div className="font-semibold text-amber-400">{specs.safeRedlineRpm} RPM</div>
              </div>
              <div>
                <div className="text-slate-500">{rotary ? 'SEAL CHATTER' : 'VALVE FLOAT'}</div>
                <div className="font-semibold text-orange-400">{specs.valveFloatRpm} RPM</div>
              </div>
              <div>
                <div className="text-slate-500">{rotary ? 'PORTING' : 'ROD LIMIT'}</div>
                <div className="font-semibold text-sky-400">
                  {rotary ? config.valvetrain.rotaryPorting.replace('_', ' ') : `${specs.rodMaxLoadKn} kN`}
                </div>
              </div>
            </div>
          </div>

          {/* 7-Tab Navigation */}
          <div className="grid grid-cols-7 border-b border-[#262F3F] bg-[#0B0D11]/70">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex flex-col items-center gap-0.5 border-b-2 py-2 text-[10px] font-medium transition ${
                  tab === t.id
                    ? 'border-amber-400 bg-[#1B212C] text-amber-300'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </div>

          {/* Scrollable Form Controls */}
          <div className="flex-1 space-y-3 overflow-y-auto p-3">
            {tab === 'block' && (
              <>
                <div className="space-y-2">
                  <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Engine Architecture ({config.architecture.layout})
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
                  <SelectField
                    label="Crankshaft Plane Phasing"
                    value={config.architecture.crankPlane}
                    options={
                      config.architecture.layout === 'I2'
                        ? [
                            { value: 'crossplane', label: '270° Cross-Plane (CP2 Torque Cadence)' },
                            { value: 'flatplane', label: '180° Flat-Plane Twin' },
                          ]
                        : [
                            { value: 'crossplane', label: '90° Cross-Plane (Muscle Burble)' },
                            { value: 'flatplane', label: '180° Flat-Plane (Exotic Scream)' },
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
                  <SliderField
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

                <SelectField
                  label={rotary ? 'Housing / Plate Material' : 'Block Material'}
                  value={config.architecture.blockMaterial}
                  options={[
                    { value: 'cast_iron', label: 'Cast Iron (Heavy Duty)' },
                    { value: 'aluminum_sleeved', label: 'Aluminum w/ Iron Sleeves' },
                    { value: 'billet_aluminum', label: 'CNC Billet Aluminum' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.architecture.blockMaterial = v as EngineConfig['architecture']['blockMaterial'];
                    })
                  }
                />

                <SliderField
                  label={rotary ? 'Rotor Radius Scale' : 'Cylinder Bore'}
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

                <SliderField
                  label={rotary ? 'Housing Chamber Width' : 'Crankshaft Stroke'}
                  value={config.architecture.strokeMm}
                  min={60}
                  max={110}
                  step={1}
                  unit=" mm"
                  onChange={(v) =>
                    update((d) => {
                      d.architecture.strokeMm = v;
                    })
                  }
                />

                {!rotary && (
                  <SliderField
                    label={`Conrod Length (R/S: ${specs.rodStrokeRatio})`}
                    value={config.architecture.rodLengthMm}
                    min={115}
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

                <SliderField
                  label="Static Compression Ratio"
                  value={config.architecture.compressionRatio}
                  min={7.5}
                  max={14.5}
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

            {tab === 'internals' && (
              <>
                <SelectField
                  label={rotary ? 'Eccentric Shaft' : 'Crankshaft'}
                  value={config.bottomEnd.crankshaft}
                  options={[
                    { value: 'cast_iron', label: 'Cast Iron OEM' },
                    { value: 'forged_steel', label: 'Forged 4340 Chromoly' },
                    { value: 'billet_steel', label: 'CNC Billet Steel' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.bottomEnd.crankshaft = v as EngineConfig['bottomEnd']['crankshaft'];
                    })
                  }
                />

                {!rotary && (
                  <>
                    <SelectField
                      label="Connecting Rods (Tensile Strength)"
                      value={config.bottomEnd.conrods}
                      options={[
                        { value: 'cast_iron', label: 'Cast OEM (27 kN Limit)' },
                        { value: 'powdered_metal', label: 'Powdered Metal (40 kN Limit)' },
                        { value: 'forged_h_beam', label: 'Forged H-Beam 4340 (72 kN)' },
                        { value: 'titanium_i_beam', label: 'Titanium I-Beam (88 kN / Light)' },
                      ]}
                      onChange={(v) =>
                        update((d) => {
                          d.bottomEnd.conrods = v as EngineConfig['bottomEnd']['conrods'];
                        })
                      }
                    />
                    <SelectField
                      label="Pistons & Rings"
                      value={config.bottomEnd.pistons}
                      options={[
                        { value: 'cast_aluminum', label: 'Cast Aluminum (92 bar)' },
                        { value: 'hypereutectic', label: 'Hypereutectic (122 bar)' },
                        { value: 'forged_2618', label: 'Forged 2618 Alloy (185 bar)' },
                      ]}
                      onChange={(v) =>
                        update((d) => {
                          d.bottomEnd.pistons = v as EngineConfig['bottomEnd']['pistons'];
                        })
                      }
                    />
                  </>
                )}

                <SelectField
                  label="Main & Journal Bearings"
                  value={config.bottomEnd.bearings}
                  options={[
                    { value: 'oem_babbitt', label: 'OEM Babbitt' },
                    { value: 'tri_metal_race', label: 'Tri-Metal Race Coated' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.bottomEnd.bearings = v as EngineConfig['bottomEnd']['bearings'];
                    })
                  }
                />

                <SliderField
                  label="Flywheel Mass (Rev Response)"
                  value={config.bottomEnd.flywheelWeightKg}
                  min={3.5}
                  max={18}
                  step={0.5}
                  unit=" kg"
                  onChange={(v) =>
                    update((d) => {
                      d.bottomEnd.flywheelWeightKg = v;
                    })
                  }
                />
              </>
            )}

            {tab === 'head' &&
              (rotary ? (
                <>
                  <SelectField
                    label="Rotary Intake & Exhaust Porting"
                    value={config.valvetrain.rotaryPorting}
                    options={[
                      { value: 'stock_side', label: 'Stock Side Ports (Smooth Idle)' },
                      { value: 'street_port', label: 'Street Port (Midrange + Top)' },
                      { value: 'bridge_port', label: 'Bridge Port (Brap-Brap Lope)' },
                      { value: 'peripheral_port', label: 'Peripheral Port (10,500+ Scream)' },
                    ]}
                    onChange={(v) =>
                      update((d) => {
                        d.valvetrain.rotaryPorting = v as EngineConfig['valvetrain']['rotaryPorting'];
                      })
                    }
                  />
                  <SelectField
                    label="Rotor Apex Seals"
                    value={config.valvetrain.apexSeals}
                    options={[
                      { value: 'cast_oem', label: 'OEM Cast Iron (9,100 RPM)' },
                      { value: 'carbon_race', label: 'Carbon Race Seals (10,600 RPM)' },
                      { value: 'ceramic_3mm', label: '3mm Ceramic Endurance (11,900 RPM)' },
                    ]}
                    onChange={(v) =>
                      update((d) => {
                        d.valvetrain.apexSeals = v as EngineConfig['valvetrain']['apexSeals'];
                      })
                    }
                  />
                  <SelectField
                    label="Housing Coolant Seals"
                    value={config.valvetrain.headGasket}
                    options={[
                      { value: 'composite', label: 'OEM Elastomer Seals' },
                      { value: 'mls_steel', label: 'High-Temp Viton + Studs' },
                      { value: 'copper_oringed', label: 'O-Ringed Race Plates' },
                    ]}
                    onChange={(v) =>
                      update((d) => {
                        d.valvetrain.headGasket = v as EngineConfig['valvetrain']['headGasket'];
                      })
                    }
                  />
                </>
              ) : (
                <>
                  <SelectField
                    label="Valvetrain Layout"
                    value={config.valvetrain.headType}
                    options={[
                      { value: 'ohv_pushrod', label: 'OHV Pushrod' },
                      { value: 'sohc', label: 'SOHC Single Cam' },
                      { value: 'dohc', label: 'DOHC Twin Cam' },
                    ]}
                    onChange={(v) =>
                      update((d) => {
                        d.valvetrain.headType = v as EngineConfig['valvetrain']['headType'];
                      })
                    }
                  />
                  <SelectField
                    label="Valves per Cylinder"
                    value={String(config.valvetrain.valvesPerCylinder)}
                    options={[
                      { value: '2', label: '2 Valves (1 Intake / 1 Exhaust)' },
                      { value: '4', label: '4 Valves (2 Intake / 2 Exhaust)' },
                    ]}
                    onChange={(v) =>
                      update((d) => {
                        d.valvetrain.valvesPerCylinder = Number(v) as 2 | 4;
                      })
                    }
                  />
                  <SelectField
                    label="Camshaft Profile"
                    value={config.valvetrain.camProfile}
                    options={[
                      { value: 'economy', label: 'Economy Low-Lift (4,200 RPM Peak)' },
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
                  <SelectField
                    label="Valve Springs (Sets Float RPM)"
                    value={config.valvetrain.valveSprings}
                    options={[
                      { value: 'stock', label: 'Stock Springs (~7,400 RPM Float)' },
                      { value: 'stiff_dual', label: 'Stiff Dual Springs (~9,300 RPM)' },
                      { value: 'titanium_pneumatic', label: 'Titanium / Pneumatic (~11,600 RPM)' },
                    ]}
                    onChange={(v) =>
                      update((d) => {
                        d.valvetrain.valveSprings = v as EngineConfig['valvetrain']['valveSprings'];
                      })
                    }
                  />
                  <SelectField
                    label="Head Gasket Sealing"
                    value={config.valvetrain.headGasket}
                    options={[
                      { value: 'composite', label: 'Composite OEM (96 bar)' },
                      { value: 'mls_steel', label: 'MLS Multi-Layer Steel (150 bar)' },
                      { value: 'copper_oringed', label: 'Copper O-Ringed + ARP Studs (205 bar)' },
                    ]}
                    onChange={(v) =>
                      update((d) => {
                        d.valvetrain.headGasket = v as EngineConfig['valvetrain']['headGasket'];
                      })
                    }
                  />
                  <SelectField
                    label="Valve Cover Finish"
                    value={config.valvetrain.valveCoverFinish ?? 'carbon_weave'}
                    options={VALVE_COVER_FINISHES.map((f) => ({
                      value: f.id,
                      label: `${f.label} (${f.hint})`,
                    }))}
                    onChange={(v) =>
                      update((d) => {
                        d.valvetrain.valveCoverFinish = v as ValveCoverFinish;
                      })
                    }
                  />
                  <ToggleField
                    label="Variable Valve Timing (VVT)"
                    hint="Widens midrange & top-end VE torque band"
                    checked={config.valvetrain.vvtEnabled}
                    onChange={(v) =>
                      update((d) => {
                        d.valvetrain.vvtEnabled = v;
                      })
                    }
                  />
                </>
              ))}

            {tab === 'boost' && (
              <>
                <SelectField
                  label="Aspiration Setup"
                  value={config.induction.aspiration}
                  options={[
                    { value: 'na', label: 'Naturally Aspirated (NA)' },
                    { value: 'single_turbo', label: 'Single Turbocharger' },
                    { value: 'twin_turbo', label: 'Twin Turbochargers' },
                    { value: 'quad_turbo', label: 'Quad Turbochargers (4x)' },
                    { value: 'supercharger_roots', label: 'Roots Supercharger' },
                    { value: 'supercharger_twin_screw', label: 'Twin-Screw Supercharger' },
                    { value: 'supercharger_centrifugal', label: 'Centrifugal Supercharger' },
                    { value: 'twincharged', label: 'TWINCHARGED (Supercharger + Turbo)' },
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

                <SelectField
                  label="Intake Manifold"
                  value={config.induction.intakeManifold}
                  options={[
                    { value: 'plenum_long', label: 'Long-Runner Plenum (Low-End Torque)' },
                    { value: 'plenum_short', label: 'Short-Runner High-Flow Plenum' },
                    { value: 'itb', label: 'ITBs (Individual Throttle Bodies)' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.induction.intakeManifold = v as EngineConfig['induction']['intakeManifold'];
                    })
                  }
                />

                {specs.hasTurbo && (
                  <div className="space-y-2.5 rounded border border-sky-500/30 bg-sky-500/5 p-2.5">
                    <div className="font-display text-[11px] font-bold uppercase tracking-wider text-sky-400">
                      Turbocharger ({specs.turboCount}x)
                    </div>
                    <SliderField
                      label="Compressor Inducer"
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
                    <SliderField
                      label="Turbine Housing A/R"
                      value={config.induction.turbo.turbineAR}
                      min={0.48}
                      max={1.28}
                      step={0.04}
                      accent="blue"
                      onChange={(v) =>
                        update((d) => {
                          d.induction.turbo.turbineAR = v;
                        })
                      }
                    />
                    <SliderField
                      label="Wastegate Target Boost"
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
                    <SelectField
                      label="Wastegate Routing"
                      value={config.induction.turbo.wastegateType}
                      options={[
                        { value: 'internal', label: 'Internal Recirculated' },
                        { value: 'external_screamer', label: 'External Screamer Pipe' },
                      ]}
                      onChange={(v) =>
                        update((d) => {
                          d.induction.turbo.wastegateType = v as EngineConfig['induction']['turbo']['wastegateType'];
                        })
                      }
                    />
                    <SelectField
                      label="Blow-Off Valve (BOV)"
                      value={config.induction.turbo.bovType}
                      options={[
                        { value: 'atmospheric_whoosh', label: 'Atmospheric BOV (Whoosh)' },
                        { value: 'recirculating', label: 'Recirculating Diverter' },
                        { value: 'none_flutter', label: 'None (Turbo Surge / Stututu)' },
                      ]}
                      onChange={(v) =>
                        update((d) => {
                          d.induction.turbo.bovType = v as EngineConfig['induction']['turbo']['bovType'];
                        })
                      }
                    />
                    <ToggleField
                      label="Rally Anti-Lag System (ALS)"
                      hint="Retards spark on lift to keep turbo spooled + flames"
                      checked={config.induction.turbo.antiLag}
                      onChange={(v) =>
                        update((d) => {
                          d.induction.turbo.antiLag = v;
                        })
                      }
                    />
                  </div>
                )}

                {specs.hasSupercharger && (
                  <div className="space-y-2.5 rounded border border-amber-500/30 bg-amber-500/5 p-2.5">
                    <div className="font-display text-[11px] font-bold uppercase tracking-wider text-amber-400">
                      Supercharger Drive
                    </div>
                    {config.induction.aspiration === 'twincharged' && (
                      <SelectField
                        label="Blower Type (Paired w/ Turbo)"
                        value={config.induction.supercharger.type}
                        options={[
                          { value: 'roots', label: 'Roots Positive Displacement' },
                          { value: 'twin_screw', label: 'Twin-Screw High Efficiency' },
                          { value: 'centrifugal', label: 'Centrifugal Blower' },
                        ]}
                        onChange={(v) =>
                          update((d) => {
                            d.induction.supercharger.type = v as EngineConfig['induction']['supercharger']['type'];
                          })
                        }
                      />
                    )}
                    <SliderField
                      label="Drive Pulley Ratio"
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
                    <ToggleField
                      label="Bypass Valve (Part-Throttle / Handover)"
                      hint="Reduces parasitic drag & hands off cleanly in twincharge"
                      checked={config.induction.supercharger.bypassValve}
                      onChange={(v) =>
                        update((d) => {
                          d.induction.supercharger.bypassValve = v;
                        })
                      }
                    />
                  </div>
                )}

                {(specs.hasTurbo || specs.hasSupercharger) && (
                  <SelectField
                    label="Charge Cooling (Intercooler)"
                    value={config.induction.intercooler}
                    options={[
                      { value: 'none', label: 'None (Hot Charge Air — High Knock Risk)' },
                      { value: 'top_mount', label: 'Top-Mount Intercooler (TMIC)' },
                      { value: 'front_mount_large', label: 'Large Front-Mount (FMIC)' },
                      { value: 'water_to_air', label: 'Water-to-Air Charge Cooler' },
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

            {tab === 'ecu' && (
              <>
                <SelectField
                  label="Fuel Delivery System"
                  value={config.ecu.fuelSystem}
                  options={[
                    { value: 'carburetor', label: 'Carburetor' },
                    { value: 'port_efi', label: 'Sequential Port EFI' },
                    { value: 'direct_injection', label: 'High-Pressure Direct Injection' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.ecu.fuelSystem = v as EngineConfig['ecu']['fuelSystem'];
                    })
                  }
                />

                <SelectField
                  label="Fuel Grade (Knock Resistance)"
                  value={config.ecu.fuelType}
                  options={[
                    { value: 'octane_87', label: '87 Octane Regular Pump' },
                    { value: 'octane_93', label: '93 Octane Premium Pump' },
                    { value: 'octane_100_race', label: '100 Octane Unleaded Race' },
                    { value: 'e85', label: 'E85 Ethanol (High Knock Resist + Cool)' },
                    { value: 'methanol', label: 'Methanol Racing Fuel' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.ecu.fuelType = v as EngineConfig['ecu']['fuelType'];
                    })
                  }
                />

                <SliderField
                  label="WOT Target AFR (Gas-Equiv)"
                  value={config.ecu.targetAfrWot}
                  min={10.0}
                  max={15.5}
                  step={0.1}
                  onChange={(v) =>
                    update((d) => {
                      d.ecu.targetAfrWot = v;
                    })
                  }
                />

                <SliderField
                  label="Ignition Timing Advance"
                  value={config.ecu.ignitionTimingDeg}
                  min={5}
                  max={42}
                  step={1}
                  unit="° BTDC"
                  onChange={(v) =>
                    update((d) => {
                      d.ecu.ignitionTimingDeg = v;
                    })
                  }
                />

                <ToggleField
                  label="ECU Rev Limiter"
                  hint="Disable to push engine into real over-rev & rod failure"
                  checked={config.ecu.revLimiterEnabled}
                  onChange={(v) =>
                    update((d) => {
                      d.ecu.revLimiterEnabled = v;
                    })
                  }
                />

                <SliderField
                  label="Rev Limiter Cut RPM"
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

                <SelectField
                  label="Limiter Cut Style"
                  value={config.ecu.revLimiterType}
                  options={[
                    { value: 'ignition_cut_pops', label: 'Ignition Cut (Two-Step Pops & Flames)' },
                    { value: 'fuel_cut', label: 'Soft Fuel Cut' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.ecu.revLimiterType = v as EngineConfig['ecu']['revLimiterType'];
                    })
                  }
                />

                <SliderField
                  label="Idle Target RPM"
                  value={config.ecu.idleTargetRpm}
                  min={650}
                  max={1800}
                  step={50}
                  unit=" RPM"
                  onChange={(v) =>
                    update((d) => {
                      d.ecu.idleTargetRpm = v;
                    })
                  }
                />

                <ToggleField
                  label="Launch Control (Gearbox Clutch Hold)"
                  checked={config.ecu.launchControlEnabled}
                  onChange={(v) =>
                    update((d) => {
                      d.ecu.launchControlEnabled = v;
                    })
                  }
                />

                {config.ecu.launchControlEnabled && (
                  <SliderField
                    label="Launch RPM"
                    value={config.ecu.launchControlRpm}
                    min={2500}
                    max={6500}
                    step={100}
                    unit=" RPM"
                    onChange={(v) =>
                      update((d) => {
                        d.ecu.launchControlRpm = v;
                      })
                    }
                  />
                )}
              </>
            )}

            {tab === 'fluids' && (
              <>
                <SelectField
                  label="Engine Oil Viscosity"
                  value={config.coolingOiling.oilViscosity}
                  options={[
                    { value: '0W20', label: '0W-20 Low Drag Synthetic' },
                    { value: '5W30', label: '5W-30 Street Synthetic' },
                    { value: '10W40', label: '10W-40 Performance' },
                    { value: '15W50_race', label: '15W-50 High-Temp Race' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.coolingOiling.oilViscosity = v as EngineConfig['coolingOiling']['oilViscosity'];
                    })
                  }
                />

                <SelectField
                  label="Oil Pump System"
                  value={config.coolingOiling.oilPump}
                  options={[
                    { value: 'oem_gear', label: 'OEM Gerotor Pump' },
                    { value: 'high_volume', label: 'High-Volume Billet Pump' },
                    { value: 'dry_sump', label: 'Multi-Stage Dry Sump' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.coolingOiling.oilPump = v as EngineConfig['coolingOiling']['oilPump'];
                    })
                  }
                />

                <SliderField
                  label="Sump Oil Level"
                  value={config.coolingOiling.oilLevelPct}
                  min={0}
                  max={100}
                  step={5}
                  unit="%"
                  onChange={(v) =>
                    update((d) => {
                      d.coolingOiling.oilLevelPct = v;
                    })
                  }
                />

                <ToggleField
                  label="External Oil Cooler"
                  checked={config.coolingOiling.oilCooler}
                  onChange={(v) =>
                    update((d) => {
                      d.coolingOiling.oilCooler = v;
                    })
                  }
                />

                <SelectField
                  label="Radiator Capacity"
                  value={config.coolingOiling.radiatorSize}
                  options={[
                    { value: 'compact', label: 'Compact Single-Core' },
                    { value: 'standard', label: 'Standard OEM Dual-Core' },
                    { value: 'aluminum_race', label: 'Triple-Pass Aluminum Race' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.coolingOiling.radiatorSize = v as EngineConfig['coolingOiling']['radiatorSize'];
                    })
                  }
                />

                <SelectField
                  label="Cooling Fan"
                  value={config.coolingOiling.coolingFan}
                  options={[
                    { value: 'mechanical', label: 'Mechanical Belt Fan' },
                    { value: 'electric_dual', label: 'Dual High-CFM Electric Fans' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.coolingOiling.coolingFan = v as EngineConfig['coolingOiling']['coolingFan'];
                    })
                  }
                />
              </>
            )}

            {tab === 'exhaust' && (
              <>
                <SelectField
                  label="Exhaust Manifold / Headers"
                  value={config.exhaust.headerType}
                  options={[
                    { value: 'cast_log', label: 'Cast Iron Log Manifold (High Backpressure)' },
                    { value: 'shorty_tubular', label: 'Shorty Tubular Headers' },
                    { value: 'long_tube_equal', label: 'Long-Tube Equal Length' },
                    { value: 'unequal_length', label: 'Unequal Length (UEL Boxer Rumble)' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.exhaust.headerType = v as EngineConfig['exhaust']['headerType'];
                    })
                  }
                />

                <SliderField
                  label="Exhaust Pipe Diameter"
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

                <SelectField
                  label="Catalytic Converter"
                  value={config.exhaust.catalyticConverter}
                  options={[
                    { value: 'stock_cat', label: 'Stock Ceramic Cat (Quiet / Restrictive)' },
                    { value: 'high_flow_cat', label: 'High-Flow 200-Cell Metallic Cat' },
                    { value: 'test_pipe_catless', label: 'Catless Test Pipe (Max Flow + Flames)' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.exhaust.catalyticConverter = v as EngineConfig['exhaust']['catalyticConverter'];
                    })
                  }
                />

                <SelectField
                  label="Mid-Pipe Resonator"
                  value={config.exhaust.resonator}
                  options={[
                    { value: 'none', label: 'None (Raw Rasp)' },
                    { value: 'helmholtz_resonator', label: 'Helmholtz Resonator (Clean Tone)' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.exhaust.resonator = v as EngineConfig['exhaust']['resonator'];
                    })
                  }
                />

                <SelectField
                  label="Muffler Brand & Acoustics"
                  value={
                    config.exhaust.mufflerBrand ?? inferMufflerBrand(config.exhaust.muffler)
                  }
                  options={MUFFLER_BRAND_CATALOG.map((b) => ({
                    value: b.id,
                    label: `${b.name} — ${b.soundNote}`,
                  }))}
                  onChange={(v) =>
                    update((d) => {
                      const spec =
                        MUFFLER_BRAND_CATALOG.find((b) => b.id === v) ??
                        MUFFLER_BRAND_CATALOG[1];
                      d.exhaust.mufflerBrand = spec.id as MufflerBrand;
                      d.exhaust.muffler = spec.legacyMuffler;
                    })
                  }
                />

                <SelectField
                  label="Tailpipe Exit Layout"
                  value={config.exhaust.exhaustLayout}
                  options={[
                    { value: 'single_exit', label: 'Single Rear Exit' },
                    { value: 'dual_exit', label: 'Dual Split Exit' },
                    { value: 'quad_exit', label: 'Quad Tip Exit' },
                    { value: 'side_exit_hood_dump', label: 'Hood / Side Dump Exit' },
                  ]}
                  onChange={(v) =>
                    update((d) => {
                      d.exhaust.exhaustLayout = v as EngineConfig['exhaust']['exhaustLayout'];
                    })
                  }
                />
              </>
            )}
          </div>
        </div>
      )}

      {/* Collapse Handle */}
      <button
        type="button"
        onClick={onToggleOpen}
        className="mt-3 flex h-10 w-6 items-center justify-center rounded-r border border-l-0 border-[#262F3F] bg-[#12161E]/90 text-slate-400 backdrop-blur transition hover:text-amber-400"
        title={open ? 'Collapse Builder' : 'Expand Builder'}
      >
        {open ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
      </button>
    </aside>
  );
};
