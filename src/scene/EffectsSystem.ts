import * as THREE from 'three';
import type { CutawayMode, CylinderStatus, TelemetryFrame } from '../engine/types';
import type { EnginePortAnchors } from './EngineAssemblyBuilder';
import type { ExhaustTipAnchor } from './InductionExhaustBuilder';
import type { ProceduralTextureSet } from './textures';

interface FlameSet {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  baseDiameter: number;
}

interface SmokeSprite {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
  spinSpeed: number;
}

interface SparkSprite {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

const FLAME_VERT = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uIntensity;
  void main() {
    vUv = uv;
    vec3 pos = position;
    float flutter = sin(uTime * 55.0 + uv.y * 14.0) * 0.06 * uv.y * uIntensity;
    pos.x += flutter;
    pos.y += cos(uTime * 48.0 + uv.y * 11.0) * 0.05 * uv.y * uIntensity;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const FLAME_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform float uTime;
  uniform float uIntensity;
  void main() {
    float y = clamp(vUv.y, 0.0, 1.0);
    // Mach shock diamonds repeating along plasma core
    float shockWave = pow(max(0.0, sin(y * 22.0 - uTime * 36.0)), 4.0);
    float coreFade = (1.0 - y) * smoothstep(0.0, 0.08, y);
    float flicker = 0.78 + 0.22 * sin(uTime * 72.0 + y * 18.0);

    vec3 blueMach = vec3(0.42, 0.78, 1.9);
    vec3 orangePlasma = vec3(1.85, 0.52, 0.08);
    vec3 hotTip = vec3(1.5, 0.85, 0.18);

    float machMask = shockWave * (1.0 - smoothstep(0.15, 0.75, y));
    vec3 baseCol = mix(orangePlasma, hotTip, y);
    vec3 col = mix(baseCol, blueMach, machMask * 0.85) * (0.9 + uIntensity * 0.75) * flicker;

    float alpha = coreFade * (0.52 + 0.48 * machMask) * min(1.0, uIntensity * 1.15);
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export class EffectsSystem {
  public readonly root = new THREE.Group();
  private flames: FlameSet[] = [];
  private smokePool: SmokeSprite[] = [];
  private sparkPool: SparkSprite[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];

  private tips: ExhaustTipAnchor[] = [];
  private anchors: EnginePortAnchors | null = null;
  private prevCylStatuses: CylinderStatus[] = [];
  private wasSeized = false;
  private postSeizeSmokeTimer = 0;

  private exhaustFlashLight: THREE.PointLight;
  private combustionLight: THREE.PointLight;
  private spawnAccum = 0;
  private simClock = 0;
  private qualityScale = 1.0;

  constructor(textures: ProceduralTextureSet) {
    // Dynamic lights for glowing exhaust flames & internal combustion flashes
    this.exhaustFlashLight = new THREE.PointLight(0xff7b1c, 0, 4.2);
    this.exhaustFlashLight.position.set(0, -0.1, 1.2);
    this.root.add(this.exhaustFlashLight);

    this.combustionLight = new THREE.PointLight(0x60a5fa, 0, 2.2);
    this.combustionLight.position.set(0, 0.1, 0);
    this.root.add(this.combustionLight);

    // 96 soft volumetric smoke/steam/oil-mist sprites
    for (let i = 0; i < 96; i++) {
      const mat = new THREE.SpriteMaterial({
        map: textures.softSmokeSprite,
        color: 0x94a3b8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      this.materials.push(mat);
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.root.add(sprite);
      this.smokePool.push({
        sprite,
        mat,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        baseScale: 0.12,
        spinSpeed: 0,
      });
    }

    // 64 ballistic glowing spark sprites
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.SpriteMaterial({
        map: textures.sparkSprite,
        color: 0xffb703,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.materials.push(mat);
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.root.add(sprite);
      this.sparkPool.push({
        sprite,
        mat,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.6,
      });
    }
  }

  public setQualityScale(scale: number): void {
    this.qualityScale = Math.max(0.25, Math.min(1.0, scale));
  }

  public bindAssembly(tips: ExhaustTipAnchor[], anchors: EnginePortAnchors): void {
    for (const f of this.flames) {
      this.root.remove(f.mesh);
      f.mat.dispose();
    }
    this.flames = [];
    this.tips = tips;
    this.anchors = anchors;
    this.prevCylStatuses = new Array<CylinderStatus>(anchors.cylinderWorldPositions.length).fill('intact');
    this.wasSeized = false;
    this.postSeizeSmokeTimer = 0;

    this.combustionLight.position.copy(anchors.coreCenterPos);
    if (tips.length > 0) {
      const avgTip = tips
        .reduce((acc, t) => acc.add(t.position), new THREE.Vector3())
        .divideScalar(tips.length);
      this.exhaustFlashLight.position.copy(avgTip).add(new THREE.Vector3(0, 0.12, 0.15));
    }

    // Tapered open-ended cylinder shell for volumetric Mach-diamond flame plume
    const plumeGeo = new THREE.CylinderGeometry(0.14, 0.5, 1.0, 16, 12, true);
    plumeGeo.translate(0, 0.5, 0);
    plumeGeo.rotateX(Math.PI / 2);
    this.geometries.push(plumeGeo);

    for (const tip of tips) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: FLAME_VERT,
        fragmentShader: FLAME_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uIntensity: { value: 0 },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });

      const mesh = new THREE.Mesh(plumeGeo, mat);
      mesh.position.copy(tip.position);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tip.direction);
      mesh.visible = false;
      this.root.add(mesh);

      this.flames.push({
        mesh,
        mat,
        baseDiameter: Math.max(0.032, tip.diameterM),
      });
    }
  }

  private spawnSmoke(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    colorHex: number,
    maxLife: number,
    baseScale: number,
    initialOpacity = 0.5
  ): void {
    const slot = this.smokePool.find((p) => p.life <= 0);
    if (!slot) return;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.baseScale = baseScale;
    slot.vel.copy(vel);
    slot.spinSpeed = (Math.random() - 0.5) * 1.6;
    slot.sprite.position.copy(pos);
    slot.sprite.scale.setScalar(baseScale);
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = initialOpacity;
    slot.mat.rotation = Math.random() * Math.PI * 2;
    slot.sprite.visible = true;
  }

  private spawnSpark(pos: THREE.Vector3, vel: THREE.Vector3, colorHex = 0xffc857): void {
    const slot = this.sparkPool.find((s) => s.life <= 0);
    if (!slot) return;
    slot.life = 0.45 + Math.random() * 0.45;
    slot.maxLife = slot.life;
    slot.vel.copy(vel);
    slot.sprite.position.copy(pos);
    slot.sprite.scale.setScalar(0.04 + Math.random() * 0.045);
    slot.mat.color.setHex(colorHex);
    slot.mat.opacity = 1.0;
    slot.sprite.visible = true;
  }

  private triggerCylinderBreachBurst(origin: THREE.Vector3, sparkCount: number, oilMistCount: number): void {
    const scaledSparks = Math.max(4, Math.round(sparkCount * this.qualityScale));
    for (let i = 0; i < scaledSparks; i++) {
      this.spawnSpark(
        origin,
        new THREE.Vector3(
          (Math.random() - 0.5) * 3.8,
          0.9 + Math.random() * 2.4,
          (Math.random() - 0.5) * 3.8
        ),
        i % 3 === 0 ? 0xfff3b0 : 0xff7b00
      );
    }
    const scaledOil = Math.max(3, Math.round(oilMistCount * this.qualityScale));
    for (let i = 0; i < scaledOil; i++) {
      this.spawnSmoke(
        origin,
        new THREE.Vector3(
          (Math.random() - 0.5) * 1.1,
          0.45 + Math.random() * 0.75,
          (Math.random() - 0.5) * 1.1
        ),
        0x1e293b,
        1.4 + Math.random() * 0.6,
        0.16,
        0.65
      );
    }
  }

  public update(telemetry: TelemetryFrame, cutawayMode: CutawayMode, dt: number): void {
    this.simClock += dt;

    // 1. Mach-diamond GLSL exhaust flames & flash PointLight
    const flameBoost = Math.min(
      1.6,
      telemetry.flameIntensity +
        telemetry.backfirePulse * 0.65 +
        telemetry.shiftBurpPulse * 0.75
    );
    const showFlames = flameBoost > 0.08 && !telemetry.seized;

    this.exhaustFlashLight.intensity = showFlames
      ? (0.35 + flameBoost * 1.35) * (0.75 + Math.random() * 0.45)
      : 0;

    for (let i = 0; i < this.flames.length; i++) {
      const f = this.flames[i];
      if (!showFlames) {
        f.mesh.visible = false;
        continue;
      }
      f.mesh.visible = true;
      f.mat.uniforms.uTime.value = this.simClock + i * 0.37;
      f.mat.uniforms.uIntensity.value = flameBoost;
      const flicker = 0.8 + Math.random() * 0.45;
      const len = (0.16 + flameBoost * 0.48) * flicker;
      const rad = f.baseDiameter * (0.88 + flameBoost * 0.42);
      f.mesh.scale.set(rad, rad, len);
    }

    // 2. Internal combustion light in cutaway / X-ray / internals view
    if (cutawayMode !== 'solid' && telemetry.running && !telemetry.seized) {
      let maxFlash = 0;
      for (const fl of telemetry.cylinderFlashes) {
        if (fl > maxFlash) maxFlash = fl;
      }
      this.combustionLight.color.setHex(
        telemetry.knockIntensity > 0.28 ? 0xff6b00 : 0x60a5fa
      );
      this.combustionLight.intensity = maxFlash * 1.8;
    } else {
      this.combustionLight.intensity = 0;
    }

    // 3. Detect new cylinder failures & seizure events for visceral spark/oil-mist bursts
    if (this.anchors) {
      for (let i = 0; i < telemetry.cylinderStatuses.length; i++) {
        const cur = telemetry.cylinderStatuses[i];
        const prev = this.prevCylStatuses[i] ?? 'intact';
        if (cur !== prev && (cur === 'thrown_rod' || cur === 'bent_valve' || cur === 'apex_blown')) {
          const pos =
            this.anchors.cylinderWorldPositions[i] ?? this.anchors.coreCenterPos;
          this.triggerCylinderBreachBurst(pos, cur === 'thrown_rod' ? 24 : 10, cur === 'thrown_rod' ? 12 : 5);
        }
        this.prevCylStatuses[i] = cur;
      }
    }

    if (telemetry.seized && !this.wasSeized) {
      this.wasSeized = true;
      this.postSeizeSmokeTimer = 7.5;
      const origin = this.anchors?.coreCenterPos ?? new THREE.Vector3(0, 0.1, 0);
      this.triggerCylinderBreachBurst(origin, 28, 14);
    } else if (!telemetry.seized) {
      this.wasSeized = false;
    }

    if (telemetry.catastrophicCrunchPulse > 0.5 && this.anchors) {
      this.triggerCylinderBreachBurst(this.anchors.coreCenterPos, 16, 8);
    }

    // 4. Spawn continuous smoke, head-gasket seam steam & post-seize thermal smoke
    this.spawnAccum += dt;
    const spawnInterval = 0.038 / this.qualityScale;
    if (this.spawnAccum >= spawnInterval) {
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
            ? 0xf1f5f9
            : telemetry.exhaustSmokeBlue >= telemetry.exhaustSmokeBlack
              ? 0x7dd3fc
              : 0x1e293b;

        const vel = tip.direction
          .clone()
          .multiplyScalar(0.95 + Math.random() * 0.5)
          .add(new THREE.Vector3((Math.random() - 0.5) * 0.22, 0.28, (Math.random() - 0.5) * 0.22));
        this.spawnSmoke(
          tip.position,
          vel,
          color,
          1.1 + Math.random() * 0.5,
          0.11 + smokeLevel * 0.14,
          0.42 + smokeLevel * 0.22
        );
      }

      // Blown head-gasket white steam venting directly from cylinder head seam
      if (telemetry.exhaustSmokeWhite > 0.25 && this.anchors) {
        this.spawnSmoke(
          this.anchors.headSeamPos.clone().add(new THREE.Vector3(0, 0, (Math.random() - 0.5) * 0.25)),
          new THREE.Vector3((Math.random() - 0.5) * 0.35, 0.72, (Math.random() - 0.5) * 0.25),
          0xf8fafc,
          1.35,
          0.14 + telemetry.exhaustSmokeWhite * 0.15,
          0.5
        );
      }

      // Overheating radiator steam
      if (telemetry.engineBaySteam > 0.08) {
        this.spawnSmoke(
          new THREE.Vector3(
            (Math.random() - 0.5) * 0.34,
            0.26 + Math.random() * 0.12,
            (Math.random() - 0.5) * 0.34
          ),
          new THREE.Vector3((Math.random() - 0.5) * 0.22, 0.75 + Math.random() * 0.3, (Math.random() - 0.5) * 0.22),
          0xf1f5f9,
          1.4,
          0.15 + telemetry.engineBaySteam * 0.16,
          0.48
        );
      }

      // Lingering post-seizure smoke rising from hot block
      if (this.postSeizeSmokeTimer > 0 && this.anchors) {
        this.postSeizeSmokeTimer = Math.max(0, this.postSeizeSmokeTimer - spawnInterval);
        this.spawnSmoke(
          this.anchors.coreCenterPos.clone().add(
            new THREE.Vector3((Math.random() - 0.5) * 0.22, 0.18, (Math.random() - 0.5) * 0.3)
          ),
          new THREE.Vector3((Math.random() - 0.5) * 0.18, 0.55 + Math.random() * 0.25, (Math.random() - 0.5) * 0.18),
          0x475569,
          1.8,
          0.18,
          0.45 * Math.min(1, this.postSeizeSmokeTimer / 2.5)
        );
      }

      // Severe rod knock metallic sparks
      if (telemetry.rodKnockLevel > 0.55 && telemetry.running && Math.random() < 0.35 && this.anchors) {
        this.spawnSpark(
          this.anchors.coreCenterPos,
          new THREE.Vector3((Math.random() - 0.5) * 1.8, 0.8 + Math.random(), (Math.random() - 0.5) * 1.8)
        );
      }
    }

    // 5. Advance volumetric smoke sprites
    for (const p of this.smokePool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.sprite.visible = false;
        continue;
      }
      const ageNorm = 1 - p.life / p.maxLife;
      p.sprite.position.addScaledVector(p.vel, dt);
      p.vel.y += 0.28 * dt;
      p.vel.x *= 1 - dt * 0.8;
      p.vel.z *= 1 - dt * 0.8;
      p.sprite.scale.setScalar(p.baseScale * (1 + ageNorm * 3.4));
      p.mat.rotation += p.spinSpeed * dt;
      p.mat.opacity = (1 - ageNorm) * 0.46;
    }

    // 6. Advance ballistic sparks with gravity & dyno floor bounce
    for (const s of this.sparkPool) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.sprite.visible = false;
        continue;
      }
      s.vel.y -= 9.8 * dt;
      s.sprite.position.addScaledVector(s.vel, dt);
      if (s.sprite.position.y < -0.42) {
        s.sprite.position.y = -0.42;
        s.vel.y = Math.abs(s.vel.y) * 0.42;
        s.vel.x *= 0.72;
        s.vel.z *= 0.72;
      }
      const lifeRatio = s.life / s.maxLife;
      s.mat.opacity = lifeRatio;
      s.sprite.scale.setScalar(0.025 + 0.045 * lifeRatio);
    }
  }

  public dispose(): void {
    for (const f of this.flames) {
      f.mat.dispose();
    }
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
