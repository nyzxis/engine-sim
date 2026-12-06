import type {
  AudioMixerLevels,
  DerivedEngineSpecs,
  EngineConfig,
  TelemetryFrame,
} from '../engine/types';
import { ENGINE_WORKLET_CODE } from './engineWorklet';

export const DEFAULT_MIXER_LEVELS: AudioMixerLevels = {
  master: 0.62,
  exhaust: 0.85,
  intake: 0.75,
  boost: 0.8,
  mechanical: 0.65,
  room: 0.55,
};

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
  const durationSec = 0.24;
  const len = Math.floor(ctx.sampleRate * durationSec);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  const L = buf.getChannelData(0);
  const R = buf.getChannelData(1);

  for (let i = 0; i < len; i++) {
    const t = i / len;
    const decay = Math.exp(-t * 14.0);
    L[i] = (Math.random() * 2 - 1) * decay;
    R[i] = (Math.random() * 2 - 1) * decay;
  }
  const taps = [0.008, 0.017, 0.029, 0.044, 0.062];
  for (let k = 0; k < taps.length; k++) {
    const idx = Math.min(len - 1, Math.floor(taps[k] * ctx.sampleRate));
    L[idx] += (k % 2 === 0 ? 0.55 : -0.4) * Math.exp(-k * 0.5);
    R[idx] += (k % 2 === 1 ? 0.55 : -0.4) * Math.exp(-k * 0.5);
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
  private stereoPanner: StereoPannerNode | null = null;
  private roomSendGain: GainNode | null = null;

  private workletNode: AudioWorkletNode | null = null;
  private workletReady = false;
  private workletLoading = false;
  private workletGain: GainNode | null = null;
  private lastConfigSignature = '';

  private chestBassEq: BiquadFilterNode | null = null;
  private headerRaspEq: BiquadFilterNode | null = null;
  private mufflerLowpass: BiquadFilterNode | null = null;

  private fallbackOsc: OscillatorNode | null = null;
  private fallbackSub: OscillatorNode | null = null;
  private fallbackGain: GainNode | null = null;

  private turboWhistleOsc: OscillatorNode | null = null;
  private turboWhistleGain: GainNode | null = null;
  private turboNoiseFilter: BiquadFilterNode | null = null;
  private turboNoiseGain: GainNode | null = null;
  private screamerFilter: BiquadFilterNode | null = null;
  private screamerGain: GainNode | null = null;

  private scOsc1: OscillatorNode | null = null;
  private scOsc2: OscillatorNode | null = null;
  private scFilter: BiquadFilterNode | null = null;
  private scNoiseFilter: BiquadFilterNode | null = null;
  private scNoiseGain: GainNode | null = null;
  private scGain: GainNode | null = null;

  private starterOsc: OscillatorNode | null = null;
  private starterGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private mixer: AudioMixerLevels = { ...DEFAULT_MIXER_LEVELS };
  private unlocked = false;
  private coolTickTimer = 0;

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.mixer.master;
  }

  public getMixer(): AudioMixerLevels {
    return { ...this.mixer };
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMasterGain();
  }

  public setVolume(vol: number): void {
    this.mixer.master = Math.max(0, Math.min(1, vol));
    this.applyMasterGain();
  }

  public setMixer(partial: Partial<AudioMixerLevels>): void {
    for (const key of Object.keys(partial) as Array<keyof AudioMixerLevels>) {
      const val = partial[key];
      if (typeof val === 'number') {
        this.mixer[key] = Math.max(0, Math.min(1.5, val));
      }
    }
    this.applyMasterGain();
    this.applyRoomGain();
  }

  public resetMixer(): AudioMixerLevels {
    this.mixer = { ...DEFAULT_MIXER_LEVELS };
    this.applyMasterGain();
    this.applyRoomGain();
    return this.getMixer();
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted ? 0 : this.mixer.master * 0.78;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
  }

  private applyRoomGain(): void {
    if (!this.ctx || !this.roomSendGain) return;
    this.roomSendGain.gain.setTargetAtTime(this.mixer.room * 0.34, this.ctx.currentTime, 0.04);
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
    this.applyRoomGain();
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
          this.workletGain.gain.value = 0.88;
          node.connect(this.workletGain).connect(this.chestBassEq);
          this.workletNode = node;
          this.workletReady = true;
          this.lastConfigSignature = '';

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
    this.masterGain.gain.value = this.muted ? 0 : this.mixer.master * 0.78;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 8;
    compressor.ratio.value = 5.5;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.16;

    this.masterGain.connect(compressor);
    if (typeof ctx.createStereoPanner === 'function') {
      this.stereoPanner = ctx.createStereoPanner();
      this.stereoPanner.pan.value = 0;
      compressor.connect(this.stereoPanner);
      this.stereoPanner.connect(ctx.destination);
    } else {
      compressor.connect(ctx.destination);
    }

    const convolver = ctx.createConvolver();
    convolver.buffer = createDynoRoomImpulse(ctx);
    this.roomSendGain = ctx.createGain();
    this.roomSendGain.gain.value = this.mixer.room * 0.34;
    this.roomSendGain.connect(convolver).connect(this.masterGain);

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

    this.turboWhistleOsc = ctx.createOscillator();
    this.turboWhistleOsc.type = 'sine';
    const whistleLp = ctx.createBiquadFilter();
    whistleLp.type = 'lowpass';
    whistleLp.frequency.value = 5200;
    this.turboWhistleGain = ctx.createGain();
    this.turboWhistleGain.gain.value = 0;
    this.turboWhistleOsc.connect(whistleLp).connect(this.turboWhistleGain).connect(this.masterGain);
    this.turboWhistleOsc.start();

    const turboNoiseSrc = ctx.createBufferSource();
    turboNoiseSrc.buffer = this.noiseBuffer;
    turboNoiseSrc.loop = true;
    this.turboNoiseFilter = ctx.createBiquadFilter();
    this.turboNoiseFilter.type = 'bandpass';
    this.turboNoiseFilter.frequency.value = 2400;
    this.turboNoiseFilter.Q.value = 9.5;
    this.turboNoiseGain = ctx.createGain();
    this.turboNoiseGain.gain.value = 0;
    turboNoiseSrc.connect(this.turboNoiseFilter).connect(this.turboNoiseGain).connect(this.masterGain);
    this.turboNoiseGain.connect(this.roomSendGain);
    turboNoiseSrc.start();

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

    this.scOsc1 = ctx.createOscillator();
    this.scOsc1.type = 'triangle';
    this.scOsc2 = ctx.createOscillator();
    this.scOsc2.type = 'sine';
    this.scFilter = ctx.createBiquadFilter();
    this.scFilter.type = 'bandpass';
    this.scFilter.frequency.value = 1450;
    this.scFilter.Q.value = 2.2;
    this.scGain = ctx.createGain();
    this.scGain.gain.value = 0;
    this.scOsc1.connect(this.scFilter);
    this.scOsc2.connect(this.scFilter);
    this.scFilter.connect(this.scGain).connect(this.masterGain);
    this.scGain.connect(this.roomSendGain);
    this.scOsc1.start();
    this.scOsc2.start();

    const scNoiseSrc = ctx.createBufferSource();
    scNoiseSrc.buffer = this.noiseBuffer;
    scNoiseSrc.loop = true;
    this.scNoiseFilter = ctx.createBiquadFilter();
    this.scNoiseFilter.type = 'bandpass';
    this.scNoiseFilter.frequency.value = 1800;
    this.scNoiseFilter.Q.value = 3.2;
    this.scNoiseGain = ctx.createGain();
    this.scNoiseGain.gain.value = 0;
    scNoiseSrc.connect(this.scNoiseFilter).connect(this.scNoiseGain).connect(this.masterGain);
    scNoiseSrc.start();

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
      cp2: config.valvetrain.camProfile,
      ht2: config.valvetrain.headType,
      fs: config.ecu.fuelSystem,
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

    const camLopeFactor =
      config.valvetrain.camProfile === 'race_high_lift'
        ? 0.9
        : config.valvetrain.camProfile === 'sport'
          ? 0.48
          : 0.12;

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
        ? 1.0
        : config.induction.intakeManifold === 'plenum_short'
          ? 0.64
          : 0.4;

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
      mechanicalGain: config.valvetrain.headType === 'ohv_pushrod' ? 0.17 : 0.13,
      hasResonator: config.exhaust.resonator === 'helmholtz_resonator',
      hasDualBankWidth: specs.bankCount > 1,
      isDirectInjection: config.ecu.fuelSystem === 'direct_injection',
      camLopeFactor,
      displacementL: specs.displacementL,
    });
  }

  public update(
    config: EngineConfig,
    specs: DerivedEngineSpecs,
    t: TelemetryFrame,
    dtSec = 0.016,
    spatial: { exhaustBias: number; intakeBias: number; pan?: number } = { exhaustBias: 1, intakeBias: 1, pan: 0 }
  ): void {
    if (!this.ctx || !this.unlocked || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (this.stereoPanner && typeof spatial.pan === 'number') {
      this.stereoPanner.pan.setTargetAtTime(spatial.pan, now, 0.05);
    }

    const exhaustMix = this.mixer.exhaust * spatial.exhaustBias;
    const intakeMix = this.mixer.intake * spatial.intakeBias;
    const boostMix = this.mixer.boost * (0.75 + 0.35 * spatial.intakeBias);
    const mechMix = this.mixer.mechanical * spatial.intakeBias;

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
        exhaustMix,
        intakeMix,
        mechMix,
        coolantTempC: t.coolantTempC,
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
      const amp = t.running && !t.seized ? (0.14 + t.throttle * 0.25) * exhaustMix : 0;
      this.fallbackGain.gain.setTargetAtTime(amp, now, 0.02);
    }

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

    // Turbocharger Spool (narrowband Q=10 aero noise + soft capped harmonic), Flow & Screamer
    if (specs.hasTurbo && t.turboRpm > 10000 && !t.seized) {
      const turboNorm = Math.min(1, t.turboRpm / 165000);
      this.turboWhistleOsc?.frequency.setTargetAtTime(1400 + turboNorm * 3800, now, 0.03);
      this.turboWhistleGain?.gain.setTargetAtTime(
        Math.pow(turboNorm, 1.5) * 0.013 * boostMix,
        now,
        0.04
      );
      this.turboNoiseFilter?.frequency.setTargetAtTime(1350 + turboNorm * 4300, now, 0.03);
      this.turboNoiseGain?.gain.setTargetAtTime(
        Math.pow(turboNorm, 1.15) * (0.065 + t.throttle * 0.135) * boostMix,
        now,
        0.04
      );

      const nearTarget =
        config.induction.turbo.wastegateType === 'external_screamer' &&
        t.turboBoostPsi >= config.induction.turbo.wastegateTargetPsi * 0.88 &&
        t.throttle > 0.55;
      this.screamerFilter?.frequency.setTargetAtTime(750 + t.rpm * 0.08, now, 0.03);
      this.screamerGain?.gain.setTargetAtTime(nearTarget ? 0.15 * exhaustMix : 0, now, 0.04);
    } else {
      this.turboWhistleGain?.gain.setTargetAtTime(0, now, 0.05);
      this.turboNoiseGain?.gain.setTargetAtTime(0, now, 0.05);
      this.screamerGain?.gain.setTargetAtTime(0, now, 0.04);
    }

    // Supercharger Whine (dynamically tracked bandpass + lobe-mesh harmonic + rotor air)
    if (specs.hasSupercharger && t.superchargerRpm > 700 && !t.seized) {
      const scNorm = Math.min(1.15, t.superchargerRpm / 18000);
      const isTwinScrew =
        config.induction.aspiration === 'supercharger_twin_screw' ||
        (config.induction.aspiration === 'twincharged' &&
          config.induction.supercharger.type === 'twin_screw');
      const scBaseFreq = (isTwinScrew ? 440 : 310) + scNorm * 2400;
      this.scOsc1?.frequency.setTargetAtTime(scBaseFreq, now, 0.02);
      this.scOsc2?.frequency.setTargetAtTime(scBaseFreq * (isTwinScrew ? 1.5 : 2.0), now, 0.02);
      this.scFilter?.frequency.setTargetAtTime(scBaseFreq * 1.15, now, 0.02);
      this.scNoiseFilter?.frequency.setTargetAtTime(scBaseFreq * 1.35, now, 0.03);
      this.scGain?.gain.setTargetAtTime(
        (0.014 + scNorm * 0.058) * (0.28 + 0.72 * t.throttle) * boostMix,
        now,
        0.03
      );
      this.scNoiseGain?.gain.setTargetAtTime(
        (0.018 + scNorm * 0.042) * (0.25 + 0.75 * t.throttle) * boostMix,
        now,
        0.03
      );
    } else {
      this.scGain?.gain.setTargetAtTime(0, now, 0.04);
      this.scNoiseGain?.gain.setTargetAtTime(0, now, 0.04);
    }

    // Starter Motor Crank
    if (t.cranking && !t.seized) {
      const pulse = 0.65 + 0.35 * Math.sin(t.crankAngleRad * specs.firesPerRev);
      this.starterOsc?.frequency.setTargetAtTime(82 + pulse * 28, now, 0.015);
      this.starterGain?.gain.setTargetAtTime(0.15 * pulse * mechMix, now, 0.015);
    } else {
      this.starterGain?.gain.setTargetAtTime(0, now, 0.03);
    }

    // Post-Shutoff Hot Exhaust Cooling Ticks ("tink... tick")
    if (!t.running && t.egtC > 220) {
      this.coolTickTimer -= dtSec;
      if (this.coolTickTimer <= 0) {
        const heatFactor = Math.min(1, (t.egtC - 200) / 500);
        this.coolTickTimer = (0.35 + Math.random() * 0.9) / Math.max(0.25, heatFactor);
        this.triggerCoolingTick(heatFactor * mechMix);
      }
    }

    // One-Shot Event SFX
    if (t.backfirePulse > 0.15) this.triggerBackfirePop(t.backfirePulse * exhaustMix);
    if (t.shiftBurpPulse > 0.15) this.triggerShiftBurp(t.shiftBurpPulse * exhaustMix);
    if (t.bovWhooshPulse > 0.15) this.triggerBovWhoosh(t.bovWhooshPulse * boostMix);
    if (t.surgeFlutterPulse > 0.15) this.triggerSurgeFlutter(t.surgeFlutterPulse * boostMix);
    if (t.beltChirpPulse > 0.15) this.triggerBeltChirp(t.beltChirpPulse * mechMix);
    if (t.knockPingPulse > 0.15) this.triggerKnockPing(t.knockPingPulse * mechMix);
    if (t.catastrophicCrunchPulse > 0.2) this.triggerSeizureCrunch(t.catastrophicCrunchPulse);
    if (t.starterClunkPulse > 0.2) this.triggerStarterStallClunk();
  }

  private triggerCoolingTick(intensity: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(2800 + Math.random() * 2400, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.055 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.025);
    osc.connect(gain).connect(this.masterGain);
    if (this.roomSendGain) gain.connect(this.roomSendGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  private triggerShiftBurp(intensity: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const start = now + i * 0.036;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(220 - i * 45, start);
      filter.Q.value = 1.3;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.32 * intensity * (1 - i * 0.3), start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.065);
      src.connect(filter).connect(gain).connect(this.masterGain);
      if (this.roomSendGain) gain.connect(this.roomSendGain);
      src.start(start);
      src.stop(start + 0.07);
    }
  }

  private triggerBeltChirp(intensity: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(3250, now);
    osc.frequency.exponentialRampToValueAtTime(2600, now + 0.08);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.08 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  private triggerBackfirePop(intensity: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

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
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Sharp 11 ms bandpass noise detonation snap + faint 8 ms damped block knock (zero coin-cling ring)
    const snap = this.ctx.createBufferSource();
    snap.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(5800 + Math.random() * 1800, now);
    bp.Q.value = 4.5;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.14 * intensity, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.011);
    snap.connect(bp).connect(nGain).connect(this.masterGain);
    snap.start(now, Math.random() * 1.5, 0.015);
    snap.stop(now + 0.015);

    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(1050, now);
    const tGain = this.ctx.createGain();
    tGain.gain.setValueAtTime(0.035 * intensity, now);
    tGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.008);
    thud.connect(tGain).connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.01);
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
