import { describe, expect, it } from 'vitest';
import { getPresetById, validateImportedConfig } from '../presets';
import type { EngineLayout } from '../types';
import { EngineSimulator } from './EngineSimulator';
import { computeExhaustBackpressurePsi } from './inductionExhaust';
import { getEngineGeometry } from './kinematics';

function stepSeconds(sim: EngineSimulator, totalSec: number, stepDt = 1 / 60) {
  let frame = sim.step(stepDt);
  const steps = Math.round(totalSec / stepDt);
  for (let i = 1; i < steps; i++) {
    frame = sim.step(stepDt);
  }
  return frame;
}

describe('EngineSimulator Physics & Failure Verification', () => {
  it('supports all 17 engine layouts with valid displacement and stable idle', () => {
    const layouts: Array<{ layout: EngineLayout; expectedUnits: number }> = [
      { layout: 'I1', expectedUnits: 1 },
      { layout: 'I2', expectedUnits: 2 },
      { layout: 'I3', expectedUnits: 3 },
      { layout: 'I4', expectedUnits: 4 },
      { layout: 'I5', expectedUnits: 5 },
      { layout: 'I6', expectedUnits: 6 },
      { layout: 'V6', expectedUnits: 6 },
      { layout: 'V8', expectedUnits: 8 },
      { layout: 'V10', expectedUnits: 10 },
      { layout: 'V12', expectedUnits: 12 },
      { layout: 'V16', expectedUnits: 16 },
      { layout: 'F4', expectedUnits: 4 },
      { layout: 'F6', expectedUnits: 6 },
      { layout: 'W16', expectedUnits: 16 },
      { layout: 'R2', expectedUnits: 2 },
      { layout: 'R3', expectedUnits: 3 },
      { layout: 'R4', expectedUnits: 4 },
    ];

    for (const item of layouts) {
      const cfg = getPresetById('i4-jdm');
      cfg.architecture.layout = item.layout;
      if (item.layout === 'W16' || item.layout === 'V8' || item.layout === 'V16') {
        cfg.architecture.vAngleDeg = 90;
      }
      const specs = getEngineGeometry(cfg);
      expect(specs.unitCount).toBe(item.expectedUnits);
      expect(specs.displacementCc).toBeGreaterThan(300);

      const sim = new EngineSimulator(cfg);
      const frame = stepSeconds(sim, 2.0);
      expect(Number.isFinite(frame.rpm)).toBe(true);
      expect(frame.running).toBe(true);
      expect(frame.rpm).toBeGreaterThan(450);
    }
  });

  it('models NA vs Single Turbo vs Twincharged vs Quad-Turbo W16 boost accurately', () => {
    // 1. NA JDM I4 -> near zero boost under WOT
    const naSim = new EngineSimulator(getPresetById('i4-jdm'));
    naSim.setControls({ throttle: 1, dynoBrakeLoad: 0.5 });
    const naFrame = stepSeconds(naSim, 2.5);
    expect(naFrame.boostPsi).toBeLessThan(0.5);

    // 2. Supercharged V8 -> instant positive boost and measurable crank parasitic drag
    const scSim = new EngineSimulator(getPresetById('v8-sc'));
    scSim.setControls({ throttle: 1, dynoBrakeLoad: 0.65 });
    const scFrame = stepSeconds(scSim, 2.0);
    expect(scFrame.superchargerBoostPsi).toBeGreaterThan(4);
    expect(scFrame.scParasiticTorqueNm).toBeGreaterThan(10);

    // 3. Twincharged Rally I4 -> SC gives immediate low-RPM boost, then turbo compounds on top
    const tcSim = new EngineSimulator(getPresetById('i4-twincharged'));
    tcSim.setControls({ throttle: 1, dynoBrakeLoad: 0.7 });
    const tcEarly = stepSeconds(tcSim, 0.14);
    expect(tcEarly.superchargerBoostPsi).toBeGreaterThan(2.5);
    const tcFrame = stepSeconds(tcSim, 2.86);
    expect(tcFrame.turboBoostPsi).toBeGreaterThan(8);
    expect(tcFrame.superchargerBoostPsi).toBeGreaterThan(1.0);
    expect(tcFrame.boostPsi).toBeGreaterThan(tcFrame.turboBoostPsi);

    // 4. Quad-Turbo W16 -> huge power and boost
    const w16Sim = new EngineSimulator(getPresetById('w16-quad'));
    w16Sim.setControls({ throttle: 1, dynoBrakeLoad: 0.75 });
    const w16Frame = stepSeconds(w16Sim, 3.2);
    expect(w16Frame.boostPsi).toBeGreaterThan(12);
    expect(w16Frame.powerHp).toBeGreaterThan(800);
  });

  it('computes significantly higher exhaust backpressure on restricted stock exhaust vs straight pipe', () => {
    const restrictedCfg = getPresetById('i6-turbo');
    restrictedCfg.exhaust = {
      headerType: 'cast_log',
      pipeDiameterIn: 1.75,
      catalyticConverter: 'stock_cat',
      resonator: 'helmholtz_resonator',
      muffler: 'chambered_quiet',
      mufflerBrand: 'oem',
      exhaustLayout: 'single_exit',
    };
    const freeCfg = getPresetById('i6-turbo');
    freeCfg.exhaust = {
      headerType: 'long_tube_equal',
      pipeDiameterIn: 3.75,
      catalyticConverter: 'test_pipe_catless',
      resonator: 'none',
      muffler: 'straight_pipe_none',
      mufflerBrand: 'straight_pipe',
      exhaustLayout: 'dual_exit',
    };

    const s1 = new EngineSimulator(restrictedCfg);
    s1.setControls({ throttle: 1, dynoBrakeLoad: 0.5 });
    const f1 = stepSeconds(s1, 3.0);

    const s2 = new EngineSimulator(freeCfg);
    s2.setControls({ throttle: 1, dynoBrakeLoad: 0.5 });
    const f2 = stepSeconds(s2, 3.0);

    expect(f1.backpressurePsi).toBeGreaterThan(f2.backpressurePsi * 2.5);
  });

  it('triggers real over-rev valve float and thrown connecting rod when rev limiter is bypassed', () => {
    const cfg = getPresetById('i4-jdm');
    cfg.bottomEnd.conrods = 'cast_iron';
    cfg.valvetrain.valveSprings = 'stock';
    cfg.ecu.revLimiterEnabled = false;

    const sim = new EngineSimulator(cfg);
    sim.setControls({ throttle: 1.0, dynoBrakeLoad: 0 });
    const frame = stepSeconds(sim, 6.0);
    const dmg = sim.getDamage();

    expect(dmg.valvetrain).toBeLessThan(90);
    expect(dmg.rods).toBeLessThan(85);
    const hasFailure =
      dmg.cylinders.some((c) => c === 'thrown_rod' || c === 'bent_valve' || c === 'knocking') ||
      dmg.seized ||
      frame.valveFloatActive;
    expect(hasFailure).toBe(true);
    expect(dmg.events.some((e) => e.code === 'VALVE_FLOAT' || e.code === 'THROWN_ROD' || e.code === 'ROD_KNOCK')).toBe(
      true
    );
  });

  it('shatters rotary apex seals on extreme over-rev / detonation', () => {
    const cfg = getPresetById('r4-787b');
    cfg.valvetrain.apexSeals = 'cast_oem';
    cfg.ecu.revLimiterEnabled = false;
    const sim = new EngineSimulator(cfg);
    sim.setFaults({ extremeLean: true, badFuel: true });
    sim.setControls({ throttle: 1.0, dynoBrakeLoad: 0.25 });
    stepSeconds(sim, 7.0);

    const dmg = sim.getDamage();
    expect(dmg.cylinders.some((c) => c === 'apex_blown')).toBe(true);
  });

  it('seizes crankshaft on oil starvation, stalls starter, and recovers cleanly on rebuild', () => {
    const sim = new EngineSimulator(getPresetById('i6-turbo'));
    sim.setFaults({ oilDrain: true });
    sim.setControls({ throttle: 0.85, dynoBrakeLoad: 0.2 });

    const frame = stepSeconds(sim, 12.0);
    const dmg = sim.getDamage();

    expect(dmg.seized).toBe(true);
    expect(dmg.bearings).toBe(0);
    expect(frame.seized).toBe(true);
    expect(frame.rpm).toBe(0);
    expect(frame.running).toBe(false);
    expect(dmg.seizeReason).toBeTruthy();

    // Attempting to crank starter while seized stalls on locked crank
    sim.triggerStartEngine();
    const crankAttempt = stepSeconds(sim, 0.3);
    expect(crankAttempt.rpm).toBe(0);
    expect(crankAttempt.starterStalled).toBe(true);

    // Rebuilding engine clears seizure & restores 100% health
    sim.rebuildEngine(true);
    const rebuiltFrame = stepSeconds(sim, 1.0);
    const rebuiltDmg = sim.getDamage();
    expect(rebuiltDmg.seized).toBe(false);
    expect(rebuiltDmg.bearings).toBe(100);
    expect(rebuiltFrame.running).toBe(true);
    expect(rebuiltFrame.rpm).toBeGreaterThan(400);
  });

  it('blows head gasket and triggers thermal seizure when cooling is disabled under load', () => {
    const cfg = getPresetById('v8-sc');
    cfg.valvetrain.headGasket = 'composite';
    const sim = new EngineSimulator(cfg);
    sim.setFaults({ coolingDisabled: true });
    sim.setControls({ throttle: 1.0, dynoBrakeLoad: 0.25 });

    let peakCoolantC = 0;
    for (let i = 0; i < 60 * 22; i++) {
      const f = sim.step(1 / 60);
      peakCoolantC = Math.max(peakCoolantC, f.coolantTempC);
    }
    const dmg = sim.getDamage();

    expect(dmg.headGasket).toBeLessThan(50);
    expect(peakCoolantC).toBeGreaterThan(125);
    expect(dmg.seized).toBe(true);
  });

  it('completes an automated dyno pull and records valid HP/Torque curves', () => {
    const sim = new EngineSimulator(getPresetById('i4-twincharged'));
    sim.startDynoPull();
    stepSeconds(sim, 16.0);
    const runs = sim.getDynoRuns();

    expect(runs.latest).not.toBeNull();
    expect(runs.latest!.samples.length).toBeGreaterThan(10);
    expect(runs.latest!.peakHp).toBeGreaterThan(250);
    expect(runs.latest!.peakTorqueNm).toBeGreaterThan(200);
  });

  it('exhibits realistic rotational inertia, plenum throttle lag, and rate-based BOV trigger', () => {
    const sim = new EngineSimulator(getPresetById('f4-boxer'));
    // A very short 150ms throttle blip should NOT jump immediately to redline
    sim.setControls({ throttle: 0.35, dynoBrakeLoad: 0 });
    const blipFrame = stepSeconds(sim, 0.15);
    expect(blipFrame.rpm).toBeLessThan(3500);
    expect(blipFrame.throttle).toBeGreaterThan(0.15);
    expect(blipFrame.throttle).toBeLessThan(0.35);

    // Build full boost under load, then release throttle smoothly -> triggers BOV whoosh once
    sim.setControls({ throttle: 1.0, dynoBrakeLoad: 0.65 });
    const boosted = stepSeconds(sim, 2.5);
    expect(boosted.turboBoostPsi).toBeGreaterThan(10);

    sim.setControls({ throttle: 0, dynoBrakeLoad: 0.2 });
    let sawBov = false;
    for (let i = 0; i < 40; i++) {
      const f = sim.step(1 / 60);
      if (f.bovWhooshPulse > 0.2) sawBov = true;
    }
    expect(sawBov).toBe(true);
  });

  it('triggers shift burp pulse on gearbox upshift under throttle and supercharger belt chirp', () => {
    const sim = new EngineSimulator(getPresetById('v8-sc'));
    sim.setControls({ mode: 'gearbox', gear: 1, clutch: 1, throttle: 0.9 });
    stepSeconds(sim, 2.2);

    // Upshift 1 -> 2 under load
    sim.setControls({ gear: 2 });
    const shiftFrame = sim.step(1 / 60);
    expect(shiftFrame.shiftBurpPulse).toBeGreaterThan(0.5);

    // Snap supercharger throttle rapidly from 0 to 1
    sim.setControls({ mode: 'dyno', throttle: 0 });
    stepSeconds(sim, 0.4);
    sim.setControls({ throttle: 1.0 });
    let sawChirp = false;
    for (let i = 0; i < 15; i++) {
      const f = sim.step(1 / 60);
      if (f.beltChirpPulse > 0.2) sawChirp = true;
    }
    expect(sawChirp).toBe(true);
  });

  it('orders exhaust backpressure cleanly by muffler brand and migrates legacy saved configs', () => {
    const base = getPresetById('i4-jdm');
    const specs = getEngineGeometry(base);
    const bp = (brand: typeof base.exhaust.mufflerBrand) => {
      const c = getPresetById('i4-jdm');
      c.exhaust.mufflerBrand = brand;
      return computeExhaustBackpressurePsi(c, specs, 180);
    };

    expect(bp('oem')).toBeGreaterThan(bp('borla'));
    expect(bp('borla')).toBeGreaterThan(bp('akrapovic'));
    expect(bp('tomei')).toBeGreaterThan(bp('straight_pipe'));

    const legacy = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
    delete (legacy.valvetrain as Record<string, unknown>).valveCoverFinish;
    delete (legacy.exhaust as Record<string, unknown>).mufflerBrand;
    (legacy.exhaust as Record<string, unknown>).muffler = 'chambered_quiet';

    const migrated = validateImportedConfig(legacy);
    expect(migrated).not.toBeNull();
    expect(migrated!.valvetrain.valveCoverFinish).toBe('carbon_weave');
    expect(migrated!.exhaust.mufflerBrand).toBe('oem');
  });
});
