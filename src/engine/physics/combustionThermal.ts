import type {
  CylinderStatus,
  DerivedEngineSpecs,
  EngineConfig,
  EngineDamageState,
  FaultInjectionState,
} from '../types';
import type { InductionExhaustState } from './inductionExhaust';

export interface CombustionThermalOutput {
  indicatedTorqueNm: number;
  frictionTorqueNm: number;
  netEngineTorqueNm: number;
  afr: number;
  peakCylinderPressureBar: number;
  knockIntensity: number;
  knockPingPulse: number;
  egtC: number;
  coolantTempC: number;
  oilTempC: number;
  oilPressurePsi: number;
  flameIntensity: number;
  backfirePulse: number;
  exhaustSmokeBlack: number;
  exhaustSmokeBlue: number;
  exhaustSmokeWhite: number;
  engineBaySteam: number;
}

function getFuelKnockLimit(config: EngineConfig, faults: FaultInjectionState): {
  octaneIndex: number;
  stoichAfr: number;
  energyMult: number;
  chargeCoolBonusC: number;
} {
  if (faults.badFuel) {
    return { octaneIndex: 76, stoichAfr: 14.7, energyMult: 0.94, chargeCoolBonusC: 0 };
  }
  switch (config.ecu.fuelType) {
    case 'octane_87':
      return { octaneIndex: 87, stoichAfr: 14.7, energyMult: 0.98, chargeCoolBonusC: 0 };
    case 'octane_93':
      return { octaneIndex: 93, stoichAfr: 14.7, energyMult: 1.0, chargeCoolBonusC: 0 };
    case 'octane_100_race':
      return { octaneIndex: 102, stoichAfr: 14.5, energyMult: 1.03, chargeCoolBonusC: 2 };
    case 'e85':
      return { octaneIndex: 109, stoichAfr: 9.8, energyMult: 1.07, chargeCoolBonusC: 14 };
    case 'methanol':
      return { octaneIndex: 116, stoichAfr: 6.4, energyMult: 1.11, chargeCoolBonusC: 22 };
  }
}

export function stepCombustionAndThermal(
  config: EngineConfig,
  specs: DerivedEngineSpecs,
  faults: FaultInjectionState,
  damage: EngineDamageState,
  induction: InductionExhaustState,
  rpm: number,
  throttle: number,
  running: boolean,
  ignitionCut: boolean,
  antiLagActive: boolean,
  prevEgtC: number,
  prevCoolantC: number,
  prevOilC: number,
  dt: number
): CombustionThermalOutput {
  const fuel = getFuelKnockLimit(config, faults);
  const effectiveLoad = Math.max(0.05, throttle);

  // Normalize target AFR into gasoline-equivalent AFR scale (10.0 - 15.5 display range)
  let afr = 14.7;
  if (faults.extremeLean) {
    afr = 17.8 + effectiveLoad * 1.4;
  } else if (running) {
    const wotAfr = config.ecu.targetAfrWot;
    const cruiseAfr = 14.6;
    const blend = Math.max(0, Math.min(1, (effectiveLoad - 0.25) / 0.55));
    afr = cruiseAfr + (wotAfr - cruiseAfr) * blend;
    if (antiLagActive) afr -= 0.7;
  }

  // Lambda relative to 14.7 gas-equivalent scale
  const lambda = afr / 14.7;

  // Map cylinder health multiplier
  let activeCylFactor = 0;
  let damagedCylCount = 0;
  let meltedCount = 0;
  for (const status of damage.cylinders as CylinderStatus[]) {
    if (status === 'intact') {
      activeCylFactor += 1;
    } else if (status === 'knocking') {
      activeCylFactor += 0.88;
      damagedCylCount++;
    } else if (status === 'bent_valve') {
      activeCylFactor += 0.25;
      damagedCylCount++;
    } else if (status === 'apex_blown') {
      activeCylFactor += 0.15;
      damagedCylCount++;
    } else if (status === 'melted_piston') {
      activeCylFactor += 0.2;
      damagedCylCount++;
      meltedCount++;
    } else if (status === 'thrown_rod') {
      activeCylFactor += 0;
      damagedCylCount++;
    }
  }
  const healthTorqueMultiplier = activeCylFactor / Math.max(1, specs.unitCount);
  const gasketLeakFactor = 0.55 + 0.45 * (damage.headGasket / 100);

  // Manifold air pressure ratio (bar abs)
  const mapBarAbs = Math.max(0.28, (14.7 + induction.totalBoostPsi) / 14.7);
  // Charge density decreases with high IAT
  const iatEffectiveC = Math.max(10, induction.iatC - fuel.chargeCoolBonusC);
  const tempDensityFactor = 298 / (273.15 + iatEffectiveC);

  // Otto cycle thermal efficiency vs Compression Ratio
  const cr = config.architecture.compressionRatio;
  const gamma = 1.32;
  const ottoEff = 1 - 1 / Math.pow(cr, gamma - 1);
  const normalizedEff = ottoEff / 0.48;

  // Ignition advance efficiency relative to MBT (~26-30 deg)
  const mbtDeg = Math.max(14, 30 - Math.max(0, induction.totalBoostPsi) * 0.28);
  const timingDelta = config.ecu.ignitionTimingDeg - mbtDeg;
  const timingEff = Math.max(0.65, 1 - Math.pow(timingDelta / 22, 2));

  // AFR power multiplier (max torque around lambda ~0.85, loses power above 1.05 or below 0.68)
  let afrPowerMult = 1.0;
  if (lambda < 0.85) {
    afrPowerMult = Math.max(0.75, 1 - (0.85 - lambda) * 0.55);
  } else if (lambda > 0.92) {
    afrPowerMult = Math.max(0.48, 1 - (lambda - 0.92) * 0.72);
  }

  // Fuel system delivery crispness & DI knock/cooling bonus
  const fuelSysMult =
    config.ecu.fuelSystem === 'direct_injection'
      ? 1.04
      : config.ecu.fuelSystem === 'port_efi'
        ? 1.0
        : 0.94;

  // Specific torque constant (~118 Nm/L peak NA baseline at 100% VE)
  const baseSpecificNmPerL = specs.isRotary ? 132 : 122;
  let indicatedTorqueNm = 0;
  if (running && !ignitionCut) {
    indicatedTorqueNm =
      specs.displacementL *
      baseSpecificNmPerL *
      induction.volumetricEfficiency *
      mapBarAbs *
      tempDensityFactor *
      normalizedEff *
      timingEff *
      afrPowerMult *
      fuel.energyMult *
      fuelSysMult *
      healthTorqueMultiplier *
      gasketLeakFactor;

    // Close throttle cuts indicated torque sharply
    const throttleGate = 0.08 + 0.92 * Math.pow(throttle, 0.82);
    indicatedTorqueNm *= throttleGate;
  }

  // Mechanical friction & pumping loss (FMEP)
  const viscDrag =
    config.coolingOiling.oilViscosity === '15W50_race'
      ? 1.15
      : config.coolingOiling.oilViscosity === '10W40'
        ? 1.05
        : config.coolingOiling.oilViscosity === '5W30'
          ? 0.98
          : 0.92;
  const coldOilMultiplier = prevOilC < 65 ? 1 + (65 - prevOilC) * 0.01 : 1.0;
  const bearingFrictionPenalty = 1 + (100 - damage.bearings) * 0.045;
  const baseFmepNm =
    (11 + 0.0022 * rpm + 0.00000025 * rpm * rpm) *
    (specs.displacementL / 2.0) *
    viscDrag *
    coldOilMultiplier *
    bearingFrictionPenalty;

  const frictionTorqueNm = rpm > 20 ? baseFmepNm : 0;
  const netEngineTorqueNm =
    indicatedTorqueNm - frictionTorqueNm - induction.scParasiticTorqueNm;

  // Peak cylinder combustion pressure (bar)
  const peakCylinderPressureBar = running && !ignitionCut
    ? Math.max(
        10,
        (16 + cr * 4.4) *
          mapBarAbs *
          (0.35 + 0.65 * effectiveLoad) *
          (1 + Math.max(0, timingDelta) * 0.018)
      )
    : 8 * mapBarAbs;

  // Knock / Detonation intensity
  const diOctaneBonus = config.ecu.fuelSystem === 'direct_injection' ? 3 : 0;
  const knockOctaneThreshold = fuel.octaneIndex + diOctaneBonus;
  const knockPressureScore =
    72 +
    (cr - 9.0) * 4.2 +
    Math.max(0, induction.totalBoostPsi) * 1.15 +
    Math.max(0, iatEffectiveC - 38) * 0.38 +
    Math.max(0, prevCoolantC - 95) * 0.45 +
    Math.max(0, timingDelta) * 1.05 +
    Math.max(0, (lambda - 0.9) * 65);

  const knockMargin = knockPressureScore - knockOctaneThreshold;
  const knockIntensity =
    running && !ignitionCut && effectiveLoad > 0.35 && knockMargin > 0
      ? Math.min(1, knockMargin / 22)
      : 0;
  const knockPingPulse = knockIntensity > 0.15 && Math.random() < knockIntensity * 0.65 ? knockIntensity : 0;

  // EGT model (°C)
  const rotaryEgtBonus = specs.isRotary ? 115 : 0;
  const targetEgtC = running
    ? Math.min(
        1120,
        280 +
          effectiveLoad * 390 +
          Math.min(280, (rpm / 8000) * 240) +
          (lambda > 0.9 ? (lambda - 0.9) * 260 : 0) +
          (timingDelta < 0 ? Math.abs(timingDelta) * 8 : 0) +
          (antiLagActive ? 210 : 0) +
          induction.backpressurePsi * 5.5 +
          rotaryEgtBonus
      )
    : 28;
  const egtRate = targetEgtC > prevEgtC ? 0.95 : 0.42;
  const egtC = prevEgtC + (targetEgtC - prevEgtC) * Math.min(1, dt * egtRate);

  // Backfire / Exhaust Flames
  let flameIntensity = 0;
  let backfirePulse = 0;
  const catSuppression =
    config.exhaust.catalyticConverter === 'stock_cat'
      ? 0.08
      : config.exhaust.catalyticConverter === 'high_flow_cat'
        ? 0.45
        : 1.0;
  const mufflerSuppression =
    config.exhaust.muffler === 'chambered_quiet'
      ? 0.12
      : config.exhaust.muffler === 'turbo_flow'
        ? 0.55
        : config.exhaust.muffler === 'straight_through_cannon'
          ? 0.9
          : 1.0;
  const flamePassThrough = catSuppression * mufflerSuppression;

  if (running) {
    if (ignitionCut && config.ecu.revLimiterType === 'ignition_cut_pops' && rpm > 2500) {
      flameIntensity = Math.min(1, 0.78 * flamePassThrough + (specs.isRotary ? 0.2 : 0));
      if (Math.random() < 0.35 * flamePassThrough) backfirePulse = 0.85;
    } else if (antiLagActive && throttle < 0.2 && rpm > 2400) {
      flameIntensity = Math.min(1, 0.85 * flamePassThrough);
      if (Math.random() < 0.32 * flamePassThrough) backfirePulse = 0.95;
    } else if (afr < 12.2 && throttle < 0.12 && rpm > 3600) {
      flameIntensity = Math.min(0.65, 0.42 * flamePassThrough);
      if (Math.random() < 0.12 * flamePassThrough) backfirePulse = 0.55;
    } else if (specs.isRotary && throttle > 0.75 && rpm > 6500 && flamePassThrough > 0.5) {
      flameIntensity = 0.38 * flamePassThrough;
    }
  }

  // Lubrication loop
  const effectiveOilLevel = faults.oilDrain ? 0 : config.coolingOiling.oilLevelPct;
  const baseViscFactor =
    config.coolingOiling.oilViscosity === '15W50_race'
      ? 1.24
      : config.coolingOiling.oilViscosity === '10W40'
        ? 1.12
        : config.coolingOiling.oilViscosity === '5W30'
          ? 1.0
          : 0.88;
  const tempThinning = Math.max(0.45, 1.18 - Math.max(0, prevOilC - 60) * 0.0055);
  const pumpCapacity =
    config.coolingOiling.oilPump === 'dry_sump'
      ? 1.32
      : config.coolingOiling.oilPump === 'high_volume'
        ? 1.16
        : 1.0;
  const oilStarveFactor =
    effectiveOilLevel <= 5
      ? 0.0
      : effectiveOilLevel < 35
        ? (effectiveOilLevel - 5) / 30
        : 1.0;
  const bearingBleed = 0.22 + 0.78 * (damage.bearings / 100);

  const rawOilPsi =
    rpm > 120
      ? (14 + 54 * Math.min(1.25, rpm / 4500)) *
        baseViscFactor *
        tempThinning *
        pumpCapacity *
        oilStarveFactor *
        bearingBleed
      : 0;
  const oilPressurePsi = Math.min(115, Math.max(0, rawOilPsi));

  // Cooling & Oil Temperatures (remember combustion generates heat even during brief limiter cuts via friction/pumping)
  const heatLoadKw = running
    ? 14 +
      (Math.max(0, indicatedTorqueNm) * (rpm / 9549)) * 0.72 +
      (frictionTorqueNm * (rpm / 9549)) * 0.95 +
      (knockIntensity * 35) +
      (specs.isRotary ? 18 : 0)
    : 0;

  const radCoolingCap = faults.coolingDisabled
    ? (damage.headGasket < 50 ? 0.85 : 1.55)
    : (config.coolingOiling.radiatorSize === 'aluminum_race'
        ? 115
        : config.coolingOiling.radiatorSize === 'standard'
          ? 76
          : 46) *
      (config.coolingOiling.coolingFan === 'electric_dual' ? 1.22 : 0.92) *
      (0.45 + 0.55 * (damage.headGasket / 100));

  const coolantTargetEq = Math.min(
    172,
    24 +
      (heatLoadKw / Math.max(2.0, radCoolingCap)) * 96 +
      (damage.headGasket < 35 ? 36 : 0)
  );

  // Thermostat keeps normal operating coolant near 88-93C
  const thermostatFloor = running ? 87 : 25;
  const finalCoolantTarget =
    coolantTargetEq < thermostatFloor && !faults.coolingDisabled
      ? Math.min(92, thermostatFloor + (coolantTargetEq - 24) * 0.15)
      : coolantTargetEq;

  const thermalMassRate = faults.coolingDisabled ? 0.095 : 0.045;
  const coolantTempC =
    prevCoolantC + (finalCoolantTarget - prevCoolantC) * Math.min(1, dt * thermalMassRate);

  const oilCoolerCap = config.coolingOiling.oilCooler ? 1.38 : 0.95;
  const targetOilC =
    24 +
    (coolantTempC - 24) * 0.98 +
    (rpm / 8000) * (24 / oilCoolerCap) +
    (effectiveOilLevel < 30 ? 32 : 0);
  const oilTempC = prevOilC + (targetOilC - prevOilC) * Math.min(1, dt * 0.032);

  // Smoke & Steam signals
  const exhaustSmokeBlack =
    running && afr < 11.4 ? Math.min(1, (11.4 - afr) * 0.45) : 0;
  const exhaustSmokeBlue =
    running &&
    (meltedCount > 0 ||
      damage.pistons < 65 ||
      damage.turbo < 45 ||
      damagedCylCount > 0)
      ? Math.min(
          1,
          meltedCount * 0.35 +
            (100 - damage.pistons) * 0.01 +
            (100 - damage.turbo) * 0.012
        )
      : 0;
  const exhaustSmokeWhite =
    running && damage.headGasket < 55
      ? Math.min(1, (55 - damage.headGasket) / 45)
      : 0;
  const engineBaySteam =
    coolantTempC > 108 ? Math.min(1, (coolantTempC - 108) / 20) : 0;

  return {
    indicatedTorqueNm,
    frictionTorqueNm,
    netEngineTorqueNm,
    afr,
    peakCylinderPressureBar,
    knockIntensity,
    knockPingPulse,
    egtC,
    coolantTempC,
    oilTempC,
    oilPressurePsi,
    flameIntensity,
    backfirePulse,
    exhaustSmokeBlack,
    exhaustSmokeBlue,
    exhaustSmokeWhite,
    engineBaySteam,
  };
}
