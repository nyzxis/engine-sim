import * as THREE from 'three';
import type { TelemetryFrame } from '../engine/types';
import type { ProceduralTextureSet } from './textures';

interface FlowParticle {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  curveIdx: number;
  t: number;
  isExhaust: boolean;
}

export class FlowVisualizer {
  public readonly root = new THREE.Group();
  private intakeCurves: THREE.CatmullRomCurve3[] = [];
  private exhaustCurves: THREE.CatmullRomCurve3[] = [];
  private particles: FlowParticle[] = [];
  private materials: THREE.Material[] = [];
  private visible = false;
  private textures: ProceduralTextureSet;

  constructor(textures: ProceduralTextureSet) {
    this.textures = textures;
    this.root.visible = false;
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
    this.root.visible = visible;
  }

  public bindCurves(
    intakeCurves: THREE.CatmullRomCurve3[],
    exhaustCurves: THREE.CatmullRomCurve3[]
  ): void {
    for (const p of this.particles) {
      this.root.remove(p.sprite);
    }
    for (const m of this.materials) {
      m.dispose();
    }
    this.particles = [];
    this.materials = [];
    this.intakeCurves = intakeCurves;
    this.exhaustCurves = exhaustCurves;

    const createStreamSprites = (curves: THREE.CatmullRomCurve3[], isExhaust: boolean, maxCount: number): void => {
      if (curves.length === 0) return;
      for (let i = 0; i < maxCount; i++) {
        const mat = new THREE.SpriteMaterial({
          map: this.textures.sparkSprite,
          color: isExhaust ? 0xfb923c : 0x38bdf8,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        this.materials.push(mat);
        const sprite = new THREE.Sprite(mat);
        sprite.scale.setScalar(isExhaust ? 0.048 : 0.042);
        this.root.add(sprite);
        this.particles.push({
          sprite,
          mat,
          curveIdx: i % curves.length,
          t: ((i / maxCount) + Math.random() * 0.08) % 1,
          isExhaust,
        });
      }
    };

    createStreamSprites(intakeCurves, false, 40);
    createStreamSprites(exhaustCurves, true, 48);
  }

  public update(telemetry: TelemetryFrame, dt: number): void {
    if (!this.visible || (!telemetry.running && !telemetry.cranking) || telemetry.seized) {
      return;
    }

    const flowSpeed =
      0.55 + (telemetry.rpm / 3500) * 1.45 + telemetry.throttle * 1.25 + Math.max(0, telemetry.boostPsi) * 0.04;
    const egtNorm = Math.max(0, Math.min(1, (telemetry.egtC - 320) / 620));
    const intakeScale = 0.032 + Math.min(0.03, Math.max(0, telemetry.boostPsi) * 0.0012);

    for (const p of this.particles) {
      const curveList = p.isExhaust ? this.exhaustCurves : this.intakeCurves;
      const curve = curveList[p.curveIdx];
      if (!curve) continue;

      p.t = (p.t + flowSpeed * dt * (p.isExhaust ? 1.2 : 0.95)) % 1;
      const pt = curve.getPointAt(p.t);
      p.sprite.position.copy(pt);

      if (p.isExhaust) {
        p.mat.color.setRGB(1.0, 0.52 - egtNorm * 0.25, 0.1 + (1 - egtNorm) * 0.12);
        p.sprite.scale.setScalar(0.04 + egtNorm * 0.025);
      } else {
        p.sprite.scale.setScalar(intakeScale);
      }
    }
  }

  public dispose(): void {
    for (const m of this.materials) m.dispose();
  }
}
