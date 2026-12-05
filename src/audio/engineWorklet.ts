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
    this.cylJitter = new Float32Array(16);
    for (let i = 0; i < 16; i++) this.cylJitter[i] = 1.0;

    // Bank propagation ring buffers (size 2048 power of 2)
    this.bufMask = 2047;
    this.bankL = new Float32Array(2048);
    this.bankR = new Float32Array(2048);
    this.writeIdx = 0;

    // Exhaust 1D waveguide buffers (size 2048)
    this.wg1L = new Float32Array(2048);
    this.wg1R = new Float32Array(2048);
    this.wg2L = new Float32Array(2048);
    this.wg2R = new Float32Array(2048);
    this.wgIdx = 0;

    // Filter & DC blocker states
    this.lp1L = 0;
    this.lp1R = 0;
    this.lp2L = 0;
    this.lp2R = 0;
    this.intakeLp = 0;
    this.fanLp = 0;
    this.dcPrevInL = 0;
    this.dcPrevOutL = 0;
    this.dcPrevInR = 0;
    this.dcPrevOutR = 0;

    // Envelopes
    this.popEnv = 0;
    this.popFreqPhase = 0;
    this.knockEnv = 0;
    this.diTickEnv = 0;
    this.prevStrokeIndex = new Int32Array(16).fill(-1);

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
    const blowdownDeg = this.isRotary ? 56 : 82;
    const intakeStartDeg = this.isRotary ? 185 : 370;
    const intakeLenDeg = this.isRotary ? 95 : 155;

    const unitScale = 1.12 / Math.sqrt(Math.max(1, this.unitCount));
    const revStepMult = 6.0 / sr;
    const mask = this.bufMask;

    const totalDamp = Math.min(0.84, Math.max(0.08, this.mufflerDamp * 0.72 + this.catDamp * 0.28));
    const lpAlpha1 = 1 - totalDamp * 0.65;
    const lpAlpha2 = 1 - totalDamp * 0.82;
    const feedbackGain1 = (this.hasResonator ? 0.36 : 0.48) * (1 - totalDamp * 0.42);
    const feedbackGain2 = 0.44 * (1 - totalDamp * 0.48);

    const fanActivity = Math.max(0, Math.min(1, (this.coolantTempC - 88) / 22));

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
      const rpmMorph = Math.min(1, Math.max(0, (rpm - 1200) / 7200));

      this.crankDeg = (this.crankDeg + rpm * revStepMult) % cycleDeg;

      let intakeSample = 0;
      let mechSample = 0;

      const activeComb = (this.running || this.cranking) && !this.seized && rpm > 40;
      const firingPower = this.running && !this.revLimiterCut
        ? 0.24 + 0.56 * thr + 0.25 * load + Math.max(0, this.targetBoost) * 0.012
        : this.cranking
          ? 0.1
          : 0.04;

      // Cam-overlap idle chop for sport/race cams below 1850 RPM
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

          const strokeId = Math.floor((this.crankDeg + 1) / cycleDeg);
          if (this.prevStrokeIndex[i] !== strokeId && d < 12) {
            this.prevStrokeIndex[i] = strokeId;
            this.cylJitter[i] = 0.93 + Math.abs(this.nextRand()) * 0.14;
            if (this.isDirectInjection && this.running) {
              this.diTickEnv = Math.max(this.diTickEnv, 0.24);
            }
            if (st === 1 || (this.rodKnockLevel > 0.16 && i === 0)) {
              this.knockEnv = Math.max(this.knockEnv, 0.35 + this.rodKnockLevel * 0.78);
            }
          }

          let pulse = 0;

          if (d < blowdownDeg) {
            const u = d / blowdownDeg;
            const statusScale = st === 2 ? 0.34 : st === 1 ? 0.88 : 1.0;

            // RPM-morphed combustion pressure curve: deep low-RPM thump -> tight high-RPM harmonic howl
            const decayRate = 2.25 + rpmMorph * 1.95;
            const thump = Math.sin(Math.PI * Math.pow(u, 0.54)) * Math.exp(-decayRate * u);
            const harmonicFreq = 2.8 + rpmMorph * 2.4;
            const valveCrack =
              Math.sin(Math.PI * harmonicFreq * u) *
              Math.exp(-(6.0 + rpmMorph * 2.5) * u) *
              (0.24 + 0.68 * thr + 0.25 * rpmMorph);
            const turbNoise = this.nextRand() * Math.exp(-4.2 * u) * (0.14 + 0.36 * thr);

            pulse =
              (thump * 1.18 + valveCrack * 0.48 + turbNoise) *
              firingPower *
              statusScale *
              this.cylJitter[i] *
              lopeWave;

            if (this.isRotary && this.portingStyle >= 2 && rpm < 2800 && u < 0.45) {
              const brapGate = 1 - Math.max(0, (rpm - 1400) / 1400);
              const overlap = Math.sin(u * Math.PI * 5) * Math.exp(-5 * u) * brapGate;
              pulse *= 0.85 + 0.58 * overlap;
            }
          }

          let di = this.crankDeg - (phase + intakeStartDeg);
          di = ((di % cycleDeg) + cycleDeg) % cycleDeg;
          if (di < intakeLenDeg && !this.cranking) {
            const ui = di / intakeLenDeg;
            const suckWave = Math.sin(Math.PI * ui) * Math.exp(-1.7 * ui);
            const airRush = this.nextRand() * Math.sin(Math.PI * ui);
            intakeSample +=
              (suckWave * 0.34 + airRush * 0.28) *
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

        const floatJitter = this.valveFloat ? Math.abs(this.nextRand()) * 0.32 : 0;
        mechSample =
          this.nextRand() *
          (0.035 + rpmMorph * 0.095 + floatJitter) *
          this.mechanicalGain;

        if (this.diTickEnv > 0.004) {
          mechSample += Math.sin(this.diTickEnv * 65) * this.diTickEnv * 0.16;
          this.diTickEnv *= 0.94;
        }

        if (this.knockEnv > 0.004) {
          mechSample += Math.sin(this.knockEnv * 45) * this.knockEnv * 0.42;
          this.knockEnv *= 0.992;
        }
      }

      // Cooling fan aero hum
      if (fanActivity > 0.05 && !this.seized) {
        this.fanLp += (this.nextRand() * 0.08 * fanActivity - this.fanLp) * 0.03;
        mechSample += this.fanLp;
      }

      // Overrun decel burble / crackle & anti-lag pops
      if (
        this.running &&
        !this.seized &&
        ((thr < 0.14 && rpm > 2500) || this.antiLag || this.revLimiterCut)
      ) {
        const popChance = this.revLimiterCut
          ? 0.0048
          : this.antiLag
            ? 0.0032
            : (1 - totalDamp) * 0.00085;
        if (Math.abs(this.nextRand()) > 1 - popChance) {
          this.popEnv = 0.58 + Math.abs(this.nextRand()) * 0.68;
        }
      }
      let popSample = 0;
      if (this.popEnv > 0.005) {
        this.popFreqPhase += 0.11;
        popSample =
          (this.nextRand() * 0.72 + Math.sin(this.popFreqPhase) * 0.46) *
          this.popEnv *
          (1.12 - totalDamp * 0.65);
        this.popEnv *= 0.986;
      }

      const rawBankL = this.bankL[this.writeIdx] * unitScale + popSample;
      const rawBankR = this.bankR[this.writeIdx] * unitScale + popSample;
      this.bankL[this.writeIdx] = 0;
      this.bankR[this.writeIdx] = 0;
      this.writeIdx = (this.writeIdx + 1) & mask;

      const r1Idx = (this.wgIdx - this.pipeDelay1) & mask;
      const r2Idx = (this.wgIdx - this.pipeDelay2) & mask;

      this.lp1L += (this.wg1L[r1Idx] - this.lp1L) * lpAlpha1;
      this.lp1R += (this.wg1R[r1Idx] - this.lp1R) * lpAlpha1;
      this.lp2L += (this.wg2L[r2Idx] - this.lp2L) * lpAlpha2;
      this.lp2R += (this.wg2R[r2Idx] - this.lp2R) * lpAlpha2;

      const wg1OutL = rawBankL + this.lp1L * feedbackGain1;
      const wg1OutR = rawBankR + this.lp1R * feedbackGain1;
      const wg2OutL = wg1OutL * 0.72 + this.lp2L * feedbackGain2;
      const wg2OutR = wg1OutR * 0.72 + this.lp2R * feedbackGain2;

      const satDrive = 1.35 + (1 - totalDamp) * 1.45 + thr * 0.85;
      this.wg1L[this.wgIdx] = Math.tanh(wg1OutL * satDrive) * 0.78;
      this.wg1R[this.wgIdx] = Math.tanh(wg1OutR * satDrive) * 0.78;
      this.wg2L[this.wgIdx] = Math.tanh(wg2OutL * satDrive) * 0.78;
      this.wg2R[this.wgIdx] = Math.tanh(wg2OutR * satDrive) * 0.78;
      this.wgIdx = (this.wgIdx + 1) & mask;

      this.intakeLp += (intakeSample * unitScale - this.intakeLp) * (0.14 + thr * 0.28);

      const mixL =
        wg2OutL * 0.66 * this.curExhMix +
        this.intakeLp * 0.48 * this.curIntMix +
        mechSample * this.curMechMix;
      const mixR =
        wg2OutR * 0.66 * this.curExhMix +
        this.intakeLp * 0.48 * this.curIntMix +
        mechSample * this.curMechMix;

      const outSampleL = mixL - this.dcPrevInL + 0.995 * this.dcPrevOutL;
      this.dcPrevInL = mixL;
      this.dcPrevOutL = outSampleL;

      const outSampleR = mixR - this.dcPrevInR + 0.995 * this.dcPrevOutR;
      this.dcPrevInR = mixR;
      this.dcPrevOutR = outSampleR;

      outL[s] = Math.tanh(outSampleL * 0.95);
      outR[s] = Math.tanh(outSampleR * 0.95);
    }

    return true;
  }
}

registerProcessor('apex-engine-processor', ApexEngineProcessor);
`;
