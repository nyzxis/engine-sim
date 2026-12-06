import type {
  DerivedEngineSpecs,
  EngineConfig,
  FaultInjectionState,
  MufflerBrand,
} from '../types';

export interface InductionExhaustState {
  turboRpm: number;
  turboBoostPsi: number;
  superchargerRpm: number;
  superchargerBoostPsi: number;
  totalBoostPsi: number;
  vacuumInHg: number;
  iatC: number;
  backpressurePsi: number;
  volumetricEfficiency: number;
  scParasiticTorqueNm: number;
  bovWhooshPulse: number;
  surgeFlutterPulse: number;
  surgeOscillation: number;
  bovArmed?: boolean;
}

export function computeExhaustBackpressurePsi(
  config: EngineConfig,
  specs: DerivedEngineSpecs,
  massFlowGps: number
): number {
  // Cross-sectional pipe area relative to flow demand
  const pipeRadiusCm = (config.exhaust.pipeDiameterIn * 2.54) * 0.5;
  const areaCm2 = Math.PI * pipeRadiusCm * pipeRadiusCm;
  // Dual/quad downstream pipes ease restriction slightly after collector
  const layoutMultiplier =
    config.exhaust.exhaustLayout === 'quad_exit'
      ? 1.35
      : config.exhaust.exhaustLayout === 'dual_exit'
        ? 1.22
        : config.exhaust.exhaustLayout === 'side_exit_hood_dump'
          ? 1.45
          : 1.0;
  const effectiveArea = areaCm2 * layoutMultiplier;

  const headerFactor =
    config.exhaust.headerType === 'cast_log'
      ? 1.38
      : config.exhaust.headerType === 'shorty_tubular'
        ? 1.12
        : config.exhaust.headerType === 'unequal_length'
          ? 1.15
          : 0.92;

  const catFactor =
    config.exhaust.catalyticConverter === 'stock_cat'
      ? 1.45
      : config.exhaust.catalyticConverter === 'high_flow_cat'
        ? 1.14
        : 1.0;

  const resFactor = config.exhaust.resonator === 'helmholtz_resonator' ? 1.04 : 1.0;

  const brandFactors: Record<MufflerBrand, number> = {
    oem: 1.42,
    borla: 1.12,
    akrapovic: 1.04,
    yoshimura: 1.04,
    hks: 1.03,
    tomei: 0.99,
    straight_pipe: 0.95,
  };
  const mufflerFactor = config.exhaust.mufflerBrand
    ? brandFactors[config.exhaust.mufflerBrand]
    : config.exhaust.muffler === 'chambered_quiet'
      ? 1.42
      : config.exhaust.muffler === 'turbo_flow'
        ? 1.16
        : config.exhaust.muffler === 'straight_through_cannon'
          ? 1.05
          : 0.96;

  const turbineFactor = specs.hasTurbo
    ? (1.05 / Math.max(0.45, config.induction.turbo.turbineAR)) *
      (specs.turboCount === 4 ? 0.82 : specs.turboCount === 2 ? 0.9 : 1.0)
    : 1.0;

  const normalizedFlow = massFlowGps / Math.max(12, effectiveArea * 3.8);
  const rawPsi =
    normalizedFlow *
    normalizedFlow *
    2.4 *
    headerFactor *
    catFactor *
    resFactor *
    mufflerFactor *
    turbineFactor;

  return Math.min(38, Math.max(0.05, rawPsi));
}

export function computeVolumetricEfficiency(
  config: EngineConfig,
  specs: DerivedEngineSpecs,
  rpm: number,
  backpressurePsi: number
): number {
  let peakRpm = 5600;
  let peakVe = 0.92;
  let bandwidth = 2800;

  if (specs.isRotary) {
    switch (config.valvetrain.rotaryPorting) {
      case 'stock_side':
        peakRpm = 6200;
        peakVe = 0.86;
        bandwidth = 2500;
        break;
      case 'street_port':
        peakRpm = 7400;
        peakVe = 0.94;
        bandwidth = 2700;
        break;
      case 'bridge_port':
        peakRpm = 8400;
        peakVe = 1.02;
        bandwidth = 2600;
        break;
      case 'peripheral_port':
        peakRpm = 9400;
        peakVe = 1.1;
        bandwidth = 2700;
        break;
    }
  } else {
    switch (config.valvetrain.camProfile) {
      case 'economy':
        peakRpm = 4200;
        peakVe = 0.86;
        bandwidth = 2300;
        break;
      case 'street':
        peakRpm = 5600;
        peakVe = 0.93;
        bandwidth = 2700;
        break;
      case 'sport':
        peakRpm = 6700;
        peakVe = 1.0;
        bandwidth = 2800;
        break;
      case 'race_high_lift':
        peakRpm = 8100;
        peakVe = 1.08;
        bandwidth = 2850;
        break;
    }

    if (config.valvetrain.headType === 'ohv_pushrod') {
      peakRpm *= 0.84;
      peakVe *= 0.92;
    } else if (config.valvetrain.headType === 'sohc') {
      peakRpm *= 0.93;
      peakVe *= 0.96;
    }

    if (config.valvetrain.valvesPerCylinder === 4) {
      peakVe *= 1.06;
      peakRpm += 350;
    } else {
      peakVe *= 0.95;
    }

    if (config.valvetrain.vvtEnabled) {
      bandwidth *= 1.32;
      peakVe += 0.025;
    }
  }

  // Intake manifold shaping
  if (config.induction.intakeManifold === 'itb') {
    peakRpm += 550;
    peakVe += 0.05;
  } else if (config.induction.intakeManifold === 'plenum_long') {
    peakRpm -= 450;
    bandwidth *= 1.08;
  } else {
    peakRpm += 200;
  }

  // Long tube equal headers scavenge better at peak
  if (config.exhaust.headerType === 'long_tube_equal') {
    peakVe += 0.04;
  } else if (config.exhaust.headerType === 'cast_log') {
    peakVe -= 0.04;
  }

  const dist = (rpm - peakRpm) / bandwidth;
  let ve = peakVe * Math.exp(-0.5 * dist * dist * 0.82);

  // Maintain usable low-RPM volumetric efficiency floor
  const lowEndFloor = config.valvetrain.vvtEnabled ? 0.68 : 0.6;
  if (rpm < peakRpm) {
    const lowBlend = Math.max(0, Math.min(1, rpm / peakRpm));
    ve = Math.max(ve, lowEndFloor + (peakVe - lowEndFloor) * Math.pow(lowBlend, 0.72) * 0.88);
  }

  // Exhaust backpressure pumping/scavenging penalty
  const backpressurePenalty = Math.min(0.32, backpressurePsi * 0.011);
  ve = Math.max(0.28, ve - backpressurePenalty);

  // Valve float choke above spring limit
  if (rpm > specs.valveFloatRpm) {
    const over = (rpm - specs.valveFloatRpm) / 1400;
    ve *= Math.max(0.35, 1 - over * 0.55);
  }

  return Math.min(1.22, Math.max(0.25, ve));
}

export function stepInductionAndExhaust(
  prev: InductionExhaustState,
  config: EngineConfig,
  specs: DerivedEngineSpecs,
  faults: FaultInjectionState,
  rpm: number,
  throttle: number,
  prevThrottle: number,
  turboHealth: number,
  scHealth: number,
  egtC: number,
  antiLagActive: boolean,
  dt: number
): InductionExhaustState {
  const effectiveThrottle = Math.max(0.03, throttle);

  // First approximate exhaust flow using previous boost
  const boostRatioPrev = Math.max(0.35, 1 + prev.totalBoostPsi / 14.7);
  const approxAirLps =
    (specs.displacementL * (rpm / 60) * (specs.isRotary ? 1.0 : 0.5)) *
    prev.volumetricEfficiency *
    boostRatioPrev *
    (0.2 + 0.8 * effectiveThrottle);
  const approxMassGps = Math.max(2, approxAirLps * 1.18);

  const backpressurePsi = computeExhaustBackpressurePsi(config, specs, approxMassGps);
  const ve = computeVolumetricEfficiency(config, specs, rpm, backpressurePsi);

  // --- Supercharger computation ---
  let superchargerRpm = 0;
  let superchargerBoostPsi = 0;
  let scParasiticTorqueNm = 0;

  if (specs.hasSupercharger && scHealth > 2) {
    const scType =
      config.induction.aspiration === 'supercharger_roots'
        ? 'roots'
        : config.induction.aspiration === 'supercharger_twin_screw'
          ? 'twin_screw'
          : config.induction.aspiration === 'supercharger_centrifugal'
            ? 'centrifugal'
            : config.induction.supercharger.type;

    const pulley = config.induction.supercharger.pulleyRatio;
    superchargerRpm = rpm * pulley;
    const scHealthFactor = Math.max(0.15, scHealth / 100);
    const displacementFactor = Math.min(1.4, Math.max(0.7, Math.pow(3.0 / specs.displacementL, 0.25)));

    let rawScPsi = 0;
    if (scType === 'roots') {
      rawScPsi = 5.8 * (pulley - 0.82) * Math.min(1.18, rpm / 2000 + 0.42) * displacementFactor;
    } else if (scType === 'twin_screw') {
      rawScPsi = 6.8 * (pulley - 0.8) * Math.min(1.24, rpm / 1900 + 0.42) * displacementFactor;
    } else {
      // Centrifugal boost scales quadratically with shaft speed
      const norm = (rpm * pulley) / 14000;
      rawScPsi = 18.5 * norm * norm * displacementFactor;
    }

    // Bypass valve bleeds boost off-throttle
    const bypassGate = config.induction.supercharger.bypassValve
      ? Math.max(0, Math.min(1, (throttle - 0.12) / 0.35))
      : Math.max(0.25, effectiveThrottle);

    // In twincharged mode with bypass valve, progressively blend bypass as turbo takes over
    let twinchargeHandover = 1.0;
    if (config.induction.aspiration === 'twincharged' && config.induction.supercharger.bypassValve) {
      const rpmFade = Math.max(0.28, 1 - Math.max(0, (rpm - 4500) / 4200));
      const turboHandover = Math.max(0.28, 1 - Math.max(0, (prev.turboBoostPsi - 10) / 16));
      twinchargeHandover = Math.min(rpmFade, turboHandover);
    }

    superchargerBoostPsi = Math.max(0, rawScPsi * bypassGate * scHealthFactor * twinchargeHandover);

    // Real parasitic crank power draw
    const parasiticHp =
      (superchargerBoostPsi * specs.displacementL * (rpm / 5000) * (scType === 'roots' ? 1.35 : 1.05)) *
      (0.45 + 0.55 * bypassGate);
    scParasiticTorqueNm = rpm > 100 ? (parasiticHp * 7127) / Math.max(400, rpm) : 0;
  }

  // --- Turbocharger computation ---
  let turboRpm = prev.turboRpm;
  let turboBoostPsi = 0;
  let bovWhooshPulse = 0;
  let surgeFlutterPulse = 0;
  let surgeOscillation = prev.surgeOscillation * Math.exp(-dt * 4);
  let bovArmed = prev.bovArmed ?? false;

  if (specs.hasTurbo && turboHealth > 3) {
    const turboSize = config.induction.turbo.sizeMm;
    const ar = config.induction.turbo.turbineAR;
    const turboCount = Math.max(1, specs.turboCount);
    const perTurboFlow = approxMassGps / turboCount;
    const inertiaFactor = Math.pow(turboSize / 62, 2.2) * (0.65 + 0.5 * ar);
    const enthalpyFactor = Math.max(0.4, (egtC + 273) / 900);

    // Exhaust drive energy
    const spoolThreshold = 14 * Math.pow(turboSize / 60, 1.35) * (0.7 + 0.4 * ar);
    const antiLagBoost = antiLagActive ? 45 * (rpm / 3500) : 0;
    const flowRatio = Math.max(0, (perTurboFlow * enthalpyFactor + antiLagBoost) / spoolThreshold);

    const targetTurboRpm = Math.min(
      235000,
      Math.pow(flowRatio, 0.86) * 145000 * (0.7 + 0.3 * effectiveThrottle)
    );

    const wastegateLimit = faults.wastegateStuckClosed
      ? 62
      : config.induction.turbo.wastegateTargetPsi;

    const spoolRate = (targetTurboRpm > turboRpm ? 4.2 : 2.3) / Math.max(0.45, inertiaFactor);
    turboRpm += (targetTurboRpm - turboRpm) * Math.min(1, dt * spoolRate);
    turboRpm = Math.max(0, Math.min(240000, turboRpm));

    const maxFlowFromSize = (turboSize / 58) * 16.5;
    const rawTurboPsi = Math.max(0, Math.pow(turboRpm / 112000, 2.15) * maxFlowFromSize - 1.5);

    const healthScale = Math.max(0.15, turboHealth / 100);
    const uncappedPsi = rawTurboPsi * healthScale;
    const gatedPsi = Math.min(wastegateLimit, uncappedPsi);

    // Wastegate gently holds shaft speed near target unless stuck closed
    if (!faults.wastegateStuckClosed && uncappedPsi > wastegateLimit) {
      const targetAtWg = Math.pow((wastegateLimit + 1.5) / maxFlowFromSize, 1 / 2.15) * 112000;
      turboRpm += (targetAtWg - turboRpm) * Math.min(1, dt * 8);
    }

    if (throttle > 0.35 && prev.turboBoostPsi > 4.5) {
      bovArmed = true;
    }

    // Throttle-lift BOV / Compressor Surge detection (rate-aware for smooth pedal/plenum close)
    const closeRate = (prevThrottle - throttle) / Math.max(0.0001, dt);
    const throttleDropped =
      (prevThrottle - throttle > 0.25 || closeRate > 1.8) && throttle < 0.26;
    if (throttleDropped && bovArmed && prev.turboBoostPsi > 4.5) {
      bovArmed = false;
      if (config.induction.turbo.bovType === 'atmospheric_whoosh') {
        bovWhooshPulse = Math.min(1, prev.turboBoostPsi / 22);
        turboRpm *= 0.86;
      } else if (config.induction.turbo.bovType === 'recirculating') {
        bovWhooshPulse = Math.min(0.4, prev.turboBoostPsi / 35);
        turboRpm *= 0.89;
      } else {
        // No BOV -> compressor surge flutter ("stututu")
        surgeFlutterPulse = Math.min(1, prev.turboBoostPsi / 18);
        surgeOscillation = 1.0;
        turboRpm *= 0.78;
      }
    }

    const surgeRipple = surgeOscillation > 0.05 ? Math.sin(performance.now() * 0.08) * surgeOscillation * 3.5 : 0;
    turboBoostPsi = Math.max(0, gatedPsi * (0.35 + 0.65 * effectiveThrottle) + surgeRipple);
  } else {
    turboRpm = Math.max(0, turboRpm * Math.exp(-dt * 4));
  }

  // --- Compound Boost & Intake Manifold Pressure ---
  const prTurbo = 1 + turboBoostPsi / 14.7;
  const prSc = 1 + superchargerBoostPsi / 14.7;
  let totalBoostPsi = (prTurbo * prSc - 1) * 14.7;

  // Throttle plate vacuum when closed at high RPM (NA or bypassed FI)
  let vacuumInHg = 0;
  if (throttle < 0.28 && totalBoostPsi < 1.2 && rpm > 450) {
    const closedness = 1 - throttle / 0.28;
    const vacPsi = Math.min(10.8, 3.5 + (rpm / 5000) * 6.5) * closedness;
    totalBoostPsi = Math.min(totalBoostPsi, -vacPsi * 0.45);
    vacuumInHg = vacPsi * 2.036;
  }

  // --- Charge Heating & Intercooler IAT ---
  const ambientC = 24;
  const positiveBoost = Math.max(0, totalBoostPsi);
  const compressorEfficiencyPenalty =
    config.induction.aspiration === 'twincharged'
      ? 1.18
      : config.induction.aspiration === 'supercharger_roots'
        ? 1.28
        : 1.0;
  const rawChargeHeatC = positiveBoost * 6.2 * compressorEfficiencyPenalty;
  const icEffectiveness =
    config.induction.intercooler === 'water_to_air'
      ? 0.88
      : config.induction.intercooler === 'front_mount_large'
        ? 0.78
        : config.induction.intercooler === 'top_mount'
          ? 0.56
          : 0.0;

  const targetIatC = ambientC + rawChargeHeatC * (1 - icEffectiveness) + (rpm > 100 ? 6 : 0);
  const iatC = prev.iatC + (targetIatC - prev.iatC) * Math.min(1, dt * 1.4);

  return {
    turboRpm,
    turboBoostPsi,
    superchargerRpm,
    superchargerBoostPsi,
    totalBoostPsi,
    vacuumInHg,
    iatC,
    backpressurePsi,
    volumetricEfficiency: ve,
    scParasiticTorqueNm,
    bovWhooshPulse,
    surgeFlutterPulse,
    surgeOscillation,
    bovArmed,
  };
}
