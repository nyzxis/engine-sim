import type {
  DerivedEngineSpecs,
  EngineConfig,
  TelemetryFrame,
} from '../engine/types';
import { ENGINE_WORKLET_CODE } from './engineWorklet';

function createNoiseBuffer(ctx: AudioContext, seconds = 2.5): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createDynoRoomImpulse(ctx: AudioContext): AudioBuffer {
  // Synthesize a tight 0.22s stereo indoor concrete dyno-bay impulse response
  const durationSec = 0.22;
  const len = Math.floor(ctx.sampleRate * durationSec);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);

  for (let i = 0; i < len; i++) {
    const t = i / len;
    const decay = Math.exp(-t * 14.5);
    L[i] = (Math.random() * 2 - 1) * decay;
    R[i] = (Math.random() * 2 - 1) * decay;
  }
  // Distinct early concrete wall reflection spikes
  const taps = [0.008, 0.017, 0.029, 0.043];
  for (let k = 0; k < taps.length; k++) {
    const idx = Math.min(len - 1, Math.floor(taps[k] * ctx.sampleRate));
    L[idx] += (k % 2 === 0 ? 0.55 : -0.4) * Math.exp(-k * 0.55);
    R[idx] += (k % 2 === 1 ? 0.55 : -0.4) * Math.exp(-k * 0.55);
  }
  return buf;
}

function makeDistortionCurve(amount = 18): Float32Array<ArrayBuffer> {
  const n = 256;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

export class EngineAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private roomSendGain: GainNode | null = null;

  // Worklet Engine Voice
  private workletNode: AudioWorkletNode | null = null;
  private workletReady = false;
  private workletLoading = false;
  private workletGain: GainNode | null = null;
  private lastConfigSignature = '';

  // Exhaust Tone Shaping EQ Chain
  private chestBassEq: BiquadFilterNode | null = null;
  private headerRaspEq: BiquadFilterNode | null = null;
  private mufflerLowpass: BiquadFilterNode | null = null;

  // Fallback Oscillator Voice (only if AudioWorklet fails)
  private fallbackOsc: OscillatorNode | null = null;
  private fallbackSub: OscillatorNode | null = null;
  private fallbackGain: GainNode | null = null;

  // Forced Induction Voices
  private turboWhistleOsc: OscillatorNode | null = null;
  private turboWhistleGain: GainNode | null = null;
  private turboNoiseFilter: BiquadFilterNode | null = null;
  private turboNoiseGain: GainNode | null = null;
  private screamerFilter: BiquadFilterNode | null = null;
  private screamerGain: GainNode | null = null;

  private scOsc1: OscillatorNode | null = null;
  private scOsc2: OscillatorNode | null = null;
  private scGain: GainNode | null = null;

  // Starter motor voice
  private starterOsc: OscillatorNode | null = null;
  private starterGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private volume = 0.55;
  private unlocked = false;

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMasterGain();
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.applyMasterGain();
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted ? 0 : this.volume * 0.72;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
  }

  public async unlock(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.buildGraph(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        return false;
      }
    }

    if (!this.workletReady && !this.workletLoading && this.ctx.audioWorklet) {
      this.loadWorkletModule(this.ctx);
    }

    this.unlocked = this.ctx.state === 'running';
    this.applyMasterGain();
    return this.unlocked;
  }

  private loadWorkletModule(ctx: AudioContext): void {
    this.workletLoading = true;
    try {
      const blob = new Blob([ENGINE_WORKLET_CODE], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      ctx.audioWorklet
        .addModule(blobUrl)
        .then(() => {
          URL.revokeObjectURL(blobUrl);
          if (!this.ctx || !this.chestBassEq) return;
          const node = new AudioWorkletNode(this.ctx, 'apex-engine-processor', {
            numberOfInputs: 0,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          this.workletGain = this.ctx.createGain();
          this.workletGain.gain.value = 0.85;
          node.connect(this.workletGain).connect(this.chestBassEq);
          this.workletNode = node;
          this.workletReady = true;
          this.lastConfigSignature = '';

          // Silence fallback oscillator once worklet is live
          if (this.fallbackGain) {
            this.fallbackGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
          }
        })
        .catch(() => {
          URL.revokeObjectURL(blobUrl);
          this.workletReady = false;
        })
        .finally(() => {
          this.workletLoading = false;
        });
    } catch {
      this.workletLoading = false;
      this.workletReady = false;
    }
  }

  private buildGraph(ctx: AudioContext): void {
    this.noiseBuffer = createNoiseBuffer(ctx, 2.5);

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.72;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 8;
    compressor.ratio.value = 5.5;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.16;

    this.masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    // Stereo Dyno-Cell Room Convolver
    const convolver = ctx.createConvolver();
    convolver.buffer = createDynoRoomImpulse(ctx);
    this.roomSendGain = ctx.createGain();
    this.roomSendGain.gain.value = 0.18;
    this.roomSendGain.connect(convolver).connect(this.masterGain);

    // Exhaust EQ & Dynamic Lowpass Chain
    this.chestBassEq = ctx.createBiquadFilter();
    this.chestBassEq.type = 'lowshelf';
    this.chestBassEq.frequency.value = 95;
    this.chestBassEq.gain.value = 6.5;

    this.headerRaspEq = ctx.createBiquadFilter();
    this.headerRaspEq.type = 'peaking';
    this.headerRaspEq.frequency.value = 560;
    this.headerRaspEq.Q.value = 1.25;
    this.headerRaspEq.gain.value = 4.0;

    this.mufflerLowpass = ctx.createBiquadFilter();
    this.mufflerLowpass.type = 'lowpass';
    this.mufflerLowpass.frequency.value = 1800;
    this.mufflerLowpass.Q.value = 0.9;

    this.chestBassEq
      .connect(this.headerRaspEq)
      .connect(this.mufflerLowpass)
      .connect(this.masterGain);
    this.mufflerLowpass.connect(this.roomSendGain);

    // Fallback oscillator bank (active only before/without AudioWorklet)
    this.fallbackOsc = ctx.createOscillator();
    this.fallbackOsc.type = 'sawtooth';
    this.fallbackSub = ctx.createOscillator();
    this.fallbackSub.type = 'triangle';
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeDistortionCurve(18);
    this.fallbackGain = ctx.createGain();
    this.fallbackGain.gain.value = 0;
    this.fallbackOsc.connect(shaper);
    this.fallbackSub.connect(shaper);
    shaper.connect(this.fallbackGain).connect(this.chestBassEq);
    this.fallbackOsc.start();
    this.fallbackSub.start();

    // Turbocharger Spool Whistle & Aero Compressor Flow
    this.turboWhistleOsc = ctx.createOscillator();
    this.turboWhistleOsc.type = 'sine';
    this.turboWhistleGain = ctx.createGain();
    this.turboWhistleGain.gain.value = 0;
    this.turboWhistleOsc.connect(this.turboWhistleGain).connect(this.masterGain);
    this.turboWhistleOsc.start();

    const turboNoiseSrc = ctx.createBufferSource();
    turboNoiseSrc.buffer = this.noiseBuffer;
    turboNoiseSrc.loop = true;
    this.turboNoiseFilter = ctx.createBiquadFilter();
    this.turboNoiseFilter.type = 'bandpass';
    this.turboNoiseFilter.frequency.value = 2600;
    this.turboNoiseFilter.Q.value = 2.1;
    this.turboNoiseGain = ctx.createGain();
    this.turboNoiseGain.gain.value = 0;
    turboNoiseSrc.connect(this.turboNoiseFilter).connect(this.turboNoiseGain).connect(this.masterGain);
    turboNoiseSrc.start();

    // External Wastegate Screamer Pipe voice
    const screamerSrc = ctx.createBufferSource();
    screamerSrc.buffer = this.noiseBuffer;
    screamerSrc.loop = true;
    this.screamerFilter = ctx.createBiquadFilter();
    this.screamerFilter.type = 'bandpass';
    this.screamerFilter.frequency.value = 950;
    this.screamerFilter.Q.value = 1.4;
    this.screamerGain = ctx.createGain();
    this.screamerGain.gain.value = 0;
    screamerSrc.connect(this.screamerFilter).connect(this.screamerGain).connect(this.masterGain);
    this.screamerGain.connect(this.roomSendGain);
    screamerSrc.start();

    // Supercharger Dual-Harmonic Rotor Whine
    this.scOsc1 = ctx.createOscillator();
    this.scOsc1.type = 'sawtooth';
    this.scOsc2 = ctx.createOscillator();
    this.scOsc2.type = 'triangle';
    const scFilter = ctx.createBiquadFilter();
    scFilter.type = 'bandpass';
    scFilter.frequency.value = 1550;
    scFilter.Q.value = 1.8;
    this.scGain = ctx.createGain();
    this.scGain.gain.value = 0;
    this.scOsc1.connect(scFilter);
    this.scOsc2.connect(scFilter);
    scFilter.connect(this.scGain).connect(this.masterGain);
    this.scGain.connect(this.roomSendGain);
    this.scOsc1.start();
    this.scOsc2.start();

    // Starter Motor Crank
    this.starterOsc = ctx.createOscillator();
    this.starterOsc.type = 'sawtooth';
    this.starterOsc.frequency.value = 88;
    const starterFilter = ctx.createBiquadFilter();
    starterFilter.type = 'lowpass';
    starterFilter.frequency.value = 460;
    this.starterGain = ctx.createGain();
    this.starterGain.gain.value = 0;
    this.starterOsc.connect(starterFilter).connect(this.starterGain).connect(this.masterGain);
    this.starterOsc.start();
  }

  private syncWorkletConfig(config: EngineConfig, specs: DerivedEngineSpecs): void {
    if (!this.workletNode || !this.ctx) return;
    const sig = JSON.stringify({
      l: config.architecture.layout,
      cp: config.architecture.crankPlane,
      v: config.architecture.vAngleDeg,
      b: config.architecture.boreMm,
      rp: config.valvetrain.rotaryPorting,
      im: config.induction.intakeManifold,
      ht: config.exhaust.headerType,
      pd: config.exhaust.pipeDiameterIn,
      cc: config.exhaust.catalyticConverter,
      rs: config.exhaust.resonator,
      mf: config.exhaust.muffler,
      el: config.exhaust.exhaustLayout,
    });
    if (sig === this.lastConfigSignature) return;
    this.lastConfigSignature = sig;

    const sr = this.ctx.sampleRate;
    const isUel = config.exhaust.headerType === 'unequal_length';
    const isLong = config.exhaust.headerType === 'long_tube_equal';

    const runnerDelaysSamples = specs.cylinders.map((c) => {
      const base = isLong ? 28 : 14;
      const zSpread = Math.round(Math.abs(c.zOffset) * 28);
      // UEL headers intentionally offset one bank by ~2.7ms for Boxer pulse
      const bankOffset = isUel && c.bankIndex % 2 === 1 ? Math.round(sr * 0.0027) : 0;
      return base + zSpread + bankOffset;
    });

    const mufflerDamp =
      config.exhaust.muffler === 'chambered_quiet'
        ? 0.78
        : config.exhaust.muffler === 'turbo_flow'
          ? 0.52
          : config.exhaust.muffler === 'straight_through_cannon'
            ? 0.28
            : 0.12;

    const catDamp =
      config.exhaust.catalyticConverter === 'stock_cat'
        ? 0.65
        : config.exhaust.catalyticConverter === 'high_flow_cat'
          ? 0.3
          : 0.05;

    const portingStyle =
      config.valvetrain.rotaryPorting === 'peripheral_port'
        ? 3
        : config.valvetrain.rotaryPorting === 'bridge_port'
          ? 2
          : config.valvetrain.rotaryPorting === 'street_port'
            ? 1
            : 0;

    const pipeDelay1 = Math.round(
      (isLong ? 98 : 62) * (sr / 48000) * (1 + specs.displacementL * 0.04)
    );
    const pipeDelay2 = Math.round(
      (config.exhaust.exhaustLayout === 'side_exit_hood_dump' ? 95 : 195) *
        (sr / 48000) *
        (0.85 + config.exhaust.pipeDiameterIn * 0.06)
    );

    const itbIntakeGain =
      config.induction.intakeManifold === 'itb'
        ? 0.95
        : config.induction.intakeManifold === 'plenum_short'
          ? 0.6
          : 0.38;

    this.workletNode.port.postMessage({
      type: 'config',
      unitCount: specs.unitCount,
      isRotary: specs.isRotary,
      firingPhasesDeg: specs.cylinders.map((c) => c.firingPhaseDeg),
      bankIndices: specs.cylinders.map((c) => c.bankIndex),
      runnerDelaysSamples,
      portingStyle,
      mufflerDamp,
      catDamp,
      pipeDelay1,
      pipeDelay2,
      itbIntakeGain,
      mechanicalGain: config.valvetrain.headType === 'ohv_pushrod' ? 0.16 : 0.12,
      hasResonator: config.exhaust.resonator === 'helmholtz_resonator',
      hasDualBankWidth: specs.bankCount > 1,
    });
  }

  public update(
    config: EngineConfig,
    specs: DerivedEngineSpecs,
    t: TelemetryFrame
  ): void {
    if (!this.ctx || !this.unlocked || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // 1. Update Worklet or Fallback Voice
    if (this.workletReady && this.workletNode) {
      this.syncWorkletConfig(config, specs);
      const cylCodes = t.cylinderStatuses.map((st) =>
        st === 'thrown_rod'
          ? 3
          : st === 'bent_valve' || st === 'apex_blown' || st === 'melted_piston'
            ? 2
            : st === 'knocking'
              ? 1
              : 0
      );
      this.workletNode.port.postMessage({
        type: 'state',
        rpm: t.rpm,
        throttle: t.throttle,
        load: Math.min(1, Math.max(0, t.indicatedTorqueNm / Math.max(120, specs.displacementL * 180))),
        boostPsi: t.boostPsi,
        afr: t.afr,
        running: t.running,
        cranking: t.cranking,
        seized: t.seized,
        revLimiterCut: t.revLimiterActive,
        antiLag: t.antiLagActive,
        rodKnockLevel: t.rodKnockLevel,
        valveFloat: t.valveFloatActive,
        cylStatuses: cylCodes,
      });
    } else if (this.fallbackOsc && this.fallbackSub && this.fallbackGain) {
      const firesPerSec = Math.max(4, (t.rpm / 60) * specs.firesPerRev);
      this.fallbackOsc.frequency.setTargetAtTime(Math.max(18, firesPerSec), now, 0.015);
      this.fallbackSub.frequency.setTargetAtTime(Math.max(16, firesPerSec * 0.5), now, 0.015);
      const amp = t.running && !t.seized ? 0.14 + t.throttle * 0.25 : 0;
      this.fallbackGain.gain.setTargetAtTime(amp, now, 0.02);
    }

    // 2. Dynamic Exhaust Filter & EQ Shaping
    const mufCut =
      config.exhaust.muffler === 'chambered_quiet'
        ? 520
        : config.exhaust.muffler === 'turbo_flow'
          ? 1250
          : config.exhaust.muffler === 'straight_through_cannon'
            ? 2450
            : 3600;
    const catFactor =
      config.exhaust.catalyticConverter === 'stock_cat'
        ? 0.72
        : config.exhaust.catalyticConverter === 'high_flow_cat'
          ? 0.9
          : 1.1;
    const turboMuffle = specs.hasTurbo ? 0.78 : 1.0;
    const cutoff =
      (mufCut * catFactor * turboMuffle + t.rpm * 0.34 + t.throttle * 1450) *
      (0.75 + config.exhaust.pipeDiameterIn * 0.12);

    this.mufflerLowpass?.frequency.setTargetAtTime(
      Math.max(220, Math.min(8200, cutoff)),
      now,
      0.025
    );

    const chestFreq = Math.max(68, Math.min(125, 118 - specs.displacementL * 5.2));
    this.chestBassEq?.frequency.setTargetAtTime(chestFreq, now, 0.05);
    this.chestBassEq?.gain.setTargetAtTime(5.5 + t.throttle * 3.5, now, 0.04);

    const raspFreq = specs.isRotary ? 820 : 480 + (specs.unitCount >= 8 ? 110 : 0);
    this.headerRaspEq?.frequency.setTargetAtTime(raspFreq, now, 0.05);
    this.headerRaspEq?.gain.setTargetAtTime(
      config.exhaust.muffler === 'chambered_quiet' ? 1.5 : 4.2 + t.throttle * 2.5,
      now,
      0.04
    );

    // 3. Turbocharger Spool Whistle, Aero Rush & External Screamer Pipe
    if (specs.hasTurbo && t.turboRpm > 10000 && !t.seized) {
      const turboNorm = Math.min(1, t.turboRpm / 165000);
      this.turboWhistleOsc?.frequency.setTargetAtTime(1750 + turboNorm * 6200, now, 0.03);
      this.turboWhistleGain?.gain.setTargetAtTime(
        Math.pow(turboNorm, 1.45) * 0.052,
        now,
        0.04
      );
      this.turboNoiseFilter?.frequency.setTargetAtTime(1800 + turboNorm * 3800, now, 0.04);
      this.turboNoiseGain?.gain.setTargetAtTime(
        Math.pow(turboNorm, 1.2) * (0.045 + t.throttle * 0.11),
        now,
        0.04
      );

      // Screamer pipe opens loudly when boost hits wastegate target
      const nearTarget =
        config.induction.turbo.wastegateType === 'external_screamer' &&
        t.turboBoostPsi >= config.induction.turbo.wastegateTargetPsi * 0.88 &&
        t.throttle > 0.55;
      this.screamerFilter?.frequency.setTargetAtTime(750 + t.rpm * 0.08, now, 0.03);
      this.screamerGain?.gain.setTargetAtTime(nearTarget ? 0.15 : 0, now, 0.04);
    } else {
      this.turboWhistleGain?.gain.setTargetAtTime(0, now, 0.05);
      this.turboNoiseGain?.gain.setTargetAtTime(0, now, 0.05);
      this.screamerGain?.gain.setTargetAtTime(0, now, 0.04);
    }

    // 4. Supercharger Dual-Harmonic Whine
    if (specs.hasSupercharger && t.superchargerRpm > 700 && !t.seized) {
      const scNorm = Math.min(1.15, t.superchargerRpm / 18000);
      const isTwinScrew =
        config.induction.aspiration === 'supercharger_twin_screw' ||
        (config.induction.aspiration === 'twincharged' &&
          config.induction.supercharger.type === 'twin_screw');
      const scBaseFreq = (isTwinScrew ? 460 : 320) + scNorm * 2650;
      this.scOsc1?.frequency.setTargetAtTime(scBaseFreq, now, 0.02);
      this.scOsc2?.frequency.setTargetAtTime(scBaseFreq * 2.0, now, 0.02);
      this.scGain?.gain.setTargetAtTime(
        (0.018 + scNorm * 0.072) * (0.28 + 0.72 * t.throttle),
        now,
        0.03
      );
    } else {
      this.scGain?.gain.setTargetAtTime(0, now, 0.04);
    }

    // 5. Starter Motor Crank
    if (t.cranking && !t.seized) {
      const pulse = 0.65 + 0.35 * Math.sin(t.crankAngleRad * specs.firesPerRev);
      this.starterOsc?.frequency.setTargetAtTime(82 + pulse * 28, now, 0.015);
      this.starterGain?.gain.setTargetAtTime(0.15 * pulse, now, 0.015);
    } else {
      this.starterGain?.gain.setTargetAtTime(0, now, 0.03);
    }

    // 6. One-Shot Acoustic Events
    if (t.backfirePulse > 0.15) this.triggerBackfirePop(t.backfirePulse);
    if (t.bovWhooshPulse > 0.15) this.triggerBovWhoosh(t.bovWhooshPulse);
    if (t.surgeFlutterPulse > 0.15) this.triggerSurgeFlutter(t.surgeFlutterPulse);
    if (t.knockPingPulse > 0.15) this.triggerKnockPing(t.knockPingPulse);
    if (t.catastrophicCrunchPulse > 0.2) this.triggerSeizureCrunch(t.catastrophicCrunchPulse);
    if (t.starterClunkPulse > 0.2) this.triggerStarterStallClunk();
  }

  private triggerBackfirePop(intensity: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Low chest thump
    const thump = this.ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(145, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    const tGain = this.ctx.createGain();
    tGain.gain.setValueAtTime(0.32 * intensity, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    thump.connect(tGain).connect(this.masterGain);
    if (this.roomSendGain) tGain.connect(this.roomSendGain);
    thump.start(now);
    thump.stop(now + 0.12);

    // Sharp exhaust crack
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340 + Math.random() * 420, now);
    filter.Q.value = 1.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.36 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    src.connect(filter).connect(gain).connect(this.masterGain);
    if (this.roomSendGain) gain.connect(this.roomSendGain);
    src.start(now);
    src.stop(now + 0.15);
  }

  private triggerBovWhoosh(intensity: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(2800, now);
    filter.frequency.exponentialRampToValueAtTime(980, now + 0.34);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.28 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    src.connect(filter).connect(gain).connect(this.masterGain);
    if (this.roomSendGain) gain.connect(this.roomSendGain);
    src.start(now);
    src.stop(now + 0.38);
  }

  private triggerSurgeFlutter(intensity: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 5; i++) {
      const start = now + i * 0.062;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2100 - i * 190, start);
      filter.Q.value = 3.6;

      const gain = this.ctx.createGain();
      const amp = 0.25 * intensity * Math.pow(0.76, i);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(amp, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.054);

      src.connect(filter).connect(gain).connect(this.masterGain);
      if (this.roomSendGain) gain.connect(this.roomSendGain);
      src.start(start);
      src.stop(start + 0.06);
    }
  }

  private triggerKnockPing(intensity: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(3600 + Math.random() * 900, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.12 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  private triggerStarterStallClunk(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  private triggerSeizureCrunch(intensity: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const screech = this.ctx.createOscillator();
    screech.type = 'sawtooth';
    screech.frequency.setValueAtTime(1600, now);
    screech.frequency.exponentialRampToValueAtTime(175, now + 0.45);
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.3 * intensity, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    screech.connect(sGain).connect(this.masterGain);
    if (this.roomSendGain) sGain.connect(this.roomSendGain);
    screech.start(now);
    screech.stop(now + 0.5);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1850, now);
    filter.frequency.exponentialRampToValueAtTime(200, now + 0.52);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.45 * intensity, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.54);
    src.connect(filter).connect(nGain).connect(this.masterGain);
    if (this.roomSendGain) nGain.connect(this.roomSendGain);
    src.start(now);
    src.stop(now + 0.56);
  }

  public dispose(): void {
    this.workletNode?.disconnect();
    this.workletNode = null;
    this.workletReady = false;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
  }
}
