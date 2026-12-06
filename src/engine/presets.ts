import type {
  EngineConfig,
  EngineLayout,
  MufflerBrand,
  MufflerType,
  SavedBuildRecord,
  ValveCoverFinish,
} from './types';
import { defaultVAngleForLayout, isRotaryLayout } from './physics/kinematics';

export interface MufflerBrandSpec {
  id: MufflerBrand;
  name: string;
  shortName: string;
  tagline: string;
  material: string;
  soundNote: string;
  accentHex: string;
  legacyMuffler: MufflerType;
  backpressureFactor: number;
  mufflerDamp: number;
  crackleFactor: number;
}

export const MUFFLER_BRAND_CATALOG: MufflerBrandSpec[] = [
  {
    id: 'akrapovic',
    name: 'Akrapovič Evolution Ti',
    shortName: 'AKRAPOVIČ',
    tagline: 'Hexagonal Carbon + Titanium',
    material: 'Twill Carbon Sleeve / Heat-Blued Ti',
    soundNote: 'Dry titanium bark, razor-sharp top end',
    accentHex: '#ef4444',
    legacyMuffler: 'turbo_flow',
    backpressureFactor: 1.04,
    mufflerDamp: 0.36,
    crackleFactor: 0.85,
  },
  {
    id: 'hks',
    name: 'HKS Hi-Power',
    shortName: 'HKS HI-POWER',
    tagline: 'Angled JDM Cannon Barrel',
    material: 'Mirror SUH409 / Burnt Ti Slash Tip',
    soundNote: 'Deep resonant JDM street bass & boom',
    accentHex: '#3b82f6',
    legacyMuffler: 'straight_through_cannon',
    backpressureFactor: 1.03,
    mufflerDamp: 0.32,
    crackleFactor: 0.78,
  },
  {
    id: 'tomei',
    name: 'Tomei Expreme Ti',
    shortName: 'TOMEI EXPREME',
    tagline: 'Full Pie-Cut Raw Titanium',
    material: '1mm Thin-Wall Raw Titanium + Springs',
    soundNote: 'Raw metallic race rip & crisp overrun pops',
    accentHex: '#f59e0b',
    legacyMuffler: 'straight_through_cannon',
    backpressureFactor: 0.99,
    mufflerDamp: 0.22,
    crackleFactor: 0.95,
  },
  {
    id: 'yoshimura',
    name: 'Yoshimura R-77',
    shortName: 'YOSHIMURA R-77',
    tagline: 'Trapezoidal Carbon Cone',
    material: 'Trapezoidal Carbon / Satin Endcap',
    soundNote: 'Tight, punchy sportbike-inspired scream',
    accentHex: '#dc2626',
    legacyMuffler: 'straight_through_cannon',
    backpressureFactor: 1.04,
    mufflerDamp: 0.3,
    crackleFactor: 0.82,
  },
  {
    id: 'borla',
    name: 'Borla ATAK',
    shortName: 'BORLA ATAK',
    tagline: 'Polyphonic Chambered Oval',
    material: 'Brushed T-304 Stainless + Rolled Tips',
    soundNote: 'Zero-drone deep muscle chest growl',
    accentHex: '#94a3b8',
    legacyMuffler: 'turbo_flow',
    backpressureFactor: 1.12,
    mufflerDamp: 0.42,
    crackleFactor: 0.62,
  },
  {
    id: 'oem',
    name: 'OEM Factory',
    shortName: 'OEM STOCK',
    tagline: 'Stamped Chambered Silencer',
    material: 'Aluminized Stamped Steel / Pinch Seam',
    soundNote: 'Refined quiet street purr, heavily damped',
    accentHex: '#64748b',
    legacyMuffler: 'chambered_quiet',
    backpressureFactor: 1.42,
    mufflerDamp: 0.78,
    crackleFactor: 0.15,
  },
  {
    id: 'straight_pipe',
    name: 'Straight Pipe Ti',
    shortName: 'STRAIGHT PIPE',
    tagline: 'Unmuffled Open Race Pipe',
    material: 'Open Pie-Cut Titanium Tailpipe',
    soundNote: 'Maximum unfiltered volume & flame pops',
    accentHex: '#f97316',
    legacyMuffler: 'straight_pipe_none',
    backpressureFactor: 0.95,
    mufflerDamp: 0.1,
    crackleFactor: 1.0,
  },
];

export const VALVE_COVER_FINISHES: Array<{
  id: ValveCoverFinish;
  label: string;
  hint: string;
  swatchHex: string;
}> = [
  { id: 'crinkle_red', label: 'Crinkle Red', hint: 'OEM Type-R / Exotic Textured', swatchHex: '#a91d24' },
  { id: 'carbon_weave', label: 'Carbon Weave', hint: '2x2 Motorsport Dry Carbon', swatchHex: '#232934' },
  { id: 'spoon_yellow', label: 'Spoon Yellow', hint: 'JDM Track Powder Coat', swatchHex: '#d4a216' },
  { id: 'matte_black', label: 'Matte Black', hint: 'Stealth Wrinkle Finish', swatchHex: '#1c2028' },
  { id: 'billet_silver', label: 'Billet Silver', hint: 'CNC Brushed Aluminum', swatchHex: '#9ea8b6' },
  { id: 'wrinkle_blue', label: 'Wrinkle Blue', hint: 'Factory Motorsport Anodized', swatchHex: '#1d4d8f' },
];

export function inferMufflerBrand(muffler?: MufflerType): MufflerBrand {
  switch (muffler) {
    case 'chambered_quiet':
      return 'oem';
    case 'turbo_flow':
      return 'borla';
    case 'straight_through_cannon':
      return 'hks';
    case 'straight_pipe_none':
      return 'straight_pipe';
    default:
      return 'hks';
  }
}

export function getMufflerBrandSpec(brand?: MufflerBrand): MufflerBrandSpec {
  return MUFFLER_BRAND_CATALOG.find((b) => b.id === brand) ?? MUFFLER_BRAND_CATALOG[1];
}

function cloneConfig(cfg: EngineConfig): EngineConfig {
  return JSON.parse(JSON.stringify(cfg)) as EngineConfig;
}

export const ENGINE_PRESETS: EngineConfig[] = [
  {
    id: 'i4-twincharged',
    name: 'Group B 1.8L Twincharged Rally I4',
    description:
      'Combined Roots supercharger + big 68mm turbocharger on E85 with anti-lag and external screamer pipe. Instant low-end punch into top-end fury.',
    architecture: {
      layout: 'I4',
      vAngleDeg: 0,
      crankPlane: 'flatplane',
      blockMaterial: 'aluminum_sleeved',
      boreMm: 82,
      strokeMm: 85,
      rodLengthMm: 144,
      compressionRatio: 8.8,
    },
    bottomEnd: {
      crankshaft: 'billet_steel',
      conrods: 'forged_h_beam',
      pistons: 'forged_2618',
      bearings: 'tri_metal_race',
      flywheelWeightKg: 5.2,
    },
    valvetrain: {
      headType: 'dohc',
      valvesPerCylinder: 4,
      camProfile: 'sport',
      valveSprings: 'stiff_dual',
      vvtEnabled: true,
      headGasket: 'copper_oringed',
      valveCoverFinish: 'crinkle_red',
      rotaryPorting: 'street_port',
      apexSeals: 'ceramic_3mm',
    },
    induction: {
      aspiration: 'twincharged',
      intakeManifold: 'plenum_short',
      turbo: {
        sizeMm: 64,
        turbineAR: 0.78,
        wastegateTargetPsi: 21,
        wastegateType: 'external_screamer',
        bovType: 'none_flutter',
        antiLag: true,
      },
      supercharger: {
        type: 'roots',
        pulleyRatio: 1.75,
        bypassValve: true,
      },
      intercooler: 'front_mount_large',
    },
    ecu: {
      fuelSystem: 'port_efi',
      fuelType: 'e85',
      targetAfrWot: 11.4,
      ignitionTimingDeg: 22,
      revLimiterEnabled: true,
      revLimiterRpm: 8600,
      revLimiterType: 'ignition_cut_pops',
      launchControlEnabled: true,
      launchControlRpm: 5000,
      idleTargetRpm: 1050,
    },
    coolingOiling: {
      oilViscosity: '15W50_race',
      oilPump: 'dry_sump',
      oilCooler: true,
      radiatorSize: 'aluminum_race',
      coolingFan: 'electric_dual',
      oilLevelPct: 100,
    },
    exhaust: {
      headerType: 'shorty_tubular',
      pipeDiameterIn: 3.25,
      catalyticConverter: 'test_pipe_catless',
      resonator: 'none',
      muffler: 'turbo_flow',
      mufflerBrand: 'akrapovic',
      exhaustLayout: 'single_exit',
    },
  },
  {
    id: 'i1-thumper',
    name: '450cc Motocross Thumper I1',
    description:
      'High-compression 450cc single-cylinder 4-stroke with titanium valves, ITB throttle body, and snappy 10,200 RPM rev limit.',
    architecture: {
      layout: 'I1',
      vAngleDeg: 0,
      crankPlane: 'flatplane',
      blockMaterial: 'aluminum_sleeved',
      boreMm: 96,
      strokeMm: 62,
      rodLengthMm: 118,
      compressionRatio: 12.6,
    },
    bottomEnd: {
      crankshaft: 'forged_steel',
      conrods: 'titanium_i_beam',
      pistons: 'forged_2618',
      bearings: 'tri_metal_race',
      flywheelWeightKg: 3.6,
    },
    valvetrain: {
      headType: 'dohc',
      valvesPerCylinder: 4,
      camProfile: 'race_high_lift',
      valveSprings: 'titanium_pneumatic',
      vvtEnabled: false,
      headGasket: 'mls_steel',
      valveCoverFinish: 'billet_silver',
      rotaryPorting: 'street_port',
      apexSeals: 'ceramic_3mm',
    },
    induction: {
      aspiration: 'na',
      intakeManifold: 'itb',
      turbo: {
        sizeMm: 46,
        turbineAR: 0.48,
        wastegateTargetPsi: 10,
        wastegateType: 'internal',
        bovType: 'atmospheric_whoosh',
        antiLag: false,
      },
      supercharger: {
        type: 'centrifugal',
        pulleyRatio: 1.6,
        bypassValve: true,
      },
      intercooler: 'none',
    },
    ecu: {
      fuelSystem: 'port_efi',
      fuelType: 'octane_100_race',
      targetAfrWot: 12.7,
      ignitionTimingDeg: 32,
      revLimiterEnabled: true,
      revLimiterRpm: 10200,
      revLimiterType: 'ignition_cut_pops',
      launchControlEnabled: false,
      launchControlRpm: 4500,
      idleTargetRpm: 1650,
    },
    coolingOiling: {
      oilViscosity: '10W40',
      oilPump: 'high_volume',
      oilCooler: true,
      radiatorSize: 'compact',
      coolingFan: 'electric_dual',
      oilLevelPct: 100,
    },
    exhaust: {
      headerType: 'long_tube_equal',
      pipeDiameterIn: 2.0,
      catalyticConverter: 'test_pipe_catless',
      resonator: 'none',
      muffler: 'straight_through_cannon',
      mufflerBrand: 'yoshimura',
      exhaustLayout: 'single_exit',
    },
  },
  {
    id: 'i2-cp2',
    name: '700cc 270° Cross-Plane Twin I2',
    description:
      'Parallel twin with 270° crank phasing for torquey V-twin-style cadence, dual ITBs, and crisp midrange punch.',
    architecture: {
      layout: 'I2',
      vAngleDeg: 0,
      crankPlane: 'crossplane',
      blockMaterial: 'aluminum_sleeved',
      boreMm: 80,
      strokeMm: 69,
      rodLengthMm: 125,
      compressionRatio: 11.5,
    },
    bottomEnd: {
      crankshaft: 'forged_steel',
      conrods: 'forged_h_beam',
      pistons: 'hypereutectic',
      bearings: 'tri_metal_race',
      flywheelWeightKg: 4.5,
    },
    valvetrain: {
      headType: 'dohc',
      valvesPerCylinder: 4,
      camProfile: 'sport',
      valveSprings: 'stiff_dual',
      vvtEnabled: false,
      headGasket: 'mls_steel',
      valveCoverFinish: 'matte_black',
      rotaryPorting: 'street_port',
      apexSeals: 'ceramic_3mm',
    },
    induction: {
      aspiration: 'na',
      intakeManifold: 'itb',
      turbo: {
        sizeMm: 50,
        turbineAR: 0.54,
        wastegateTargetPsi: 12,
        wastegateType: 'internal',
        bovType: 'atmospheric_whoosh',
        antiLag: false,
      },
      supercharger: {
        type: 'centrifugal',
        pulleyRatio: 1.8,
        bypassValve: true,
      },
      intercooler: 'none',
    },
    ecu: {
      fuelSystem: 'port_efi',
      fuelType: 'octane_93',
      targetAfrWot: 12.8,
      ignitionTimingDeg: 29,
      revLimiterEnabled: true,
      revLimiterRpm: 9600,
      revLimiterType: 'ignition_cut_pops',
      launchControlEnabled: false,
      launchControlRpm: 4200,
      idleTargetRpm: 1250,
    },
    coolingOiling: {
      oilViscosity: '10W40',
      oilPump: 'high_volume',
      oilCooler: false,
      radiatorSize: 'standard',
      coolingFan: 'electric_dual',
      oilLevelPct: 100,
    },
    exhaust: {
      headerType: 'shorty_tubular',
      pipeDiameterIn: 2.25,
      catalyticConverter: 'high_flow_cat',
      resonator: 'none',
      muffler: 'turbo_flow',
      mufflerBrand: 'akrapovic',
      exhaustLayout: 'single_exit',
    },
  },
  {
    id: 'i4-jdm',
    name: 'High-Rev 2.0L JDM Scream I4',
    description:
      'Naturally aspirated DOHC 4-valve screamer with individual throttle bodies, titanium valve springs, and equal-length 4-2-1 headers.',
    architecture: {
      layout: 'I4',
      vAngleDeg: 0,
      crankPlane: 'flatplane',
      blockMaterial: 'aluminum_sleeved',
      boreMm: 86,
      strokeMm: 86,
      rodLengthMm: 145,
      compressionRatio: 11.8,
    },
    bottomEnd: {
      crankshaft: 'forged_steel',
      conrods: 'forged_h_beam',
      pistons: 'forged_2618',
      bearings: 'tri_metal_race',
      flywheelWeightKg: 4.8,
    },
    valvetrain: {
      headType: 'dohc',
      valvesPerCylinder: 4,
      camProfile: 'race_high_lift',
      valveSprings: 'titanium_pneumatic',
      vvtEnabled: true,
      headGasket: 'mls_steel',
      valveCoverFinish: 'spoon_yellow',
      rotaryPorting: 'street_port',
      apexSeals: 'ceramic_3mm',
    },
    induction: {
      aspiration: 'na',
      intakeManifold: 'itb',
      turbo: {
        sizeMm: 62,
        turbineAR: 0.72,
        wastegateTargetPsi: 16,
        wastegateType: 'internal',
        bovType: 'atmospheric_whoosh',
        antiLag: false,
      },
      supercharger: {
        type: 'centrifugal',
        pulleyRatio: 1.9,
        bypassValve: true,
      },
      intercooler: 'none',
    },
    ecu: {
      fuelSystem: 'port_efi',
      fuelType: 'octane_93',
      targetAfrWot: 12.8,
      ignitionTimingDeg: 31,
      revLimiterEnabled: true,
      revLimiterRpm: 9200,
      revLimiterType: 'ignition_cut_pops',
      launchControlEnabled: true,
      launchControlRpm: 5200,
      idleTargetRpm: 950,
    },
    coolingOiling: {
      oilViscosity: '5W30',
      oilPump: 'high_volume',
      oilCooler: true,
      radiatorSize: 'aluminum_race',
      coolingFan: 'electric_dual',
      oilLevelPct: 100,
    },
    exhaust: {
      headerType: 'long_tube_equal',
      pipeDiameterIn: 2.5,
      catalyticConverter: 'high_flow_cat',
      resonator: 'helmholtz_resonator',
      muffler: 'straight_through_cannon',
      mufflerBrand: 'tomei',
      exhaustLayout: 'single_exit',
    },
  },
  {
    id: 'f4-boxer',
    name: '2.5L Boxer Turbo Flat-4',
    description:
      '180° horizontally opposed boxer with unequal-length headers for iconic rumble, top-mount intercooler, and atmospheric blow-off valve.',
    architecture: {
      layout: 'F4',
      vAngleDeg: 180,
      crankPlane: 'flatplane',
      blockMaterial: 'aluminum_sleeved',
      boreMm: 99,
      strokeMm: 79,
      rodLengthMm: 131,
      compressionRatio: 8.6,
    },
    bottomEnd: {
      crankshaft: 'forged_steel',
      conrods: 'forged_h_beam',
      pistons: 'forged_2618',
      bearings: 'tri_metal_race',
      flywheelWeightKg: 6.5,
    },
    valvetrain: {
      headType: 'dohc',
      valvesPerCylinder: 4,
      camProfile: 'sport',
      valveSprings: 'stiff_dual',
      vvtEnabled: true,
      headGasket: 'mls_steel',
      valveCoverFinish: 'wrinkle_blue',
      rotaryPorting: 'street_port',
      apexSeals: 'ceramic_3mm',
    },
    induction: {
      aspiration: 'single_turbo',
      intakeManifold: 'plenum_short',
      turbo: {
        sizeMm: 62,
        turbineAR: 0.72,
        wastegateTargetPsi: 19,
        wastegateType: 'external_screamer',
        bovType: 'atmospheric_whoosh',
        antiLag: false,
      },
      supercharger: {
        type: 'roots',
        pulleyRatio: 1.8,
        bypassValve: true,
      },
      intercooler: 'top_mount',
    },
    ecu: {
      fuelSystem: 'port_efi',
      fuelType: 'octane_93',
      targetAfrWot: 11.3,
      ignitionTimingDeg: 22,
      revLimiterEnabled: true,
      revLimiterRpm: 7600,
      revLimiterType: 'ignition_cut_pops',
      launchControlEnabled: true,
      launchControlRpm: 4600,
      idleTargetRpm: 800,
    },
    coolingOiling: {
      oilViscosity: '10W40',
      oilPump: 'high_volume',
      oilCooler: true,
      radiatorSize: 'aluminum_race',
      coolingFan: 'electric_dual',
      oilLevelPct: 100,
    },
    exhaust: {
      headerType: 'unequal_length',
      pipeDiameterIn: 3.0,
      catalyticConverter: 'test_pipe_catless',
      resonator: 'helmholtz_resonator',
      muffler: 'straight_through_cannon',
      mufflerBrand: 'hks',
      exhaustLayout: 'dual_exit',
    },
  },
  {
    id: 'i6-turbo',
    name: '3.0L Single-Turbo Street Monster I6',
    description:
      'Closed-deck cast-iron inline-6 built with forged internals, 74mm billet turbo at 24 PSI, huge FMIC, and 3.5-inch catless exhaust.',
    architecture: {
      layout: 'I6',
      vAngleDeg: 0,
      crankPlane: 'flatplane',
      blockMaterial: 'cast_iron',
      boreMm: 86,
      strokeMm: 86,
      rodLengthMm: 142,
      compressionRatio: 9.0,
    },
    bottomEnd: {
      crankshaft: 'billet_steel',
      conrods: 'forged_h_beam',
      pistons: 'forged_2618',
      bearings: 'tri_metal_race',
      flywheelWeightKg: 7.2,
    },
    valvetrain: {
      headType: 'dohc',
      valvesPerCylinder: 4,
      camProfile: 'sport',
      valveSprings: 'stiff_dual',
      vvtEnabled: true,
      headGasket: 'mls_steel',
      valveCoverFinish: 'billet_silver',
      rotaryPorting: 'street_port',
      apexSeals: 'ceramic_3mm',
    },
    induction: {
      aspiration: 'single_turbo',
      intakeManifold: 'plenum_long',
      turbo: {
        sizeMm: 74,
        turbineAR: 0.96,
        wastegateTargetPsi: 24,
        wastegateType: 'external_screamer',
        bovType: 'atmospheric_whoosh',
        antiLag: false,
      },
      supercharger: {
        type: 'centrifugal',
        pulleyRatio: 1.9,
        bypassValve: true,
      },
      intercooler: 'front_mount_large',
    },
    ecu: {
      fuelSystem: 'port_efi',
      fuelType: 'e85',
      targetAfrWot: 11.5,
      ignitionTimingDeg: 24,
      revLimiterEnabled: true,
      revLimiterRpm: 8400,
      revLimiterType: 'ignition_cut_pops',
      launchControlEnabled: true,
      launchControlRpm: 4800,
      idleTargetRpm: 850,
    },
    coolingOiling: {
      oilViscosity: '10W40',
      oilPump: 'high_volume',
      oilCooler: true,
      radiatorSize: 'aluminum_race',
      coolingFan: 'electric_dual',
      oilLevelPct: 100,
    },
    exhaust: {
      headerType: 'long_tube_equal',
      pipeDiameterIn: 3.5,
      catalyticConverter: 'test_pipe_catless',
      resonator: 'helmholtz_resonator',
      muffler: 'straight_through_cannon',
      mufflerBrand: 'hks',
      exhaustLayout: 'single_exit',
    },
  },
  {
    id: 'v8-sc',
    name: '6.2L Supercharged Cross-Plane V8',
    description:
      'Muscle-car 90° cross-plane pushrod V8 topped with a twin-screw positive-displacement blower, long-tube headers, and dual exhaust.',
    architecture: {
      layout: 'V8',
      vAngleDeg: 90,
      crankPlane: 'crossplane',
      blockMaterial: 'cast_iron',
      boreMm: 103,
      strokeMm: 92,
      rodLengthMm: 155,
      compressionRatio: 9.5,
    },
    bottomEnd: {
      crankshaft: 'forged_steel',
      conrods: 'forged_h_beam',
      pistons: 'forged_2618',
      bearings: 'tri_metal_race',
      flywheelWeightKg: 9.5,
    },
    valvetrain: {
      headType: 'ohv_pushrod',
      valvesPerCylinder: 2,
      camProfile: 'sport',
      valveSprings: 'stiff_dual',
      vvtEnabled: false,
      headGasket: 'mls_steel',
      valveCoverFinish: 'crinkle_red',
      rotaryPorting: 'street_port',
      apexSeals: 'ceramic_3mm',
    },
    induction: {
      aspiration: 'supercharger_twin_screw',
      intakeManifold: 'plenum_short',
      turbo: {
        sizeMm: 66,
        turbineAR: 0.82,
        wastegateTargetPsi: 14,
        wastegateType: 'internal',
        bovType: 'recirculating',
        antiLag: false,
      },
      supercharger: {
        type: 'twin_screw',
        pulleyRatio: 2.35,
        bypassValve: true,
      },
      intercooler: 'water_to_air',
    },
    ecu: {
      fuelSystem: 'direct_injection',
      fuelType: 'octane_93',
      targetAfrWot: 11.6,
      ignitionTimingDeg: 22,
      revLimiterEnabled: true,
      revLimiterRpm: 6800,
      revLimiterType: 'fuel_cut',
      launchControlEnabled: true,
      launchControlRpm: 3400,
      idleTargetRpm: 750,
    },
    coolingOiling: {
      oilViscosity: '10W40',
      oilPump: 'high_volume',
      oilCooler: true,
      radiatorSize: 'aluminum_race',
      coolingFan: 'electric_dual',
      oilLevelPct: 100,
    },
    exhaust: {
      headerType: 'long_tube_equal',
      pipeDiameterIn: 3.0,
      catalyticConverter: 'high_flow_cat',
      resonator: 'helmholtz_resonator',
      muffler: 'turbo_flow',
      mufflerBrand: 'borla',
      exhaustLayout: 'dual_exit',
    },
  },
  {
    id: 'v8-fp-tt',
    name: '4.0L Flat-Plane Twin-Turbo V8',
    description:
      'Exotic DOHC flat-plane crank V8 with titanium rods, twin ball-bearing turbos, dry-sump oiling, and high-pitched quad exhaust.',
    architecture: {
      layout: 'V8',
      vAngleDeg: 90,
      crankPlane: 'flatplane',
      blockMaterial: 'billet_aluminum',
      boreMm: 93,
      strokeMm: 73,
      rodLengthMm: 140,
      compressionRatio: 9.4,
    },
    bottomEnd: {
      crankshaft: 'billet_steel',
      conrods: 'titanium_i_beam',
      pistons: 'forged_2618',
      bearings: 'tri_metal_race',
      flywheelWeightKg: 4.8,
    },
    valvetrain: {
      headType: 'dohc',
      valvesPerCylinder: 4,
      camProfile: 'race_high_lift',
      valveSprings: 'titanium_pneumatic',
      vvtEnabled: true,
      headGasket: 'mls_steel',
      valveCoverFinish: 'carbon_weave',
      rotaryPorting: 'street_port',
      apexSeals: 'ceramic_3mm',
    },
    induction: {
      aspiration: 'twin_turbo',
      intakeManifold: 'plenum_short',
      turbo: {
        sizeMm: 62,
        turbineAR: 0.72,
        wastegateTargetPsi: 21,
        wastegateType: 'internal',
        bovType: 'recirculating',
        antiLag: false,
      },
      supercharger: {
        type: 'centrifugal',
        pulleyRatio: 1.8,
        bypassValve: true,
      },
      intercooler: 'water_to_air',
    },
    ecu: {
      fuelSystem: 'direct_injection',
      fuelType: 'octane_100_race',
      targetAfrWot: 11.8,
      ignitionTimingDeg: 25,
      revLimiterEnabled: true,
      revLimiterRpm: 8800,
      revLimiterType: 'ignition_cut_pops',
      launchControlEnabled: true,
      launchControlRpm: 4500,
      idleTargetRpm: 900,
    },
    coolingOiling: {
      oilViscosity: '10W40',
      oilPump: 'dry_sump',
      oilCooler: true,
      radiatorSize: 'aluminum_race',
      coolingFan: 'electric_dual',
      oilLevelPct: 100,
    },
    exhaust: {
      headerType: 'long_tube_equal',
      pipeDiameterIn: 3.25,
      catalyticConverter: 'high_flow_cat',
      resonator: 'none',
      muffler: 'turbo_flow',
      mufflerBrand: 'akrapovic',
      exhaustLayout: 'quad_exit',
    },
  },
  {
    id: 'r4-787b',
    name: '2.6L 4-Rotor Peripheral-Port Rotary',
    description:
      'Le Mans-style naturally aspirated 4-rotor Wankel with peripheral porting, ceramic 3mm apex seals, telescopic ITBs, and 10,500 RPM scream.',
    architecture: {
      layout: 'R4',
      vAngleDeg: 0,
      crankPlane: 'flatplane',
      blockMaterial: 'aluminum_sleeved',
      boreMm: 86,
      strokeMm: 80,
      rodLengthMm: 140,
      compressionRatio: 10.0,
    },
    bottomEnd: {
      crankshaft: 'billet_steel',
      conrods: 'forged_h_beam',
      pistons: 'forged_2618',
      bearings: 'tri_metal_race',
      flywheelWeightKg: 4.2,
    },
    valvetrain: {
      headType: 'dohc',
      valvesPerCylinder: 4,
      camProfile: 'race_high_lift',
      valveSprings: 'titanium_pneumatic',
      vvtEnabled: false,
      headGasket: 'mls_steel',
      valveCoverFinish: 'carbon_weave',
      rotaryPorting: 'peripheral_port',
      apexSeals: 'ceramic_3mm',
    },
    induction: {
      aspiration: 'na',
      intakeManifold: 'itb',
      turbo: {
        sizeMm: 72,
        turbineAR: 0.96,
        wastegateTargetPsi: 16,
        wastegateType: 'external_screamer',
        bovType: 'atmospheric_whoosh',
        antiLag: false,
      },
      supercharger: {
        type: 'centrifugal',
        pulleyRatio: 1.8,
        bypassValve: true,
      },
      intercooler: 'none',
    },
    ecu: {
      fuelSystem: 'port_efi',
      fuelType: 'octane_100_race',
      targetAfrWot: 12.4,
      ignitionTimingDeg: 26,
      revLimiterEnabled: true,
      revLimiterRpm: 10500,
      revLimiterType: 'ignition_cut_pops',
      launchControlEnabled: false,
      launchControlRpm: 5500,
      idleTargetRpm: 1350,
    },
    coolingOiling: {
      oilViscosity: '15W50_race',
      oilPump: 'dry_sump',
      oilCooler: true,
      radiatorSize: 'aluminum_race',
      coolingFan: 'electric_dual',
      oilLevelPct: 100,
    },
    exhaust: {
      headerType: 'long_tube_equal',
      pipeDiameterIn: 3.5,
      catalyticConverter: 'test_pipe_catless',
      resonator: 'none',
      muffler: 'straight_pipe_none',
      mufflerBrand: 'straight_pipe',
      exhaustLayout: 'side_exit_hood_dump',
    },
  },
  {
    id: 'w16-quad',
    name: '8.0L Quad-Turbo Hypercar W16',
    description:
      'Four staggered VR-style cylinder rows fed by four sequential turbochargers and dual water-to-air intercoolers for colossal four-digit horsepower.',
    architecture: {
      layout: 'W16',
      vAngleDeg: 90,
      crankPlane: 'crossplane',
      blockMaterial: 'billet_aluminum',
      boreMm: 86,
      strokeMm: 86,
      rodLengthMm: 146,
      compressionRatio: 9.0,
    },
    bottomEnd: {
      crankshaft: 'billet_steel',
      conrods: 'titanium_i_beam',
      pistons: 'forged_2618',
      bearings: 'tri_metal_race',
      flywheelWeightKg: 8.0,
    },
    valvetrain: {
      headType: 'dohc',
      valvesPerCylinder: 4,
      camProfile: 'sport',
      valveSprings: 'titanium_pneumatic',
      vvtEnabled: true,
      headGasket: 'mls_steel',
      valveCoverFinish: 'carbon_weave',
      rotaryPorting: 'street_port',
      apexSeals: 'ceramic_3mm',
    },
    induction: {
      aspiration: 'quad_turbo',
      intakeManifold: 'plenum_short',
      turbo: {
        sizeMm: 60,
        turbineAR: 0.72,
        wastegateTargetPsi: 22,
        wastegateType: 'internal',
        bovType: 'recirculating',
        antiLag: false,
      },
      supercharger: {
        type: 'twin_screw',
        pulleyRatio: 1.9,
        bypassValve: true,
      },
      intercooler: 'water_to_air',
    },
    ecu: {
      fuelSystem: 'direct_injection',
      fuelType: 'octane_100_race',
      targetAfrWot: 11.7,
      ignitionTimingDeg: 24,
      revLimiterEnabled: true,
      revLimiterRpm: 7500,
      revLimiterType: 'fuel_cut',
      launchControlEnabled: true,
      launchControlRpm: 3800,
      idleTargetRpm: 780,
    },
    coolingOiling: {
      oilViscosity: '10W40',
      oilPump: 'dry_sump',
      oilCooler: true,
      radiatorSize: 'aluminum_race',
      coolingFan: 'electric_dual',
      oilLevelPct: 100,
    },
    exhaust: {
      headerType: 'shorty_tubular',
      pipeDiameterIn: 4.0,
      catalyticConverter: 'high_flow_cat',
      resonator: 'helmholtz_resonator',
      muffler: 'turbo_flow',
      mufflerBrand: 'akrapovic',
      exhaustLayout: 'quad_exit',
    },
  },
];

export function createBlankBuildConfig(layout: EngineLayout = 'I4'): EngineConfig {
  const rotary = isRotaryLayout(layout);
  return {
    id: `custom-${Date.now()}`,
    name: `Custom ${layout} Street Build`,
    description: 'Custom hand-built engine assembled from scratch in APEX Studio.',
    architecture: {
      layout,
      vAngleDeg: defaultVAngleForLayout(layout),
      crankPlane: layout === 'I2' || layout === 'V8' ? 'crossplane' : 'flatplane',
      blockMaterial: 'aluminum_sleeved',
      boreMm: 86,
      strokeMm: 86,
      rodLengthMm: 144,
      compressionRatio: rotary ? 9.8 : 10.5,
    },
    bottomEnd: {
      crankshaft: 'forged_steel',
      conrods: 'forged_h_beam',
      pistons: 'hypereutectic',
      bearings: 'oem_babbitt',
      flywheelWeightKg: 6.5,
    },
    valvetrain: {
      headType: 'dohc',
      valvesPerCylinder: 4,
      camProfile: 'street',
      valveSprings: 'stock',
      vvtEnabled: !rotary,
      headGasket: 'mls_steel',
      valveCoverFinish: 'matte_black',
      rotaryPorting: 'street_port',
      apexSeals: 'ceramic_3mm',
    },
    induction: {
      aspiration: 'na',
      intakeManifold: 'plenum_long',
      turbo: {
        sizeMm: 58,
        turbineAR: 0.72,
        wastegateTargetPsi: 14,
        wastegateType: 'internal',
        bovType: 'atmospheric_whoosh',
        antiLag: false,
      },
      supercharger: {
        type: 'roots',
        pulleyRatio: 1.75,
        bypassValve: true,
      },
      intercooler: 'front_mount_large',
    },
    ecu: {
      fuelSystem: 'port_efi',
      fuelType: 'octane_93',
      targetAfrWot: 12.6,
      ignitionTimingDeg: 26,
      revLimiterEnabled: true,
      revLimiterRpm: rotary ? 9500 : 7600,
      revLimiterType: 'fuel_cut',
      launchControlEnabled: false,
      launchControlRpm: 4200,
      idleTargetRpm: rotary ? 1150 : 850,
    },
    coolingOiling: {
      oilViscosity: '5W30',
      oilPump: 'high_volume',
      oilCooler: false,
      radiatorSize: 'standard',
      coolingFan: 'electric_dual',
      oilLevelPct: 100,
    },
    exhaust: {
      headerType: 'shorty_tubular',
      pipeDiameterIn: 2.5,
      catalyticConverter: 'high_flow_cat',
      resonator: 'helmholtz_resonator',
      muffler: 'chambered_quiet',
      mufflerBrand: 'oem',
      exhaustLayout: 'single_exit',
    },
  };
}

export function getPresetById(id: string): EngineConfig {
  const found = ENGINE_PRESETS.find((p) => p.id === id) ?? ENGINE_PRESETS[0];
  return cloneConfig(found);
}

const STORAGE_KEY = 'apex_dyno_saved_builds_v1';

export function loadSavedBuilds(): SavedBuildRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((rec: Partial<SavedBuildRecord>) => {
        const migrated = validateImportedConfig(rec?.config);
        if (!migrated) return null;
        return {
          id: typeof rec.id === 'string' ? rec.id : `build-${Date.now()}`,
          name: typeof rec.name === 'string' ? rec.name : migrated.name,
          savedAt: typeof rec.savedAt === 'string' ? rec.savedAt : new Date().toISOString(),
          config: migrated,
        };
      })
      .filter((r): r is SavedBuildRecord => r !== null);
  } catch {
    return [];
  }
}

export function saveBuildRecord(name: string, config: EngineConfig): SavedBuildRecord[] {
  const records = loadSavedBuilds();
  const next: SavedBuildRecord = {
    id: `build-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || config.name,
    savedAt: new Date().toISOString(),
    config: cloneConfig(config),
  };
  const updated = [next, ...records].slice(0, 30);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore quota errors
  }
  return updated;
}

export function deleteBuildRecord(id: string): SavedBuildRecord[] {
  const updated = loadSavedBuilds().filter((r) => r.id !== id);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function validateImportedConfig(raw: unknown): EngineConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<EngineConfig>;
  if (
    !candidate.architecture ||
    !candidate.bottomEnd ||
    !candidate.valvetrain ||
    !candidate.induction ||
    !candidate.ecu ||
    !candidate.coolingOiling ||
    !candidate.exhaust
  ) {
    return null;
  }
  const base = cloneConfig(ENGINE_PRESETS[0]);
  const inferredBrand =
    candidate.exhaust.mufflerBrand ?? inferMufflerBrand(candidate.exhaust.muffler);
  return {
    ...base,
    ...candidate,
    architecture: { ...base.architecture, ...candidate.architecture },
    bottomEnd: { ...base.bottomEnd, ...candidate.bottomEnd },
    valvetrain: {
      ...base.valvetrain,
      ...candidate.valvetrain,
      valveCoverFinish: candidate.valvetrain.valveCoverFinish ?? 'carbon_weave',
    },
    induction: {
      ...base.induction,
      ...candidate.induction,
      turbo: { ...base.induction.turbo, ...(candidate.induction.turbo ?? {}) },
      supercharger: {
        ...base.induction.supercharger,
        ...(candidate.induction.supercharger ?? {}),
      },
    },
    ecu: { ...base.ecu, ...candidate.ecu },
    coolingOiling: { ...base.coolingOiling, ...candidate.coolingOiling },
    exhaust: {
      ...base.exhaust,
      ...candidate.exhaust,
      mufflerBrand: inferredBrand,
    },
  };
}
