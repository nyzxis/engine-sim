import * as THREE from 'three';
import type {
  CutawayMode,
  DerivedEngineSpecs,
  EngineConfig,
} from '../engine/types';
import type { EnginePortAnchor, EnginePortAnchors } from './EngineAssemblyBuilder';
import type { MaterialPalette } from './materials';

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
  updateAnimation: (
    crankAngleRad: number,
    turboRpm: number,
    superchargerRpm: number,
    throttle: number,
    dt: number
  ) => void;
  dispose: () => void;
}

function createSpiralVoluteGeometry(
  innerR: number,
  tubeStart: number,
  tubeEnd: number,
  turns = 1.05,
  segU = 36,
  segV = 12
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segU; i++) {
    const u = i / segU;
    const theta = u * Math.PI * 2 * turns;
    const tubeR = tubeStart + (tubeEnd - tubeStart) * u;
    const majorR = innerR + tubeR * 0.85;
    const cx = Math.cos(theta) * majorR;
    const cy = Math.sin(theta) * majorR;

    const dirX = Math.cos(theta);
    const dirY = Math.sin(theta);

    for (let j = 0; j <= segV; j++) {
      const v = j / segV;
      const phi = v * Math.PI * 2;
      const cosPhi = Math.cos(phi);
      const sinPhi = Math.sin(phi);

      const nx = dirX * cosPhi;
      const ny = dirY * cosPhi;
      const nz = sinPhi;

      positions.push(cx + tubeR * nx, cy + tubeR * ny, tubeR * nz);
      normals.push(nx, ny, nz);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < segU; i++) {
    for (let j = 0; j < segV; j++) {
      const a = i * (segV + 1) + j;
      const b = (i + 1) * (segV + 1) + j;
      const c = (i + 1) * (segV + 1) + (j + 1);
      const d = i * (segV + 1) + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function createHelicalScRotorGeometry(radius: number, length: number): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(radius, radius, length, 18, 12);
  geo.rotateX(Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, y);
    if (r > 0.001) {
      const baseAng = Math.atan2(y, x);
      const twist = (z / Math.max(0.01, length)) * Math.PI * 1.4;
      const lobeMod = 0.68 + 0.32 * Math.cos(3 * (baseAng + twist));
      pos.setX(i, Math.cos(baseAng) * radius * lobeMod);
      pos.setY(i, Math.sin(baseAng) * radius * lobeMod);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function makeImpellerWheel(
  radius: number,
  bladeCount: number,
  mat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): THREE.Group {
  const wheel = new THREE.Group();
  const hubGeo = trackGeo(new THREE.CylinderGeometry(radius * 0.24, radius * 0.36, radius * 0.58, 16));
  hubGeo.rotateX(Math.PI / 2);
  wheel.add(new THREE.Mesh(hubGeo, mat));

  const bladeGeo = trackGeo(new THREE.BoxGeometry(radius * 0.74, radius * 0.075, radius * 0.44));
  for (let i = 0; i < bladeCount; i++) {
    const a = (i / bladeCount) * Math.PI * 2;
    const blade = new THREE.Mesh(bladeGeo, mat);
    blade.position.set(Math.cos(a) * radius * 0.54, Math.sin(a) * radius * 0.54, 0);
    blade.rotation.z = a + 0.42;
    blade.rotation.y = 0.34;
    wheel.add(blade);
  }
  return wheel;
}

export function buildInductionAndExhaust(
  config: EngineConfig,
  specs: DerivedEngineSpecs,
  anchors: EnginePortAnchors,
  pal: MaterialPalette
): InductionExhaustHandle {
  const root = new THREE.Group();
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
    root.add(coup);

    const clampGeo = trackGeo(new THREE.TorusGeometry(rad * 1.19, 0.0028, 6, 14));
    clampGeo.rotateX(Math.PI / 2);
    for (const off of [-0.014, 0.014]) {
      const clamp = new THREE.Mesh(clampGeo, pal.steelMachined);
      clamp.position.copy(pos).addScaledVector(dir.clone().normalize(), off);
      clamp.quaternion.copy(q);
      root.add(clamp);
    }
  };

  const addPieCutWelds = (curve: THREE.CatmullRomCurve3, rad: number, count = 4): void => {
    const ringGeo = trackGeo(new THREE.TorusGeometry(rad * 1.03, 0.0022, 6, 14));
    for (let i = 1; i <= count; i++) {
      const t = i / (count + 1);
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const ring = new THREE.Mesh(ringGeo, pal.steelMachined);
      ring.position.copy(pt);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
      root.add(ring);
    }
  };

  // =========================================================================
  // 1. INTAKE MANIFOLD & THROTTLE PLATES
  // =========================================================================
  const intakeGroup = new THREE.Group();
  root.add(intakeGroup);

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

      const hornGeo = trackGeo(
        new THREE.CylinderGeometry(runnerRad * 1.5, runnerRad * 0.98, 0.034, 18, 1, true)
      );
      const horn = new THREE.Mesh(hornGeo, pal.brass);
      horn.position.copy(endPos);
      horn.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        port.dir.clone().add(new THREE.Vector3(0, 0.7, 0)).normalize()
      );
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
    const plenumGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.056, plenumLen, 20));
    plenumGeo.rotateX(Math.PI / 2);
    const plenumMesh = new THREE.Mesh(plenumGeo, pal.head);
    plenumMesh.position.copy(targetPlenum);
    intakeGroup.add(plenumMesh);

    const tbPos = new THREE.Vector3(
      targetPlenum.x,
      targetPlenum.y,
      targetPlenum.z - plenumLen * 0.54
    );
    const tbGeo = trackGeo(new THREE.CylinderGeometry(0.043, 0.043, 0.052, 18));
    tbGeo.rotateX(Math.PI / 2);
    const tb = new THREE.Mesh(tbGeo, pal.chromePipe);
    tb.position.copy(tbPos);
    intakeGroup.add(tb);

    const plateGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.004, 16));
    const plate = new THREE.Mesh(plateGeo, pal.brass);
    plate.position.copy(tbPos);
    intakeGroup.add(plate);
    throttlePlates.push(plate);
  }

  // =========================================================================
  // 2. SUPERCHARGER (Roots, Twin-Screw, Centrifugal, or Twincharged)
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
      const cenPos = new THREE.Vector3(-anchors.widthX * 0.42, 0.14, anchors.frontZ - 0.02);
      const snailGeo = trackGeo(createSpiralVoluteGeometry(0.042, 0.018, 0.034, 1.08));
      const snail = new THREE.Mesh(snailGeo, pal.turboCompressor);
      snail.position.copy(cenPos);
      root.add(snail);
      scHousings.push(snail);

      const wheel = makeImpellerWheel(0.058, 9, pal.anodizedBlue, trackGeo);
      wheel.position.copy(cenPos).add(new THREE.Vector3(0, 0, -0.01));
      root.add(wheel);
      scRotors.push({ mesh: wheel, dir: 1 });

      const pulleyGeo = trackGeo(new THREE.CylinderGeometry(scPulleyR, scPulleyR, 0.022, 20));
      pulleyGeo.rotateX(Math.PI / 2);
      const pulley = new THREE.Mesh(pulleyGeo, pal.anodizedBlue);
      pulley.position.set(cenPos.x, cenPos.y, anchors.frontZ - 0.04);
      root.add(pulley);
      scRotors.push({ mesh: pulley, dir: 1 });

      const beltCurve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(0, -anchors.frontPulleyRadius * 0.9, anchors.frontZ - 0.04),
          new THREE.Vector3(cenPos.x - scPulleyR, cenPos.y, anchors.frontZ - 0.04),
          new THREE.Vector3(cenPos.x + scPulleyR, cenPos.y, anchors.frontZ - 0.04),
        ],
        true
      );
      root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(beltCurve, 28, 0.007, 6, true)), pal.rubberBelt));

      scInletPos = cenPos.clone().add(new THREE.Vector3(0, 0, -0.06));
      scOutletPos = cenPos.clone().add(new THREE.Vector3(0, 0.08, 0.02));
    } else {
      const blowerPos = isMultiBank
        ? new THREE.Vector3(0, anchors.topY + 0.14, midZ)
        : new THREE.Vector3(plenumCenter.x - 0.03, anchors.topY + 0.08, midZ);
      const blowerLen = Math.max(0.22, (anchors.rearZ - anchors.frontZ) * 0.72);
      const caseGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.11, blowerLen));
      const caseMesh = new THREE.Mesh(caseGeo, pal.turboCompressor);
      caseMesh.position.copy(blowerPos);
      root.add(caseMesh);
      scHousings.push(caseMesh);

      const finGeo = trackGeo(new THREE.BoxGeometry(0.132, 0.014, blowerLen * 0.9));
      const fin = new THREE.Mesh(finGeo, pal.anodizedAmber);
      fin.position.copy(blowerPos).add(new THREE.Vector3(0, 0.06, 0));
      root.add(fin);

      // Bypass actuator canister
      const actGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.036, 12));
      const act = new THREE.Mesh(actGeo, pal.anodizedRed);
      act.position.copy(blowerPos).add(new THREE.Vector3(0.085, 0.02, -blowerLen * 0.25));
      root.add(act);

      // Twisted 3-Lobe Helical Rotors
      const rotorLen = blowerLen * 0.82;
      const helicalGeo = trackGeo(createHelicalScRotorGeometry(0.03, rotorLen));
      for (const side of [-1, 1]) {
        const r = new THREE.Mesh(helicalGeo, pal.anodizedBlue);
        r.position.set(blowerPos.x + side * 0.034, blowerPos.y, blowerPos.z);
        root.add(r);
        scRotors.push({ mesh: r, dir: side });
      }

      const snoutLen = Math.max(0.06, blowerPos.z - blowerLen * 0.5 - (anchors.frontZ - 0.04));
      const snoutGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.032, snoutLen, 14));
      snoutGeo.rotateX(Math.PI / 2);
      const snout = new THREE.Mesh(snoutGeo, pal.steelMachined);
      snout.position.set(blowerPos.x, blowerPos.y, anchors.frontZ - 0.04 + snoutLen * 0.5);
      root.add(snout);

      const pulleyGeo = trackGeo(new THREE.CylinderGeometry(scPulleyR, scPulleyR, 0.024, 20));
      pulleyGeo.rotateX(Math.PI / 2);
      const scPulley = new THREE.Mesh(pulleyGeo, pal.anodizedBlue);
      scPulley.position.set(blowerPos.x, blowerPos.y, anchors.frontZ - 0.04);
      root.add(scPulley);
      scRotors.push({ mesh: scPulley, dir: 1 });

      const beltCurve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(-anchors.frontPulleyRadius * 0.8, 0, anchors.frontZ - 0.04),
          new THREE.Vector3(blowerPos.x - scPulleyR, blowerPos.y, anchors.frontZ - 0.04),
          new THREE.Vector3(blowerPos.x + scPulleyR, blowerPos.y, anchors.frontZ - 0.04),
          new THREE.Vector3(anchors.frontPulleyRadius * 0.8, 0, anchors.frontZ - 0.04),
        ],
        true
      );
      root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(beltCurve, 32, 0.008, 6, true)), pal.rubberBelt));

      scInletPos = new THREE.Vector3(blowerPos.x, blowerPos.y + 0.03, blowerPos.z + blowerLen * 0.5 + 0.03);
      scOutletPos = plenumCenter;
    }
  }

  // =========================================================================
  // 3. INTERCOOLER (TMIC / FMIC / W2A)
  // =========================================================================
  let icInletPos: THREE.Vector3 | null = null;
  let icOutletPos: THREE.Vector3 | null = null;

  if ((specs.hasTurbo || specs.hasSupercharger) && config.induction.intercooler !== 'none') {
    const icType = config.induction.intercooler;
    if (icType === 'front_mount_large') {
      const fmicPos = new THREE.Vector3(0, -0.05, anchors.frontZ - 0.28);
      const coreGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.22, 0.075));
      const fmicCore = new THREE.Mesh(coreGeo, pal.intercoolerFin);
      fmicCore.position.copy(fmicPos);
      root.add(fmicCore);
      const tankGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.23, 0.08));
      for (const sx of [-1, 1]) {
        const tank = new THREE.Mesh(tankGeo, pal.chromePipe);
        tank.position.set(sx * 0.255, fmicPos.y, fmicPos.z);
        root.add(tank);
      }
      icInletPos = new THREE.Vector3(0.255, fmicPos.y + 0.06, fmicPos.z);
      icOutletPos = new THREE.Vector3(-0.255, fmicPos.y + 0.06, fmicPos.z);
    } else if (icType === 'top_mount') {
      const tmicPos = new THREE.Vector3(0, anchors.topY + 0.16, midZ + 0.05);
      const coreGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.065, 0.22));
      const core = new THREE.Mesh(coreGeo, pal.intercoolerFin);
      core.position.copy(tmicPos);
      root.add(core);
      icInletPos = new THREE.Vector3(0.16, tmicPos.y, tmicPos.z);
      icOutletPos = new THREE.Vector3(-0.16, tmicPos.y, tmicPos.z);
    } else {
      const w2aPos = new THREE.Vector3(-0.14, anchors.topY + 0.08, anchors.frontZ - 0.14);
      const barrelGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.22, 18));
      barrelGeo.rotateZ(Math.PI / 2);
      const barrel = new THREE.Mesh(barrelGeo, pal.anodizedBlue);
      barrel.position.copy(w2aPos);
      root.add(barrel);
      icInletPos = w2aPos.clone().add(new THREE.Vector3(0.11, 0, 0));
      icOutletPos = w2aPos.clone().add(new THREE.Vector3(-0.11, 0, 0));
    }
  }

  // =========================================================================
  // 4. HEADERS, SPIRAL TURBOCHARGERS, AN LINES & PIE-CUT EXHAUST SYSTEM
  // =========================================================================
  const turboCount = specs.turboCount;
  const turboScale = 0.72 + (config.induction.turbo.sizeMm - 42) / 70;

  const leftPorts = anchors.exhaustPorts.filter((p) => p.pos.x < 0);
  const rightPorts = anchors.exhaustPorts.filter((p) => p.pos.x >= 0);

  const flangeGeo = trackGeo(new THREE.BoxGeometry(0.012, 0.038, 0.044));
  const buildHeaderCollector = (
    ports: EnginePortAnchor[],
    collectorTarget: THREE.Vector3
  ): void => {
    for (let i = 0; i < ports.length; i++) {
      const p = ports[i];
      // Bolt-on exhaust port flange
      const flange = new THREE.Mesh(flangeGeo, pal.steelMachined);
      flange.position.copy(p.pos);
      flange.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), p.dir);
      root.add(flange);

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
      root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 14, runnerR, 9, false)), pal.exhaustHeader));
      if (config.exhaust.headerType !== 'cast_log' && i < 4) {
        addPieCutWelds(curve, runnerR, 2);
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
    root.add(tGroup);

    const compR = 0.068 * turboScale;
    const turbR = 0.06 * turboScale * (0.88 + config.induction.turbo.turbineAR * 0.16);

    // Tapered Logarithmic Spiral Volute for Turbine Hot-Side
    const turbGeo = trackGeo(
      createSpiralVoluteGeometry(turbR * 0.52, turbR * 0.25, turbR * 0.46, 1.08)
    );
    turbGeo.rotateY(Math.PI / 2);
    const turbMesh = new THREE.Mesh(turbGeo, pal.turboTurbine);
    turbMesh.position.z = 0.038 * turboScale;
    tGroup.add(turbMesh);

    // CHRA center cartridge + V-band clamp rings
    const chraGeo = trackGeo(new THREE.CylinderGeometry(0.029 * turboScale, 0.029 * turboScale, 0.06 * turboScale, 16));
    chraGeo.rotateX(Math.PI / 2);
    tGroup.add(new THREE.Mesh(chraGeo, pal.steelDarkForged));

    const vbandGeo = trackGeo(new THREE.TorusGeometry(0.038 * turboScale, 0.004, 6, 18));
    for (const vz of [-0.02 * turboScale, 0.02 * turboScale]) {
      const vb = new THREE.Mesh(vbandGeo, pal.steelMachined);
      vb.position.z = vz;
      tGroup.add(vb);
    }

    // Tapered Logarithmic Spiral Volute for Compressor Cold-Side
    const compGeo = trackGeo(
      createSpiralVoluteGeometry(compR * 0.52, compR * 0.24, compR * 0.48, 1.1)
    );
    compGeo.rotateY(Math.PI / 2);
    const compMesh = new THREE.Mesh(compGeo, pal.turboCompressor);
    compMesh.position.z = -0.04 * turboScale;
    tGroup.add(compMesh);
    turboHousings.push(compMesh);

    // Billet multi-blade compressor impeller
    const wheel = makeImpellerWheel(compR * 0.88, 9, pal.anodizedBlue, trackGeo);
    wheel.position.z = -0.054 * turboScale;
    tGroup.add(wheel);
    turboWheels.push(wheel);

    // Pleated Air Filter Cone with anodized base
    const coneGeo = trackGeo(new THREE.ConeGeometry(compR * 0.74, 0.078, 18));
    coneGeo.rotateX(-Math.PI / 2);
    const cone = new THREE.Mesh(coneGeo, pal.anodizedRed);
    cone.position.z = -0.098 * turboScale;
    tGroup.add(cone);

    // Braided Stainless AN Oil Feed & Return Lines on primary turbo(s)
    if (index < 2) {
      const chraTop = pos.clone().add(new THREE.Vector3(0, 0.032 * turboScale, 0));
      const feedCurve = new THREE.CatmullRomCurve3([
        anchors.oilGalleryPos.clone(),
        anchors.oilGalleryPos.clone().lerp(chraTop, 0.5).add(new THREE.Vector3(0, 0.05, 0)),
        chraTop,
      ]);
      root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(feedCurve, 14, 0.005, 6, false)), pal.braidedLine));

      const chraBot = pos.clone().add(new THREE.Vector3(0, -0.032 * turboScale, 0));
      const drainCurve = new THREE.CatmullRomCurve3([
        chraBot,
        chraBot.clone().lerp(anchors.oilPanReturnPos, 0.5).add(new THREE.Vector3(sideSign * 0.03, -0.04, 0)),
        anchors.oilPanReturnPos.clone(),
      ]);
      root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(drainCurve, 12, 0.0085, 6, false)), pal.braidedLine));
    }

    // External Wastegate + Ribbed Top Hat + Screamer Pipe
    if (config.induction.turbo.wastegateType === 'external_screamer' && index < 2) {
      const wgPos = new THREE.Vector3(sideSign * 0.062, -0.04, 0.032);
      const wgGeo = trackGeo(new THREE.CylinderGeometry(0.023, 0.019, 0.048, 14));
      const wg = new THREE.Mesh(wgGeo, pal.anodizedRed);
      wg.position.copy(wgPos);
      tGroup.add(wg);

      const hatGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 14));
      const hat = new THREE.Mesh(hatGeo, pal.steelMachined);
      hat.position.copy(wgPos).add(new THREE.Vector3(0, 0.024, 0));
      tGroup.add(hat);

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
        sideSign * (anchors.widthX * 0.56 + 0.14),
        0.16,
        anchors.frontZ + 0.1
      );
      if (rightPorts.length > 0) buildHeaderCollector(rightPorts, collectorPos);
      if (leftPorts.length > 0) {
        const leftColl = new THREE.Vector3(-anchors.widthX * 0.52, -0.05, midZ);
        buildHeaderCollector(leftPorts, leftColl);
        const crossCurve = new THREE.CatmullRomCurve3([
          leftColl,
          new THREE.Vector3(0, -0.16, anchors.frontZ - 0.08),
          collectorPos,
        ]);
        root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(crossCurve, 18, pipeRadiusM * 0.78, 10, false)), pal.exhaustHeader));
      }
      const res = addTurboUnit(collectorPos, sideSign, 0);
      compOutlets.push(res.compOut);
      downstreamStarts.push({ pos: res.turbOut, sideSign });
    } else if (turboCount === 2) {
      const leftColl = new THREE.Vector3(-(anchors.widthX * 0.54 + 0.14), 0.14, anchors.frontZ + 0.12);
      const rightColl = new THREE.Vector3(anchors.widthX * 0.54 + 0.14, 0.14, anchors.frontZ + 0.12);
      if (leftPorts.length > 0) {
        buildHeaderCollector(leftPorts, leftColl);
        const rL = addTurboUnit(leftColl, -1, 0);
        compOutlets.push(rL.compOut);
        downstreamStarts.push({ pos: rL.turbOut, sideSign: -1 });
      }
      if (rightPorts.length > 0) {
        buildHeaderCollector(rightPorts, rightColl);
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
          sg.sign * (anchors.widthX * 0.56 + 0.15),
          0.14,
          anchors.frontZ + (anchors.rearZ - anchors.frontZ) * 0.25
        );
        const cRear = new THREE.Vector3(
          sg.sign * (anchors.widthX * 0.56 + 0.15),
          0.14,
          anchors.frontZ + (anchors.rearZ - anchors.frontZ) * 0.72
        );
        if (frontPorts.length > 0) buildHeaderCollector(frontPorts, cFront);
        if (rearPorts.length > 0) buildHeaderCollector(rearPorts, cRear);

        const r1 = addTurboUnit(cFront, sg.sign, tIdx++);
        const r2 = addTurboUnit(cRear, sg.sign, tIdx++);
        compOutlets.push(r1.compOut, r2.compOut);
        downstreamStarts.push({ pos: r1.turbOut, sideSign: sg.sign });
        downstreamStarts.push({ pos: r2.turbOut, sideSign: sg.sign });
      }
    }

    const firstColdTarget = icInletPos ?? scInletPos ?? plenumCenter;

    for (const outPt of compOutlets) {
      const midPt = outPt.clone().lerp(firstColdTarget, 0.5).add(new THREE.Vector3(0, 0.08, 0));
      const cPipe = new THREE.CatmullRomCurve3([outPt, midPt, firstColdTarget]);
      root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(cPipe, 14, 0.025, 10, false)), pal.chromePipe));
      addSiliconeCoupler(outPt.clone().lerp(midPt, 0.22), cPipe.getTangent(0.11), 0.025);
      intakeFlowCurves.push(cPipe);
    }

    if (config.induction.turbo.bovType !== 'none_flutter' && compOutlets.length > 0) {
      const bovPos = compOutlets[0].clone().lerp(firstColdTarget, 0.45).add(new THREE.Vector3(0, 0.1, 0));
      const bovGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.018, 0.045, 12));
      const bov = new THREE.Mesh(bovGeo, pal.anodizedAmber);
      bov.position.copy(bovPos);
      root.add(bov);
    }

    if (icOutletPos) {
      const nextTarget = scInletPos ?? plenumCenter;
      const midCold = icOutletPos.clone().lerp(nextTarget, 0.5).add(new THREE.Vector3(0, 0.07, 0));
      const cPipe2 = new THREE.CatmullRomCurve3([icOutletPos, midCold, nextTarget]);
      root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(cPipe2, 14, 0.026, 10, false)), pal.chromePipe));
      addSiliconeCoupler(icOutletPos.clone().lerp(midCold, 0.2), cPipe2.getTangent(0.1), 0.026);
      intakeFlowCurves.push(cPipe2);
    }
  } else {
    if (scOutletPos && scOutletPos !== plenumCenter) {
      const coldTarget = icInletPos ?? plenumCenter;
      const cPipe = new THREE.CatmullRomCurve3([
        scOutletPos,
        scOutletPos.clone().lerp(coldTarget, 0.5).add(new THREE.Vector3(0, 0.05, 0)),
        coldTarget,
      ]);
      root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(cPipe, 12, 0.025, 10, false)), pal.chromePipe));
      intakeFlowCurves.push(cPipe);
      if (icOutletPos) {
        const cPipe2 = new THREE.CatmullRomCurve3([
          icOutletPos,
          icOutletPos.clone().lerp(plenumCenter, 0.5),
          plenumCenter,
        ]);
        root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(cPipe2, 12, 0.025, 10, false)), pal.chromePipe));
        intakeFlowCurves.push(cPipe2);
      }
    }

    if (rightPorts.length > 0) {
      const rColl = new THREE.Vector3(anchors.widthX * 0.52 + 0.1, -0.09, anchors.rearZ + 0.05);
      buildHeaderCollector(rightPorts, rColl);
      downstreamStarts.push({ pos: rColl, sideSign: 1 });
    }
    if (leftPorts.length > 0) {
      const lColl = new THREE.Vector3(-(anchors.widthX * 0.52 + 0.1), -0.09, anchors.rearZ + 0.05);
      buildHeaderCollector(leftPorts, lColl);
      downstreamStarts.push({ pos: lColl, sideSign: -1 });
    }
  }

  // =========================================================================
  // 5. DOWNSTREAM EXHAUST SYSTEM WITH PIE-CUT WELDS & TITANIUM TIPS
  // =========================================================================
  const exitMode = config.exhaust.exhaustLayout;
  const tailZ = anchors.rearZ + 1.05;

  if (exitMode === 'side_exit_hood_dump') {
    for (const ds of downstreamStarts) {
      const tipPos = ds.pos.clone().add(new THREE.Vector3(ds.sideSign * 0.16, 0.24, 0.14));
      const curve = new THREE.CatmullRomCurve3([
        ds.pos.clone(),
        ds.pos.clone().add(new THREE.Vector3(ds.sideSign * 0.1, 0.08, 0.07)),
        tipPos,
      ]);
      root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 12, pipeRadiusM, 12, false)), pal.exhaustPipe));
      addPieCutWelds(curve, pipeRadiusM, 3);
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
        root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(dp, 14, pipeRadiusM * 0.9, 10, false)), pal.exhaustPipe));
        addPieCutWelds(dp, pipeRadiusM * 0.9, 3);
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
          root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(dp, 14, pipeRadiusM * 0.88, 10, false)), pal.exhaustPipe));
          addPieCutWelds(dp, pipeRadiusM * 0.88, 2);
          exhaustFlowCurves.push(dp);
        }
        branchStartPts.push({ pos: mergePt, xLane: laneX });
      }
    }

    for (const br of branchStartPts) {
      const midY = -0.18;
      const midX = br.xLane;
      const pipeCurve = new THREE.CatmullRomCurve3([
        br.pos.clone(),
        new THREE.Vector3(midX, midY, anchors.rearZ + 0.55),
        new THREE.Vector3(midX, midY, tailZ - 0.14),
      ]);
      root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(pipeCurve, 16, pipeRadiusM, 12, false)), pal.exhaustPipe));
      exhaustFlowCurves.push(pipeCurve);

      const catZ = anchors.rearZ + 0.38;
      if (config.exhaust.catalyticConverter !== 'test_pipe_catless') {
        const catR =
          config.exhaust.catalyticConverter === 'stock_cat'
            ? pipeRadiusM * 1.9
            : pipeRadiusM * 1.5;
        const catGeo = trackGeo(new THREE.CylinderGeometry(catR, catR, 0.18, 18));
        catGeo.rotateX(Math.PI / 2);
        const catMesh = new THREE.Mesh(catGeo, pal.exhaustHeader);
        catMesh.position.set(midX, midY, catZ);
        root.add(catMesh);
      }

      if (config.exhaust.resonator === 'helmholtz_resonator') {
        const resGeo = trackGeo(new THREE.CylinderGeometry(pipeRadiusM * 1.55, pipeRadiusM * 1.55, 0.16, 16));
        resGeo.rotateX(Math.PI / 2);
        const res = new THREE.Mesh(resGeo, pal.chromePipe);
        res.position.set(midX, midY, anchors.rearZ + 0.64);
        root.add(res);
      }

      const mufZ = tailZ - 0.12;
      if (config.exhaust.muffler === 'chambered_quiet') {
        const mufGeo = trackGeo(new THREE.BoxGeometry(pipeRadiusM * 4.2, pipeRadiusM * 2.8, 0.24));
        const muf = new THREE.Mesh(mufGeo, pal.dynoDrum);
        muf.position.set(midX, midY, mufZ);
        root.add(muf);
      } else if (config.exhaust.muffler === 'turbo_flow') {
        const mufGeo = trackGeo(new THREE.CylinderGeometry(pipeRadiusM * 2.1, pipeRadiusM * 2.1, 0.24, 18));
        mufGeo.rotateX(Math.PI / 2);
        const muf = new THREE.Mesh(mufGeo, pal.chromePipe);
        muf.position.set(midX, midY, mufZ);
        root.add(muf);
      } else if (config.exhaust.muffler === 'straight_through_cannon') {
        const mufGeo = trackGeo(new THREE.CylinderGeometry(pipeRadiusM * 1.8, pipeRadiusM * 1.8, 0.22, 18));
        mufGeo.rotateX(Math.PI / 2);
        const muf = new THREE.Mesh(mufGeo, pal.chromePipe);
        muf.position.set(midX, midY, mufZ);
        root.add(muf);
      }

      const subTips = exitMode === 'quad_exit' ? [-0.048, 0.048] : [0];
      for (const dtX of subTips) {
        const tipX = midX + dtX;
        const tipLen = 0.15;
        const tipRadius = exitMode === 'quad_exit' ? pipeRadiusM * 0.85 : pipeRadiusM * 1.16;
        const tipGeo = trackGeo(new THREE.CylinderGeometry(tipRadius, tipRadius * 0.95, tipLen, 18, 1, true));
        tipGeo.rotateX(Math.PI / 2);
        const tipMat =
          config.exhaust.muffler === 'straight_through_cannon' ||
          config.exhaust.muffler === 'straight_pipe_none'
            ? pal.exhaustTitaniumTip
            : pal.chromePipe;
        const tipMesh = new THREE.Mesh(tipGeo, tipMat);
        tipMesh.position.set(tipX, midY, tailZ + 0.04);
        root.add(tipMesh);

        // Inner dark double-walled lip
        const innerLipGeo = trackGeo(new THREE.CylinderGeometry(tipRadius * 0.84, tipRadius * 0.84, tipLen * 0.92, 16, 1, true));
        innerLipGeo.rotateX(Math.PI / 2);
        const innerLip = new THREE.Mesh(innerLipGeo, pal.dynoFrame);
        innerLip.position.set(tipX, midY, tailZ + 0.036);
        root.add(innerLip);

        exhaustTips.push({
          position: new THREE.Vector3(tipX, midY, tailZ + 0.115),
          direction: new THREE.Vector3(0, 0.05, 1).normalize(),
          diameterM: tipRadius * 2,
        });
      }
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

  return {
    root,
    exhaustTips,
    intakeFlowCurves,
    exhaustFlowCurves,
    setCutawayMode,
    updateAnimation,
    dispose: () => {
      for (const g of geometries) g.dispose();
    },
  };
}
