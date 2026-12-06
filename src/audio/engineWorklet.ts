export const ENGINE_WORKLET_CODE = `
class ApexEngineProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.sampleRate = typeof sampleRate === 'number' ? sampleRate : 48000;

    // Config parameters
    this.unitCount = 4;
    this.isRotary = false;
    this.firingPhases = [0, 540, 180, 360];
    this.bankIndices = [0, 0, 0, 0];
    this.runnerDelays = [14, 18, 22, 26];
    this.portingStyle = 0;
    this.mufflerDamp = 0.36;
    this.catDamp = 0.25;
    this.crackleFactor = 0.7;
    this.mufflerBrandCode = 0; // 0=akrapovic,1=hks,2=tomei,3=yoshimura,4=borla,5=oem,6=straight_pipe
    this.itbIntakeGain = 0.55;
    this.intakeResFreq = 260;
    this.mechanicalGain = 0.12;
    this.hasResonator = false;
    this.hasDualBankWidth = false;
    this.isDirectInjection = false;
    this.camLopeFactor = 0.2;
    this.displacementL = 2.0;

    // Live state targets & mixer channel weights
    this.targetRpm = 950;
    this.targetThrottle = 0;
    this.targetLoad = 0.1;
    this.targetBoost = 0;
    this.exhaustMix = 0.85;
    this.intakeMix = 0.75;
    this.mechMix = 0.65;
    this.coolantTempC = 86;
    this.running = true;
    this.cranking = false;
    this.seized = false;
    this.revLimiterCut = false;
    this.antiLag = false;
    this.rodKnockLevel = 0;
    this.valveFloat = false;
    this.cylStatuses = new Array(16).fill(0);

    // Smoothed sample-rate values
    this.curRpm = 950;
    this.curThrottle = 0;
    this.curLoad = 0.1;
    this.curExhMix = 0.85;
    this.curIntMix = 0.75;
    this.curMechMix = 0.65;
    this.crankDeg = 0;

    // PRNG & smooth organic per-cylinder cycle jitter (no zipper clicks)
    this.rng = 133742069;
    this.prevNoise = 0;
    this.cylAmpTarget = new Float32Array(16);
    this.cylAmpCurr = new Float32Array(16);
    this.prevCylDeg = new Float32Array(16);
    for (let i = 0; i < 16; i++) {
      this.cylAmpTarget[i] = 1.0;
      this.cylAmpCurr[i] = 1.0;
      this.prevCylDeg[i] = 999;
    }

    // Bank propagation delay ring buffers (size 1024 power of 2)
    this.bufMask = 1023;
    this.bankL = new Float32Array(1024);
    this.bankR = new Float32Array(1024);
    this.writeIdx = 0;

    // Gentle acoustic exhaust smoothness + gas flow shaping
    this.turbLp1 = 0;
    this.turbLp2 = 0;
    this.fanLp = 0;
    this.pinkState = 0;
    this.airLp = 0;

    // Stereo exhaust body SVFs (chest warmth + header bark + top scream)
    this.svf1LowL = 0; this.svf1BandL = 0;
    this.svf1LowR = 0; this.svf1BandR = 0;
    this.svf2LowL = 0; this.svf2BandL = 0;
    this.svf2LowR = 0; this.svf2BandR = 0;

    // Helmholtz Intake Cavity SVF
    this.intSvfLow = 0;
    this.intSvfBand = 0;
    this.intAirLp = 0;

    // DC blocker states
    this.dcPrevInL = 0; this.dcPrevOutL = 0;
    this.dcPrevInR = 0; this.dcPrevOutR = 0;

    // One-shot transient envelopes
    this.popEnv = 0;
    this.popPhase = 0;
    this.popFreq = 115;
    this.knockEnv = 0;
    this.knockPhase = 0;
    this.diTickEnv = 0;

    this.port.onmessage = (e) => {
      const msg = e.data;
      if (!msg) return;
      if (msg.type === 'config') {
        this.unitCount = Math.max(1, Math.min(16, msg.unitCount || 4));
        this.isRotary = !!msg.isRotary;
        this.firingPhases = msg.firingPhasesDeg || [0];
        this.bankIndices = msg.bankIndices || [0];
        this.runnerDelays = msg.runnerDelaysSamples || [16];
        this.portingStyle = msg.portingStyle || 0;
        this.mufflerDamp = msg.mufflerDamp ?? 0.36;
        this.catDamp = msg.catDamp ?? 0.25;
        this.crackleFactor = msg.crackleFactor ?? 0.7;
        this.mufflerBrandCode = msg.mufflerBrandCode ?? 1;
        this.itbIntakeGain = msg.itbIntakeGain ?? 0.55;
        this.intakeResFreq = Math.max(150, Math.min(620, msg.intakeResFreq ?? 260));
        this.mechanicalGain = msg.mechanicalGain ?? 0.12;
        this.hasResonator = !!msg.hasResonator;
        this.hasDualBankWidth = !!msg.hasDualBankWidth;
        this.isDirectInjection = !!msg.isDirectInjection;
        this.camLopeFactor = msg.camLopeFactor ?? 0.2;
        this.displacementL = Math.max(0.25, msg.displacementL ?? 2.0);
      } else if (msg.type === 'state') {
        this.targetRpm = msg.rpm ?? 0;
        this.targetThrottle = msg.throttle ?? 0;
        this.targetLoad = msg.load ?? 0;
        this.targetBoost = msg.boostPsi ?? 0;
        this.exhaustMix = msg.exhaustMix ?? 0.85;
        this.intakeMix = msg.intakeMix ?? 0.75;
        this.mechMix = msg.mechMix ?? 0.65;
        this.coolantTempC = msg.coolantTempC ?? 86;
        this.running = !!msg.running;
        this.cranking = !!msg.cranking;
        this.seized = !!msg.seized;
        this.revLimiterCut = !!msg.revLimiterCut;
        this.antiLag = !!msg.antiLag;
        this.rodKnockLevel = msg.rodKnockLevel ?? 0;
        this.valveFloat = !!msg.valveFloat;
        if (Array.isArray(msg.cylStatuses)) {
          for (let i = 0; i < msg.cylStatuses.length && i < 16; i++) {
            this.cylStatuses[i] = msg.cylStatuses[i];
          }
        }
      }
    };
  }

  nextRand() {
    this.rng = (this.rng * 1664525 + 1013904223) >>> 0;
    return (this.rng / 4294967296) * 2 - 1;
  }

  process(_inputs, outputs) {
    const out = outputs[0];
    if (!out || out.length === 0) return true;
    const outL = out[0];
    const outR = out[1] || out[0];

    const sr = this.sampleRate;
    const cycleDeg = this.isRotary ? 360 : 720;
    const intakeStartDeg = this.isRotary ? 185 : 370;
    const intakeLenDeg = this.isRotary ? 105 : 165;
    const twoPi = Math.PI * 2;
    const degToRad = twoPi / cycleDeg;

    const unitScale = 0.88 / Math.sqrt(Math.max(1, this.unitCount));
    const revStepMult = 6.0 / sr;
    const mask = this.bufMask;
    const nyqStart = sr * 0.28;
    const nyqSpan = sr * 0.1;

    const totalDamp = Math.min(0.88, Math.max(0.06, this.mufflerDamp * 0.76 + this.catDamp * 0.24));
    const harmonicCount = this.isRotary ? 9 : 8;

    // SVF 1: Warm chest sub-fundamental weight tuned by engine displacement
    const subFc = Math.max(66, Math.min(124, 118 - this.displacementL * 4.8));
    const f1 = Math.min(0.24, 2 * Math.sin((Math.PI * subFc) / sr));
    const q1 = 1.08;

    // SVF 2: Exhaust collector midrange bark (resonator trims peak harshness)
    const headerFc = this.isRotary ? 580 : this.hasDualBankWidth ? 320 : 390;
    const f2 = Math.min(0.28, 2 * Math.sin((Math.PI * headerFc) / sr));
    const q2 = this.hasResonator ? 0.72 : 1.05;

    // Helmholtz intake cavity SVF
    const fInt = Math.min(0.3, 2 * Math.sin((Math.PI * this.intakeResFreq) / sr));
    const qInt = this.itbIntakeGain > 0.85 ? 1.85 : 1.38;

    const fanActivity = Math.max(0, Math.min(1, (this.coolantTempC - 88) / 22));
    const knockInc = (twoPi * 225) / sr;

    for (let s = 0; s < outL.length; s++) {
      this.curRpm += (this.targetRpm - this.curRpm) * 0.0032;
      this.curThrottle += (this.targetThrottle - this.curThrottle) * 0.004;
      this.curLoad += (this.targetLoad - this.curLoad) * 0.003;
      this.curExhMix += (this.exhaustMix - this.curExhMix) * 0.0025;
      this.curIntMix += (this.intakeMix - this.curIntMix) * 0.0025;
      this.curMechMix += (this.mechMix - this.curMechMix) * 0.0025;

      const rpm = this.curRpm;
      const thr = this.curThrottle;
      const load = this.curLoad;
      const rpmMorph = Math.min(1, Math.max(0, (rpm - 950) / 8000));
      const cylFreq = Math.max(3, rpm / (this.isRotary ? 60 : 120));

      this.crankDeg = (this.crankDeg + rpm * revStepMult) % cycleDeg;

      const rawNoise = this.nextRand();
      const hpNoise = rawNoise - this.prevNoise;
      this.prevNoise = rawNoise;
      this.pinkState = this.pinkState * 0.94 + rawNoise * 0.06;

      let intakeSample = 0;
      let mechSample = 0;

      const activeComb = (this.running || this.cranking) && !this.seized && rpm > 40;
      const combDrive =
        this.running && !this.revLimiterCut
          ? 0.28 + 0.52 * thr + 0.28 * load + Math.max(0, this.targetBoost) * 0.01
          : this.cranking
            ? 0.14
            : 0.065;

      // Dynamic harmonic rolloff: warm fundamental-rich idle -> fierce open-throttle growl
      const hardness = Math.min(1, Math.max(0.14, 0.16 + thr * 0.56 + load * 0.2 + rpmMorph * 0.24 - totalDamp * 0.22));
      const decayRate = 1.48 - hardness * 0.86;

      // Hot-cam lope below 1850 RPM (authentic muscle / race cam cadence)
      const lopeGate =
        !this.isRotary && this.camLopeFactor > 0.2 && rpm < 1850
          ? (1 - Math.max(0, (rpm - 850) / 1000)) * this.camLopeFactor
          : 0;
      const lopeMod =
        lopeGate > 0
          ? 1 + lopeGate * (0.24 * Math.sin(this.crankDeg * 0.01745) + 0.14 * Math.cos(this.crankDeg * 0.0349))
          : 1;

      if (activeComb) {
        for (let i = 0; i < this.unitCount; i++) {
          const st = this.cylStatuses[i];
          if (st === 3) continue; // thrown rod cylinder silent

          const phaseDeg = this.firingPhases[i] || 0;
          let d = this.crankDeg - phaseDeg;
          if (d < 0) d += cycleDeg;

          // Accurate per-cylinder cycle wrap: update organic variance & overrun crackles
          if (d < this.prevCylDeg[i]) {
            this.cylAmpTarget[i] = 0.92 + Math.abs(this.nextRand()) * 0.16;
            if (this.isDirectInjection && this.running) {
              this.diTickEnv = Math.max(this.diTickEnv, 0.14);
            }
            if (st === 1 || (this.rodKnockLevel > 0.16 && i === 0)) {
              this.knockEnv = Math.max(this.knockEnv, 0.34 + this.rodKnockLevel * 0.72);
            }
            // Crank-synced overrun decel crackle / anti-lag pop
            if (
              this.running &&
              ((thr < 0.12 && rpm > 2250 && this.crackleFactor > 0.2) ||
                this.antiLag ||
                this.revLimiterCut)
            ) {
              const chance = this.revLimiterCut
                ? 0.42
                : this.antiLag
                  ? 0.36
                  : 0.18 * this.crackleFactor;
              if (Math.abs(this.nextRand()) < chance) {
                this.popEnv = Math.max(this.popEnv, 0.45 + Math.abs(this.nextRand()) * 0.55);
                this.popFreq = 92 + Math.abs(this.nextRand()) * 68;
              }
            }
          }
          this.prevCylDeg[i] = d;

          // Slew smooth per-cylinder variation (eliminates step clicks)
          this.cylAmpCurr[i] += (this.cylAmpTarget[i] - this.cylAmpCurr[i]) * 0.018;

          // Asymmetric phase-locked band-limited Fourier cylinder pressure wave
          const angle = d * degToRad - 0.55;
          const c1 = Math.cos(angle);
          const s1 = Math.sin(angle);
          let ch = c1;
          let sh = s1;
          let wave = 0;
          let weightSum = 0;

          for (let h = 1; h <= harmonicCount; h++) {
            const hFreq = h * cylFreq;
            if (hFreq < nyqStart + nyqSpan) {
              const nyqGain = hFreq <= nyqStart ? 1 : (nyqStart + nyqSpan - hFreq) / nyqSpan;
              let wh = Math.exp(-decayRate * (h - 1));
              if (this.isRotary && (h === 2 || h === 3)) {
                wh *= 1.18;
              }
              const wEff = wh * nyqGain;
              wave += wEff * ch;
              weightSum += wEff;
            }
            // Chebyshev trig recurrence to advance harmonic (cos((h+1)a), sin((h+1)a))
            const nextC = ch * c1 - sh * s1;
            const nextS = sh * c1 + ch * s1;
            ch = nextC;
            sh = nextS;
          }

          let cylPulse = (wave / Math.max(1, weightSum * 0.72)) * combDrive * this.cylAmpCurr[i] * lopeMod;
          if (st === 2) cylPulse *= 0.32;
          else if (st === 1) cylPulse *= 0.86;

          // Rotary bridge/peripheral-port low-RPM idle brap modulation
          if (this.isRotary && this.portingStyle >= 2 && rpm < 2900) {
            const brapGate = 1 - Math.max(0, (rpm - 1350) / 1550);
            const brapWave = 0.82 + 0.36 * Math.sin(angle * 2) * brapGate;
            cylPulse *= brapWave;
          }

          // Smooth intake valve suction impulse (zero white-noise fizz)
          let di = this.crankDeg - (phaseDeg + intakeStartDeg);
          di = ((di % cycleDeg) + cycleDeg) % cycleDeg;
          if (di < intakeLenDeg && !this.cranking) {
            const ui = di / intakeLenDeg;
            const smoothGate = 0.5 - 0.5 * Math.cos(twoPi * ui);
            intakeSample +=
              (smoothGate * 0.55 + rawNoise * smoothGate * 0.14) *
              Math.pow(0.18 + 0.82 * thr, 1.35) *
              this.itbIntakeGain;
          }

          const delay = this.runnerDelays[i] || 16;
          const targetIdx = (this.writeIdx + delay) & mask;
          const bank = this.bankIndices[i] || 0;
          if (this.hasDualBankWidth) {
            if (bank % 2 === 0) {
              this.bankL[targetIdx] += cylPulse * 0.84;
              this.bankR[targetIdx] += cylPulse * 0.36;
            } else {
              this.bankR[targetIdx] += cylPulse * 0.84;
              this.bankL[targetIdx] += cylPulse * 0.36;
            }
          } else {
            this.bankL[targetIdx] += cylPulse * 0.7;
            this.bankR[targetIdx] += cylPulse * 0.7;
          }
        }

        // Subtle lubricated valvetrain sheen (completely natural, zero clang)
        const floatJitter = this.valveFloat ? Math.abs(this.pinkState) * 0.45 : 0;
        mechSample =
          this.pinkState * (0.14 + rpmMorph * 0.16 + floatJitter) * this.mechanicalGain;

        if (this.diTickEnv > 0.004) {
          const diMask = Math.max(0, 1 - Math.max(0, rpm - 1000) / 1400);
          mechSample += hpNoise * this.diTickEnv * 0.1 * diMask;
          this.diTickEnv *= 0.84;
        }

        if (this.knockEnv > 0.004) {
          this.knockPhase += knockInc;
          mechSample += Math.sin(this.knockPhase) * this.knockEnv * 0.32;
          this.knockEnv *= 0.985;
        }
      }

      if (fanActivity > 0.05 && !this.seized) {
        this.fanLp += (rawNoise * 0.055 * fanActivity - this.fanLp) * 0.025;
        mechSample += this.fanLp;
      }

      // Gentle low-mid exhaust gas flow rumble (< 8% mix, never broadband hiss)
      this.airLp += (this.pinkState - this.airLp) * (0.04 + rpmMorph * 0.05);
      const flowTurbulence =
        activeComb && !this.cranking
          ? this.airLp * (0.08 + 0.18 * thr + 0.12 * load) * (0.4 + rpmMorph * 0.8) * (1 - totalDamp * 0.55)
          : 0;

      // Smooth overrun decel pop pulse
      let popSample = 0;
      if (this.popEnv > 0.005) {
        this.popPhase += (twoPi * this.popFreq) / sr;
        this.turbLp2 += (rawNoise * 0.38 - this.turbLp2) * 0.06;
        popSample =
          (Math.sin(this.popPhase) * 0.55 + this.turbLp2) *
          this.popEnv *
          (0.65 - totalDamp * 0.38);
        this.popEnv *= 0.991;
      }

      const rawColL = this.bankL[this.writeIdx] * unitScale + popSample + flowTurbulence * 0.95;
      const rawColR = this.bankR[this.writeIdx] * unitScale + popSample + flowTurbulence * 1.05;
      this.bankL[this.writeIdx] = 0;
      this.bankR[this.writeIdx] = 0;
      this.writeIdx = (this.writeIdx + 1) & mask;

      // Load-weighted asymmetric steel exhaust tube saturation (rich even + odd warmth)
      const driveAmt = 1.15 + load * 0.85 + thr * 0.55 + (1 - totalDamp) * 0.45;
      const asymL = rawColL * driveAmt;
      const asymR = rawColR * driveAmt;
      const tubeL = Math.tanh(asymL + 0.14 * asymL * asymL * 0.35);
      const tubeR = Math.tanh(asymR + 0.14 * asymR * asymR * 0.35);

      // Stereo 2-pole SVF body formants (chest low-end + header growl)
      const hp1L = tubeL - this.svf1LowL - q1 * this.svf1BandL;
      this.svf1BandL += f1 * hp1L;
      this.svf1LowL += f1 * this.svf1BandL;

      const hp1R = tubeR - this.svf1LowR - q1 * this.svf1BandR;
      this.svf1BandR += f1 * hp1R;
      this.svf1LowR += f1 * this.svf1BandR;

      const hp2L = tubeL - this.svf2LowL - q2 * this.svf2BandL;
      this.svf2BandL += f2 * hp2L;
      this.svf2LowL += f2 * this.svf2BandL;

      const hp2R = tubeR - this.svf2LowR - q2 * this.svf2BandR;
      this.svf2BandR += f2 * hp2R;
      this.svf2LowR += f2 * this.svf2BandR;

      const bodyL = tubeL * 0.62 + this.svf1BandL * 0.36 + this.svf2BandL * 0.24;
      const bodyR = tubeR * 0.62 + this.svf1BandR * 0.36 + this.svf2BandR * 0.24;

      // Throaty Helmholtz intake induction bark
      const intIn = intakeSample * unitScale;
      const intHp = intIn - this.intSvfLow - qInt * this.intSvfBand;
      this.intSvfBand += fInt * intHp;
      this.intSvfLow += fInt * this.intSvfBand;
      const intakeVoice = this.intSvfBand * 0.85 + intIn * 0.22;

      const mixL =
        bodyL * 0.78 * this.curExhMix +
        intakeVoice * 0.65 * this.curIntMix +
        mechSample * this.curMechMix;
      const mixR =
        bodyR * 0.78 * this.curExhMix +
        intakeVoice * 0.65 * this.curIntMix +
        mechSample * this.curMechMix;

      const outSampleL = mixL - this.dcPrevInL + 0.995 * this.dcPrevOutL;
      this.dcPrevInL = mixL;
      this.dcPrevOutL = outSampleL;

      const outSampleR = mixR - this.dcPrevInR + 0.995 * this.dcPrevOutR;
      this.dcPrevInR = mixR;
      this.dcPrevOutR = outSampleR;

      outL[s] = Math.tanh(outSampleL * 0.9);
      outR[s] = Math.tanh(outSampleR * 0.9);
    }

    return true;
  }
}

registerProcessor('apex-engine-processor', ApexEngineProcessor);
`;
