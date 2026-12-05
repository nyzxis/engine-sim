import { getPresetById } from '../presets';
import type {
  DerivedEngineSpecs,
  DynoRun,
  DynoSample,
  EngineConfig,
  EngineDamageState,
  FaultInjectionState,
  SimControls,
  TelemetryFrame,
} from '../types';
import { stepCombustionAndThermal } from './combustionThermal';
import { createInitialDamageState, stepDamageSystem } from './damageSystem';
import {
  stepInductionAndExhaust,
  type InductionExhaustState,
} from './inductionExhaust';
import {
  computeMeanPistonSpeedMs,
  computePistonRodTensionKn,
  getEngineGeometry,
} from './kinematics';

const GEAR_RATIOS = [0, 3.45, 2.22, 1.58, 1.21, 0.98, 0.81];
const FINAL_DRIVE = 3.73;
const WHEEL_RADIUS_M = 0.325;
const VEHICLE_MASS_KG = 1350;

export class EngineSimulator {
  private config: EngineConfig;
  private specs: DerivedEngineSpecs;
  private faults: FaultInjectionState = {
    oilDrain: false,
    coolingDisabled: false,
    wastegateStuckClosed: false,
    bypassRevLimiter: false,
    extremeLean: false,
    badFuel: false,
  };
  private controls: SimControls = {
    ignitionOn: true,
    starterHeld: false,
    throttle: 0,
    mode: 'dyno',
    dynoBrakeLoad: 0,
    clutch: 1,
    gear: 1,
    roadGradePct: 0,
  };

  private damage: EngineDamageState;
  private induction: InductionExhaustState;

  // Dynamic physical states
  private simTimeSec = 0;
  private rpm = 950;
  private crankAngleDeg = 0;
  private running = true;
  private autoCrankRemainingSec = 0;
  private starterStalled = false;
  private vehicleSpeedMs = 0;
  private actualThrottle = 0;
  private prevThrottle = 0;

  private egtC = 340;
  private coolantTempC = 86;
  private oilTempC = 84;
  private oilPressurePsi = 44;

  // Limiter & Launch control cut timers
  private limiterCutTimer = 0;
  private ignitionCutActive = false;
  private shiftCutTimer = 0;

  // Dyno sweep state
  private dynoPullActive = false;
  private dynoPullSamples: DynoSample[] = [];
  private dynoLastRecordedRpm = 0;
  private dynoPeakRpmTarget = 8500;
  private latestDynoRun: DynoRun | null = null;
  private baselineDynoRun: DynoRun | null = null;

  // Fixed-step accumulator
  private accumulatorSec = 0;
  private readonly fixedDt = 1 / 240;

  // One-shot pulse accumulators (read and cleared per frame)
  private pendingBackfire = 0;
  private pendingBov = 0;
  private pendingSurge = 0;
  private pendingKnockPing = 0;
  private pendingCrunch = 0;
  private pendingStarterClunk = 0;
  private pendingShiftBurp = 0;
  private pendingBeltChirp = 0;

  // Telemetry snapshot buffer
  private telemetry: TelemetryFrame;

  constructor(initialConfig?: EngineConfig) {
    this.config = initialConfig ? JSON.parse(JSON.stringify(initialConfig)) : getPresetById('i4-twincharged');
    this.specs = getEngineGeometry(this.config);
    this.rpm = this.config.ecu.idleTargetRpm;
    this.damage = createInitialDamageState(this.specs.unitCount);
    this.induction = this.createInitialInductionState();
    this.telemetry = this.createInitialTelemetry();
    this.syncTelemetrySnapshot(0, 0, 0, 0, 0, 0, 0, false, 0, false, false, 0, 0, 0, 0);
  }

  private createInitialInductionState(): InductionExhaustState {
    return {
      turboRpm: 12000,
      turboBoostPsi: 0,
      superchargerRpm: 0,
      superchargerBoostPsi: 0,
      totalBoostPsi: -6,
      vacuumInHg: 14,
      iatC: 28,
      backpressurePsi: 0.3,
      volumetricEfficiency: 0.72,
      scParasiticTorqueNm: 0,
      bovWhooshPulse: 0,
      surgeFlutterPulse: 0,
      surgeOscillation: 0,
    };
  }

  private createInitialTelemetry(): TelemetryFrame {
    return {
      simTimeSec: 0,
      running: true,
      cranking: false,
      starterStalled: false,
      seized: false,
      rpm: this.rpm,
      crankAngleDeg: 0,
      crankAngleRad: 0,
      torqueNm: 0,
      powerHp: 0,
      indicatedTorqueNm: 0,
      frictionTorqueNm: 0,
      scParasiticTorqueNm: 0,
      boostPsi: 0,
      turboBoostPsi: 0,
      superchargerBoostPsi: 0,
      vacuumInHg: 14,
      turboRpm: 0,
      superchargerRpm: 0,
      afr: 14.6,
      iatC: 28,
      egtC: 340,
      coolantTempC: 86,
      oilTempC: 84,
      oilPressurePsi: 44,
      backpressurePsi: 0.3,
      peakCylinderPressureBar: 20,
      rodLoadKn: 1,
      pistonSpeedMs: 2,
      volumetricEfficiency: 0.72,
      knockIntensity: 0,
      valveFloatActive: false,
      rodKnockLevel: 0,
      revLimiterActive: false,
      launchControlActive: false,
      antiLagActive: false,
      flameIntensity: 0,
      exhaustSmokeBlack: 0,
      exhaustSmokeBlue: 0,
      exhaustSmokeWhite: 0,
      engineBaySteam: 0,
      vibrationAmplitude: 0.002,
      torqueRollRad: 0,
      gear: 1,
      speedKmh: 0,
      throttle: 0,
      cylinderFlashes: new Array<number>(this.specs.unitCount).fill(0),
      cylinderStatuses: [...this.damage.cylinders],
      dynoPullActive: false,
      dynoPullProgress: 0,
      backfirePulse: 0,
      bovWhooshPulse: 0,
      surgeFlutterPulse: 0,
      knockPingPulse: 0,
      catastrophicCrunchPulse: 0,
      starterClunkPulse: 0,
      shiftBurpPulse: 0,
      beltChirpPulse: 0,
      activeAlarms: [],
    };
  }

  public getConfig(): EngineConfig {
    return this.config;
  }

  public getSpecs(): DerivedEngineSpecs {
    return this.specs;
  }

  public getDamage(): EngineDamageState {
    return this.damage;
  }

  public getFaults(): FaultInjectionState {
    return this.faults;
  }

  public getControls(): SimControls {
    return this.controls;
  }

  public getDynoRuns(): { latest: DynoRun | null; baseline: DynoRun | null } {
    return { latest: this.latestDynoRun, baseline: this.baselineDynoRun };
  }

  public pinBaselineDyno(): void {
    if (this.latestDynoRun) {
      this.baselineDynoRun = JSON.parse(JSON.stringify(this.latestDynoRun)) as DynoRun;
    }
  }

  public clearBaselineDyno(): void {
    this.baselineDynoRun = null;
  }

  public updateConfig(nextConfig: EngineConfig): boolean {
    const prevSpecs = this.specs;
    this.config = JSON.parse(JSON.stringify(nextConfig)) as EngineConfig;
    this.specs = getEngineGeometry(this.config);

    const layoutChanged =
      prevSpecs.unitCount !== this.specs.unitCount ||
      prevSpecs.isRotary !== this.specs.isRotary;

    if (this.damage.cylinders.length !== this.specs.unitCount) {
      this.damage.cylinders = new Array(this.specs.unitCount).fill('intact');
      this.telemetry.cylinderFlashes = new Array(this.specs.unitCount).fill(0);
    }

    if (layoutChanged && !this.damage.seized) {
      // Switching full engine block architecture resets health to fresh assembled engine
      this.damage = createInitialDamageState(this.specs.unitCount);
      this.rpm = this.running ? this.config.ecu.idleTargetRpm : 0;
    }

    return layoutChanged;
  }

  public setControls(partial: Partial<SimControls>): void {
    const prevGear = this.controls.gear;
    Object.assign(this.controls, partial);
    if (partial.ignitionOn === false) {
      this.running = false;
      this.autoCrankRemainingSec = 0;
      this.dynoPullActive = false;
    }
    this.controls.throttle = Math.max(0, Math.min(1, this.controls.throttle));
    this.controls.dynoBrakeLoad = Math.max(0, Math.min(1, this.controls.dynoBrakeLoad));
    this.controls.clutch = Math.max(0, Math.min(1, this.controls.clutch));
    this.controls.gear = Math.max(0, Math.min(6, Math.round(this.controls.gear)));

    if (
      partial.gear !== undefined &&
      this.controls.mode === 'gearbox' &&
      this.controls.gear > prevGear &&
      prevGear > 0 &&
      this.running &&
      !this.damage.seized &&
      this.actualThrottle > 0.35 &&
      this.rpm > 1600
    ) {
      this.shiftCutTimer = 0.085;
      this.pendingShiftBurp = Math.min(1, 0.55 + this.actualThrottle * 0.45);
    }
  }

  public triggerStartEngine(): void {
    this.controls.ignitionOn = true;
    if (this.damage.seized) {
      this.starterStalled = true;
      this.autoCrankRemainingSec = 0.45;
      this.pendingStarterClunk = 1.0;
      return;
    }
    if (!this.running) {
      this.autoCrankRemainingSec = 0.75;
    }
  }

  public toggleIgnition(): void {
    if (this.running || this.controls.ignitionOn) {
      this.setControls({ ignitionOn: false, starterHeld: false });
    } else {
      this.triggerStartEngine();
    }
  }

  public setFaults(partial: Partial<FaultInjectionState>): void {
    Object.assign(this.faults, partial);
  }

  public restoreNormalFaults(): void {
    this.faults = {
      oilDrain: false,
      coolingDisabled: false,
      wastegateStuckClosed: false,
      bypassRevLimiter: false,
      extremeLean: false,
      badFuel: false,
    };
  }

  public rebuildEngine(clearFaults = true): void {
    this.damage = createInitialDamageState(this.specs.unitCount);
    if (clearFaults) {
      this.restoreNormalFaults();
    }
    this.starterStalled = false;
    this.coolantTempC = 84;
    this.oilTempC = 82;
    this.egtC = 320;
    this.oilPressurePsi = 44;
    this.vehicleSpeedMs = 0;
    this.actualThrottle = 0;
    this.prevThrottle = 0;
    this.controls.ignitionOn = true;
    this.running = true;
    this.rpm = this.config.ecu.idleTargetRpm;
    this.induction = this.createInitialInductionState();
    this.dynoPullActive = false;
    this.damage.events = [
      {
        id: `evt-rebuild-${Date.now()}`,
        timestampSec: Number(this.simTimeSec.toFixed(2)),
        severity: 'info',
        code: 'REBUILT',
        title: 'Engine Rebuilt to Factory Clearance',
        detail: 'Installed fresh bearings, rings/seals, gaskets, and topped fluids.',
        rpmAtEvent: Math.round(this.rpm),
      },
    ];
  }

  public startDynoPull(): void {
    if (this.damage.seized) return;
    this.controls.mode = 'dyno';
    this.controls.ignitionOn = true;
    if (!this.running) {
      this.running = true;
      this.rpm = Math.max(1500, this.config.ecu.idleTargetRpm);
    }
    this.rpm = Math.min(this.rpm, 2100);
    this.dynoPullActive = true;
    this.dynoPullSamples = [];
    this.dynoLastRecordedRpm = 0;
    this.dynoPeakRpmTarget = this.config.ecu.revLimiterEnabled && !this.faults.bypassRevLimiter
      ? Math.max(3800, this.config.ecu.revLimiterRpm - 100)
      : this.specs.safeRedlineRpm;
  }

  public cancelDynoPull(): void {
    this.dynoPullActive = false;
  }

  public step(dtSec: number): TelemetryFrame {
    const clampedDt = Math.min(0.05, Math.max(0.0001, dtSec));
    this.accumulatorSec += clampedDt;

    while (this.accumulatorSec >= this.fixedDt) {
      this.stepFixed(this.fixedDt);
      this.accumulatorSec -= this.fixedDt;
    }

    // Transfer pulses to frame and clear pending accumulators
    this.telemetry.backfirePulse = this.pendingBackfire;
    this.telemetry.bovWhooshPulse = this.pendingBov;
    this.telemetry.surgeFlutterPulse = this.pendingSurge;
    this.telemetry.knockPingPulse = this.pendingKnockPing;
    this.telemetry.catastrophicCrunchPulse = this.pendingCrunch;
    this.telemetry.starterClunkPulse = this.pendingStarterClunk;
    this.telemetry.shiftBurpPulse = this.pendingShiftBurp;
    this.telemetry.beltChirpPulse = this.pendingBeltChirp;

    this.pendingBackfire = 0;
    this.pendingBov = 0;
    this.pendingSurge = 0;
    this.pendingKnockPing = 0;
    this.pendingCrunch = 0;
    this.pendingStarterClunk = 0;
    this.pendingShiftBurp = 0;
    this.pendingBeltChirp = 0;

    return this.telemetry;
  }

  private stepFixed(dt: number): void {
    this.simTimeSec += dt;

    if (this.autoCrankRemainingSec > 0) {
      this.autoCrankRemainingSec = Math.max(0, this.autoCrankRemainingSec - dt);
    }

    const crankingInput =
      this.controls.ignitionOn &&
      (this.controls.starterHeld || this.autoCrankRemainingSec > 0) &&
      !this.running;

    if (this.damage.seized) {
      this.running = false;
      this.dynoPullActive = false;
      this.starterStalled = crankingInput;
      if (crankingInput && Math.random() < 0.04) {
        this.pendingStarterClunk = 0.8;
      }
      this.rpm = 0;
      this.vehicleSpeedMs = Math.max(0, this.vehicleSpeedMs - dt * 2.5);
      this.coolantTempC = Math.max(24, this.coolantTempC - dt * 0.6);
      this.oilTempC = Math.max(24, this.oilTempC - dt * 0.45);
      this.egtC = Math.max(26, this.egtC - dt * 16);
      this.oilPressurePsi = 0;
      this.syncTelemetrySnapshot(0, 0, 0, 0, 0, 0, 0, crankingInput, 0, false, false, 0, 0, 0, 0, 0, false, false, 14.7);
      return;
    }

    this.starterStalled = false;

    // Determine effective throttle with realistic plenum air-filling response
    const commandedThrottle = this.dynoPullActive ? 1.0 : this.controls.throttle;
    const baseFillRate =
      this.config.induction.intakeManifold === 'itb'
        ? 18.0
        : this.config.induction.intakeManifold === 'plenum_short'
          ? 10.5
          : 7.2;
    const fuelLag = this.config.ecu.fuelSystem === 'carburetor' ? 0.78 : 1.0;
    const slewRate =
      commandedThrottle >= this.actualThrottle
        ? baseFillRate * fuelLag
        : baseFillRate * 1.45;
    this.actualThrottle +=
      (commandedThrottle - this.actualThrottle) * Math.min(1, dt * slewRate);

    let effectiveThrottle = this.actualThrottle;
    if (!this.dynoPullActive && this.running) {
      // Idle Air Control (IAC) valve maintains smooth idle across all engine sizes
      const idleTarget = this.config.ecu.idleTargetRpm;
      if (this.rpm < idleTarget + 320 && effectiveThrottle < 0.14) {
        const rpmErr = idleTarget - this.rpm;
        const iacThrottle = Math.max(0.015, Math.min(0.32, 0.068 + rpmErr * 0.00038));
        effectiveThrottle = Math.max(effectiveThrottle, iacThrottle);
      }
    }

    // Rev limiter / Launch control logic
    const limiterEnabled = this.config.ecu.revLimiterEnabled && !this.faults.bypassRevLimiter;
    const launchActive =
      this.running &&
      this.config.ecu.launchControlEnabled &&
      this.controls.mode === 'gearbox' &&
      this.controls.clutch < 0.35 &&
      effectiveThrottle > 0.7;

    const activeLimitRpm = launchActive
      ? this.config.ecu.launchControlRpm
      : limiterEnabled
        ? this.config.ecu.revLimiterRpm
        : 99999;

    let revLimiterActive = false;
    if (this.running && this.rpm >= activeLimitRpm) {
      revLimiterActive = true;
      this.limiterCutTimer -= dt;
      if (this.limiterCutTimer <= 0) {
        this.ignitionCutActive = !this.ignitionCutActive;
        this.limiterCutTimer =
          this.config.ecu.revLimiterType === 'ignition_cut_pops' ? 0.028 : 0.042;
      }
    } else {
      this.ignitionCutActive = false;
      this.limiterCutTimer = 0;
    }

    if (this.shiftCutTimer > 0) {
      this.shiftCutTimer = Math.max(0, this.shiftCutTimer - dt);
    }
    const effectiveIgnitionCut = this.ignitionCutActive || this.shiftCutTimer > 0;

    const antiLagActive =
      this.running &&
      this.specs.hasTurbo &&
      this.config.induction.turbo.antiLag &&
      effectiveThrottle < 0.25 &&
      this.rpm > 2400;

    if (
      this.running &&
      this.specs.hasSupercharger &&
      this.config.induction.supercharger.pulleyRatio >= 2.0 &&
      (effectiveThrottle - this.prevThrottle) / Math.max(0.0001, dt) > 4.2 &&
      this.rpm > 1800
    ) {
      this.pendingBeltChirp = Math.max(this.pendingBeltChirp, 0.8);
    }

    // Step Induction & Exhaust
    this.induction = stepInductionAndExhaust(
      this.induction,
      this.config,
      this.specs,
      this.faults,
      this.rpm,
      effectiveThrottle,
      this.prevThrottle,
      this.damage.turbo,
      this.damage.supercharger,
      this.egtC,
      antiLagActive,
      dt
    );
    this.prevThrottle = effectiveThrottle;
    this.pendingBov = Math.max(this.pendingBov, this.induction.bovWhooshPulse);
    this.pendingSurge = Math.max(this.pendingSurge, this.induction.surgeFlutterPulse);

    // Step Combustion & Thermal
    const comb = stepCombustionAndThermal(
      this.config,
      this.specs,
      this.faults,
      this.damage,
      this.induction,
      this.rpm,
      effectiveThrottle,
      this.running,
      effectiveIgnitionCut,
      antiLagActive,
      this.egtC,
      this.coolantTempC,
      this.oilTempC,
      dt
    );
    this.egtC = comb.egtC;
    this.coolantTempC = comb.coolantTempC;
    this.oilTempC = comb.oilTempC;
    this.oilPressurePsi = comb.oilPressurePsi;
    this.pendingBackfire = Math.max(this.pendingBackfire, comb.backfirePulse);
    this.pendingKnockPing = Math.max(this.pendingKnockPing, comb.knockPingPulse);
    const boostedFlame = this.shiftCutTimer > 0 ? Math.max(comb.flameIntensity, 0.72) : comb.flameIntensity;

    // Kinematic inertial forces
    const rodLoadKn = computePistonRodTensionKn(
      this.specs,
      this.config.architecture.strokeMm,
      this.config.architecture.rodLengthMm,
      this.rpm
    );
    const pistonSpeedMs = computeMeanPistonSpeedMs(
      this.specs.isRotary,
      this.config.architecture.strokeMm,
      this.rpm
    );

    // Step Mechanical Damage & Seizure
    const dmgRes = stepDamageSystem(
      this.damage,
      this.config,
      this.specs,
      this.simTimeSec,
      this.rpm,
      effectiveThrottle,
      rodLoadKn,
      comb.peakCylinderPressureBar,
      comb.knockIntensity,
      comb.oilPressurePsi,
      comb.oilTempC,
      comb.coolantTempC,
      this.induction.turboRpm,
      this.induction.surgeOscillation,
      dt
    );
    this.pendingCrunch = Math.max(this.pendingCrunch, dmgRes.catastrophicCrunchPulse);

    if (this.damage.seized) {
      this.running = false;
      this.dynoPullActive = false;
      this.rpm = 0;
      this.syncTelemetrySnapshot(
        0,
        comb.indicatedTorqueNm,
        comb.frictionTorqueNm,
        comb.peakCylinderPressureBar,
        rodLoadKn,
        pistonSpeedMs,
        comb.knockIntensity,
        false,
        dmgRes.rodKnockLevel,
        false,
        false,
        boostedFlame,
        comb.exhaustSmokeBlack,
        comb.exhaustSmokeBlue,
        comb.exhaustSmokeWhite,
        comb.engineBaySteam,
        antiLagActive,
        dmgRes.valveFloatActive,
        comb.afr
      );
      return;
    }

    // Starter & Combustion Catch Logic
    let starterTorqueNm = 0;
    if (crankingInput) {
      // Compression pulsing starter torque
      const compPulse = 0.8 + 0.25 * Math.sin((this.crankAngleDeg * this.specs.firesPerRev * Math.PI) / 180);
      starterTorqueNm = 65 * compPulse;
      if (this.rpm > 340 && this.controls.ignitionOn) {
        this.running = true;
        this.autoCrankRemainingSec = 0;
      }
    }

    // Stall if below minimum sustain RPM
    if (this.running && this.rpm < 240 && !crankingInput) {
      this.running = false;
    }

    // Load Torque (Dyno Sweep, Dyno Brake, or 6-Speed Gearbox)
    let loadTorqueNm = 0;
    if (this.dynoPullActive) {
      // Controlled eddy-current dyno sweep (~650 RPM/s sweep rate)
      const targetSweepAlpha = (680 * 2 * Math.PI) / 60;
      const desiredLoad =
        comb.netEngineTorqueNm - this.specs.rotationalInertiaKgM2 * targetSweepAlpha;
      loadTorqueNm = Math.max(0, desiredLoad);

      if (this.rpm - this.dynoLastRecordedRpm >= 120) {
        this.dynoLastRecordedRpm = this.rpm;
        const clampedTorque = Math.max(0, comb.netEngineTorqueNm);
        const powerHp = (clampedTorque * this.rpm) / 7127;
        this.dynoPullSamples.push({
          rpm: Math.round(this.rpm),
          torqueNm: Math.round(clampedTorque * 10) / 10,
          powerHp: Math.round(powerHp * 10) / 10,
          boostPsi: Math.round(this.induction.totalBoostPsi * 10) / 10,
          afr: Math.round(comb.afr * 10) / 10,
          egtC: Math.round(this.egtC),
        });
      }

      if (this.rpm >= this.dynoPeakRpmTarget) {
        this.finishDynoPull();
      }
    } else if (this.controls.mode === 'dyno') {
      // Adjustable eddy-current dyno brake load
      const maxBrakeNm = Math.max(250, this.specs.displacementL * 320);
      loadTorqueNm =
        this.controls.dynoBrakeLoad * maxBrakeNm * Math.min(1, this.rpm / 2200);
    } else {
      // Virtual 6-speed gearbox & vehicle drivetrain
      const gearIdx = this.controls.gear;
      const ratio = GEAR_RATIOS[gearIdx] ?? 0;
      const clutchEngaged = this.controls.clutch;

      if (gearIdx > 0 && clutchEngaged > 0.05) {
        const totalRatio = ratio * FINAL_DRIVE;
        const wheelRpmFromEngine = this.rpm / totalRatio;
        const engineWheelSpeedMs = (wheelRpmFromEngine * 2 * Math.PI * WHEEL_RADIUS_M) / 60;
        const speedDiff = engineWheelSpeedMs - this.vehicleSpeedMs;

        // Clutch spring coupling torque (allows downshift over-rev / money shift!)
        const clutchMaxTorque = 1400 * clutchEngaged;
        const couplingTorque = Math.max(
          -clutchMaxTorque,
          Math.min(clutchMaxTorque, speedDiff * 95 * clutchEngaged)
        );
        loadTorqueNm = couplingTorque;

        // Wheel force pushes vehicle
        const wheelForceN = (couplingTorque * totalRatio) / WHEEL_RADIUS_M;
        const aeroDragN = 0.5 * 1.225 * 0.32 * 2.2 * this.vehicleSpeedMs * this.vehicleSpeedMs;
        const rollingN = 180 * (this.vehicleSpeedMs > 0.1 ? 1 : 0);
        const gradeN = VEHICLE_MASS_KG * 9.81 * (this.controls.roadGradePct / 100);
        const netVehicleForce = wheelForceN - aeroDragN - rollingN - gradeN;
        this.vehicleSpeedMs = Math.max(0, this.vehicleSpeedMs + (netVehicleForce / VEHICLE_MASS_KG) * dt);
      } else {
        // Coasting in neutral / clutch pressed
        const aeroDragN = 0.5 * 1.225 * 0.32 * 2.2 * this.vehicleSpeedMs * this.vehicleSpeedMs;
        const rollingN = 180 * (this.vehicleSpeedMs > 0.1 ? 1 : 0);
        const gradeN = VEHICLE_MASS_KG * 9.81 * (this.controls.roadGradePct / 100);
        this.vehicleSpeedMs = Math.max(
          0,
          this.vehicleSpeedMs - ((aeroDragN + rollingN + gradeN) / VEHICLE_MASS_KG) * dt
        );
      }
    }

    // Integrate crankshaft angular velocity
    const totalTorqueNm = comb.netEngineTorqueNm + starterTorqueNm - loadTorqueNm;
    const angularAccel = totalTorqueNm / this.specs.rotationalInertiaKgM2;
    const omega = (this.rpm * 2 * Math.PI) / 60 + angularAccel * dt;
    this.rpm = Math.max(0, Math.min(16500, (omega * 60) / (2 * Math.PI)));

    // Advance crank angle (0..720 deg 4-stroke / 0..1080 deg rotary cycle wrap)
    const cycleDeg = this.specs.isRotary ? 1080 : 720;
    const degPerSec = this.rpm * 6;
    this.crankAngleDeg = (this.crankAngleDeg + degPerSec * dt) % cycleDeg;

    this.syncTelemetrySnapshot(
      comb.netEngineTorqueNm,
      comb.indicatedTorqueNm,
      comb.frictionTorqueNm,
      comb.peakCylinderPressureBar,
      rodLoadKn,
      pistonSpeedMs,
      comb.knockIntensity,
      crankingInput,
      dmgRes.rodKnockLevel,
      revLimiterActive,
      launchActive,
      boostedFlame,
      comb.exhaustSmokeBlack,
      comb.exhaustSmokeBlue,
      comb.exhaustSmokeWhite,
      comb.engineBaySteam,
      antiLagActive,
      dmgRes.valveFloatActive,
      comb.afr
    );
  }

  private finishDynoPull(): void {
    this.dynoPullActive = false;
    if (this.dynoPullSamples.length >= 2) {
      let peakHp = 0;
      let peakHpRpm = 0;
      let peakTorqueNm = 0;
      let peakTorqueRpm = 0;
      let peakBoostPsi = -99;
      for (const s of this.dynoPullSamples) {
        if (s.powerHp > peakHp) {
          peakHp = s.powerHp;
          peakHpRpm = s.rpm;
        }
        if (s.torqueNm > peakTorqueNm) {
          peakTorqueNm = s.torqueNm;
          peakTorqueRpm = s.rpm;
        }
        if (s.boostPsi > peakBoostPsi) {
          peakBoostPsi = s.boostPsi;
        }
      }
      this.latestDynoRun = {
        id: `dyno-${Date.now()}`,
        label: this.config.name,
        peakHp: Math.round(peakHp),
        peakHpRpm,
        peakTorqueNm: Math.round(peakTorqueNm),
        peakTorqueRpm,
        peakBoostPsi: Math.round(peakBoostPsi * 10) / 10,
        samples: [...this.dynoPullSamples],
      };
    }
  }

  private syncTelemetrySnapshot(
    netTorqueNm: number,
    indicatedTorqueNm: number,
    frictionTorqueNm: number,
    peakPressureBar: number,
    rodLoadKn: number,
    pistonSpeedMs: number,
    knockIntensity: number,
    cranking: boolean,
    rodKnockLevel: number,
    revLimiterActive: boolean,
    launchControlActive: boolean,
    flameIntensity: number,
    smokeBlack: number,
    smokeBlue: number,
    smokeWhite: number,
    engineBaySteam = 0,
    antiLagActive = false,
    valveFloatActive = false,
    afr = 14.7
  ): void {
    const t = this.telemetry;
    t.simTimeSec = this.simTimeSec;
    t.running = this.running;
    t.cranking = cranking;
    t.starterStalled = this.starterStalled;
    t.seized = this.damage.seized;
    t.rpm = this.rpm;
    t.crankAngleDeg = this.crankAngleDeg;
    t.crankAngleRad = (this.crankAngleDeg * Math.PI) / 180;
    t.torqueNm = netTorqueNm;
    t.powerHp = (Math.max(0, netTorqueNm) * this.rpm) / 7127;
    t.indicatedTorqueNm = indicatedTorqueNm;
    t.frictionTorqueNm = frictionTorqueNm;
    t.scParasiticTorqueNm = this.induction.scParasiticTorqueNm;
    t.boostPsi = this.induction.totalBoostPsi;
    t.turboBoostPsi = this.induction.turboBoostPsi;
    t.superchargerBoostPsi = this.induction.superchargerBoostPsi;
    t.vacuumInHg = this.induction.vacuumInHg;
    t.turboRpm = this.induction.turboRpm;
    t.superchargerRpm = this.induction.superchargerRpm;
    t.afr = Math.round(afr * 10) / 10;
    t.iatC = this.induction.iatC;
    t.egtC = this.egtC;
    t.coolantTempC = this.coolantTempC;
    t.oilTempC = this.oilTempC;
    t.oilPressurePsi = this.oilPressurePsi;
    t.backpressurePsi = this.induction.backpressurePsi;
    t.peakCylinderPressureBar = peakPressureBar;
    t.rodLoadKn = rodLoadKn;
    t.pistonSpeedMs = pistonSpeedMs;
    t.volumetricEfficiency = this.induction.volumetricEfficiency;
    t.knockIntensity = knockIntensity;
    t.valveFloatActive = valveFloatActive;
    t.rodKnockLevel = rodKnockLevel;
    t.revLimiterActive = revLimiterActive;
    t.launchControlActive = launchControlActive;
    t.antiLagActive = antiLagActive;
    t.flameIntensity = flameIntensity;
    t.exhaustSmokeBlack = smokeBlack;
    t.exhaustSmokeBlue = smokeBlue;
    t.exhaustSmokeWhite = smokeWhite;
    t.engineBaySteam = engineBaySteam;
    t.gear = this.controls.gear;
    t.speedKmh = this.vehicleSpeedMs * 3.6;
    t.throttle = this.actualThrottle;
    t.dynoPullActive = this.dynoPullActive;
    t.dynoPullProgress = this.dynoPullActive
      ? Math.max(0, Math.min(1, (this.rpm - 1800) / Math.max(1000, this.dynoPeakRpmTarget - 1800)))
      : 0;

    // Torque roll & imbalance shake
    const idleRoughness =
      this.specs.isRotary &&
      (this.config.valvetrain.rotaryPorting === 'bridge_port' ||
        this.config.valvetrain.rotaryPorting === 'peripheral_port') &&
      this.rpm < 2200
        ? 0.008
        : 0;
    const misfireShake =
      this.damage.cylinders.filter((c) => c !== 'intact').length * 0.0045;
    t.vibrationAmplitude = this.damage.seized
      ? 0
      : (this.running ? 0.0012 + this.specs.imbalanceFactor * 0.0045 : cranking ? 0.007 : 0) +
        idleRoughness +
        misfireShake +
        knockIntensity * 0.006;
    t.torqueRollRad = Math.max(-0.075, Math.min(0.075, netTorqueNm * 0.000085));

    // Per-cylinder combustion flash intensities
    const cycleMod = this.specs.isRotary ? 360 : 720;
    for (let i = 0; i < this.specs.cylinders.length; i++) {
      const status = this.damage.cylinders[i] ?? 'intact';
      if (!this.running || this.ignitionCutActive || this.shiftCutTimer > 0 || status === 'thrown_rod') {
        t.cylinderFlashes[i] = 0;
        continue;
      }
      const cyl = this.specs.cylinders[i];
      const delta = ((this.crankAngleDeg - cyl.firingPhaseDeg) % cycleMod + cycleMod) % cycleMod;
      if (delta >= 0 && delta < 58) {
        const intensity = Math.exp(-delta / 18) * (0.35 + 0.65 * this.controls.throttle);
        t.cylinderFlashes[i] = status === 'bent_valve' || status === 'apex_blown' ? intensity * 0.25 : intensity;
      } else {
        t.cylinderFlashes[i] = 0;
      }
    }
    t.cylinderStatuses = [...this.damage.cylinders];

    // Alarms list
    const alarms: string[] = [];
    if (this.damage.seized) alarms.push('ENGINE SEIZED');
    if (this.oilPressurePsi < 12 && this.rpm > 650) alarms.push('LOW OIL PSI');
    if (this.coolantTempC > 110) alarms.push('OVERHEAT');
    if (knockIntensity > 0.3) alarms.push('KNOCK');
    if (valveFloatActive) alarms.push(this.specs.isRotary ? 'APEX CHATTER' : 'VALVE FLOAT');
    if (rodKnockLevel > 0.3) alarms.push('ROD KNOCK');
    if (this.damage.headGasket < 45) alarms.push('HEAD GASKET');
    t.activeAlarms = alarms;
  }
}
