import * as THREE from 'three';
import type {
  BuildStage,
  CutawayMode,
  DerivedEngineSpecs,
  EngineConfig,
  MufflerBrand,
} from '../engine/types';
import { inferMufflerBrand } from '../engine/presets';
import type { EnginePortAnchor, EnginePortAnchors } from './EngineAssemblyBuilder';
import { createKitMesh, type FormaPartKit, type FormaPartName } from './FormaKit';
import type { MaterialPalette } from './materials';
import type { BrandBadgeKey } from './textures';

export interface ExhaustTipAnchor {
  position: THREE.Vector3;
  direction: THREE.Vector3;
  diameterM: number;
  isScreamer?: boolean;
}

export interface InductionExhaustHandle {
  root: THREE.Group;
  exhaustTips: ExhaustTipAnchor[];
  intakeFlowCurves: THREE.CatmullRomCurve3[];
  exhaustFlowCurves: THREE.CatmullRomCurve3[];
  setCutawayMode: (mode: CutawayMode) => void;
  setBuildStage: (stage: BuildStage | 'complete') => void;
  updateAnimation: (
    crankAngleRad: number,
    turboRpm: number,
    superchargerRpm: number,
    throttle: number,
    dt: number
  ) => void;
  dispose: () => void;
}

export function buildInductionAndExhaust(
  config: EngineConfig,
  specs: DerivedEngineSpecs,
  anchors: EnginePortAnchors,
  pal: MaterialPalette,
  kit: FormaPartKit
): InductionExhaustHandle {
  const root = new THREE.Group();
  const inductionGroup = new THREE.Group();
  const exhaustGroup = new THREE.Group();
  root.add(inductionGroup, exhaustGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const turboWheels: THREE.Object3D[] = [];
  const turboHousings: THREE.Mesh[] = [];
  const scRotors: Array<{ mesh: THREE.Object3D; dir: number }> = [];
  const scHousings: THREE.Mesh[] = [];
  const throttlePlates: THREE.Object3D[] = [];
  const exhaustTips: ExhaustTipAnchor[] = [];
  const intakeFlowCurves: THREE.CatmullRomCurve3[] = [];
  const exhaustFlowCurves: THREE.CatmullRomCurve3[] = [];

  const pipeRadiusM = Math.max(0.018, (config.exhaust.pipeDiameterIn * 0.0254) * 0.5);
  const midZ = (anchors.frontZ + anchors.rearZ) * 0.5;

  const addSiliconeCoupler = (pos: THREE.Vector3, dir: THREE.Vector3, rad: number): void => {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const coupGeo = trackGeo(new THREE.CylinderGeometry(rad * 1.16, rad * 1.16, 0.042, 14));
    const coup = new THREE.Mesh(coupGeo, pal.siliconeCoupler);
    coup.position.copy(pos);
    coup.quaternion.copy(q);
    inductionGroup.add(coup);

    const clampGeo = trackGeo(new THREE.TorusGeometry(rad * 1.19, 0.0028, 6, 14));
    clampGeo.rotateX(Math.PI / 2);
    for (const off of [-0.014, 0.014]) {
      const clamp = new THREE.Mesh(clampGeo, pal.steelMachined);
      clamp.position.copy(pos).addScaledVector(dir.clone().normalize(), off);
      clamp.quaternion.copy(q);
      inductionGroup.add(clamp);
    }
  };

  const addPieCutWelds = (
    targetGroup: THREE.Group,
    curve: THREE.CatmullRomCurve3,
    rad: number,
    count = 4
  ): void => {
    const ringGeo = trackGeo(new THREE.TorusGeometry(rad * 1.03, 0.0022, 6, 14));
    for (let i = 1; i <= count; i++) {
      const t = i / (count + 1);
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const ring = new THREE.Mesh(ringGeo, pal.steelMachined);
      ring.position.copy(pt);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
      targetGroup.add(ring);
    }
  };

  // =========================================================================
  // 1. INTAKE MANIFOLD, VELOCITY STACKS & PLENUM (Forma CAD)
  // =========================================================================
  const intakeGroup = new THREE.Group();
  inductionGroup.add(intakeGroup);

  const avgIntakeCenter = anchors.intakePorts
    .reduce((acc, p) => acc.add(p.pos), new THREE.Vector3())
    .divideScalar(Math.max(1, anchors.intakePorts.length));

  const isMultiBank = specs.bankCount > 1;
  const plenumCenter = isMultiBank
    ? new THREE.Vector3(0, anchors.topY + 0.07, midZ)
    : new THREE.Vector3(avgIntakeCenter.x - 0.14, avgIntakeCenter.y + 0.08, midZ);

  const runnerRad = Math.max(0.016, (config.architecture.boreMm / 1000) * 0.22);

  if (config.induction.intakeManifold === 'itb') {
    for (const port of anchors.intakePorts) {
      const endPos = port.pos
        .clone()
        .add(port.dir.clone().multiplyScalar(0.11))
        .add(new THREE.Vector3(0, 0.05, 0));
      const midPos = port.pos.clone().lerp(endPos, 0.5).add(new THREE.Vector3(0, 0.03, 0));
      const curve = new THREE.CatmullRomCurve3([port.pos.clone(), midPos, endPos]);
      intakeGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 12, runnerRad, 10, false)), pal.chromePipe));
      intakeFlowCurves.push(new THREE.CatmullRomCurve3([endPos, midPos, port.pos.clone()]));

      const hornDir = port.dir.clone().add(new THREE.Vector3(0, 0.7, 0)).normalize();
      const horn = createKitMesh(kit, 'velocity_stack', pal.brass, runnerRad * 3.1, 0.044, runnerRad * 3.1);
      horn.position.copy(endPos);
      horn.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hornDir);
      intakeGroup.add(horn);

      const plateGeo = trackGeo(new THREE.CylinderGeometry(runnerRad * 0.88, runnerRad * 0.88, 0.003, 14));
      const plate = new THREE.Mesh(plateGeo, pal.brass);
      plate.position.copy(endPos).add(new THREE.Vector3(0, -0.015, 0));
      intakeGroup.add(plate);
      throttlePlates.push(plate);
    }
  } else {
    const runnerLengthBoost = config.induction.intakeManifold === 'plenum_long' ? 0.09 : 0.02;
    const targetPlenum = plenumCenter
      .clone()
      .add(new THREE.Vector3(isMultiBank ? 0 : -runnerLengthBoost, runnerLengthBoost * 0.6, 0));

    for (const port of anchors.intakePorts) {
      const targetPt = new THREE.Vector3(targetPlenum.x, targetPlenum.y, port.pos.z);
      const ctrl = port.pos.clone().lerp(targetPt, 0.5).add(new THREE.Vector3(0, 0.055, 0));
      const curve = new THREE.CatmullRomCurve3([port.pos.clone(), ctrl, targetPt]);
      intakeGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 14, runnerRad * 0.92, 10, false)), pal.chromePipe));
      if (intakeFlowCurves.length < 4) {
        intakeFlowCurves.push(new THREE.CatmullRomCurve3([targetPt, ctrl, port.pos.clone()]));
      }
    }

    const plenumLen = Math.max(0.24, (anchors.rearZ - anchors.frontZ) * 0.85);
    const plenumMesh = createKitMesh(kit, 'intake_plenum', pal.head, 0.22, 0.24, plenumLen);
    plenumMesh.position.copy(targetPlenum);
    intakeGroup.add(plenumMesh);

    const tbPos = new THREE.Vector3(
      targetPlenum.x,
      targetPlenum.y,
      targetPlenum.z - plenumLen * 0.54
    );
    const tb = createKitMesh(kit, 'throttle_body', pal.chromePipe, 0.088, 0.088, 0.058);
    tb.position.copy(tbPos);
    intakeGroup.add(tb);

    const plateGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.004, 16));
    const plate = new THREE.Mesh(plateGeo, pal.brass);
    plate.position.copy(tbPos);
    intakeGroup.add(plate);
    throttlePlates.push(plate);
  }

  // =========================================================================
  // 2. SUPERCHARGER (Roots, Twin-Screw, Centrifugal, or Twincharged) (Forma CAD)
  // =========================================================================
  const asp = config.induction.aspiration;
  let scOutletPos: THREE.Vector3 | null = null;
  let scInletPos: THREE.Vector3 | null = null;

  if (specs.hasSupercharger) {
    const scType =
      asp === 'supercharger_roots'
        ? 'roots'
        : asp === 'supercharger_twin_screw'
          ? 'twin_screw'
          : asp === 'supercharger_centrifugal'
            ? 'centrifugal'
            : config.induction.supercharger.type;

    const scPulleyR = Math.max(0.025, anchors.frontPulleyRadius / config.induction.supercharger.pulleyRatio);

    if (scType === 'centrifugal') {
      const cenPos = new THREE.Vector3(-anchors.widthX * 0.36, 0.13, anchors.frontZ - 0.02);
      const snail = createKitMesh(kit, 'turbo_volute', pal.turboCompressor, 0.068, 0.068, 0.088);
      snail.position.copy(cenPos);
      inductionGroup.add(snail);
      scHousings.push(snail);

      // CNC bracket plate bolting centrifugal blower solidly to block front
      const cenMount = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(Math.abs(cenPos.x) + 0.06, 0.08, 0.022)),
        pal.head
      );
      cenMount.position.set(cenPos.x * 0.5, cenPos.y * 0.72, anchors.frontZ + 0.025);
      inductionGroup.add(cenMount);

      const wheel = createKitMesh(kit, 'turbo_impeller', pal.gunmetalGear, 0.072, 0.072, 0.065);
      wheel.position.copy(cenPos).add(new THREE.Vector3(0, 0, -0.012));
      inductionGroup.add(wheel);
      scRotors.push({ mesh: wheel, dir: 1 });

      const pulley = createKitMesh(
        kit,
        'crank_pulley',
        pal.gunmetalGear,
        scPulleyR * 2,
        scPulleyR * 2,
        0.024 / 0.26
      );
      pulley.position.set(cenPos.x, cenPos.y, anchors.frontZ - 0.048);
      inductionGroup.add(pulley);
      scRotors.push({ mesh: pulley, dir: 1 });

      const beltCurve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(0, -anchors.frontPulleyRadius * 0.9, anchors.frontZ - 0.048),
          new THREE.Vector3(cenPos.x - scPulleyR, cenPos.y, anchors.frontZ - 0.048),
          new THREE.Vector3(cenPos.x + scPulleyR, cenPos.y, anchors.frontZ - 0.048),
        ],
        true
      );
      inductionGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(beltCurve, 28, 0.007, 6, true)), pal.rubberBelt));

      scInletPos = cenPos.clone().add(new THREE.Vector3(0, 0, -0.06));
      scOutletPos = cenPos.clone().add(new THREE.Vector3(0, 0.08, 0.02));
    } else {
      const blowerLen = Math.max(0.22, (anchors.rearZ - anchors.frontZ) * 0.72);
      const blowerPos = isMultiBank
        ? new THREE.Vector3(0, anchors.topY + 0.035, midZ)
        : new THREE.Vector3(plenumCenter.x - 0.02, Math.min(anchors.topY - 0.015, 0.24), midZ);
      const caseMesh = createKitMesh(kit, 'sc_blower_case', pal.turboCompressor, 0.16, 0.115, blowerLen);
      caseMesh.position.copy(blowerPos);
      inductionGroup.add(caseMesh);
      scHousings.push(caseMesh);

      // Cast aluminum mounting cradle (valley adapter for V/W, side bracket for Inline)
      if (isMultiBank) {
        const valleyPlinth = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.165, 0.095, blowerLen * 0.92)),
          pal.head
        );
        valleyPlinth.position.set(0, blowerPos.y - 0.075, midZ);
        inductionGroup.add(valleyPlinth);
      } else {
        const bracketW = Math.max(0.08, Math.abs(blowerPos.x) + 0.05);
        const sideCradle = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(bracketW, 0.032, blowerLen * 0.85)),
          pal.head
        );
        sideCradle.position.set(blowerPos.x * 0.52, blowerPos.y - 0.07, midZ);
        inductionGroup.add(sideCradle);

        for (const gz of [midZ - blowerLen * 0.3, midZ + blowerLen * 0.3]) {
          const gussetCurve = new THREE.LineCurve3(
            new THREE.Vector3(blowerPos.x, blowerPos.y - 0.06, gz),
            new THREE.Vector3(blowerPos.x * 0.25, Math.max(0.02, blowerPos.y - 0.2), gz)
          );
          inductionGroup.add(
            new THREE.Mesh(trackGeo(new THREE.TubeGeometry(gussetCurve, 4, 0.013, 8, false)), pal.steelDarkForged)
          );
        }
      }

      const act = createKitMesh(kit, 'wastegate_bov', pal.anodizedRed, 0.042, 0.042, 0.042);
      act.position.copy(blowerPos).add(new THREE.Vector3(0.085, 0.02, -blowerLen * 0.25));
      inductionGroup.add(act);

      const rotorLen = blowerLen * 0.82;
      for (const side of [-1, 1]) {
        const r = createKitMesh(kit, 'sc_helical_rotor', pal.gunmetalGear, 0.062, 0.062, rotorLen);
        r.position.set(blowerPos.x + side * 0.034, blowerPos.y, blowerPos.z);
        inductionGroup.add(r);
        scRotors.push({ mesh: r, dir: side });
      }

      const snoutLen = Math.max(0.06, blowerPos.z - blowerLen * 0.5 - (anchors.frontZ - 0.048));
      const snout = createKitMesh(kit, 'sc_snout_drive', pal.turboCompressor, 0.072, 0.072, snoutLen);
      snout.position.set(blowerPos.x, blowerPos.y, anchors.frontZ - 0.048 + snoutLen * 0.5);
      inductionGroup.add(snout);

      const scPulley = createKitMesh(
        kit,
        'crank_pulley',
        pal.gunmetalGear,
        scPulleyR * 2,
        scPulleyR * 2,
        0.026 / 0.26
      );
      scPulley.position.set(blowerPos.x, blowerPos.y, anchors.frontZ - 0.048);
      inductionGroup.add(scPulley);
      scRotors.push({ mesh: scPulley, dir: 1 });

      const beltCurve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(-anchors.frontPulleyRadius * 0.8, 0, anchors.frontZ - 0.048),
          new THREE.Vector3(blowerPos.x - scPulleyR, blowerPos.y, anchors.frontZ - 0.048),
          new THREE.Vector3(blowerPos.x + scPulleyR, blowerPos.y, anchors.frontZ - 0.048),
          new THREE.Vector3(anchors.frontPulleyRadius * 0.8, 0, anchors.frontZ - 0.048),
        ],
        true
      );
      inductionGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(beltCurve, 32, 0.008, 6, true)), pal.rubberBelt));

      scInletPos = new THREE.Vector3(blowerPos.x, blowerPos.y + 0.03, blowerPos.z + blowerLen * 0.5 + 0.03);
      scOutletPos = plenumCenter;
    }
  }

  // =========================================================================
  // 3. INTERCOOLER (TMIC / FMIC / W2A w/ Grounded Stays) (Forma CAD)
  // =========================================================================
  let icInletPos: THREE.Vector3 | null = null;
  let icOutletPos: THREE.Vector3 | null = null;

  if ((specs.hasTurbo || specs.hasSupercharger) && config.induction.intercooler !== 'none') {
    const icType = config.induction.intercooler;
    if (icType === 'front_mount_large') {
      const fmicPos = new THREE.Vector3(0, -0.09, anchors.frontRailZ + 0.06);
      const fmicCore = createKitMesh(kit, 'intercooler_core', pal.intercoolerFin, 0.52, 0.22, 0.082);
      fmicCore.position.copy(fmicPos);
      fmicCore.castShadow = true;
      inductionGroup.add(fmicCore);

      const fmicTanks = createKitMesh(kit, 'intercooler_tanks', pal.castTankAlloy, 0.52, 0.22, 0.082);
      fmicTanks.position.copy(fmicPos);
      fmicTanks.castShadow = true;
      inductionGroup.add(fmicTanks);

      // Twin steel support legs anchoring FMIC down to front dyno skid crossmember
      for (const lx of [-0.18, 0.18]) {
        const legTopY = fmicPos.y - 0.1;
        const legBotY = anchors.floorY + 0.025;
        const legCurve = new THREE.LineCurve3(
          new THREE.Vector3(lx, legTopY, fmicPos.z),
          new THREE.Vector3(lx, legBotY, fmicPos.z)
        );
        inductionGroup.add(
          new THREE.Mesh(trackGeo(new THREE.TubeGeometry(legCurve, 4, 0.011, 8, false)), pal.dynoFrame)
        );
      }

      icInletPos = new THREE.Vector3(0.225, fmicPos.y + 0.015, fmicPos.z);
      icOutletPos = new THREE.Vector3(-0.225, fmicPos.y + 0.015, fmicPos.z);
    } else if (icType === 'top_mount') {
      const tmicPos = new THREE.Vector3(0, anchors.topY + 0.11, midZ + 0.05);
      const core = createKitMesh(kit, 'intercooler_core', pal.intercoolerFin, 0.34, 0.072, 0.23);
      core.position.copy(tmicPos);
      inductionGroup.add(core);

      const coreTanks = createKitMesh(kit, 'intercooler_tanks', pal.castTankAlloy, 0.34, 0.072, 0.23);
      coreTanks.position.copy(tmicPos);
      coreTanks.castShadow = true;
      inductionGroup.add(coreTanks);
      for (const sx of [-0.14, 0.14]) {
        const stay = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.018, 0.075, 0.022)),
          pal.steelDarkForged
        );
        stay.position.set(sx, tmicPos.y - 0.05, tmicPos.z);
        inductionGroup.add(stay);
      }
      icInletPos = new THREE.Vector3(0.148, tmicPos.y, tmicPos.z);
      icOutletPos = new THREE.Vector3(-0.148, tmicPos.y, tmicPos.z);
    } else {
      const w2aPos = new THREE.Vector3(0, anchors.topY + 0.055, anchors.frontZ + 0.06);
      const barrel = createKitMesh(kit, 'exhaust_canister', pal.gunmetalGear, 0.15, 0.14, 0.24);
      barrel.rotation.y = Math.PI / 2;
      barrel.position.copy(w2aPos);
      inductionGroup.add(barrel);
      for (const sx of [-0.075, 0.075]) {
        const w2aBrace = new THREE.Mesh(
          trackGeo(new THREE.BoxGeometry(0.022, 0.08, 0.032)),
          pal.head
        );
        w2aBrace.position.set(sx, w2aPos.y - 0.055, w2aPos.z);
        inductionGroup.add(w2aBrace);
      }
      icInletPos = w2aPos.clone().add(new THREE.Vector3(0.12, 0, 0));
      icOutletPos = w2aPos.clone().add(new THREE.Vector3(-0.12, 0, 0));
    }
  }

  // =========================================================================
  // 4. HEADERS, SPIRAL TURBOCHARGERS, AN LINES & PIE-CUT EXHAUST SYSTEM
  // =========================================================================
  const turboCount = specs.turboCount;
  const turboScale = 0.72 + (config.induction.turbo.sizeMm - 42) / 70;

  const leftPorts = anchors.exhaustPorts.filter((p) => p.pos.x < 0);
  const rightPorts = anchors.exhaustPorts.filter((p) => p.pos.x >= 0);

  const buildHeaderCollector = (
    ports: EnginePortAnchor[],
    collectorTarget: THREE.Vector3,
    targetGroup: THREE.Group
  ): void => {
    for (let i = 0; i < ports.length; i++) {
      const p = ports[i];
      const flange = createKitMesh(kit, 'exhaust_flange', pal.steelMachined, 0.065, 0.056, 0.056);
      flange.position.copy(p.pos);
      flange.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), p.dir);
      targetGroup.add(flange);

      const uelSwing =
        config.exhaust.headerType === 'unequal_length'
          ? (i % 2 === 0 ? 0.08 : -0.05)
          : 0;
      const longLoop =
        config.exhaust.headerType === 'long_tube_equal'
          ? new THREE.Vector3(p.dir.x * 0.12, -0.08, uelSwing)
          : config.exhaust.headerType === 'cast_log'
            ? new THREE.Vector3(p.dir.x * 0.04, 0, 0)
            : new THREE.Vector3(p.dir.x * 0.08, -0.03, uelSwing);

      const mid = p.pos.clone().add(longLoop);
      const curve = new THREE.CatmullRomCurve3([
        p.pos.clone(),
        mid,
        mid.clone().lerp(collectorTarget, 0.65),
        collectorTarget.clone(),
      ]);
      const runnerR = Math.max(0.014, pipeRadiusM * 0.62);
      targetGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 14, runnerR, 9, false)), pal.exhaustHeader));
      if (config.exhaust.headerType !== 'cast_log' && i < 4) {
        addPieCutWelds(targetGroup, curve, runnerR, 2);
      }
      if (exhaustFlowCurves.length < 4) {
        exhaustFlowCurves.push(curve);
      }
    }
  };

  const addTurboUnit = (
    pos: THREE.Vector3,
    sideSign: number,
    index: number
  ): { compOut: THREE.Vector3; turbOut: THREE.Vector3 } => {
    const tGroup = new THREE.Group();
    tGroup.position.copy(pos);
    inductionGroup.add(tGroup);

    const compR = 0.068 * turboScale;
    const turbR = 0.06 * turboScale * (0.88 + config.induction.turbo.turbineAR * 0.16);

    // Hot-side turbine scroll (Forma CAD, rotated 180° on Y so exhaust exits +Z)
    const turbMesh = createKitMesh(
      kit,
      'turbo_volute',
      pal.turboTurbine,
      turbR * 1.05,
      turbR * 1.05,
      turbR * 1.25
    );
    turbMesh.rotation.y = Math.PI;
    turbMesh.position.z = 0.038 * turboScale;
    tGroup.add(turbMesh);

    // Finned CHRA Cartridge + Dual V-bands (Forma CAD) + Block Support Brace Strut
    const chra = createKitMesh(
      kit,
      'turbo_chra',
      pal.steelDarkForged,
      0.095 * turboScale,
      0.095 * turboScale,
      0.065 * turboScale
    );
    tGroup.add(chra);

    const braceCurve = new THREE.LineCurve3(
      pos.clone().add(new THREE.Vector3(0, -0.038 * turboScale, 0)),
      new THREE.Vector3(sideSign * anchors.widthX * 0.34, -0.05, pos.z)
    );
    inductionGroup.add(
      new THREE.Mesh(trackGeo(new THREE.TubeGeometry(braceCurve, 4, 0.0085, 6, false)), pal.steelDarkForged)
    );

    // Cold-side compressor scroll (Forma CAD) + Garrett-style Nameplate
    const compMesh = createKitMesh(
      kit,
      'turbo_volute',
      pal.turboCompressor,
      compR * 1.08,
      compR * 1.08,
      compR * 1.25
    );
    compMesh.position.z = -0.04 * turboScale;
    tGroup.add(compMesh);
    turboHousings.push(compMesh);

    const plaque = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.056 * turboScale, 0.015 * turboScale)),
      pal.turboPlaqueMat
    );
    plaque.position.set(sideSign * 0.042 * turboScale, 0.046 * turboScale, -0.054 * turboScale);
    plaque.rotation.y = Math.PI + sideSign * 0.45;
    tGroup.add(plaque);

    // 9-blade Billet Compressor Impeller (Forma CAD)
    const wheel = createKitMesh(
      kit,
      'turbo_impeller',
      pal.gunmetalGear,
      compR * 1.25,
      compR * 1.25,
      compR * 1.1
    );
    wheel.position.z = -0.054 * turboScale;
    tGroup.add(wheel);
    turboWheels.push(wheel);

    // Oiled Dark-Crimson Pleated K&N Cotton Filter Cone (Forma CAD) + Chrome Base Ring
    const cone = createKitMesh(
      kit,
      'air_filter_cone',
      pal.knCottonFilter,
      compR * 1.45,
      compR * 1.45,
      0.085 * turboScale
    );
    cone.position.z = -0.105 * turboScale;
    tGroup.add(cone);

    const filterCap = createKitMesh(
      kit,
      'air_filter_cap',
      pal.chromePipe,
      compR * 1.45,
      compR * 1.45,
      0.085 * turboScale
    );
    filterCap.position.z = -0.105 * turboScale;
    tGroup.add(filterCap);

    // Braided Stainless AN Oil Feed & Drain Lines
    if (index < 2) {
      const chraTop = pos.clone().add(new THREE.Vector3(0, 0.032 * turboScale, 0));
      const feedCurve = new THREE.CatmullRomCurve3([
        anchors.oilGalleryPos.clone(),
        anchors.oilGalleryPos.clone().lerp(chraTop, 0.5).add(new THREE.Vector3(0, 0.04, 0)),
        chraTop,
      ]);
      inductionGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(feedCurve, 14, 0.005, 6, false)), pal.braidedLine));

      const chraBot = pos.clone().add(new THREE.Vector3(0, -0.032 * turboScale, 0));
      const drainCurve = new THREE.CatmullRomCurve3([
        chraBot,
        chraBot.clone().lerp(anchors.oilPanReturnPos, 0.5).add(new THREE.Vector3(sideSign * 0.03, -0.04, 0)),
        anchors.oilPanReturnPos.clone(),
      ]);
      inductionGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(drainCurve, 12, 0.0085, 6, false)), pal.braidedLine));
    }

    // External Wastegate + Screamer Pipe (Forma CAD)
    if (config.induction.turbo.wastegateType === 'external_screamer' && index < 2) {
      const wgPos = new THREE.Vector3(sideSign * 0.062, -0.04, 0.032);
      const wg = createKitMesh(kit, 'wastegate_bov', pal.anodizedRed, 0.058, 0.062, 0.058);
      wg.position.copy(wgPos);
      tGroup.add(wg);

      const screamerCurve = new THREE.CatmullRomCurve3([
        wgPos.clone(),
        wgPos.clone().add(new THREE.Vector3(sideSign * 0.06, -0.14, 0.04)),
      ]);
      tGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(screamerCurve, 8, 0.013, 8, false)), pal.exhaustHeader));

      exhaustTips.push({
        position: pos.clone().add(wgPos).add(new THREE.Vector3(sideSign * 0.06, -0.14, 0.04)),
        direction: new THREE.Vector3(sideSign * 0.35, -0.9, 0.2).normalize(),
        diameterM: 0.026,
        isScreamer: true,
      });
    }

    return {
      compOut: pos.clone().add(new THREE.Vector3(0, compR * 1.12, -0.04 * turboScale)),
      turbOut: pos.clone().add(new THREE.Vector3(0, 0, 0.082 * turboScale)),
    };
  };

  const downstreamStarts: Array<{ pos: THREE.Vector3; sideSign: number }> = [];

  if (specs.hasTurbo) {
    const compOutlets: THREE.Vector3[] = [];
    if (turboCount === 1) {
      const sideSign = rightPorts.length > 0 ? 1 : -1;
      const collectorPos = new THREE.Vector3(
        sideSign * (anchors.widthX * 0.54 + 0.12),
        0.14,
        anchors.frontZ + 0.1
      );
      if (rightPorts.length > 0) buildHeaderCollector(rightPorts, collectorPos, inductionGroup);
      if (leftPorts.length > 0) {
        const leftColl = new THREE.Vector3(-anchors.widthX * 0.5, -0.05, midZ);
        buildHeaderCollector(leftPorts, leftColl, inductionGroup);
        const crossCurve = new THREE.CatmullRomCurve3([
          leftColl,
          new THREE.Vector3(0, -0.16, anchors.frontZ - 0.08),
          collectorPos,
        ]);
        inductionGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(crossCurve, 18, pipeRadiusM * 0.78, 10, false)), pal.exhaustHeader));
      }
      const res = addTurboUnit(collectorPos, sideSign, 0);
      compOutlets.push(res.compOut);
      downstreamStarts.push({ pos: res.turbOut, sideSign });
    } else if (turboCount === 2) {
      const leftColl = new THREE.Vector3(-(anchors.widthX * 0.52 + 0.12), 0.13, anchors.frontZ + 0.12);
      const rightColl = new THREE.Vector3(anchors.widthX * 0.52 + 0.12, 0.13, anchors.frontZ + 0.12);
      if (leftPorts.length > 0) {
        buildHeaderCollector(leftPorts, leftColl, inductionGroup);
        const rL = addTurboUnit(leftColl, -1, 0);
        compOutlets.push(rL.compOut);
        downstreamStarts.push({ pos: rL.turbOut, sideSign: -1 });
      }
      if (rightPorts.length > 0) {
        buildHeaderCollector(rightPorts, rightColl, inductionGroup);
        const rR = addTurboUnit(rightColl, 1, 1);
        compOutlets.push(rR.compOut);
        downstreamStarts.push({ pos: rR.turbOut, sideSign: 1 });
      }
    } else {
      const sideGroups: Array<{ ports: EnginePortAnchor[]; sign: number }> = [
        { ports: leftPorts.length > 0 ? leftPorts : rightPorts, sign: -1 },
        { ports: rightPorts.length > 0 ? rightPorts : leftPorts, sign: 1 },
      ];
      let tIdx = 0;
      for (const sg of sideGroups) {
        const half = Math.ceil(sg.ports.length / 2);
        const frontPorts = sg.ports.slice(0, half);
        const rearPorts = sg.ports.slice(half);
        const cFront = new THREE.Vector3(
          sg.sign * (anchors.widthX * 0.52 + 0.13),
          0.11,
          anchors.frontZ + (anchors.rearZ - anchors.frontZ) * 0.25
        );
        const cRear = new THREE.Vector3(
          sg.sign * (anchors.widthX * 0.52 + 0.13),
          0.11,
          anchors.frontZ + (anchors.rearZ - anchors.frontZ) * 0.72
        );
        if (frontPorts.length > 0) buildHeaderCollector(frontPorts, cFront, inductionGroup);
        if (rearPorts.length > 0) buildHeaderCollector(rearPorts, cRear, inductionGroup);

        const r1 = addTurboUnit(cFront, sg.sign, tIdx++);
        const r2 = addTurboUnit(cRear, sg.sign, tIdx++);
        compOutlets.push(r1.compOut, r2.compOut);
        downstreamStarts.push({ pos: r1.turbOut, sideSign: sg.sign });
        downstreamStarts.push({ pos: r2.turbOut, sideSign: sg.sign });
      }
    }

    const firstColdTarget = icInletPos ?? scInletPos ?? plenumCenter;

    for (const outPt of compOutlets) {
      const midPt = outPt.clone().lerp(firstColdTarget, 0.5).add(new THREE.Vector3(0, 0.032, 0));
      const cPipe = new THREE.CatmullRomCurve3([outPt, midPt, firstColdTarget]);
      inductionGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(cPipe, 14, 0.025, 10, false)), pal.chromePipe));
      addSiliconeCoupler(outPt.clone().lerp(midPt, 0.22), cPipe.getTangent(0.11), 0.025);
      intakeFlowCurves.push(cPipe);
    }

    if (config.induction.turbo.bovType !== 'none_flutter' && compOutlets.length > 0) {
      const bovPos = compOutlets[0].clone().lerp(firstColdTarget, 0.45).add(new THREE.Vector3(0, 0.048, 0));
      const bov = createKitMesh(kit, 'wastegate_bov', pal.anodizedAmber, 0.056, 0.052, 0.056);
      bov.position.copy(bovPos);
      inductionGroup.add(bov);
    }

    if (icOutletPos) {
      const nextTarget = scInletPos ?? plenumCenter;
      const midCold = icOutletPos.clone().lerp(nextTarget, 0.5).add(new THREE.Vector3(0, 0.032, 0));
      const cPipe2 = new THREE.CatmullRomCurve3([icOutletPos, midCold, nextTarget]);
      inductionGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(cPipe2, 14, 0.026, 10, false)), pal.chromePipe));
      addSiliconeCoupler(icOutletPos.clone().lerp(midCold, 0.2), cPipe2.getTangent(0.1), 0.026);
      intakeFlowCurves.push(cPipe2);
    }
  } else {
    if (scOutletPos && scOutletPos !== plenumCenter) {
      const coldTarget = icInletPos ?? plenumCenter;
      const cPipe = new THREE.CatmullRomCurve3([
        scOutletPos,
        scOutletPos.clone().lerp(coldTarget, 0.5).add(new THREE.Vector3(0, 0.028, 0)),
        coldTarget,
      ]);
      inductionGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(cPipe, 12, 0.025, 10, false)), pal.chromePipe));
      intakeFlowCurves.push(cPipe);
      if (icOutletPos) {
        const cPipe2 = new THREE.CatmullRomCurve3([
          icOutletPos,
          icOutletPos.clone().lerp(plenumCenter, 0.5).add(new THREE.Vector3(0, 0.024, 0)),
          plenumCenter,
        ]);
        inductionGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(cPipe2, 12, 0.025, 10, false)), pal.chromePipe));
        intakeFlowCurves.push(cPipe2);
      }
    }

    if (rightPorts.length > 0) {
      const rColl = new THREE.Vector3(anchors.widthX * 0.52 + 0.1, -0.09, anchors.rearZ + 0.05);
      buildHeaderCollector(rightPorts, rColl, exhaustGroup);
      downstreamStarts.push({ pos: rColl, sideSign: 1 });
    }
    if (leftPorts.length > 0) {
      const lColl = new THREE.Vector3(-(anchors.widthX * 0.52 + 0.1), -0.09, anchors.rearZ + 0.05);
      buildHeaderCollector(leftPorts, lColl, exhaustGroup);
      downstreamStarts.push({ pos: lColl, sideSign: -1 });
    }
  }

  // =========================================================================
  // 5. BRANDED EXHAUST MUFFLERS, BADGES & GROUNDED HANGERS (Forma CAD)
  // =========================================================================
  const exitMode = config.exhaust.exhaustLayout;
  const tailZ = anchors.rearZ + 1.05;
  const brand: MufflerBrand =
    config.exhaust.mufflerBrand ?? inferMufflerBrand(config.exhaust.muffler);

  if (exitMode === 'side_exit_hood_dump') {
    const dumpMat =
      brand === 'tomei' || brand === 'straight_pipe' ? pal.mufflerRawTi : pal.exhaustPipe;
    for (const ds of downstreamStarts) {
      const tipPos = ds.pos.clone().add(new THREE.Vector3(ds.sideSign * 0.16, 0.24, 0.14));
      const curve = new THREE.CatmullRomCurve3([
        ds.pos.clone(),
        ds.pos.clone().add(new THREE.Vector3(ds.sideSign * 0.1, 0.08, 0.07)),
        tipPos,
      ]);
      exhaustGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 12, pipeRadiusM, 12, false)), dumpMat));
      addPieCutWelds(exhaustGroup, curve, pipeRadiusM, 3);
      exhaustFlowCurves.push(curve);
      const tipDir = new THREE.Vector3(ds.sideSign * 0.45, 0.85, 0.25).normalize();
      exhaustTips.push({ position: tipPos, direction: tipDir, diameterM: pipeRadiusM * 2 });
    }
  } else {
    const wantBranches = exitMode === 'single_exit' ? 1 : 2;
    const branchStartPts: Array<{ pos: THREE.Vector3; xLane: number }> = [];

    if (wantBranches === 1) {
      const laneX = 0.22;
      const mergePt = new THREE.Vector3(laneX, -0.18, anchors.rearZ + 0.25);
      for (const ds of downstreamStarts) {
        const dp = new THREE.CatmullRomCurve3([
          ds.pos.clone(),
          new THREE.Vector3(ds.pos.x * 0.75, -0.18, Math.min(anchors.rearZ + 0.1, ds.pos.z + 0.2)),
          mergePt,
        ]);
        exhaustGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(dp, 14, pipeRadiusM * 0.9, 10, false)), pal.exhaustPipe));
        addPieCutWelds(exhaustGroup, dp, pipeRadiusM * 0.9, 3);
        exhaustFlowCurves.push(dp);
      }
      branchStartPts.push({ pos: mergePt, xLane: laneX });
    } else {
      const lanes = [-0.24, 0.24];
      for (let b = 0; b < 2; b++) {
        const laneX = lanes[b];
        const mergePt = new THREE.Vector3(laneX, -0.18, anchors.rearZ + 0.25);
        const sideMatches = downstreamStarts.filter((d) =>
          b === 0 ? d.sideSign < 0 : d.sideSign >= 0
        );
        const inputs = sideMatches.length > 0 ? sideMatches : downstreamStarts;
        for (const ds of inputs) {
          const dp = new THREE.CatmullRomCurve3([
            ds.pos.clone(),
            new THREE.Vector3(laneX, -0.18, Math.min(anchors.rearZ + 0.1, ds.pos.z + 0.22)),
            mergePt,
          ]);
          exhaustGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(dp, 14, pipeRadiusM * 0.88, 10, false)), pal.exhaustPipe));
          addPieCutWelds(exhaustGroup, dp, pipeRadiusM * 0.88, 2);
          exhaustFlowCurves.push(dp);
        }
        branchStartPts.push({ pos: mergePt, xLane: laneX });
      }
    }

    const pipeMat =
      brand === 'tomei' || brand === 'straight_pipe' ? pal.mufflerRawTi : pal.exhaustPipe;

    for (const br of branchStartPts) {
      const midY = -0.18;
      const midX = br.xLane;
      const mufZ = tailZ - 0.12;
      const pipeEndZ = brand === 'straight_pipe' ? tailZ - 0.04 : mufZ - 0.16;
      const pipeCurve = new THREE.CatmullRomCurve3([
        br.pos.clone(),
        new THREE.Vector3(midX, midY, anchors.rearZ + 0.55),
        new THREE.Vector3(midX, midY, pipeEndZ),
      ]);
      exhaustGroup.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(pipeCurve, 16, pipeRadiusM, 12, false)), pipeMat));
      if (brand === 'tomei' || brand === 'straight_pipe') {
        addPieCutWelds(exhaustGroup, pipeCurve, pipeRadiusM, 4);
      }
      exhaustFlowCurves.push(pipeCurve);

      const catZ = anchors.rearZ + 0.38;
      if (config.exhaust.catalyticConverter !== 'test_pipe_catless') {
        const catD =
          pipeRadiusM *
          2 *
          (config.exhaust.catalyticConverter === 'stock_cat' ? 1.9 : 1.5);
        const catMesh = createKitMesh(kit, 'exhaust_canister', pal.exhaustHeader, catD, catD, 0.19);
        catMesh.position.set(midX, midY, catZ);
        exhaustGroup.add(catMesh);
      }

      if (config.exhaust.resonator === 'helmholtz_resonator') {
        const resD = pipeRadiusM * 2 * 1.55;
        const res = createKitMesh(kit, 'exhaust_canister', pal.chromePipe, resD, resD, 0.17);
        res.position.set(midX, midY, anchors.rearZ + 0.64);
        exhaustGroup.add(res);
      }

      const outwardSign = midX < 0 ? -1 : 1;
      let clampW = pipeRadiusM * 2.5;
      let clampH = pipeRadiusM * 2.5;
      let clampYaw = 0;

      if (brand === 'straight_pipe') {
        const subTips = exitMode === 'quad_exit' ? [-0.048, 0.048] : [0];
        for (const dtX of subTips) {
          const tipX = midX + dtX;
          const tipRadius = exitMode === 'quad_exit' ? pipeRadiusM * 0.86 : pipeRadiusM * 1.15;
          const tipMesh = createKitMesh(
            kit,
            'exhaust_tip',
            pal.exhaustTitaniumTip,
            tipRadius * 2.08,
            tipRadius * 2.08,
            0.18
          );
          tipMesh.position.set(tipX, midY, tailZ + 0.03);
          exhaustGroup.add(tipMesh);

          exhaustTips.push({
            position: new THREE.Vector3(tipX, midY, tailZ + 0.12),
            direction: new THREE.Vector3(0, 0.05, 1).normalize(),
            diameterM: tipRadius * 2,
          });
        }
      } else {
        let partName: FormaPartName = 'muffler_hks';
        let tipPart: FormaPartName | null = null;
        let bodyMat: THREE.Material = pal.mufflerStainless;
        let tipMat: THREE.Material = pal.exhaustTitaniumTip;
        let badgeKey: BrandBadgeKey | null = null;
        let mufW = pipeRadiusM * 4.2;
        let mufH = pipeRadiusM * 3.8;
        let mufLen = 0.38;
        let yawRad = 0;

        switch (brand) {
          case 'akrapovic':
            partName = 'muffler_akrapovic';
            tipPart = 'muffler_akrapovic_tip';
            bodyMat = pal.mufflerCarbon;
            tipMat = pal.exhaustTitaniumTip;
            badgeKey = 'akrapovic';
            mufW = Math.max(0.14, pipeRadiusM * 4.4);
            mufH = Math.max(0.12, pipeRadiusM * 3.6);
            mufLen = 0.4;
            break;
          case 'hks':
            partName = 'muffler_hks';
            tipPart = 'muffler_hks_tip';
            bodyMat = pal.mufflerStainless;
            tipMat = pal.exhaustTitaniumTip;
            badgeKey = 'hks';
            mufW = Math.max(0.13, pipeRadiusM * 4.2);
            mufH = Math.max(0.13, pipeRadiusM * 4.2);
            mufLen = 0.39;
            yawRad = outwardSign * 0.11;
            break;
          case 'tomei':
            partName = 'muffler_tomei';
            tipPart = 'muffler_tomei_tip';
            bodyMat = pal.mufflerRawTi;
            tipMat = pal.exhaustTitaniumTip;
            badgeKey = 'tomei';
            mufW = Math.max(0.12, pipeRadiusM * 3.8);
            mufH = Math.max(0.12, pipeRadiusM * 3.8);
            mufLen = 0.38;
            break;
          case 'yoshimura':
            partName = 'muffler_yoshimura';
            tipPart = 'muffler_yoshimura_tip';
            bodyMat = pal.mufflerCarbon;
            tipMat = pal.mufflerStainless;
            badgeKey = 'yoshimura';
            mufW = Math.max(0.14, pipeRadiusM * 4.3);
            mufH = Math.max(0.125, pipeRadiusM * 3.7);
            mufLen = 0.39;
            break;
          case 'borla':
            partName = 'muffler_borla';
            tipPart = 'muffler_borla_tips';
            bodyMat = pal.mufflerStainless;
            tipMat = pal.chromePipe;
            badgeKey = 'borla';
            mufW = Math.max(0.18, pipeRadiusM * 5.2);
            mufH = Math.max(0.11, pipeRadiusM * 3.1);
            mufLen = 0.38;
            break;
          case 'oem':
            partName = 'muffler_oem';
            tipPart = null;
            bodyMat = pal.mufflerOemSteel;
            tipMat = pal.chromePipe;
            badgeKey = null;
            mufW = Math.max(0.17, pipeRadiusM * 4.8);
            mufH = Math.max(0.1, pipeRadiusM * 2.9);
            mufLen = 0.38;
            break;
        }

        clampW = mufW * 1.04;
        clampH = mufH * 1.04;
        clampYaw = yawRad;

        const mufGroup = new THREE.Group();
        mufGroup.position.set(midX, midY, mufZ);
        mufGroup.rotation.y = yawRad;
        exhaustGroup.add(mufGroup);

        const mufBody = createKitMesh(kit, partName, bodyMat, mufW, mufH, mufLen);
        mufBody.castShadow = true;
        mufGroup.add(mufBody);

        // Separate high-detail CAD outlet tip material split (titanium/chrome/stainless)
        if (tipPart) {
          const splitTip = createKitMesh(kit, tipPart, tipMat, mufW, mufH, mufLen);
          splitTip.castShadow = true;
          mufGroup.add(splitTip);
        } else {
          const tipRing = createKitMesh(
            kit,
            'exhaust_tip',
            tipMat,
            pipeRadiusM * 2.1,
            pipeRadiusM * 2.1,
            0.11
          );
          tipRing.position.set(0, 0, mufLen * 0.44);
          mufGroup.add(tipRing);
        }

        if (brand === 'akrapovic' || brand === 'tomei') {
          const springGeo = trackGeo(new THREE.CylinderGeometry(0.0025, 0.0025, 0.055, 8));
          springGeo.rotateX(Math.PI / 2);
          for (const sx of [-1, 1]) {
            const spring = new THREE.Mesh(springGeo, pal.mufflerStainless);
            spring.position.set(sx * mufW * 0.42, 0.015, -mufLen * 0.36);
            mufGroup.add(spring);
          }
        }

        // Riveted metallic brand badge on outer visible sidewall of canister
        if (badgeKey) {
          const badgeMat = pal.mufflerBadgeMats[badgeKey];
          const backing = new THREE.Mesh(
            trackGeo(new THREE.BoxGeometry(0.005, 0.036, 0.124)),
            pal.steelDarkForged
          );
          backing.position.set(outwardSign * (mufW * 0.45 + 0.003), 0.006, -0.02);
          mufGroup.add(backing);

          const plaque = new THREE.Mesh(
            trackGeo(new THREE.PlaneGeometry(0.12, 0.033)),
            badgeMat
          );
          plaque.position.set(outwardSign * (mufW * 0.45 + 0.0065), 0.006, -0.02);
          plaque.rotation.y = outwardSign * (Math.PI / 2);
          mufGroup.add(plaque);
        }

        const subTips = exitMode === 'quad_exit' ? [-0.044, 0.044] : [0];
        if (exitMode === 'quad_exit') {
          for (const dtX of subTips) {
            if (brand !== 'borla') {
              const qTip = createKitMesh(
                kit,
                'exhaust_tip',
                tipMat,
                pipeRadiusM * 1.72,
                pipeRadiusM * 1.72,
                0.14
              );
              qTip.position.set(dtX, 0, mufLen * 0.5 + 0.04);
              mufGroup.add(qTip);
            }

            const worldTip = new THREE.Vector3(dtX, 0, mufLen * 0.5 + 0.11).applyEuler(mufGroup.rotation).add(mufGroup.position);
            exhaustTips.push({
              position: worldTip,
              direction: new THREE.Vector3(Math.sin(yawRad), 0.05, Math.cos(yawRad)).normalize(),
              diameterM: pipeRadiusM * 1.65,
            });
          }
        } else {
          const worldTip = new THREE.Vector3(0, 0, mufLen * 0.52)
            .applyEuler(mufGroup.rotation)
            .add(mufGroup.position);
          exhaustTips.push({
            position: worldTip,
            direction: new THREE.Vector3(Math.sin(yawRad), 0.05, Math.cos(yawRad)).normalize(),
            diameterM: pipeRadiusM * 2,
          });
        }
      }

      // Grounded Dyno Exhaust Hanger Clamp + Floor Stanchion down to floorY (-0.44)
      const hangerClamp = createKitMesh(kit, 'exhaust_hanger_clamp', pal.steelDarkForged, clampW, clampH, 0.14);
      hangerClamp.position.set(midX, midY, mufZ - 0.04);
      hangerClamp.rotation.y = clampYaw;
      hangerClamp.castShadow = true;
      exhaustGroup.add(hangerClamp);

      const postTopY = midY - Math.max(pipeRadiusM * 1.35, clampH * 0.45);
      const postH = Math.max(0.06, postTopY - anchors.floorY);
      const post = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.011, 0.013, postH, 8)),
        pal.dynoFrame
      );
      post.position.set(midX, anchors.floorY + postH * 0.5, mufZ - 0.04);
      post.castShadow = true;
      exhaustGroup.add(post);

      const footPlate = createKitMesh(kit, 'dyno_stand_foot', pal.steelDarkForged, 0.095, 0.036, 0.095);
      footPlate.position.set(midX, anchors.floorY + 0.018, mufZ - 0.04);
      exhaustGroup.add(footPlate);
    }
  }

  const setCutawayMode = (mode: CutawayMode): void => {
    for (const h of [...turboHousings, ...scHousings]) {
      if (mode === 'solid') {
        h.visible = true;
        h.material = pal.turboCompressor;
      } else if (mode === 'xray' || mode === 'cutaway') {
        h.visible = true;
        h.material = pal.turboCompressorXray;
      } else {
        h.visible = false;
      }
    }
  };
  setCutawayMode('xray');

  const updateAnimation = (
    crankAngleRad: number,
    turboRpm: number,
    superchargerRpm: number,
    throttle: number,
    dt: number
  ): void => {
    const turboVisualSpeed = Math.min(95, (turboRpm / 1000) * 1.1);
    for (const w of turboWheels) {
      w.rotation.z += turboVisualSpeed * dt;
    }

    const scMult = Math.max(1.2, superchargerRpm > 0 ? config.induction.supercharger.pulleyRatio : 1.5);
    for (const sr of scRotors) {
      sr.mesh.rotation.z = -crankAngleRad * scMult * sr.dir;
    }

    const plateTilt = throttle * (Math.PI * 0.45);
    for (const p of throttlePlates) {
      p.rotation.x = plateTilt;
    }
  };

  const setBuildStage = (stage: BuildStage | 'complete'): void => {
    const showInduction =
      stage === 'induction' || stage === 'exhaust' || stage === 'ecu' || stage === 'complete';
    const showExhaust = stage === 'exhaust' || stage === 'ecu' || stage === 'complete';
    inductionGroup.visible = showInduction;
    exhaustGroup.visible = showExhaust;
  };

  return {
    root,
    exhaustTips,
    intakeFlowCurves,
    exhaustFlowCurves,
    setCutawayMode,
    setBuildStage,
    updateAnimation,
    dispose: () => {
      for (const g of geometries) g.dispose();
    },
  };
}
