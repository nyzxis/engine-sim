import * as THREE from 'three';
import type { TelemetryFrame } from '../engine/types';
import type { ExhaustTipAnchor } from './InductionExhaustBuilder';

interface FlameSet {
  outer: THREE.Mesh;
  inner: THREE.Mesh;
  baseDiameter: number;
}

interface SmokeParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
}

export class EffectsSystem {
  public readonly root = new THREE.Group();
  private flames: FlameSet[] = [];
  private particles: SmokeParticle[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private tips: ExhaustTipAnchor[] = [];
  private spawnAccum = 0;

  constructor() {
    const pGeo = new THREE.SphereGeometry(0.035, 8, 6);
    this.geometries.push(pGeo);

    // Pre-allocate 64 pooled smoke/spark particles
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x94a3b8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      this.materials.push(mat);
      const mesh = new THREE.Mesh(pGeo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.particles.push({
        mesh,
        mat,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        baseScale: 1,
      });
    }
  }

  public bindExhaustTips(tips: ExhaustTipAnchor[]): void {
    // Dispose old flame meshes
    for (const f of this.flames) {
      this.root.remove(f.outer);
      this.root.remove(f.inner);
    }
    this.flames = [];
    this.tips = tips;

    const coneOuterGeo = new THREE.ConeGeometry(0.5, 1.0, 12, 1, true);
    coneOuterGeo.translate(0, 0.5, 0);
    coneOuterGeo.rotateX(Math.PI / 2);
    this.geometries.push(coneOuterGeo);

    const coneInnerGeo = new THREE.ConeGeometry(0.32, 0.72, 10, 1, true);
    coneInnerGeo.translate(0, 0.36, 0);
    coneInnerGeo.rotateX(Math.PI / 2);
    this.geometries.push(coneInnerGeo);

    const outerMat = new THREE.MeshBasicMaterial({
      color: 0xff6b00,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.materials.push(outerMat, innerMat);

    for (const tip of tips) {
      const outer = new THREE.Mesh(coneOuterGeo, outerMat);
      const inner = new THREE.Mesh(coneInnerGeo, innerMat);

      outer.position.copy(tip.position);
      inner.position.copy(tip.position);

      const q = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        tip.direction
      );
      outer.quaternion.copy(q);
      inner.quaternion.copy(q);

      outer.visible = false;
      inner.visible = false;
      this.root.add(outer);
      this.root.add(inner);

      this.flames.push({
        outer,
        inner,
        baseDiameter: Math.max(0.03, tip.diameterM),
      });
    }
  }

  private spawnParticle(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    colorHex: number,
    maxLife: number,
    baseScale: number
  ): void {
    const slot = this.particles.find((p) => p.life <= 0);
    if (!slot) return;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.baseScale = baseScale;
    slot.vel.copy(vel);
    slot.mesh.position.copy(pos);
    slot.mesh.scale.setScalar(baseScale);
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 0.65;
    slot.mesh.visible = true;
  }

  public update(telemetry: TelemetryFrame, dt: number): void {
    // 1. Update exhaust flames
    const flameBoost = telemetry.flameIntensity + telemetry.backfirePulse * 0.65;
    const showFlames = flameBoost > 0.08 && !telemetry.seized;

    for (let i = 0; i < this.flames.length; i++) {
      const f = this.flames[i];
      if (!showFlames) {
        f.outer.visible = false;
        f.inner.visible = false;
        continue;
      }
      f.outer.visible = true;
      f.inner.visible = true;
      const flicker = 0.72 + Math.random() * 0.65;
      const len = (0.14 + flameBoost * 0.42) * flicker;
      const rad = f.baseDiameter * (0.8 + flameBoost * 0.45);
      f.outer.scale.set(rad, rad, len);
      f.inner.scale.set(rad * 0.85, rad * 0.85, len * 0.8);
    }

    // 2. Spawn exhaust & engine-bay smoke / steam / failure sparks
    this.spawnAccum += dt;
    if (this.spawnAccum >= 0.035) {
      this.spawnAccum = 0;

      const smokeLevel = Math.max(
        telemetry.exhaustSmokeBlack,
        telemetry.exhaustSmokeBlue,
        telemetry.exhaustSmokeWhite
      );
      if (smokeLevel > 0.08 && this.tips.length > 0) {
        const tip = this.tips[Math.floor(Math.random() * this.tips.length)];
        const color =
          telemetry.exhaustSmokeWhite >= telemetry.exhaustSmokeBlue &&
          telemetry.exhaustSmokeWhite >= telemetry.exhaustSmokeBlack
            ? 0xe2e8f0
            : telemetry.exhaustSmokeBlue >= telemetry.exhaustSmokeBlack
              ? 0x60a5fa
              : 0x1e293b;

        const vel = tip.direction
          .clone()
          .multiplyScalar(0.85 + Math.random() * 0.45)
          .add(new THREE.Vector3((Math.random() - 0.5) * 0.18, 0.25, (Math.random() - 0.5) * 0.18));
        this.spawnParticle(tip.position, vel, color, 0.8 + Math.random() * 0.45, 0.8 + smokeLevel * 1.4);
      }

      if (telemetry.engineBaySteam > 0.08) {
        const pos = new THREE.Vector3(
          (Math.random() - 0.5) * 0.35,
          0.25 + Math.random() * 0.15,
          (Math.random() - 0.5) * 0.35
        );
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * 0.2,
          0.65 + Math.random() * 0.35,
          (Math.random() - 0.5) * 0.2
        );
        this.spawnParticle(pos, vel, 0xf1f5f9, 1.1, 1.1 + telemetry.engineBaySteam * 1.5);
      }
    }

    // Catastrophic burst on rod throw / seizure
    if (telemetry.catastrophicCrunchPulse > 0.5) {
      for (let k = 0; k < 14; k++) {
        const pos = new THREE.Vector3(
          (Math.random() - 0.5) * 0.2,
          0.05 + Math.random() * 0.12,
          (Math.random() - 0.5) * 0.25
        );
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * 2.2,
          0.6 + Math.random() * 1.4,
          (Math.random() - 0.5) * 2.2
        );
        const isSpark = k % 2 === 0;
        this.spawnParticle(
          pos,
          vel,
          isSpark ? 0xfbbf24 : 0x334155,
          isSpark ? 0.45 : 1.15,
          isSpark ? 0.55 : 1.6
        );
      }
    }

    // 3. Advance existing particles
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      const ageNorm = 1 - p.life / p.maxLife;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y += 0.25 * dt; // Buoyancy
      p.mesh.scale.setScalar(p.baseScale * (1 + ageNorm * 2.8));
      p.mat.opacity = (1 - ageNorm) * 0.52;
    }
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
