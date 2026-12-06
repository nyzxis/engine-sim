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
    this.portingStyle = 0; // 0=stock, 1=street, 2=bridge, 3=peripheral
    this.mufflerDamp = 0.45;
    this.catDamp = 0.25;
    this.pipeDelay1 = 68;
    this.pipeDelay2 = 175;
    this.itbIntakeGain = 0.55;
    this.mechanicalGain = 0.14;
    this.hasResonator = false;
    this.hasDualBankWidth = false;
    this.isDirectInjection = false;
    this.camLopeFactor = 0.2;
    this.displacementL = 2.0;

    // Live smoothed state targets & mixer channel weights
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

    // Fast LCG PRNG
    this.rng = 133742069;
    this.prevNoise = 0;
    this.cylJitter = new Float32Array(16);
    for (let i = 0; i < 16; i++) this.cylJitter[i] = 1.0;
    this.prevCylDeg = new Float32Array(16);
    for (let i = 0; i < 16; i++) this.prevCylDeg[i] = 999;

    // Bank propagation ring buffers (size 2048 power of 2)
    this.bufMask = 2047;
    this.bankL = new Float32Array(2048);
    this.bankR = new Float32Array(2048);
    this.writeIdx = 0;

    // 2-pole damped exhaust waveguides (prevents high-RPM Karplus-Strong metallic ring)
    this.wg1L = new Float32Array(2048);
    this.wg1R = new Float32Array(2048);
    this.wg2L = new Float32Array(2048);
    this.wg2R = new Float32Array(2048);
    this.wgIdx = 0;

    // Filter, gas-roar & SVF formant states
    this.lp1aL = 0; this.lp1bL = 0;
    this.lp1aR = 0; this.lp1bR = 0;
    this.lp2aL = 0; this.lp2bL = 0;
    this.lp2aR = 0; this.lp2bR = 0;
    this.intakeLp = 0;
    this.intakeHp = 0;
    this.fanLp = 0;
    this.pinkState = 0;
    this.gasBandLp = 0;
    this.gasHighLp = 0;
    this.popLpL = 0;

    // 3 stereo SVF resonator states (sub chest, header bark, scream formant)
    this.svf1LowL = 0; this.svf1BandL = 0;
    this.svf1LowR = 0; this.svf1BandR = 0;
    this.svf2LowL = 0; this.svf2BandL = 0;
    this.svf2LowR = 0; this.svf2BandR = 0;
    this.svf3LowL = 0; this.svf3BandL = 0;
    this.svf3LowR = 0; this.svf3BandR = 0;

    // DC blocker states
    this.dcPrevInL = 0; this.dcPrevOutL = 0;
    this.dcPrevInR = 0; this.dcPrevOutR = 0;

    // Envelopes
    this.popEnv = 0;
    this.popPhase = 0;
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
        this.mufflerDamp = msg.mufflerDamp ?? 0.45;
        this.catDamp = msg.catDamp ?? 0.25;
        this.pipeDelay1 = Math.max(24, Math.min(500, Math.round(msg.pipeDelay1 || 70)));
        this.pipeDelay2 = Math.max(40, Math.min(900, Math.round(msg.pipeDelay2 || 180)));
        this.itbIntakeGain = msg.itbIntakeGain ?? 0.5;
        this.mechanicalGain = msg.mechanicalGain ?? 0.14;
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
    const blowdownDeg = this.isRotary ? 58 : 84;
    const intakeStartDeg = this.isRotary ? 185 : 370;
    const intakeLenDeg = this.isRotary ? 95 : 155;

    const unitScale = 1.1 / Math.sqrt(Math.max(1, this.unitCount));
    const revStepMult = 6.0 / sr;
    const mask = this.bufMask;

    // Heavily damped 2-pole waveguide loop: exhaust gas acoustics without metallic coin/tube ring
    const totalDamp = Math.min(0.86, Math.max(0.08, this.mufflerDamp * 0.72 + this.catDamp * 0.28));
    const wgLpAlpha = Math.max(0.14, 0.45 - totalDamp * 0.27);
    const feedbackGain1 = (this.hasResonator ? 0.14 : 0.22) * (1 - totalDamp * 0.45);
    const feedbackGain2 = 0.16 * (1 - totalDamp * 0.5);

    // Precompute stable SVF resonator coefficients (f = 2*sin(pi*fc/sr) capped <= 0.35)
    const subFc = Math.max(68, Math.min(118, 114 - this.displacementL * 4.5));
    const f1 = Math.min(0.25, 2 * Math.sin((Math.PI * subFc) / sr));
    const q1 = 1.05;

    const headerFc = this.isRotary ? 660 : this.hasDualBankWidth ? 340 : 420;
    const f2 = Math.min(0.28, 2 * Math.sin((Math.PI * headerFc) / sr));
    const q2 = 0.82;

    const screamFc = this.isRotary ? 1680 : 1220;
    const f3 = Math.min(0.32, 2 * Math.sin((Math.PI * screamFc) / sr));
    const q3 = 0.92;
    const screamGain = (1 - totalDamp * 0.72) * 0.34;

    const fanActivity = Math.max(0, Math.min(1, (this.coolantTempC - 88) / 22));
    const knockInc = (2 * Math.PI * 245) / sr;
    const popInc = (2 * Math.PI * 108) / sr;

    for (let s = 0; s < outL.length; s++) {
      this.curRpm += (this.targetRpm - this.curRpm) * 0.0028;
      this.curThrottle += (this.targetThrottle - this.curThrottle) * 0.0035;
      this.curLoad += (this.targetLoad - this.curLoad) * 0.0025;
      this.curExhMix += (this.exhaustMix - this.curExhMix) * 0.002;
      this.curIntMix += (this.intakeMix - this.curIntMix) * 0.002;
      this.curMechMix += (this.mechMix - this.curMechMix) * 0.002;

      const rpm = this.curRpm;
      const thr = this.curThrottle;
      const load = this.curLoad;
      const rpmMorph = Math.min(1, Math.max(0, (rpm - 1100) / 7600));

      this.crankDeg = (this.crankDeg + rpm * revStepMult) % cycleDeg;

      const rawNoise = this.nextRand();
      const hpNoise = rawNoise - this.prevNoise;
      this.prevNoise = rawNoise;
      this.pinkState = this.pinkState * 0.94 + rawNoise * 0.06;

      let intakeSample = 0;
      let mechSample = 0;
      let cylFlowAccum = 0;

      const activeComb = (this.running || this.cranking) && !this.seized && rpm > 40;
      const firingPower = this.running && !this.revLimiterCut
        ? 0.24 + 0.56 * thr + 0.24 * load + Math.max(0, this.targetBoost) * 0.011
        : this.cranking
          ? 0.1
          : 0.04;

      const lopeAmt = !this.isRotary && this.camLopeFactor > 0.25 && rpm < 1850
        ? (1 - Math.max(0, (rpm - 900) / 950)) * this.camLopeFactor
        : 0;
      const lopeWave = lopeAmt > 0 ? 1 + lopeAmt * 0.28 * Math.sin(this.crankDeg * 0.01745 * 2) : 1;

      if (activeComb) {
        for (let i = 0; i < this.unitCount; i++) {
          const st = this.cylStatuses[i];
          if (st === 3) continue;

          const phase = this.firingPhases[i] || 0;
          let d = this.crankDeg - phase;
          if (d < 0) d += cycleDeg;

          // Accurate per-cylinder cycle wrap trigger (works cleanly for every firing phase)
          if (d < this.prevCylDeg[i]) {
            this.cylJitter[i] = 0.94 + Math.abs(this.nextRand()) * 0.12;
            if (this.isDirectInjection && this.running) {
              this.diTickEnv = Math.max(this.diTickEnv, 0.2);
            }
            if (st === 1 || (this.rodKnockLevel > 0.16 && i === 0)) {
              this.knockEnv = Math.max(this.knockEnv, 0.36 + this.rodKnockLevel * 0.74);
            }
          }
          this.prevCylDeg[i] = d;

          let pulse = 0;

          if (d < blowdownDeg) {
            const u = d / blowdownDeg;
            const statusScale = st === 2 ? 0.34 : st === 1 ? 0.88 : 1.0;

            // Asymmetric blowdown wave + warm 2nd harmonic punch that attenuates cleanly at high RPM
            const rise = Math.sin(Math.PI * Math.pow(u, 0.42));
            const thump = rise * Math.exp(-(2.35 + rpmMorph * 1.35) * u);
            const body2Weight = (0.28 + 0.44 * thr) * (1 - 0.54 * rpmMorph);
            const body2 = Math.sin(2 * Math.PI * Math.pow(u, 0.56)) * Math.exp(-3.4 * u) * body2Weight;
            const pulseGas = this.pinkState * 3.8 * Math.exp(-3.6 * u) * (0.22 + 0.48 * thr);

            pulse =
              (thump * 1.18 + body2 + pulseGas) *
              firingPower *
              statusScale *
              this.cylJitter[i] *
              lopeWave;
            cylFlowAccum += Math.max(0, thump * firingPower * statusScale);

            if (this.isRotary && this.portingStyle >= 2 && rpm < 2900 && u < 0.48) {
              const brapGate = 1 - Math.max(0, (rpm - 1400) / 1500);
              const overlap = Math.sin(u * Math.PI * 4) * Math.exp(-4.5 * u) * brapGate;
              pulse *= 0.86 + 0.55 * overlap;
            }
          }

          let di = this.crankDeg - (phase + intakeStartDeg);
          di = ((di % cycleDeg) + cycleDeg) % cycleDeg;
          if (di < intakeLenDeg && !this.cranking) {
            const ui = di / intakeLenDeg;
            const suckWave = Math.sin(Math.PI * ui) * Math.exp(-1.7 * ui);
            const airRush = rawNoise * Math.sin(Math.PI * ui);
            intakeSample +=
              (suckWave * 0.34 + airRush * 0.32) *
              (0.14 + 0.86 * thr) *
              this.itbIntakeGain;
          }

          const delay = this.runnerDelays[i] || 16;
          const targetIdx = (this.writeIdx + delay) & mask;
          const bank = this.bankIndices[i] || 0;
          if (this.hasDualBankWidth) {
            if (bank % 2 === 0) {
              this.bankL[targetIdx] += pulse * 0.88;
              this.bankR[targetIdx] += pulse * 0.34;
            } else {
              this.bankR[targetIdx] += pulse * 0.88;
              this.bankL[targetIdx] += pulse * 0.34;
            }
          } else {
            this.bankL[targetIdx] += pulse * 0.7;
            this.bankR[targetIdx] += pulse * 0.7;
          }
        }

        const floatJitter = this.valveFloat ? Math.abs(rawNoise) * 0.24 : 0;
        mechSample =
          (this.pinkState * 0.45 + rawNoise * 0.04) *
          (0.06 + rpmMorph * 0.14 + floatJitter) *
          this.mechanicalGain;

        // Crisp DI click at idle that naturally masks under load above 2800 RPM
        if (this.diTickEnv > 0.004) {
          const diMask = Math.max(0, 1 - Math.max(0, rpm - 1050) / 1800);
          mechSample += hpNoise * this.diTickEnv * 0.18 * diMask;
          this.diTickEnv *= 0.84;
        }

        // Authentic heavy bottom-end 245 Hz rod-bearing thud (no FM coin chirp)
        if (this.knockEnv > 0.004) {
          this.knockPhase += knockInc;
          mechSample += Math.sin(this.knockPhase) * this.knockEnv * 0.38;
          this.knockEnv *= 0.986;
        }
      }

      // Cooling fan aero hum
      if (fanActivity > 0.05 && !this.seized) {
        this.fanLp += (rawNoise * 0.08 * fanActivity - this.fanLp) * 0.03;
        mechSample += this.fanLp;
      }

      // Continuous pressurized exhaust gas roar (creates high-RPM F1/rotary/turbo rush without metal clang)
      this.gasHighLp += (rawNoise - this.gasHighLp) * (0.28 + rpmMorph * 0.35);
      this.gasBandLp += (this.gasHighLp - this.gasBandLp) * 0.06;
      const gasShaped = this.gasHighLp - this.gasBandLp;
      const engineBrakeVacuum =
        this.running && thr < 0.12 && rpm > 1900 ? (1 - thr / 0.12) * Math.min(1, (rpm - 1900) / 5000) * 0.14 : 0;
      const gasRoarDrive =
        activeComb && !this.cranking
          ? (cylFlowAccum * unitScale * 0.38 + (0.04 + 0.32 * thr) * Math.pow(rpmMorph, 1.45) + engineBrakeVacuum) *
            (0.45 + (1 - totalDamp) * 0.72)
          : 0;
      const gasRoar = gasShaped * gasRoarDrive;

      // Overrun decel burble / crackle & anti-lag pops
      if (
        this.running &&
        !this.seized &&
        ((thr < 0.14 && rpm > 2400) || this.antiLag || this.revLimiterCut)
      ) {
        const popChance = this.revLimiterCut
          ? 0.0045
          : this.antiLag
            ? 0.003
            : (1 - totalDamp) * 0.0008;
        if (Math.abs(rawNoise) > 1 - popChance) {
          this.popEnv = 0.56 + Math.abs(this.nextRand()) * 0.62;
        }
      }
      let popSample = 0;
      if (this.popEnv > 0.005) {
        this.popPhase += popInc * (0.85 + 0.3 * this.popEnv);
        this.popLpL += (rawNoise * 0.65 - this.popLpL) * 0.25;
        popSample =
          (this.popLpL + Math.sin(this.popPhase) * 0.42) *
          this.popEnv *
          (1.08 - totalDamp * 0.62);
        this.popEnv *= 0.985;
      }

      const rawBankL = this.bankL[this.writeIdx] * unitScale + popSample + gasRoar * 0.92;
      const rawBankR = this.bankR[this.writeIdx] * unitScale + popSample + gasRoar * 1.04;
      this.bankL[this.writeIdx] = 0;
      this.bankR[this.writeIdx] = 0;
      this.writeIdx = (this.writeIdx + 1) & mask;

      // Stereo decorrelated heavily-damped waveguides
      const r1L = (this.wgIdx - this.pipeDelay1) & mask;
      const r1R = (this.wgIdx - (this.pipeDelay1 + 7)) & mask;
      const r2L = (this.wgIdx - this.pipeDelay2) & mask;
      const r2R = (this.wgIdx - (this.pipeDelay2 + 13)) & mask;

      this.lp1aL += (this.wg1L[r1L] - this.lp1aL) * wgLpAlpha;
      this.lp1bL += (this.lp1aL - this.lp1bL) * wgLpAlpha;
      this.lp1aR += (this.wg1R[r1R] - this.lp1aR) * wgLpAlpha;
      this.lp1bR += (this.lp1aR - this.lp1bR) * wgLpAlpha;

      this.lp2aL += (this.wg2L[r2L] - this.lp2aL) * wgLpAlpha;
      this.lp2bL += (this.lp2aL - this.lp2bL) * wgLpAlpha;
      this.lp2aR += (this.wg2R[r2R] - this.lp2aR) * wgLpAlpha;
      this.lp2bR += (this.lp2aR - this.lp2bR) * wgLpAlpha;

      const wg1OutL = rawBankL + this.lp1bL * feedbackGain1;
      const wg1OutR = rawBankR + this.lp1bR * feedbackGain1;
      const wg2OutL = wg1OutL * 0.78 + this.lp2bL * feedbackGain2;
      const wg2OutR = wg1OutR * 0.78 + this.lp2bR * feedbackGain2;

      const satDrive = 1.25 + (1 - totalDamp) * 1.2 + thr * 0.75;
      this.wg1L[this.wgIdx] = Math.tanh(wg1OutL * satDrive) * 0.76;
      this.wg1R[this.wgIdx] = Math.tanh(wg1OutR * satDrive) * 0.76;
      this.wg2L[this.wgIdx] = Math.tanh(wg2OutL * satDrive) * 0.76;
      this.wg2R[this.wgIdx] = Math.tanh(wg2OutR * satDrive) * 0.76;
      this.wgIdx = (this.wgIdx + 1) & mask;

      // Parallel 2-pole SVF body formants (chest sub + header bark + high-RPM scream)
      const hp1L = wg2OutL - this.svf1LowL - q1 * this.svf1BandL;
      this.svf1BandL += f1 * hp1L;
      this.svf1LowL += f1 * this.svf1BandL;

      const hp1R = wg2OutR - this.svf1LowR - q1 * this.svf1BandR;
      this.svf1BandR += f1 * hp1R;
      this.svf1LowR += f1 * this.svf1BandR;

      const hp2L = wg2OutL - this.svf2LowL - q2 * this.svf2BandL;
      this.svf2BandL += f2 * hp2L;
      this.svf2LowL += f2 * this.svf2BandL;

      const hp2R = wg2OutR - this.svf2LowR - q2 * this.svf2BandR;
      this.svf2BandR += f2 * hp2R;
      this.svf2LowR += f2 * this.svf2BandR;

      const hp3L = wg2OutL - this.svf3LowL - q3 * this.svf3BandL;
      this.svf3BandL += f3 * hp3L;
      this.svf3LowL += f3 * this.svf3BandL;

      const hp3R = wg2OutR - this.svf3LowR - q3 * this.svf3BandR;
      this.svf3BandR += f3 * hp3R;
      this.svf3LowR += f3 * this.svf3BandR;

      const exhFormedL =
        wg2OutL * 0.56 +
        this.svf1BandL * 0.34 +
        this.svf2BandL * 0.28 +
        this.svf3BandL * screamGain * (0.25 + 0.75 * rpmMorph);
      const exhFormedR =
        wg2OutR * 0.56 +
        this.svf1BandR * 0.34 +
        this.svf2BandR * 0.28 +
        this.svf3BandR * screamGain * (0.25 + 0.75 * rpmMorph);

      this.intakeLp += (intakeSample * unitScale - this.intakeLp) * (0.14 + thr * 0.26);
      this.intakeHp += (this.intakeLp - this.intakeHp) * 0.025;
      const intakeBark = this.intakeLp - this.intakeHp * 0.4;

      const mixL =
        exhFormedL * 0.72 * this.curExhMix +
        intakeBark * 0.5 * this.curIntMix +
        mechSample * this.curMechMix;
      const mixR =
        exhFormedR * 0.72 * this.curExhMix +
        intakeBark * 0.5 * this.curIntMix +
        mechSample * this.curMechMix;

      const outSampleL = mixL - this.dcPrevInL + 0.995 * this.dcPrevOutL;
      this.dcPrevInL = mixL;
      this.dcPrevOutL = outSampleL;

      const outSampleR = mixR - this.dcPrevInR + 0.995 * this.dcPrevOutR;
      this.dcPrevInR = mixR;
      this.dcPrevOutR = outSampleR;

      outL[s] = Math.tanh(outSampleL * 0.92);
      outR[s] = Math.tanh(outSampleR * 0.92);
    }

    return true;
  }
}

registerProcessor('apex-engine-processor', ApexEngineProcessor);
`;
