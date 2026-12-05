import type {
  CylinderGeometrySpec,
  DerivedEngineSpecs,
  EngineConfig,
  EngineLayout,
} from '../types';

export function isRotaryLayout(layout: EngineLayout): boolean {
  return layout === 'R2' || layout === 'R3' || layout === 'R4';
}

export function layoutUnitCount(layout: EngineLayout): number {
  switch (layout) {
    case 'I1':
      return 1;
    case 'I2':
    case 'R2':
      return 2;
    case 'I3':
    case 'R3':
      return 3;
    case 'I4':
    case 'F4':
    case 'R4':
      return 4;
    case 'I5':
      return 5;
    case 'I6':
    case 'V6':
    case 'F6':
      return 6;
    case 'V8':
      return 8;
    case 'V10':
      return 10;
    case 'V12':
      return 12;
    case 'V16':
    case 'W16':
      return 16;
  }
}

export function defaultVAngleForLayout(layout: EngineLayout): number {
  switch (layout) {
    case 'V6':
      return 60;
    case 'V8':
    case 'V16':
    case 'W16':
      return 90;
    case 'V10':
      return 90;
    case 'V12':
      return 60;
    case 'F4':
    case 'F6':
      return 180;
    default:
      return 0;
  }
}

function norm360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function buildCylinderSpecs(config: EngineConfig): {
  cylinders: CylinderGeometrySpec[];
  bankCount: number;
  imbalanceFactor: number;
} {
  const { layout, vAngleDeg, crankPlane, boreMm } = config.architecture;
  const borePitchM = Math.max(0.088, (boreMm / 1000) * 1.18);

  if (isRotaryLayout(layout)) {
    const count = layoutUnitCount(layout);
    const rotorWidthPitch = Math.max(0.095, (config.architecture.strokeMm / 1000) * 1.32);
    const phases =
      count === 2 ? [0, 180] : count === 3 ? [0, 240, 120] : [0, 180, 90, 270];
    const cylinders: CylinderGeometrySpec[] = phases.map((phase, idx) => ({
      index: idx,
      bankIndex: 0,
      bankAngleRad: 0,
      zOffset: (idx - (count - 1) / 2) * rotorWidthPitch,
      xOffset: 0,
      crankThrowDeg: phase,
      firingPhaseDeg: phase,
    }));
    const imbalanceFactor = count === 2 ? 0.14 : count === 3 ? 0.06 : 0.04;
    return { cylinders, bankCount: 1, imbalanceFactor };
  }

  // Inline engines
  if (
    layout === 'I1' ||
    layout === 'I2' ||
    layout === 'I3' ||
    layout === 'I4' ||
    layout === 'I5' ||
    layout === 'I6'
  ) {
    const count = layoutUnitCount(layout);
    let firingPhases: number[] = [0];
    let imbalance = 0.2;

    if (layout === 'I1') {
      firingPhases = [0];
      imbalance = 0.92;
    } else if (layout === 'I2') {
      if (crankPlane === 'crossplane') {
        // 270 deg parallel twin cadence
        firingPhases = [0, 270];
        imbalance = 0.56;
      } else {
        // 180 deg twin
        firingPhases = [0, 180];
        imbalance = 0.62;
      }
    } else if (layout === 'I3') {
      firingPhases = [0, 240, 480];
      imbalance = 0.34;
    } else if (layout === 'I4') {
      // Firing order 1-3-4-2
      firingPhases = [0, 540, 180, 360];
      imbalance = 0.28;
    } else if (layout === 'I5') {
      // Firing order 1-2-4-5-3
      firingPhases = [0, 144, 576, 288, 432];
      imbalance = 0.16;
    } else if (layout === 'I6') {
      // Firing order 1-5-3-6-2-4 (inherently balanced)
      firingPhases = [0, 480, 240, 600, 120, 360];
      imbalance = 0.05;
    }

    const cylinders: CylinderGeometrySpec[] = firingPhases.map((fireDeg, idx) => ({
      index: idx,
      bankIndex: 0,
      bankAngleRad: 0,
      zOffset: (idx - (count - 1) / 2) * borePitchM,
      xOffset: 0,
      crankThrowDeg: norm360(0 - fireDeg),
      firingPhaseDeg: fireDeg,
    }));
    return { cylinders, bankCount: 1, imbalanceFactor: imbalance };
  }

  // W16: 4 staggered banks (VR left outer/inner + VR right inner/outer)
  if (layout === 'W16') {
    const halfV = ((vAngleDeg > 0 ? vAngleDeg : 90) * Math.PI) / 360;
    const vrSpread = (15 * Math.PI) / 180;
    const bankAngles = [
      -(halfV + vrSpread * 0.5),
      -(halfV - vrSpread * 0.5),
      halfV - vrSpread * 0.5,
      halfV + vrSpread * 0.5,
    ];
    // 4 cylinders per row, staggered axially
    const cylinders: CylinderGeometrySpec[] = [];
    // Even 45 deg firing across 16 cylinders
    const rowOrder = [0, 2, 1, 3];
    let fireIdx = 0;
    const firingTable = new Array<number>(16).fill(0);
    for (let pin = 0; pin < 4; pin++) {
      for (const bank of rowOrder) {
        const cylIndex = pin * 4 + bank;
        firingTable[cylIndex] = fireIdx * 45;
        fireIdx++;
      }
    }
    for (let pin = 0; pin < 4; pin++) {
      for (let bank = 0; bank < 4; bank++) {
        const idx = pin * 4 + bank;
        const bankAngleRad = bankAngles[bank];
        const bankAngleDeg = (bankAngleRad * 180) / Math.PI;
        const axialStagger = (bank % 2 === 0 ? -0.14 : 0.14) * borePitchM;
        const sideStagger = (bank === 1 || bank === 2 ? 0.014 : 0.022) * (bank < 2 ? -1 : 1);
        const fireDeg = firingTable[idx];
        cylinders.push({
          index: idx,
          bankIndex: bank,
          bankAngleRad,
          zOffset: (pin - 1.5) * borePitchM * 1.18 + axialStagger,
          xOffset: sideStagger,
          crankThrowDeg: norm360(bankAngleDeg - fireDeg),
          firingPhaseDeg: fireDeg,
        });
      }
    }
    return { cylinders, bankCount: 4, imbalanceFactor: 0.05 };
  }

  // Two-bank V and Flat/Boxer engines (V6, V8, V10, V12, V16, F4, F6)
  const count = layoutUnitCount(layout);
  const perBank = count / 2;
  const effectiveDeg =
    layout === 'F4' || layout === 'F6'
      ? 180
      : vAngleDeg > 10
        ? vAngleDeg
        : defaultVAngleForLayout(layout);
  const halfAngleDeg = effectiveDeg / 2;
  const bank0Deg = -halfAngleDeg;
  const bank1Deg = halfAngleDeg;
  const bank0Rad = (bank0Deg * Math.PI) / 180;
  const bank1Rad = (bank1Deg * 180) / Math.PI;

  // Firing schedule: interleaved [left0, right0, left1, right1, ...]
  let firingPairs: Array<[number, number]> = [];
  let imbalance = 0.12;

  if (layout === 'F4') {
    // Boxer 1-3-2-4
    firingPairs = [
      [0, 360],
      [180, 540],
    ];
    imbalance = 0.22;
  } else if (layout === 'F6') {
    firingPairs = [
      [0, 120],
      [240, 360],
      [480, 600],
    ];
    imbalance = 0.06;
  } else if (layout === 'V6') {
    firingPairs = [
      [0, 120],
      [240, 360],
      [480, 600],
    ];
    imbalance = 0.18;
  } else if (layout === 'V8') {
    if (crankPlane === 'crossplane') {
      // 90 deg crossplane muscle V8 (uneven per-bank pulse, smooth 90 deg overall)
      firingPairs = [
        [0, 90],
        [540, 270],
        [180, 450],
        [360, 630],
      ];
      imbalance = 0.15;
    } else {
      // 180 deg flatplane exotic V8 (left-right-left-right strictly alternating)
      firingPairs = [
        [0, 90],
        [360, 450],
        [540, 630],
        [180, 270],
      ];
      imbalance = 0.25;
    }
  } else if (layout === 'V10') {
    firingPairs = [
      [0, 72],
      [432, 504],
      [144, 216],
      [576, 648],
      [288, 360],
    ];
    imbalance = 0.12;
  } else if (layout === 'V12') {
    firingPairs = [
      [0, 60],
      [480, 540],
      [240, 300],
      [600, 660],
      [120, 180],
      [360, 420],
    ];
    imbalance = 0.04;
  } else if (layout === 'V16') {
    firingPairs = [
      [0, 45],
      [360, 405],
      [180, 225],
      [540, 585],
      [90, 135],
      [450, 495],
      [270, 315],
      [630, 675],
    ];
    imbalance = 0.04;
  }

  const cylinders: CylinderGeometrySpec[] = [];
  const bankStagger = borePitchM * 0.22;
  for (let p = 0; p < perBank; p++) {
    const baseZ = (p - (perBank - 1) / 2) * borePitchM;
    const [fireL, fireR] = firingPairs[p];
    cylinders.push({
      index: p * 2,
      bankIndex: 0,
      bankAngleRad: bank0Rad,
      zOffset: baseZ - bankStagger * 0.5,
      xOffset: 0,
      crankThrowDeg: norm360(bank0Deg - fireL),
      firingPhaseDeg: fireL,
    });
    cylinders.push({
      index: p * 2 + 1,
      bankIndex: 1,
      bankAngleRad: bank1Rad,
      zOffset: baseZ + bankStagger * 0.5,
      xOffset: 0,
      crankThrowDeg: norm360(bank1Deg - fireR),
      firingPhaseDeg: fireR,
    });
  }

  return { cylinders, bankCount: 2, imbalanceFactor: imbalance };
}

export function getEngineGeometry(config: EngineConfig): DerivedEngineSpecs {
  const { layout, boreMm, strokeMm, rodLengthMm } = config.architecture;
  const isRotary = isRotaryLayout(layout);
  const unitCount = layoutUnitCount(layout);
  const { cylinders, bankCount, imbalanceFactor } = buildCylinderSpecs(config);

  let displacementCc = 0;
  if (isRotary) {
    // Wankel chamber swept volume: V_s = 3 * sqrt(3) * e * R * W
    const eMm = boreMm * 0.174;
    const rMm = boreMm * 1.22;
    const wMm = strokeMm;
    const singleRotorCc = (3 * Math.sqrt(3) * eMm * rMm * wMm) / 1000;
    displacementCc = Math.round(singleRotorCc * unitCount);
  } else {
    const boreCm = boreMm / 10;
    const strokeCm = strokeMm / 10;
    const singleCylCc = Math.PI * (boreCm * 0.5) * (boreCm * 0.5) * strokeCm;
    displacementCc = Math.round(singleCylCc * unitCount);
  }

  const displacementL = Number((displacementCc / 1000).toFixed(2));
  const rodStrokeRatio = Number((rodLengthMm / Math.max(1, strokeMm)).toFixed(2));

  // Reciprocating mass per piston+pin+small-end (kg)
  const pistonMatFactor =
    config.bottomEnd.pistons === 'forged_2618'
      ? 0.92
      : config.bottomEnd.pistons === 'hypereutectic'
        ? 0.96
        : 1.04;
  const rodMatMassFactor =
    config.bottomEnd.conrods === 'titanium_i_beam'
      ? 0.72
      : config.bottomEnd.conrods === 'forged_h_beam'
        ? 0.96
        : config.bottomEnd.conrods === 'powdered_metal'
          ? 0.94
          : 1.05;
  const basePistonKg = 0.28 * Math.pow(boreMm / 86, 2.2) * pistonMatFactor;
  const baseRodSmallEndKg = 0.17 * (rodLengthMm / 140) * rodMatMassFactor;
  const reciprocatingMassKg = isRotary ? 0.55 : basePistonKg + baseRodSmallEndKg;

  // Rotational inertia (flywheel + crank + rotating rods + displacement coupling)
  const crankInertia =
    0.075 *
    (unitCount / 4) *
    (config.bottomEnd.crankshaft === 'billet_steel'
      ? 0.85
      : config.bottomEnd.crankshaft === 'forged_steel'
        ? 0.93
        : 1.0) *
    Math.pow(strokeMm / 85, 1.45);
  const flywheelInertia = 0.025 * config.bottomEnd.flywheelWeightKg;
  const couplingInertia = isRotary
    ? 0.035 * unitCount * 0.5
    : 0.028 * Math.pow(displacementL, 0.92);
  const rotationalInertiaKgM2 = Math.max(0.045, crankInertia + flywheelInertia + couplingInertia);

  // Structural limits
  let valveFloatRpm = 7600;
  if (isRotary) {
    valveFloatRpm =
      config.valvetrain.apexSeals === 'ceramic_3mm'
        ? 11900
        : config.valvetrain.apexSeals === 'carbon_race'
          ? 10600
          : 9100;
  } else {
    const springBase =
      config.valvetrain.valveSprings === 'titanium_pneumatic'
        ? 11600
        : config.valvetrain.valveSprings === 'stiff_dual'
          ? 9300
          : 7400;
    const headModifier =
      config.valvetrain.headType === 'ohv_pushrod'
        ? 0.82
        : config.valvetrain.headType === 'sohc'
          ? 0.94
          : 1.0;
    valveFloatRpm = Math.round(springBase * headModifier);
  }

  const rodMaxLoadKn =
    config.bottomEnd.conrods === 'titanium_i_beam'
      ? 88
      : config.bottomEnd.conrods === 'forged_h_beam'
        ? 72
        : config.bottomEnd.conrods === 'powdered_metal'
          ? 40
          : 27;

  const pistonMaxPressureBar =
    config.bottomEnd.pistons === 'forged_2618'
      ? 185
      : config.bottomEnd.pistons === 'hypereutectic'
        ? 122
        : 92;

  const gasketMaxPressureBar =
    config.valvetrain.headGasket === 'copper_oringed'
      ? 205
      : config.valvetrain.headGasket === 'mls_steel'
        ? 150
        : 96;

  // Mean piston speed safe cap ~23.5 m/s -> rpm = 23.5 / (2 * strokeM / 60)
  const strokeM = strokeMm / 1000;
  const pistonSpeedSafeRpm = isRotary
    ? 12000
    : Math.round((23.5 * 60) / (2 * Math.max(0.04, strokeM)));

  // Rod tensile limit safe RPM (at 85% rodMaxLoadKn)
  const crankRadiusM = strokeM * 0.5;
  const rodRatioInv = crankRadiusM / Math.max(0.08, rodLengthMm / 1000);
  const safeForceN = rodMaxLoadKn * 0.85 * 1000;
  const omegaSafe = Math.sqrt(
    safeForceN / Math.max(0.15, reciprocatingMassKg * crankRadiusM * (1 + rodRatioInv))
  );
  const rodSafeRpm = isRotary ? 12000 : Math.round((omegaSafe * 60) / (2 * Math.PI));

  const safeRedlineRpm = Math.max(
    4500,
    Math.min(12200, Math.min(valveFloatRpm - 350, pistonSpeedSafeRpm, rodSafeRpm))
  );

  const asp = config.induction.aspiration;
  const hasTurbo =
    asp === 'single_turbo' ||
    asp === 'twin_turbo' ||
    asp === 'quad_turbo' ||
    asp === 'twincharged';
  const turboCount: 0 | 1 | 2 | 4 =
    asp === 'quad_turbo'
      ? 4
      : asp === 'twin_turbo'
        ? 2
        : asp === 'single_turbo' || asp === 'twincharged'
          ? 1
          : 0;
  const hasSupercharger =
    asp === 'supercharger_roots' ||
    asp === 'supercharger_twin_screw' ||
    asp === 'supercharger_centrifugal' ||
    asp === 'twincharged';

  return {
    isRotary,
    unitCount,
    bankCount,
    firesPerRev: isRotary ? unitCount : unitCount / 2,
    displacementCc,
    displacementL,
    rodStrokeRatio,
    reciprocatingMassKg,
    rotationalInertiaKgM2,
    imbalanceFactor,
    valveFloatRpm,
    rodMaxLoadKn,
    pistonMaxPressureBar,
    gasketMaxPressureBar,
    safeRedlineRpm,
    turboCount,
    hasTurbo,
    hasSupercharger,
    cylinders,
  };
}

export function computePistonRodTensionKn(specs: DerivedEngineSpecs, strokeMm: number, rodLengthMm: number, rpm: number): number {
  if (specs.isRotary) {
    // Eccentric rotor inertia load scales quadratically
    const omega = (rpm * 2 * Math.PI) / 60;
    return (0.00008 * omega * omega) / 1000;
  }
  const omega = (rpm * 2 * Math.PI) / 60;
  const r = (strokeMm / 1000) * 0.5;
  const l = Math.max(0.08, rodLengthMm / 1000);
  const forceN = specs.reciprocatingMassKg * r * omega * omega * (1 + r / l);
  return forceN / 1000;
}

export function computeMeanPistonSpeedMs(isRotary: boolean, strokeMm: number, rpm: number): number {
  if (isRotary) {
    // Apex seal sliding velocity approximation
    return (rpm / 60) * 0.0021 * strokeMm;
  }
  return 2 * (strokeMm / 1000) * (rpm / 60);
}
