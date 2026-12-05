import type {
  CylinderStatus,
  DerivedEngineSpecs,
  DiagnosticEvent,
  DiagnosticSeverity,
  EngineConfig,
  EngineDamageState,
} from '../types';

export function createInitialDamageState(unitCount: number): EngineDamageState {
  return {
    bearings: 100,
    rods: 100,
    pistons: 100,
    valvetrain: 100,
    headGasket: 100,
    turbo: 100,
    supercharger: 100,
    cylinders: new Array<CylinderStatus>(unitCount).fill('intact'),
    seized: false,
    seizeReason: null,
    events: [],
  };
}

function pushEvent(
  damage: EngineDamageState,
  simTimeSec: number,
  rpm: number,
  severity: DiagnosticSeverity,
  code: string,
  title: string,
  detail: string
): void {
  // Avoid duplicate identical spam within 1.5s unless catastrophic
  const recent = damage.events.find(
    (e) => e.code === code && simTimeSec - e.timestampSec < 2.0
  );
  if (recent && severity !== 'catastrophic') return;

  const evt: DiagnosticEvent = {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestampSec: Number(simTimeSec.toFixed(2)),
    severity,
    code,
    title,
    detail,
    rpmAtEvent: Math.round(rpm),
  };
  damage.events = [evt, ...damage.events].slice(0, 60);
}

function pickIntactCylinder(cylinders: CylinderStatus[], preferNonKnock = false): number {
  const intact: number[] = [];
  const knocking: number[] = [];
  for (let i = 0; i < cylinders.length; i++) {
    if (cylinders[i] === 'intact') intact.push(i);
    else if (cylinders[i] === 'knocking') knocking.push(i);
  }
  if (!preferNonKnock && knocking.length > 0) {
    return knocking[0];
  }
  if (intact.length > 0) {
    return intact[intact.length - 1]; // Rear-most cylinders often run hottest / fail first
  }
  if (knocking.length > 0) return knocking[0];
  return -1;
}

export interface DamageStepResult {
  catastrophicCrunchPulse: number;
  rodKnockLevel: number;
  valveFloatActive: boolean;
}

export function stepDamageSystem(
  damage: EngineDamageState,
  config: EngineConfig,
  specs: DerivedEngineSpecs,
  simTimeSec: number,
  rpm: number,
  throttle: number,
  rodLoadKn: number,
  peakPressureBar: number,
  knockIntensity: number,
  oilPressurePsi: number,
  oilTempC: number,
  coolantTempC: number,
  turboRpm: number,
  surgeOscillation: number,
  dt: number
): DamageStepResult {
  if (damage.seized) {
    return {
      catastrophicCrunchPulse: 0,
      rodKnockLevel: 0,
      valveFloatActive: false,
    };
  }

  let catastrophicCrunchPulse = 0;
  const valveFloatActive = rpm > specs.valveFloatRpm;

  // 1. Over-Rev Valvetrain / Apex Seal Chatter
  if (valveFloatActive) {
    const overRpm = rpm - specs.valveFloatRpm;
    const rate = 4.0 + (overRpm / 400) * 14.0;
    damage.valvetrain = Math.max(0, damage.valvetrain - rate * dt);

    if (specs.isRotary) {
      pushEvent(
        damage,
        simTimeSec,
        rpm,
        'warn',
        'APEX_CHATTER',
        'Apex Seal Chatter (Over-Rev)',
        `Eccentric shaft exceeded ${specs.valveFloatRpm} RPM apex-seal chatter limit.`
      );
      if (damage.valvetrain < 70 || overRpm > 400) {
        const idx = pickIntactCylinder(damage.cylinders);
        if (idx >= 0) {
          damage.cylinders[idx] = 'apex_blown';
          catastrophicCrunchPulse = 0.9;
          pushEvent(
            damage,
            simTimeSec,
            rpm,
            'critical',
            'APEX_SEAL_BLOWN',
            `Rotor #${idx + 1} Apex Seal Blown`,
            `Sustained over-rev past ${Math.round(rpm)} RPM shattered apex seal on Rotor #${idx + 1}.`
          );
        }
      }
    } else {
      pushEvent(
        damage,
        simTimeSec,
        rpm,
        'warn',
        'VALVE_FLOAT',
        'Valvetrain Float Detected',
        `Engine RPM (${Math.round(rpm)}) exceeded ${config.valvetrain.valveSprings} spring float threshold (${specs.valveFloatRpm} RPM).`
      );

      if ((overRpm > 650 || damage.valvetrain < 30) && damage.valvetrain < 65) {
        const idx = pickIntactCylinder(damage.cylinders);
        if (idx >= 0) {
          damage.cylinders[idx] = 'bent_valve';
          damage.valvetrain = Math.max(0, damage.valvetrain - 22);
          catastrophicCrunchPulse = 0.85;
          pushEvent(
            damage,
            simTimeSec,
            rpm,
            'critical',
            'BENT_VALVE',
            `Cylinder #${idx + 1} Valve-to-Piston Contact`,
            `Extreme valve float at ${Math.round(rpm)} RPM caused piston-to-valve collision on Cylinder #${idx + 1}.`
          );
          if (overRpm > 1400) {
            damage.seized = true;
            damage.seizeReason = `Dropped valve locked Cylinder #${idx + 1} at ${Math.round(rpm)} RPM.`;
            catastrophicCrunchPulse = 1.0;
            pushEvent(
              damage,
              simTimeSec,
              rpm,
              'catastrophic',
              'SEIZED_DROPPED_VALVE',
              'ENGINE SEIZED — Dropped Valve Jam',
              damage.seizeReason
            );
            return { catastrophicCrunchPulse, rodKnockLevel: 0, valveFloatActive };
          }
        }
      }
    }
  }

  // 2. Rod Tensile Overload (Over-Rev) & Combustion Overpressure
  const rodStressRatio = rodLoadKn / Math.max(10, specs.rodMaxLoadKn);
  const pressureRodRatio = peakPressureBar / (specs.rodMaxLoadKn * 2.15);
  const effectiveRodStress = Math.max(rodStressRatio, pressureRodRatio);

  if (effectiveRodStress > 1.0) {
    const excess = effectiveRodStress - 1.0;
    damage.rods = Math.max(0, damage.rods - (8 + excess * 65) * dt);
    damage.bearings = Math.max(0, damage.bearings - (4 + excess * 25) * dt);

    if (damage.rods < 68) {
      const idx = pickIntactCylinder(damage.cylinders, true);
      if (idx >= 0 && damage.cylinders[idx] === 'intact') {
        damage.cylinders[idx] = 'knocking';
        pushEvent(
          damage,
          simTimeSec,
          rpm,
          'warn',
          'ROD_KNOCK',
          `Cylinder #${idx + 1} Rod Bearing Knock`,
          `Excessive ${specs.isRotary ? 'eccentric' : 'conrod'} load (${rodLoadKn.toFixed(1)} kN / ${peakPressureBar.toFixed(0)} bar) crushed rod bearing.`
        );
      }
    }

    if (damage.rods < 28 && !specs.isRotary) {
      const idx = pickIntactCylinder(damage.cylinders, false);
      if (idx >= 0 && damage.cylinders[idx] !== 'thrown_rod') {
        damage.cylinders[idx] = 'thrown_rod';
        damage.rods = Math.max(0, damage.rods - 26);
        catastrophicCrunchPulse = 1.0;
        pushEvent(
          damage,
          simTimeSec,
          rpm,
          'catastrophic',
          'THROWN_ROD',
          `THROWN CONNECTING ROD — Cylinder #${idx + 1}`,
          `Connecting rod snapped under ${rodLoadKn.toFixed(1)} kN load at ${Math.round(rpm)} RPM and punched through the block.`
        );

        const thrownCount = damage.cylinders.filter((c) => c === 'thrown_rod').length;
        if (thrownCount >= 2 || effectiveRodStress > 1.35 || damage.rods <= 2) {
          damage.seized = true;
          damage.seizeReason = `Thrown connecting rod on Cylinder #${idx + 1} jammed crankshaft at ${Math.round(rpm)} RPM.`;
          pushEvent(
            damage,
            simTimeSec,
            rpm,
            'catastrophic',
            'SEIZED_THROWN_ROD',
            'ENGINE SEIZED — Crankcase Rod Jam',
            damage.seizeReason
          );
          return { catastrophicCrunchPulse, rodKnockLevel: 1, valveFloatActive };
        }
      }
    }
  }

  // 3. Oil Starvation -> Bearing Meltdown -> Crankshaft Seizure
  if (rpm > 750 && oilPressurePsi < 10) {
    const starvationSeverity = (10 - oilPressurePsi) / 10;
    const speedFactor = Math.max(0.5, rpm / 2200);
    const bearingRate = (6.5 + starvationSeverity * 18.0) * speedFactor;
    damage.bearings = Math.max(0, damage.bearings - bearingRate * dt);

    pushEvent(
      damage,
      simTimeSec,
      rpm,
      'critical',
      'LOW_OIL_PRESSURE',
      'Critical Oil Starvation',
      `Oil pressure collapsed to ${oilPressurePsi.toFixed(1)} PSI at ${Math.round(rpm)} RPM — severe journal friction.`
    );

    if (damage.bearings < 45) {
      const idx = pickIntactCylinder(damage.cylinders, true);
      if (idx >= 0 && damage.cylinders[idx] === 'intact') {
        damage.cylinders[idx] = 'knocking';
      }
    }

    if (damage.bearings <= 0.5) {
      damage.bearings = 0;
      damage.seized = true;
      damage.seizeReason = `Main & rod bearings welded to crankshaft from oil starvation (${oilPressurePsi.toFixed(1)} PSI) at ${Math.round(rpm)} RPM.`;
      catastrophicCrunchPulse = 1.0;
      pushEvent(
        damage,
        simTimeSec,
        rpm,
        'catastrophic',
        'SEIZED_OIL_STARVATION',
        'ENGINE SEIZED — Bearing Lockup',
        damage.seizeReason
      );
      return { catastrophicCrunchPulse, rodKnockLevel: 1, valveFloatActive };
    }
  }

  // 4. Detonation / Knock & Lean Burn -> Piston Melt / Apex Seal Shatter
  if (knockIntensity > 0.22) {
    const knockDamageRate = (knockIntensity - 0.22) * 26.0;
    damage.pistons = Math.max(0, damage.pistons - knockDamageRate * dt);
    damage.headGasket = Math.max(0, damage.headGasket - knockDamageRate * 0.7 * dt);

    pushEvent(
      damage,
      simTimeSec,
      rpm,
      'warn',
      'DETONATION',
      'Heavy Knock / Detonation',
      `Combustion knock (${Math.round(knockIntensity * 100)}%) hammering piston crowns & ringlands.`
    );

    if (damage.pistons < 65) {
      const idx = pickIntactCylinder(damage.cylinders);
      if (idx >= 0) {
        damage.cylinders[idx] = specs.isRotary ? 'apex_blown' : 'melted_piston';
        damage.pistons = Math.max(0, damage.pistons - 18);
        catastrophicCrunchPulse = 0.8;
        pushEvent(
          damage,
          simTimeSec,
          rpm,
          'critical',
          specs.isRotary ? 'APEX_DETONATION' : 'PISTON_MELTDOWN',
          specs.isRotary
            ? `Rotor #${idx + 1} Apex Seal Shattered`
            : `Cylinder #${idx + 1} Melted Piston / Cracked Ringland`,
          `Sustained detonation destroyed ${specs.isRotary ? 'apex seals' : 'piston ringland'} on #${idx + 1}.`
        );
      }
    }
  }

  // 5. Overheating -> Blown Head Gasket -> Thermal Seizure
  if (coolantTempC > 110 || peakPressureBar > specs.gasketMaxPressureBar) {
    const tempExcess = Math.max(0, coolantTempC - 110) * 1.45;
    const pressExcess = Math.max(0, peakPressureBar - specs.gasketMaxPressureBar) * 0.6;
    damage.headGasket = Math.max(0, damage.headGasket - (8.5 + tempExcess + pressExcess) * dt);

    if (damage.headGasket < 45 && damage.headGasket > 35) {
      pushEvent(
        damage,
        simTimeSec,
        rpm,
        'critical',
        'HEAD_GASKET_BLOWN',
        specs.isRotary ? 'Coolant Seal Failure' : 'Blown Head Gasket',
        `Coolant (${coolantTempC.toFixed(0)}°C) / pressure (${peakPressureBar.toFixed(0)} bar) breached ${config.valvetrain.headGasket} seal.`
      );
    }
  }

  if ((coolantTempC >= 126 || oilTempC >= 154) && rpm > 300) {
    const thermalOverRate = Math.max(coolantTempC - 124, oilTempC - 151) * 5.2 + 8;
    damage.pistons = Math.max(0, damage.pistons - thermalOverRate * dt);
    damage.bearings = Math.max(0, damage.bearings - thermalOverRate * 0.9 * dt);

    if (damage.pistons <= 5 || coolantTempC >= 133 || oilTempC >= 162) {
      damage.seized = true;
      damage.seizeReason = `Thermal expansion galled ${specs.isRotary ? 'rotors into housings' : 'pistons into cylinder walls'} (${coolantTempC.toFixed(0)}°C coolant, ${oilTempC.toFixed(0)}°C oil).`;
      catastrophicCrunchPulse = 1.0;
      pushEvent(
        damage,
        simTimeSec,
        rpm,
        'catastrophic',
        'SEIZED_THERMAL',
        'ENGINE SEIZED — Thermal Lockup',
        damage.seizeReason
      );
      return { catastrophicCrunchPulse, rodKnockLevel: 0.8, valveFloatActive };
    }
  }

  // 6. Turbo Overspeed / Surge Wear
  if (specs.hasTurbo && damage.turbo > 0) {
    if (turboRpm > 210000) {
      damage.turbo = Math.max(0, damage.turbo - ((turboRpm - 210000) / 3000) * 6 * dt);
      pushEvent(
        damage,
        simTimeSec,
        rpm,
        'warn',
        'TURBO_OVERSPEED',
        'Turbocharger Shaft Overspeed',
        `Turbo shaft spinning at ${Math.round(turboRpm).toLocaleString()} RPM!`
      );
    }
    if (surgeOscillation > 0.3) {
      damage.turbo = Math.max(0, damage.turbo - surgeOscillation * 3.5 * dt);
    }
    if (rpm > 1200 && oilPressurePsi < 10 && throttle > 0.2) {
      damage.turbo = Math.max(0, damage.turbo - 8 * dt);
    }
    if (damage.turbo <= 1) {
      damage.turbo = 0;
      pushEvent(
        damage,
        simTimeSec,
        rpm,
        'critical',
        'TURBO_SEIZED',
        'Turbocharger Bearing Seized',
        'Turbo compressor/turbine shaft seized; boost dropped to zero.'
      );
    }
  }

  const knockCount = damage.cylinders.filter((c) => c === 'knocking').length;
  const rodKnockLevel = Math.min(
    1,
    knockCount * 0.45 + Math.max(0, (55 - damage.bearings) / 55) * 0.75
  );

  return {
    catastrophicCrunchPulse,
    rodKnockLevel,
    valveFloatActive,
  };
}
