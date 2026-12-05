import type { EngineConfig, SavedBuildRecord } from './types';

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
      muffler: 'straight_through_cannon',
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
      exhaustLayout: 'quad_exit',
    },
  },
];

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
    return Array.isArray(parsed) ? parsed : [];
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
  return {
    ...base,
    ...candidate,
    architecture: { ...base.architecture, ...candidate.architecture },
    bottomEnd: { ...base.bottomEnd, ...candidate.bottomEnd },
    valvetrain: { ...base.valvetrain, ...candidate.valvetrain },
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
    exhaust: { ...base.exhaust, ...candidate.exhaust },
  };
}
