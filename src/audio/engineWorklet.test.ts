import { describe, expect, it } from 'vitest';
import { ENGINE_WORKLET_CODE } from './engineWorklet';

interface WorkletInstance {
  port: { onmessage: ((e: { data: unknown }) => void) | null };
  process: (inputs: Float32Array[][], outputs: Float32Array[][]) => boolean;
}

function createWorkletProcessor(): WorkletInstance {
  let RegisteredCtor: (new () => WorkletInstance) | null = null;
  class MockAudioWorkletProcessor {
    public port = { onmessage: null as ((e: { data: unknown }) => void) | null };
  }

  const factory = new Function(
    'sampleRate',
    'AudioWorkletProcessor',
    'registerProcessor',
    ENGINE_WORKLET_CODE
  );
  factory(
    48000,
    MockAudioWorkletProcessor,
    (_name: string, ctor: new () => WorkletInstance) => {
      RegisteredCtor = ctor;
    }
  );

  if (!RegisteredCtor) {
    throw new Error('ApexEngineProcessor did not register');
  }
  return new (RegisteredCtor as new () => WorkletInstance)();
}

function measureRmsAndBounds(proc: WorkletInstance, blocks = 16): { rms: number; peak: number } {
  const outL = new Float32Array(128);
  const outR = new Float32Array(128);
  let sumSq = 0;
  let count = 0;
  let peak = 0;

  for (let b = 0; b < blocks; b++) {
    proc.process([], [[outL, outR]]);
    for (let i = 0; i < 128; i++) {
      const l = outL[i];
      const r = outR[i];
      expect(Number.isFinite(l)).toBe(true);
      expect(Number.isFinite(r)).toBe(true);
      expect(Math.abs(l)).toBeLessThanOrEqual(1);
      expect(Math.abs(r)).toBeLessThanOrEqual(1);
      sumSq += 0.5 * (l * l + r * r);
      peak = Math.max(peak, Math.abs(l), Math.abs(r));
      count++;
    }
  }

  return { rms: Math.sqrt(sumSq / count), peak };
}

describe('ApexEngineProcessor DSP stability', () => {
  it('generates bounded finite stereo audio at idle, midrange, and high-RPM redline across layouts & brands', () => {
    const proc = createWorkletProcessor();

    proc.port.onmessage?.({
      data: {
        type: 'config',
        unitCount: 4,
        isRotary: false,
        firingPhasesDeg: [0, 540, 180, 360],
        bankIndices: [0, 0, 0, 0],
        runnerDelaysSamples: [14, 18, 22, 26],
        mufflerDamp: 0.1,
        catDamp: 0.05,
        crackleFactor: 1.0,
        mufflerBrandCode: 6,
        itbIntakeGain: 1.0,
        intakeResFreq: 360,
        mechanicalGain: 0.12,
        hasResonator: false,
        hasDualBankWidth: false,
        isDirectInjection: true,
        camLopeFactor: 0.9,
        displacementL: 2.0,
      },
    });

    for (const [rpm, throttle, boostPsi] of [
      [900, 0.05, -6],
      [4500, 0.55, 8],
      [9500, 1.0, 22],
    ] as const) {
      proc.port.onmessage?.({
        data: {
          type: 'state',
          rpm,
          throttle,
          load: throttle,
          boostPsi,
          exhaustMix: 0.85,
          intakeMix: 0.75,
          mechMix: 0.65,
          coolantTempC: 92,
          running: true,
          cranking: false,
          seized: false,
          revLimiterCut: false,
          antiLag: false,
          rodKnockLevel: 0.25,
          valveFloat: rpm > 9000,
          cylStatuses: [0, 0, 0, 0],
        },
      });

      const stats = measureRmsAndBounds(proc, 24);
      expect(stats.rms).toBeGreaterThan(0.005);
      expect(stats.peak).toBeLessThanOrEqual(1.0);
    }

    // Crossplane V8 & 4-Rotor Rotary stability
    for (const cfg of [
      {
        unitCount: 8,
        isRotary: false,
        firingPhasesDeg: [0, 90, 270, 450, 540, 630, 180, 360],
        bankIndices: [0, 0, 0, 0, 1, 1, 1, 1],
        runnerDelaysSamples: [12, 16, 20, 24, 12, 16, 20, 24],
        mufflerDamp: 0.42,
        mufflerBrandCode: 4,
        hasDualBankWidth: true,
        displacementL: 6.2,
      },
      {
        unitCount: 4,
        isRotary: true,
        portingStyle: 3,
        firingPhasesDeg: [0, 90, 180, 270],
        bankIndices: [0, 0, 0, 0],
        runnerDelaysSamples: [12, 16, 20, 24],
        mufflerDamp: 0.1,
        mufflerBrandCode: 6,
        hasDualBankWidth: false,
        displacementL: 2.6,
      },
    ]) {
      proc.port.onmessage?.({
        data: { type: 'config', catDamp: 0.1, itbIntakeGain: 0.8, intakeResFreq: 280, ...cfg },
      });
      proc.port.onmessage?.({
        data: { type: 'state', rpm: 6200, throttle: 0.9, load: 0.8, running: true },
      });
      const stats = measureRmsAndBounds(proc, 24);
      expect(stats.rms).toBeGreaterThan(0.01);
      expect(stats.peak).toBeLessThanOrEqual(1.0);
    }
  });
});
