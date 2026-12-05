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

function makeImpellerWheel(
  radius: number,
  bladeCount: number,
  mat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): THREE.Group {
  const wheel = new THREE.Group();
  const hubGeo = trackGeo(new THREE.CylinderGeometry(radius * 0.26, radius * 0.34, radius * 0.55, 14));
  hubGeo.rotateX(Math.PI / 2);
  wheel.add(new THREE.Mesh(hubGeo, mat));

  const bladeGeo = trackGeo(new THREE.BoxGeometry(radius * 0.72, radius * 0.08, radius * 0.42));
  for (let i = 0; i < bladeCount; i++) {
    const a = (i / bladeCount) * Math.PI * 2;
    const blade = new THREE.Mesh(bladeGeo, mat);
    blade.position.set(Math.cos(a) * radius * 0.54, Math.sin(a) * radius * 0.54, 0);
    blade.rotation.z = a + 0.35;
    blade.rotation.y = 0.28;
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

  const pipeRadiusM = Math.max(0.018, (config.exhaust.pipeDiameterIn * 0.0254) * 0.5);
  const midZ = (anchors.frontZ + anchors.rearZ) * 0.5;

  // =========================================================================
  // 1. INTAKE MANIFOLD & THROTTLE PLATES
  // =========================================================================
  const intakeGroup = new THREE.Group();
  root.add(intakeGroup);

  const avgIntakeCenter = anchors.intakePorts.reduce(
    (acc, p) => acc.add(p.pos),
    new THREE.Vector3()
  ).divideScalar(Math.max(1, anchors.intakePorts.length));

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
      const runnerGeo = trackGeo(new THREE.TubeGeometry(curve, 12, runnerRad, 10, false));
      intakeGroup.add(new THREE.Mesh(runnerGeo, pal.chromePipe));

      // Brass bellmouth horn
      const hornGeo = trackGeo(
        new THREE.CylinderGeometry(runnerRad * 1.48, runnerRad * 0.98, 0.032, 16, 1, true)
      );
      const horn = new THREE.Mesh(hornGeo, pal.brass);
      horn.position.copy(endPos);
      horn.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), port.dir.clone().add(new THREE.Vector3(0, 0.7, 0)).normalize());
      intakeGroup.add(horn);

      // Rotating brass throttle butterfly
      const plateGeo = trackGeo(new THREE.CylinderGeometry(runnerRad * 0.88, runnerRad * 0.88, 0.003, 14));
      const plate = new THREE.Mesh(plateGeo, pal.brass);
      plate.position.copy(endPos).add(new THREE.Vector3(0, -0.015, 0));
      intakeGroup.add(plate);
      throttlePlates.push(plate);
    }
  } else {
    const runnerLengthBoost = config.induction.intakeManifold === 'plenum_long' ? 0.09 : 0.02;
    const targetPlenum = plenumCenter.clone().add(new THREE.Vector3(isMultiBank ? 0 : -runnerLengthBoost, runnerLengthBoost * 0.6, 0));

    for (const port of anchors.intakePorts) {
      const targetPt = new THREE.Vector3(targetPlenum.x, targetPlenum.y, port.pos.z);
      const ctrl = port.pos.clone().lerp(targetPt, 0.5).add(new THREE.Vector3(0, 0.055, 0));
      const curve = new THREE.CatmullRomCurve3([port.pos.clone(), ctrl, targetPt]);
      const runnerGeo = trackGeo(new THREE.TubeGeometry(curve, 14, runnerRad * 0.92, 10, false));
      intakeGroup.add(new THREE.Mesh(runnerGeo, pal.chromePipe));
    }

    const plenumLen = Math.max(0.24, (anchors.rearZ - anchors.frontZ) * 0.85);
    const plenumGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, plenumLen, 18));
    plenumGeo.rotateX(Math.PI / 2);
    const plenumMesh = new THREE.Mesh(plenumGeo, pal.head);
    plenumMesh.position.copy(targetPlenum);
    intakeGroup.add(plenumMesh);

    // Front throttle body housing
    const tbPos = new THREE.Vector3(targetPlenum.x, targetPlenum.y, targetPlenum.z - plenumLen * 0.54);
    const tbGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.05, 16));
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
      const snailGeo = trackGeo(new THREE.TorusGeometry(0.068, 0.028, 12, 24));
      const snail = new THREE.Mesh(snailGeo, pal.turboCompressor);
      snail.position.copy(cenPos);
      root.add(snail);
      scHousings.push(snail);

      const wheel = makeImpellerWheel(0.056, 8, pal.anodizedBlue, trackGeo);
      wheel.position.copy(cenPos).add(new THREE.Vector3(0, 0, -0.01));
      root.add(wheel);
      scRotors.push({ mesh: wheel, dir: 1 });

      const pulleyGeo = trackGeo(new THREE.CylinderGeometry(scPulleyR, scPulleyR, 0.022, 18));
      pulleyGeo.rotateX(Math.PI / 2);
      const pulley = new THREE.Mesh(pulleyGeo, pal.anodizedBlue);
      pulley.position.set(cenPos.x, cenPos.y, anchors.frontZ - 0.04);
      root.add(pulley);
      scRotors.push({ mesh: pulley, dir: 1 });

      // Drive belt from crank to centrifugal pulley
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
      // Roots or Twin-Screw positive displacement blower atop engine/plenum
      const blowerPos = isMultiBank
        ? new THREE.Vector3(0, anchors.topY + 0.14, midZ)
        : new THREE.Vector3(plenumCenter.x - 0.03, anchors.topY + 0.08, midZ);
      const blowerLen = Math.max(0.22, (anchors.rearZ - anchors.frontZ) * 0.72);
      const caseGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.11, blowerLen));
      const caseMesh = new THREE.Mesh(caseGeo, pal.turboCompressor);
      caseMesh.position.copy(blowerPos);
      root.add(caseMesh);
      scHousings.push(caseMesh);

      // Ribbed top fin detail
      const finGeo = trackGeo(new THREE.BoxGeometry(0.13, 0.015, blowerLen * 0.9));
      const fin = new THREE.Mesh(finGeo, pal.anodizedAmber);
      fin.position.copy(blowerPos).add(new THREE.Vector3(0, 0.06, 0));
      root.add(fin);

      // Twin Counter-Rotating Blower Rotors (visible in X-Ray / Cutaway / Internals)
      const rotorLen = blowerLen * 0.82;
      const lobeGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.028, rotorLen, 6));
      lobeGeo.rotateX(Math.PI / 2);
      for (const side of [-1, 1]) {
        const r = new THREE.Mesh(lobeGeo, pal.anodizedBlue);
        r.position.set(blowerPos.x + side * 0.034, blowerPos.y, blowerPos.z);
        root.add(r);
        scRotors.push({ mesh: r, dir: side });
      }

      // Snout & Drive Pulley extending to frontZ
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

      // Blower belt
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
      // Water-to-Air Charge Cooler barrel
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
  // 4. HEADERS, TURBOCHARGER(S), COMPOUND PIPING & COMPLETE EXHAUST SYSTEM
  // =========================================================================
  const turboCount = specs.turboCount;
  const turboScale = 0.72 + (config.induction.turbo.sizeMm - 42) / 70;

  // Group exhaust ports by left/right side
  const leftPorts = anchors.exhaustPorts.filter((p) => p.pos.x < 0);
  const rightPorts = anchors.exhaustPorts.filter((p) => p.pos.x >= 0);

  const buildHeaderCollector = (
    ports: EnginePortAnchor[],
    collectorTarget: THREE.Vector3
  ): void => {
    for (let i = 0; i < ports.length; i++) {
      const p = ports[i];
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
      const rGeo = trackGeo(
        new THREE.TubeGeometry(curve, 14, Math.max(0.014, pipeRadiusM * 0.62), 8, false)
      );
      root.add(new THREE.Mesh(rGeo, pal.exhaustHeader));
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

    // Turbine hot-side snail
    const turbGeo = trackGeo(new THREE.TorusGeometry(turbR, turbR * 0.42, 12, 22));
    turbGeo.rotateY(Math.PI / 2);
    const turbMesh = new THREE.Mesh(turbGeo, pal.turboTurbine);
    turbMesh.position.z = 0.036 * turboScale;
    tGroup.add(turbMesh);

    // CHRA center cartridge
    const chraGeo = trackGeo(new THREE.CylinderGeometry(0.028 * turboScale, 0.028 * turboScale, 0.06 * turboScale, 14));
    chraGeo.rotateX(Math.PI / 2);
    tGroup.add(new THREE.Mesh(chraGeo, pal.steelDarkForged));

    // Compressor cold-side snail
    const compGeo = trackGeo(new THREE.TorusGeometry(compR, compR * 0.42, 12, 22));
    compGeo.rotateY(Math.PI / 2);
    const compMesh = new THREE.Mesh(compGeo, pal.turboCompressor);
    compMesh.position.z = -0.038 * turboScale;
    tGroup.add(compMesh);
    turboHousings.push(compMesh);

    // Spinning impeller wheel inside compressor
    const wheel = makeImpellerWheel(compR * 0.85, 8, pal.anodizedBlue, trackGeo);
    wheel.position.z = -0.052 * turboScale;
    tGroup.add(wheel);
    turboWheels.push(wheel);

    // Air filter cone
    const coneGeo = trackGeo(new THREE.ConeGeometry(compR * 0.72, 0.075, 16));
    coneGeo.rotateX(-Math.PI / 2);
    const cone = new THREE.Mesh(coneGeo, pal.anodizedRed);
    cone.position.z = -0.095 * turboScale;
    tGroup.add(cone);

    // External Wastegate + Screamer Pipe (only first turbo or primary)
    if (config.induction.turbo.wastegateType === 'external_screamer' && index < 2) {
      const wgPos = new THREE.Vector3(sideSign * 0.06, -0.04, 0.03);
      const wgGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.045, 12));
      const wg = new THREE.Mesh(wgGeo, pal.anodizedRed);
      wg.position.copy(wgPos);
      tGroup.add(wg);

      const screamerCurve = new THREE.CatmullRomCurve3([
        wgPos.clone(),
        wgPos.clone().add(new THREE.Vector3(sideSign * 0.06, -0.14, 0.04)),
      ]);
      const scGeo = trackGeo(new THREE.TubeGeometry(screamerCurve, 8, 0.013, 8, false));
      tGroup.add(new THREE.Mesh(scGeo, pal.exhaustHeader));

      exhaustTips.push({
        position: pos.clone().add(wgPos).add(new THREE.Vector3(sideSign * 0.06, -0.14, 0.04)),
        direction: new THREE.Vector3(sideSign * 0.35, -0.9, 0.2).normalize(),
        diameterM: 0.026,
        isScreamer: true,
      });
    }

    return {
      compOut: pos.clone().add(new THREE.Vector3(0, compR * 1.1, -0.038 * turboScale)),
      turbOut: pos.clone().add(new THREE.Vector3(0, 0, 0.08 * turboScale)),
    };
  };

  // Place turbos & build headers -> downpipes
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
        // Crossover pipe under front from left bank to single turbo
        const leftColl = new THREE.Vector3(-anchors.widthX * 0.52, -0.05, midZ);
        buildHeaderCollector(leftPorts, leftColl);
        const crossCurve = new THREE.CatmullRomCurve3([
          leftColl,
          new THREE.Vector3(0, -0.16, anchors.frontZ - 0.08),
          collectorPos,
        ]);
        root.add(
          new THREE.Mesh(
            trackGeo(new THREE.TubeGeometry(crossCurve, 18, pipeRadiusM * 0.78, 10, false)),
            pal.exhaustHeader
          )
        );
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
      // Quad Turbo (e.g. W16 or V12/V16) — two turbos per side along Z!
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

    // Charge piping: Turbo(s) -> Intercooler -> Supercharger (if twincharged) -> Plenum
    const firstColdTarget =
      icInletPos ?? scInletPos ?? plenumCenter;

    for (const outPt of compOutlets) {
      const midPt = outPt.clone().lerp(firstColdTarget, 0.5).add(new THREE.Vector3(0, 0.08, 0));
      const cPipe = new THREE.CatmullRomCurve3([outPt, midPt, firstColdTarget]);
      root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(cPipe, 14, 0.025, 10, false)), pal.chromePipe));
    }

    // BOV mounted on cold-side charge pipe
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
    }
  } else {
    // Naturally Aspirated or Supercharger-only headers
    if (scOutletPos && scOutletPos !== plenumCenter) {
      const coldTarget = icInletPos ?? plenumCenter;
      const cPipe = new THREE.CatmullRomCurve3([
        scOutletPos,
        scOutletPos.clone().lerp(coldTarget, 0.5).add(new THREE.Vector3(0, 0.05, 0)),
        coldTarget,
      ]);
      root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(cPipe, 12, 0.025, 10, false)), pal.chromePipe));
      if (icOutletPos) {
        const cPipe2 = new THREE.CatmullRomCurve3([
          icOutletPos,
          icOutletPos.clone().lerp(plenumCenter, 0.5),
          plenumCenter,
        ]);
        root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(cPipe2, 12, 0.025, 10, false)), pal.chromePipe));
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
  // 5. FULL DOWNSTREAM EXHAUST SYSTEM (Cat -> Resonator -> Muffler -> Tips)
  // =========================================================================
  const exitMode = config.exhaust.exhaustLayout;
  const tailZ = anchors.rearZ + 1.05;

  if (exitMode === 'side_exit_hood_dump') {
    // Aggressive short side/hood dump exits straight off collector/turbo
    for (const ds of downstreamStarts) {
      const tipPos = ds.pos.clone().add(new THREE.Vector3(ds.sideSign * 0.16, 0.24, 0.14));
      const curve = new THREE.CatmullRomCurve3([
        ds.pos.clone(),
        ds.pos.clone().add(new THREE.Vector3(ds.sideSign * 0.1, 0.08, 0.07)),
        tipPos,
      ]);
      root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 12, pipeRadiusM, 12, false)), pal.exhaustPipe));
      const tipDir = new THREE.Vector3(ds.sideSign * 0.45, 0.85, 0.25).normalize();
      exhaustTips.push({ position: tipPos, direction: tipDir, diameterM: pipeRadiusM * 2 });
    }
  } else {
    // Route to single, dual, or quad rear exhaust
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

      // Catalytic Converter (or test pipe flange)
      const catZ = anchors.rearZ + 0.38;
      if (config.exhaust.catalyticConverter !== 'test_pipe_catless') {
        const catR =
          config.exhaust.catalyticConverter === 'stock_cat'
            ? pipeRadiusM * 1.9
            : pipeRadiusM * 1.5;
        const catGeo = trackGeo(new THREE.CylinderGeometry(catR, catR, 0.18, 16));
        catGeo.rotateX(Math.PI / 2);
        const catMesh = new THREE.Mesh(catGeo, pal.exhaustHeader);
        catMesh.position.set(midX, midY, catZ);
        root.add(catMesh);
      }

      // Helmholtz Resonator
      if (config.exhaust.resonator === 'helmholtz_resonator') {
        const resGeo = trackGeo(new THREE.CylinderGeometry(pipeRadiusM * 1.55, pipeRadiusM * 1.55, 0.16, 16));
        resGeo.rotateX(Math.PI / 2);
        const res = new THREE.Mesh(resGeo, pal.chromePipe);
        res.position.set(midX, midY, anchors.rearZ + 0.64);
        root.add(res);
      }

      // Muffler + Exit Tips
      const mufZ = tailZ - 0.12;
      if (config.exhaust.muffler === 'chambered_quiet') {
        const mufGeo = trackGeo(new THREE.BoxGeometry(pipeRadiusM * 4.2, pipeRadiusM * 2.8, 0.24));
        const muf = new THREE.Mesh(mufGeo, pal.dynoDrum);
        muf.position.set(midX, midY, mufZ);
        root.add(muf);
      } else if (config.exhaust.muffler === 'turbo_flow') {
        const mufGeo = trackGeo(new THREE.CylinderGeometry(pipeRadiusM * 2.1, pipeRadiusM * 2.1, 0.24, 16));
        mufGeo.rotateX(Math.PI / 2);
        const muf = new THREE.Mesh(mufGeo, pal.chromePipe);
        muf.position.set(midX, midY, mufZ);
        root.add(muf);
      } else if (config.exhaust.muffler === 'straight_through_cannon') {
        const mufGeo = trackGeo(new THREE.CylinderGeometry(pipeRadiusM * 1.8, pipeRadiusM * 1.8, 0.22, 16));
        mufGeo.rotateX(Math.PI / 2);
        const muf = new THREE.Mesh(mufGeo, pal.chromePipe);
        muf.position.set(midX, midY, mufZ);
        root.add(muf);
      }

      const subTips = exitMode === 'quad_exit' ? [-0.048, 0.048] : [0];
      for (const dtX of subTips) {
        const tipX = midX + dtX;
        const tipLen = 0.14;
        const tipRadius = exitMode === 'quad_exit' ? pipeRadiusM * 0.85 : pipeRadiusM * 1.15;
        const tipGeo = trackGeo(new THREE.CylinderGeometry(tipRadius, tipRadius * 0.95, tipLen, 16, 1, true));
        tipGeo.rotateX(Math.PI / 2);
        const tipMat =
          config.exhaust.muffler === 'straight_through_cannon'
            ? pal.exhaustTitaniumTip
            : pal.chromePipe;
        const tipMesh = new THREE.Mesh(tipGeo, tipMat);
        tipMesh.position.set(tipX, midY, tailZ + 0.04);
        root.add(tipMesh);

        exhaustTips.push({
          position: new THREE.Vector3(tipX, midY, tailZ + 0.11),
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
    // Turbocharger impeller spins visually cleanly (aliased down from 200k RPM so blades clearly blur/spin)
    const turboVisualSpeed = Math.min(95, (turboRpm / 1000) * 1.1);
    for (const w of turboWheels) {
      w.rotation.z += turboVisualSpeed * dt;
    }

    // Supercharger rotors & pulley
    const scMult = Math.max(1.2, superchargerRpm > 0 ? config.induction.supercharger.pulleyRatio : 1.5);
    for (const sr of scRotors) {
      sr.mesh.rotation.z = -crankAngleRad * scMult * sr.dir;
    }

    // Throttle body butterfly opening angle
    const plateTilt = throttle * (Math.PI * 0.45);
    for (const p of throttlePlates) {
      p.rotation.x = plateTilt;
    }
  };

  return {
    root,
    exhaustTips,
    setCutawayMode,
    updateAnimation,
    dispose: () => {
      for (const g of geometries) g.dispose();
    },
  };
}
