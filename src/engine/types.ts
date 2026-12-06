export type EngineLayout =
  | 'I1'
  | 'I2'
  | 'I3'
  | 'I4'
  | 'I5'
  | 'I6'
  | 'V6'
  | 'V8'
  | 'V10'
  | 'V12'
  | 'V16'
  | 'F4'
  | 'F6'
  | 'W16'
  | 'R2'
  | 'R3'
  | 'R4';

export type CrankPlane = 'crossplane' | 'flatplane';
export type BlockMaterial = 'cast_iron' | 'aluminum_sleeved' | 'billet_aluminum';

export type CrankshaftMaterial = 'cast_iron' | 'forged_steel' | 'billet_steel';
export type ConrodMaterial =
  | 'cast_iron'
  | 'powdered_metal'
  | 'forged_h_beam'
  | 'titanium_i_beam';
export type PistonMaterial = 'cast_aluminum' | 'hypereutectic' | 'forged_2618';
export type BearingType = 'oem_babbitt' | 'tri_metal_race';

export type HeadType = 'ohv_pushrod' | 'sohc' | 'dohc';
export type CamProfile = 'economy' | 'street' | 'sport' | 'race_high_lift';
export type ValveSpringType = 'stock' | 'stiff_dual' | 'titanium_pneumatic';
export type HeadGasketType = 'composite' | 'mls_steel' | 'copper_oringed';
export type ValveCoverFinish =
  | 'carbon_weave'
  | 'crinkle_red'
  | 'spoon_yellow'
  | 'matte_black'
  | 'billet_silver'
  | 'wrinkle_blue';

export type RotaryPorting =
  | 'stock_side'
  | 'street_port'
  | 'bridge_port'
  | 'peripheral_port';
export type ApexSealType = 'cast_oem' | 'carbon_race' | 'ceramic_3mm';

export type AspirationType =
  | 'na'
  | 'single_turbo'
  | 'twin_turbo'
  | 'quad_turbo'
  | 'supercharger_roots'
  | 'supercharger_twin_screw'
  | 'supercharger_centrifugal'
  | 'twincharged';

export type IntakeManifoldType = 'plenum_long' | 'plenum_short' | 'itb';
export type WastegateType = 'internal' | 'external_screamer';
export type BovType = 'recirculating' | 'atmospheric_whoosh' | 'none_flutter';
export type SuperchargerType = 'roots' | 'twin_screw' | 'centrifugal';
export type IntercoolerType =
  | 'none'
  | 'top_mount'
  | 'front_mount_large'
  | 'water_to_air';

export type FuelSystemType = 'carburetor' | 'port_efi' | 'direct_injection';
export type FuelType =
  | 'octane_87'
  | 'octane_93'
  | 'octane_100_race'
  | 'e85'
  | 'methanol';
export type RevLimiterType = 'fuel_cut' | 'ignition_cut_pops';

export type OilViscosity = '0W20' | '5W30' | '10W40' | '15W50_race';
export type OilPumpType = 'oem_gear' | 'high_volume' | 'dry_sump';
export type RadiatorSize = 'compact' | 'standard' | 'aluminum_race';
export type CoolingFanType = 'mechanical' | 'electric_dual';

export type HeaderType =
  | 'cast_log'
  | 'shorty_tubular'
  | 'long_tube_equal'
  | 'unequal_length';
export type CatalyticConverterType =
  | 'stock_cat'
  | 'high_flow_cat'
  | 'test_pipe_catless';
export type ResonatorType = 'none' | 'helmholtz_resonator';
export type MufflerType =
  | 'chambered_quiet'
  | 'turbo_flow'
  | 'straight_through_cannon'
  | 'straight_pipe_none';
export type MufflerBrand =
  | 'akrapovic'
  | 'hks'
  | 'tomei'
  | 'yoshimura'
  | 'borla'
  | 'oem'
  | 'straight_pipe';
export type ExhaustLayoutType =
  | 'single_exit'
  | 'dual_exit'
  | 'quad_exit'
  | 'side_exit_hood_dump';

export type AppScreen = 'title' | 'garage' | 'studio' | 'dyno';
export type BuildStage =
  | 'block'
  | 'internals'
  | 'head'
  | 'induction'
  | 'exhaust'
  | 'ecu';

export interface EngineConfig {
  id: string;
  name: string;
  description: string;
  architecture: {
    layout: EngineLayout;
    vAngleDeg: number;
    crankPlane: CrankPlane;
    blockMaterial: BlockMaterial;
    boreMm: number;
    strokeMm: number;
    rodLengthMm: number;
    compressionRatio: number;
  };
  bottomEnd: {
    crankshaft: CrankshaftMaterial;
    conrods: ConrodMaterial;
    pistons: PistonMaterial;
    bearings: BearingType;
    flywheelWeightKg: number;
  };
  valvetrain: {
    headType: HeadType;
    valvesPerCylinder: 2 | 4;
    camProfile: CamProfile;
    valveSprings: ValveSpringType;
    vvtEnabled: boolean;
    headGasket: HeadGasketType;
    valveCoverFinish: ValveCoverFinish;
    rotaryPorting: RotaryPorting;
    apexSeals: ApexSealType;
  };
  induction: {
    aspiration: AspirationType;
    intakeManifold: IntakeManifoldType;
    turbo: {
      sizeMm: number;
      turbineAR: number;
      wastegateTargetPsi: number;
      wastegateType: WastegateType;
      bovType: BovType;
      antiLag: boolean;
    };
    supercharger: {
      type: SuperchargerType;
      pulleyRatio: number;
      bypassValve: boolean;
    };
    intercooler: IntercoolerType;
  };
  ecu: {
    fuelSystem: FuelSystemType;
    fuelType: FuelType;
    targetAfrWot: number;
    ignitionTimingDeg: number;
    revLimiterEnabled: boolean;
    revLimiterRpm: number;
    revLimiterType: RevLimiterType;
    launchControlEnabled: boolean;
    launchControlRpm: number;
    idleTargetRpm: number;
  };
  coolingOiling: {
    oilViscosity: OilViscosity;
    oilPump: OilPumpType;
    oilCooler: boolean;
    radiatorSize: RadiatorSize;
    coolingFan: CoolingFanType;
    oilLevelPct: number;
  };
  exhaust: {
    headerType: HeaderType;
    pipeDiameterIn: number;
    catalyticConverter: CatalyticConverterType;
    resonator: ResonatorType;
    muffler: MufflerType;
    mufflerBrand: MufflerBrand;
    exhaustLayout: ExhaustLayoutType;
  };
}

export interface CylinderGeometrySpec {
  index: number;
  bankIndex: number;
  bankAngleRad: number;
  zOffset: number;
  xOffset: number;
  crankThrowDeg: number;
  firingPhaseDeg: number;
}

export interface DerivedEngineSpecs {
  isRotary: boolean;
  unitCount: number;
  bankCount: number;
  firesPerRev: number;
  displacementCc: number;
  displacementL: number;
  rodStrokeRatio: number;
  reciprocatingMassKg: number;
  rotationalInertiaKgM2: number;
  imbalanceFactor: number;
  valveFloatRpm: number;
  rodMaxLoadKn: number;
  pistonMaxPressureBar: number;
  gasketMaxPressureBar: number;
  safeRedlineRpm: number;
  turboCount: 0 | 1 | 2 | 4;
  hasTurbo: boolean;
  hasSupercharger: boolean;
  cylinders: CylinderGeometrySpec[];
}

export interface FaultInjectionState {
  oilDrain: boolean;
  coolingDisabled: boolean;
  wastegateStuckClosed: boolean;
  bypassRevLimiter: boolean;
  extremeLean: boolean;
  badFuel: boolean;
}

export type CylinderStatus =
  | 'intact'
  | 'knocking'
  | 'bent_valve'
  | 'apex_blown'
  | 'melted_piston'
  | 'thrown_rod';

export type DiagnosticSeverity = 'info' | 'warn' | 'critical' | 'catastrophic';

export interface DiagnosticEvent {
  id: string;
  timestampSec: number;
  severity: DiagnosticSeverity;
  code: string;
  title: string;
  detail: string;
  rpmAtEvent: number;
}

export interface EngineDamageState {
  bearings: number;
  rods: number;
  pistons: number;
  valvetrain: number;
  headGasket: number;
  turbo: number;
  supercharger: number;
  cylinders: CylinderStatus[];
  seized: boolean;
  seizeReason: string | null;
  events: DiagnosticEvent[];
}

export type CutawayMode = 'solid' | 'xray' | 'cutaway' | 'internals';
export type CameraPreset =
  | 'overview'
  | 'internals'
  | 'valvetrain'
  | 'induction'
  | 'exhaust'
  | 'front';

export type GraphicsQuality = 'high' | 'balanced' | 'performance';

export interface AudioMixerLevels {
  master: number;
  exhaust: number;
  intake: number;
  boost: number;
  mechanical: number;
  room: number;
}

export type SimDriveMode = 'dyno' | 'gearbox';

export interface DynoSample {
  rpm: number;
  torqueNm: number;
  powerHp: number;
  boostPsi: number;
  afr: number;
  egtC: number;
}

export interface DynoRun {
  id: string;
  label: string;
  peakHp: number;
  peakHpRpm: number;
  peakTorqueNm: number;
  peakTorqueRpm: number;
  peakBoostPsi: number;
  samples: DynoSample[];
}

export interface SimControls {
  ignitionOn: boolean;
  starterHeld: boolean;
  throttle: number; // 0..1
  mode: SimDriveMode;
  dynoBrakeLoad: number; // 0..1
  clutch: number; // 0..1 (1 = engaged, 0 = pedal pressed)
  gear: number; // 0 = Neutral, 1..6
  roadGradePct: number; // -10..15
}

export interface TelemetryFrame {
  simTimeSec: number;
  running: boolean;
  cranking: boolean;
  starterStalled: boolean;
  seized: boolean;
  rpm: number;
  crankAngleDeg: number;
  crankAngleRad: number;
  torqueNm: number;
  powerHp: number;
  indicatedTorqueNm: number;
  frictionTorqueNm: number;
  scParasiticTorqueNm: number;
  boostPsi: number;
  turboBoostPsi: number;
  superchargerBoostPsi: number;
  vacuumInHg: number;
  turboRpm: number;
  superchargerRpm: number;
  afr: number;
  iatC: number;
  egtC: number;
  coolantTempC: number;
  oilTempC: number;
  oilPressurePsi: number;
  backpressurePsi: number;
  peakCylinderPressureBar: number;
  rodLoadKn: number;
  pistonSpeedMs: number;
  volumetricEfficiency: number;
  knockIntensity: number;
  valveFloatActive: boolean;
  rodKnockLevel: number;
  revLimiterActive: boolean;
  launchControlActive: boolean;
  antiLagActive: boolean;
  flameIntensity: number;
  exhaustSmokeBlack: number;
  exhaustSmokeBlue: number;
  exhaustSmokeWhite: number;
  engineBaySteam: number;
  vibrationAmplitude: number;
  torqueRollRad: number;
  gear: number;
  speedKmh: number;
  throttle: number;
  cylinderFlashes: number[];
  cylinderStatuses: CylinderStatus[];
  dynoPullActive: boolean;
  dynoPullProgress: number;
  // Transient one-shot pulses consumed per visual/audio tick
  backfirePulse: number;
  bovWhooshPulse: number;
  surgeFlutterPulse: number;
  knockPingPulse: number;
  catastrophicCrunchPulse: number;
  starterClunkPulse: number;
  shiftBurpPulse: number;
  beltChirpPulse: number;
  activeAlarms: string[];
}

export interface SavedBuildRecord {
  id: string;
  name: string;
  savedAt: string;
  config: EngineConfig;
}
