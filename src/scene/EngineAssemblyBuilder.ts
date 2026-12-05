import * as THREE from 'three';
import type {
  CutawayMode,
  CylinderStatus,
  DerivedEngineSpecs,
  EngineConfig,
} from '../engine/types';
import type { MaterialPalette } from './materials';

export interface EnginePortAnchor {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  bankIndex: number;
}

export interface EnginePortAnchors {
  frontZ: number;
  rearZ: number;
  topY: number;
  widthX: number;
  boundingRadius: number;
  intakePorts: EnginePortAnchor[];
  exhaustPorts: EnginePortAnchor[];
  frontCrankPulleyPos: THREE.Vector3;
  frontPulleyRadius: number;
}

interface PistonAssemblyHandle {
  index: number;
  bankAngleRad: number;
  xOffset: number;
  zOffset: number;
  throwRad: number;
  firingPhaseDeg: number;
  pistonGroup: THREE.Group;
  rodGroup: THREE.Group;
  brokenRodMesh: THREE.Mesh;
  flashMesh: THREE.Mesh;
  flashMaterial: THREE.MeshBasicMaterial;
  valves: THREE.Mesh[];
  valveBaseY: number;
}

interface RotaryAssemblyHandle {
  index: number;
  zOffset: number;
  phaseRad: number;
  rotorGroup: THREE.Group;
  apexMeshes: THREE.Mesh[];
  flashMesh: THREE.Mesh;
  flashMaterial: THREE.MeshBasicMaterial;
}

export interface EngineAssemblyHandle {
  root: THREE.Group;
  anchors: EnginePortAnchors;
  setCutawayMode: (mode: CutawayMode) => void;
  updateAnimation: (
    crankAngleRad: number,
    crankAngleDeg: number,
    flashes: number[],
    statuses: CylinderStatus[],
    knockIntensity: number,
    valveFloatActive: boolean
  ) => void;
  dispose: () => void;
}

function createBrokenConrodGeometry(): THREE.BoxGeometry {
  return new THREE.BoxGeometry(0.016, 0.085, 0.016);
}

function createRotaryEpitrochoidShape(e: number, R: number): THREE.Shape {
  const outerShape = new THREE.Shape();
  const outerPad = Math.max(0.045, R * 0.28);
  const steps = 96;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const x = (e * Math.cos(3 * t) + R * Math.cos(t)) * 1.0 + outerPad * Math.cos(t);
    const y = (e * Math.sin(3 * t) + R * Math.sin(t)) * 1.0 + outerPad * Math.sin(t);
    if (i === 0) outerShape.moveTo(x, y);
    else outerShape.lineTo(x, y);
  }
  outerShape.closePath();

  const innerHole = new THREE.Path();
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const x = e * Math.cos(3 * t) + R * Math.cos(t);
    const y = e * Math.sin(3 * t) + R * Math.sin(t);
    if (i === 0) innerHole.moveTo(x, y);
    else innerHole.lineTo(x, y);
  }
  innerHole.closePath();
  outerShape.holes.push(innerHole);

  return outerShape;
}

function createReuleauxRotorShape(R: number): THREE.Shape {
  const shape = new THREE.Shape();
  const angles = [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3];
  const segsPerFace = 16;

  for (let f = 0; f < 3; f++) {
    const a0 = angles[f];
    const a1 = angles[(f + 1) % 3] + (f === 2 ? Math.PI * 2 : 0);
    for (let s = 0; s <= segsPerFace; s++) {
      if (f > 0 && s === 0) continue;
      const frac = s / segsPerFace;
      const ang = a0 + (a1 - a0) * frac;
      // Smooth slight outward flank bulge that clears the epitrochoid waist
      const flank = Math.sin(frac * Math.PI);
      const rad = R * (0.985 - 0.36 * flank);
      const x = rad * Math.cos(ang);
      const y = rad * Math.sin(ang);
      if (f === 0 && s === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
  }
  shape.closePath();
  return shape;
}

export function buildEngineAssembly(
  config: EngineConfig,
  specs: DerivedEngineSpecs,
  pal: MaterialPalette
): EngineAssemblyHandle {
  const root = new THREE.Group();
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const extraMaterialsToDispose: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesToDispose.push(g);
    return g;
  };

  // Cutaway shell collections
  const blockMeshes: THREE.Mesh[] = [];
  const headMeshes: THREE.Mesh[] = [];
  const coverMeshes: THREE.Mesh[] = [];
  const panMeshes: THREE.Mesh[] = [];
  const cutawayFrontMeshes: THREE.Mesh[] = [];

  const crankGroup = new THREE.Group();
  root.add(crankGroup);

  const camSpinners: Array<{ mesh: THREE.Object3D; mult: number }> = [];
  const accessorySpinners: Array<{ mesh: THREE.Object3D; mult: number }> = [];

  const boreM = config.architecture.boreMm / 1000;
  const strokeM = config.architecture.strokeMm / 1000;
  const crankR = strokeM * 0.5;
  const rodL = Math.max(crankR * 2.5, config.architecture.rodLengthMm / 1000);

  let minZ = -0.25;
  let maxZ = 0.25;
  for (const c of specs.cylinders) {
    minZ = Math.min(minZ, c.zOffset);
    maxZ = Math.max(maxZ, c.zOffset);
  }
  const frontZ = minZ - 0.14;
  const rearZ = maxZ + 0.14;
  const engineLen = rearZ - frontZ;

  // --- Common Crankshaft / Eccentric Shaft Backbone ---
  const shaftGeo = trackGeo(
    new THREE.CylinderGeometry(0.022, 0.022, engineLen + 0.16, 20)
  );
  shaftGeo.rotateX(Math.PI / 2);
  const shaftMesh = new THREE.Mesh(shaftGeo, pal.steelMachined);
  shaftMesh.position.z = (frontZ + rearZ) * 0.5;
  crankGroup.add(shaftMesh);

  // Rear Flywheel + Starter Motor + Dyno Brake Drum
  const fwRadius = Math.max(0.125, boreM * 1.45);
  const fwGeo = trackGeo(new THREE.CylinderGeometry(fwRadius, fwRadius, 0.028, 36));
  fwGeo.rotateX(Math.PI / 2);
  const fwMesh = new THREE.Mesh(fwGeo, pal.steelDarkForged);
  fwMesh.position.z = rearZ + 0.04;
  crankGroup.add(fwMesh);

  // Flywheel ring gear teeth visual markers
  const markerGeo = trackGeo(new THREE.BoxGeometry(0.014, 0.022, 0.032));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const m = new THREE.Mesh(markerGeo, pal.anodizedAmber);
    m.position.set(Math.cos(a) * (fwRadius - 0.012), Math.sin(a) * (fwRadius - 0.012), rearZ + 0.04);
    m.rotation.z = a;
    crankGroup.add(m);
  }

  // Starter motor mounted at lower right rear
  const starterGroup = new THREE.Group();
  const starterBodyGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.16, 16));
  starterBodyGeo.rotateX(Math.PI / 2);
  const starterBody = new THREE.Mesh(starterBodyGeo, pal.steelDarkForged);
  starterBody.position.set(fwRadius + 0.03, -0.055, rearZ - 0.05);
  starterGroup.add(starterBody);
  const pinionGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 12));
  pinionGeo.rotateX(Math.PI / 2);
  const pinion = new THREE.Mesh(pinionGeo, pal.steelMachined);
  pinion.position.set(fwRadius + 0.03, -0.055, rearZ + 0.04);
  starterGroup.add(pinion);
  root.add(starterGroup);

  // Front Crank Harmonic Balancer Pulley
  const frontPulleyRadius = Math.max(0.058, boreM * 0.72);
  const frontPulleyGeo = trackGeo(
    new THREE.CylinderGeometry(frontPulleyRadius, frontPulleyRadius, 0.032, 28)
  );
  frontPulleyGeo.rotateX(Math.PI / 2);
  const frontPulley = new THREE.Mesh(frontPulleyGeo, pal.anodizedAmber);
  frontPulley.position.z = frontZ - 0.04;
  crankGroup.add(frontPulley);

  const frontCrankPulleyPos = new THREE.Vector3(0, 0, frontZ - 0.04);

  // Alternator & Water Pump Accessory Pulleys + Serpentine Belt
  const altPulleyGeo = trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.026, 20));
  altPulleyGeo.rotateX(Math.PI / 2);
  const altPulley = new THREE.Mesh(altPulleyGeo, pal.steelMachined);
  altPulley.position.set(0.145, 0.04, frontZ - 0.04);
  root.add(altPulley);
  accessorySpinners.push({ mesh: altPulley, mult: 2.1 });

  const altBodyGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.095, 18));
  altBodyGeo.rotateX(Math.PI / 2);
  const altBody = new THREE.Mesh(altBodyGeo, pal.head);
  altBody.position.set(0.145, 0.04, frontZ + 0.04);
  root.add(altBody);

  const wpPulleyGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.024, 20));
  wpPulleyGeo.rotateX(Math.PI / 2);
  const wpPulley = new THREE.Mesh(wpPulleyGeo, pal.steelMachined);
  wpPulley.position.set(-0.125, 0.06, frontZ - 0.04);
  root.add(wpPulley);
  accessorySpinners.push({ mesh: wpPulley, mult: 1.5 });

  // Accessory Belt loop
  const beltPts = [
    new THREE.Vector3(0, -frontPulleyRadius * 0.92, frontZ - 0.04),
    new THREE.Vector3(0.165, 0.04, frontZ - 0.04),
    new THREE.Vector3(0.14, 0.075, frontZ - 0.04),
    new THREE.Vector3(-0.13, 0.098, frontZ - 0.04),
    new THREE.Vector3(-0.15, 0.045, frontZ - 0.04),
    new THREE.Vector3(0, -frontPulleyRadius * 0.92, frontZ - 0.04),
  ];
  const beltCurve = new THREE.CatmullRomCurve3(beltPts, true);
  const beltGeo = trackGeo(new THREE.TubeGeometry(beltCurve, 44, 0.008, 6, true));
  const beltMesh = new THREE.Mesh(beltGeo, pal.rubberBelt);
  root.add(beltMesh);

  // Rear Dyno Brake Unit & Test Stand (Static Cell Hardware)
  const standGroup = new THREE.Group();
  const baseFloorY = -(crankR + 0.26);
  const drumRadius = Math.max(0.19, fwRadius * 1.4);
  const drumGeo = trackGeo(new THREE.CylinderGeometry(drumRadius, drumRadius, 0.24, 28));
  drumGeo.rotateX(Math.PI / 2);
  const drumMesh = new THREE.Mesh(drumGeo, pal.dynoDrum);
  drumMesh.position.set(0, 0, rearZ + 0.34);
  standGroup.add(drumMesh);

  const couplerGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.22, 16));
  couplerGeo.rotateX(Math.PI / 2);
  const couplerMesh = new THREE.Mesh(couplerGeo, pal.steelMachined);
  couplerMesh.position.set(0, 0, rearZ + 0.14);
  crankGroup.add(couplerMesh);

  // Dyno Pedestal & Engine Stand Rails
  const pedHeight = Math.abs(baseFloorY) + 0.18;
  const pedGeo = trackGeo(new THREE.BoxGeometry(0.28, pedHeight, 0.26));
  const pedMesh = new THREE.Mesh(pedGeo, pal.dynoFrame);
  pedMesh.position.set(0, baseFloorY + pedHeight * 0.5 - 0.14, rearZ + 0.34);
  standGroup.add(pedMesh);

  const railGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.05, engineLen + 0.5));
  for (const sx of [-0.22, 0.22]) {
    const rail = new THREE.Mesh(railGeo, pal.dynoFrame);
    rail.position.set(sx, baseFloorY - 0.06, (frontZ + rearZ) * 0.5 + 0.12);
    standGroup.add(rail);

    // Front support posts up to block mounts
    const postH = Math.abs(baseFloorY) * 0.72;
    const postGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.022, postH, 10));
    const post = new THREE.Mesh(postGeo, pal.anodizedAmber);
    post.position.set(sx, baseFloorY + postH * 0.5 - 0.04, (frontZ + rearZ) * 0.5);
    standGroup.add(post);
  }
  root.add(standGroup);

  // Port anchors returned to InductionExhaustBuilder
  const intakePorts: EnginePortAnchor[] = [];
  const exhaustPorts: EnginePortAnchor[] = [];

  const pistonHandles: PistonAssemblyHandle[] = [];
  const rotaryHandles: RotaryAssemblyHandle[] = [];

  let topY = 0.35;
  let widthX = 0.45;

  if (specs.isRotary) {
    // =========================================================================
    // WANKEL ROTARY ASSEMBLY (R2 / R3 / R4)
    // =========================================================================
    const e = boreM * 0.174;
    const R = boreM * 1.22;
    const rotorDepth = strokeM * 0.92;
    const housingShape = createRotaryEpitrochoidShape(e, R);
    const housingGeo = trackGeo(
      new THREE.ExtrudeGeometry(housingShape, {
        depth: rotorDepth,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
      })
    );
    housingGeo.translate(0, 0, -rotorDepth * 0.5);

    const rotorShape = createReuleauxRotorShape(R);
    const rotorGeo = trackGeo(
      new THREE.ExtrudeGeometry(rotorShape, {
        depth: rotorDepth * 0.92,
        bevelEnabled: true,
        bevelThickness: 0.003,
        bevelSize: 0.003,
        bevelSegments: 2,
      })
    );
    rotorGeo.translate(0, 0, -rotorDepth * 0.46);

    const apexGeo = trackGeo(new THREE.BoxGeometry(0.012, 0.006, rotorDepth * 0.93));
    const plateGeo = trackGeo(
      new THREE.CylinderGeometry(R * 1.38, R * 1.38, 0.018, 28)
    );
    plateGeo.rotateX(Math.PI / 2);

    const lobeGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, rotorDepth * 0.78, 18));
    lobeGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < specs.cylinders.length; i++) {
      const c = specs.cylinders[i];
      const phaseRad = (c.crankThrowDeg * Math.PI) / 180;

      // Rotor housing
      const housingMesh = new THREE.Mesh(housingGeo, pal.block);
      housingMesh.position.z = c.zOffset;
      housingMesh.castShadow = true;
      root.add(housingMesh);
      blockMeshes.push(housingMesh);
      if (i === 0) cutawayFrontMeshes.push(housingMesh);

      // End & intermediate irons (plates)
      const plateFront = new THREE.Mesh(plateGeo, pal.head);
      plateFront.position.z = c.zOffset - rotorDepth * 0.58;
      root.add(plateFront);
      headMeshes.push(plateFront);
      cutawayFrontMeshes.push(plateFront);

      if (i === specs.cylinders.length - 1) {
        const plateRear = new THREE.Mesh(plateGeo, pal.head);
        plateRear.position.z = c.zOffset + rotorDepth * 0.58;
        root.add(plateRear);
        headMeshes.push(plateRear);
      }

      // Eccentric shaft lobe
      const lobeMesh = new THREE.Mesh(lobeGeo, pal.steelDarkForged);
      lobeMesh.position.set(e * Math.cos(phaseRad), e * Math.sin(phaseRad), c.zOffset);
      crankGroup.add(lobeMesh);

      // Triangular Rotor + 3 Apex Seals
      const rotorGroup = new THREE.Group();
      rotorGroup.position.set(e * Math.cos(phaseRad), e * Math.sin(phaseRad), c.zOffset);
      const rotorMesh = new THREE.Mesh(rotorGeo, pal.rotorIron);
      rotorGroup.add(rotorMesh);

      const apexMeshes: THREE.Mesh[] = [];
      for (let a = 0; a < 3; a++) {
        const ang = (a * 2 * Math.PI) / 3;
        const apex = new THREE.Mesh(apexGeo, pal.apexSeal);
        apex.position.set((R - 0.004) * Math.cos(ang), (R - 0.004) * Math.sin(ang), 0);
        apex.rotation.z = ang;
        rotorGroup.add(apex);
        apexMeshes.push(apex);
      }
      root.add(rotorGroup);

      // Spark-plug side combustion flash
      const flashMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      extraMaterialsToDispose.push(flashMat);
      const flashGeo = trackGeo(new THREE.SphereGeometry(R * 0.28, 12, 10));
      const flashMesh = new THREE.Mesh(flashGeo, flashMat);
      flashMesh.position.set(-R * 0.85, 0, c.zOffset);
      root.add(flashMesh);

      rotaryHandles.push({
        index: i,
        zOffset: c.zOffset,
        phaseRad,
        rotorGroup,
        apexMeshes,
        flashMesh,
        flashMaterial: flashMat,
      });

      // Peripheral / Side ports on opposite flanks
      intakePorts.push({
        pos: new THREE.Vector3(R * 0.65, R * 0.92, c.zOffset),
        dir: new THREE.Vector3(0.4, 0.9, 0).normalize(),
        bankIndex: 0,
      });
      exhaustPorts.push({
        pos: new THREE.Vector3(R * 1.15, -R * 0.25, c.zOffset),
        dir: new THREE.Vector3(1, -0.15, 0).normalize(),
        bankIndex: 0,
      });
    }

    // Small rotary oil sump pan
    const panGeo = trackGeo(new THREE.BoxGeometry(R * 2.1, 0.065, engineLen * 0.85));
    const panMesh = new THREE.Mesh(panGeo, pal.oilPan);
    panMesh.position.set(0, -(R * 1.25 + 0.04), (frontZ + rearZ) * 0.5);
    root.add(panMesh);
    panMeshes.push(panMesh);

    topY = R * 1.35;
    widthX = R * 2.6;
  } else {
    // =========================================================================
    // PISTON ENGINE ASSEMBLY (I1..I6, V6..V16, F4, F6, W16)
    // =========================================================================
    const deckHeight = crankR + rodL + boreM * 0.42;
    const headHeight =
      config.valvetrain.headType === 'ohv_pushrod' ? 0.075 : 0.115;

    // Crankcase / Oil Pan
    const sumpWidth = Math.max(0.18, boreM * (specs.bankCount > 1 ? 2.5 : 1.7));
    const sumpHeight = crankR + 0.09;
    const panGeo = trackGeo(new THREE.BoxGeometry(sumpWidth, sumpHeight, engineLen * 0.92));
    const panMesh = new THREE.Mesh(panGeo, pal.oilPan);
    panMesh.position.set(0, -(crankR + sumpHeight * 0.45), (frontZ + rearZ) * 0.5);
    root.add(panMesh);
    panMeshes.push(panMesh);
    cutawayFrontMeshes.push(panMesh);

    // Group cylinders by bankIndex so we can build one cohesive cylinder block, head, valve cover, and cams per bank
    const bankMap = new Map<number, typeof specs.cylinders>();
    for (const c of specs.cylinders) {
      const list = bankMap.get(c.bankIndex) ?? [];
      list.push(c);
      bankMap.set(c.bankIndex, list);
    }

    const pistonH = Math.max(0.036, boreM * 0.52);
    const pistonGeo = trackGeo(
      new THREE.CylinderGeometry(boreM * 0.46, boreM * 0.45, pistonH, 22)
    );
    const ringGeo = trackGeo(
      new THREE.TorusGeometry(boreM * 0.462, 0.0022, 6, 22)
    );
    ringGeo.rotateX(Math.PI / 2);

    const rodShaftGeo = trackGeo(new THREE.BoxGeometry(0.012, rodL * 0.88, 0.016));
    const rodBigEndGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.024, 16));
    rodBigEndGeo.rotateX(Math.PI / 2);

    const valveGeo = trackGeo(new THREE.CylinderGeometry(0.005, 0.013, 0.055, 10));
    const brokenRodGeo = trackGeo(createBrokenConrodGeometry());

    // Crankpins & Counterweights for every cylinder
    const pinGeo = trackGeo(new THREE.CylinderGeometry(0.019, 0.019, 0.028, 16));
    pinGeo.rotateX(Math.PI / 2);
    const webGeo = trackGeo(new THREE.BoxGeometry(0.044, crankR + 0.046, 0.014));

    for (const c of specs.cylinders) {
      const throwRad = (c.crankThrowDeg * Math.PI) / 180;
      const pinX = crankR * Math.sin(throwRad);
      const pinY = crankR * Math.cos(throwRad);

      const pin = new THREE.Mesh(pinGeo, pal.steelMachined);
      pin.position.set(pinX, pinY, c.zOffset);
      crankGroup.add(pin);

      // Crank web & counterweight opposite crankpin
      const web = new THREE.Mesh(webGeo, pal.steelDarkForged);
      web.position.set(
        -Math.sin(throwRad) * (crankR * 0.25),
        -Math.cos(throwRad) * (crankR * 0.25),
        c.zOffset - 0.018
      );
      web.rotation.z = -throwRad;
      crankGroup.add(web);
    }

    // Build each bank
    for (const [bankIndex, bankCyls] of bankMap.entries()) {
      const bankAngleRad = bankCyls[0].bankAngleRad;
      const avgX =
        bankCyls.reduce((acc, c) => acc + c.xOffset, 0) / bankCyls.length;
      const minBankZ = Math.min(...bankCyls.map((c) => c.zOffset)) - boreM * 0.65;
      const maxBankZ = Math.max(...bankCyls.map((c) => c.zOffset)) + boreM * 0.65;
      const bankLen = maxBankZ - minBankZ;
      const bankCenterZ = (minBankZ + maxBankZ) * 0.5;

      const bankGroup = new THREE.Group();
      bankGroup.position.set(avgX, 0, 0);
      bankGroup.rotation.z = -bankAngleRad;
      root.add(bankGroup);

      // Block casing along bank
      const blockW = boreM * 1.32;
      const blockLowerY = crankR + rodL * 0.34;
      const blockH = deckHeight - blockLowerY;
      const blockGeo = trackGeo(new THREE.BoxGeometry(blockW, blockH, bankLen));
      const blockMesh = new THREE.Mesh(blockGeo, pal.block);
      blockMesh.position.set(0, blockLowerY + blockH * 0.5, bankCenterZ);
      blockMesh.castShadow = true;
      bankGroup.add(blockMesh);
      blockMeshes.push(blockMesh);
      if (bankIndex === bankMap.size - 1 || specs.bankCount === 1) {
        cutawayFrontMeshes.push(blockMesh);
      }

      // Cylinder Head & Valve Cover
      const headW = boreM * 1.48;
      const headGeo = trackGeo(new THREE.BoxGeometry(headW, headHeight, bankLen));
      const headMesh = new THREE.Mesh(headGeo, pal.head);
      headMesh.position.set(0, deckHeight + headHeight * 0.5, bankCenterZ);
      bankGroup.add(headMesh);
      headMeshes.push(headMesh);
      cutawayFrontMeshes.push(headMesh);

      const vcGeo = trackGeo(new THREE.BoxGeometry(headW * 0.92, 0.048, bankLen * 0.96));
      const vcMesh = new THREE.Mesh(vcGeo, pal.valveCover);
      vcMesh.position.set(0, deckHeight + headHeight + 0.024, bankCenterZ);
      bankGroup.add(vcMesh);
      coverMeshes.push(vcMesh);
      cutawayFrontMeshes.push(vcMesh);

      // Camshafts & Cam Gears inside head
      const camOffsetsX =
        config.valvetrain.headType === 'dohc'
          ? [-headW * 0.24, headW * 0.24]
          : config.valvetrain.headType === 'sohc'
            ? [0]
            : [0];
      const camY =
        config.valvetrain.headType === 'ohv_pushrod'
          ? blockLowerY + 0.04
          : deckHeight + headHeight * 0.65;

      for (const cx of camOffsetsX) {
        const camShaftGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, bankLen, 12));
        camShaftGeo.rotateX(Math.PI / 2);
        const camMesh = new THREE.Mesh(camShaftGeo, pal.steelMachined);
        camMesh.position.set(cx, camY, bankCenterZ);

        // Cam lobes
        const lobeGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.036, 0.014));
        for (const c of bankCyls) {
          const lobe = new THREE.Mesh(lobeGeo, pal.steelDarkForged);
          lobe.position.set(0, 0.006, c.zOffset - bankCenterZ);
          lobe.rotation.z = (c.firingPhaseDeg * Math.PI) / 360;
          camMesh.add(lobe);
        }

        // Front cam gear
        const gearGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.016, 18));
        gearGeo.rotateX(Math.PI / 2);
        const camGear = new THREE.Mesh(gearGeo, pal.anodizedBlue);
        camGear.position.set(0, 0, -bankLen * 0.52);
        camMesh.add(camGear);

        bankGroup.add(camMesh);
        camSpinners.push({ mesh: camMesh, mult: 0.5 });
      }

      // Bank world transform helper for port anchors
      const sinB = Math.sin(bankAngleRad);
      const cosB = Math.cos(bankAngleRad);
      const toWorld = (lx: number, ly: number, lz: number): THREE.Vector3 =>
        new THREE.Vector3(
          avgX + lx * cosB + ly * sinB,
          -lx * sinB + ly * cosB,
          lz
        );
      const dirToWorld = (dx: number, dy: number): THREE.Vector3 =>
        new THREE.Vector3(dx * cosB + dy * sinB, -dx * sinB + dy * cosB, 0).normalize();

      // Determine intake vs exhaust sides per bank:
      // For V/W/Flat engines, intake faces INWARD (valley/top) and exhaust faces OUTWARD!
      // For Inline, intake on left (-X), exhaust on right (+X).
      const isRightSideBank = bankAngleRad > 0.05;
      const isLeftSideBank = bankAngleRad < -0.05;
      const intakeLocalX =
        specs.bankCount === 1
          ? -headW * 0.5
          : isLeftSideBank
            ? headW * 0.42
            : -headW * 0.42;
      const exhaustLocalX =
        specs.bankCount === 1
          ? headW * 0.5
          : isLeftSideBank
            ? -headW * 0.5
            : headW * 0.5;
      const intakeLocalDirX = Math.sign(intakeLocalX);
      const exhaustLocalDirX = Math.sign(exhaustLocalX);

      // Build Pistons, Rods, Valves, Flashes, and Ports per cylinder
      for (const c of bankCyls) {
        // Cylinder sleeve ring visual (subtle bore ring)
        const sleeveGeo = trackGeo(
          new THREE.CylinderGeometry(boreM * 0.49, boreM * 0.49, crankR * 2.2, 20, 1, true)
        );
        const sleeveMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          roughness: 0.4,
          metalness: 0.85,
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide,
        });
        extraMaterialsToDispose.push(sleeveMat);
        const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
        sleeve.position.set(c.xOffset - avgX, deckHeight - crankR * 1.15, c.zOffset);
        bankGroup.add(sleeve);

        // Piston
        const pistonGroup = new THREE.Group();
        const pistonBody = new THREE.Mesh(pistonGeo, pal.pistonAlum);
        pistonGroup.add(pistonBody);
        const r1 = new THREE.Mesh(ringGeo, pal.steelDarkForged);
        r1.position.y = pistonH * 0.32;
        pistonGroup.add(r1);
        const r2 = new THREE.Mesh(ringGeo, pal.anodizedAmber);
        r2.position.y = pistonH * 0.16;
        pistonGroup.add(r2);
        pistonGroup.position.set(c.xOffset - avgX, deckHeight - pistonH * 0.5, c.zOffset);
        bankGroup.add(pistonGroup);

        // Connecting Rod (pivots at piston wrist pin center; points downward toward crankpin)
        const rodGroup = new THREE.Group();
        const rodBeam = new THREE.Mesh(rodShaftGeo, pal.steelDarkForged);
        rodBeam.position.y = -rodL * 0.5;
        rodGroup.add(rodBeam);
        const bigEnd = new THREE.Mesh(rodBigEndGeo, pal.steelMachined);
        bigEnd.position.y = -rodL;
        rodGroup.add(bigEnd);
        rodGroup.position.copy(pistonGroup.position);
        bankGroup.add(rodGroup);

        // Broken protruding rod (hidden unless cylinder throws a rod!)
        const brokenRodMesh = new THREE.Mesh(brokenRodGeo, pal.anodizedRed);
        brokenRodMesh.position.set(exhaustLocalX * 1.1, blockLowerY + blockH * 0.35, c.zOffset);
        brokenRodMesh.rotation.z = exhaustLocalDirX * -0.9;
        brokenRodMesh.visible = false;
        bankGroup.add(brokenRodMesh);

        // Valves (2 or 4)
        const valves: THREE.Mesh[] = [];
        const valveBaseY = deckHeight + 0.025;
        const vCount = config.valvetrain.valvesPerCylinder;
        const vOffsets: Array<[number, number]> =
          vCount === 4
            ? [
                [-boreM * 0.19, -boreM * 0.16],
                [-boreM * 0.19, boreM * 0.16],
                [boreM * 0.19, -boreM * 0.16],
                [boreM * 0.19, boreM * 0.16],
              ]
            : [
                [-boreM * 0.18, 0],
                [boreM * 0.18, 0],
              ];
        for (const [vx, vz] of vOffsets) {
          const vm = new THREE.Mesh(valveGeo, pal.steelMachined);
          vm.position.set(c.xOffset - avgX + vx, valveBaseY, c.zOffset + vz);
          bankGroup.add(vm);
          valves.push(vm);
        }

        // Combustion Flash sphere inside combustion chamber
        const flashMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        extraMaterialsToDispose.push(flashMat);
        const flashGeo = trackGeo(new THREE.SphereGeometry(boreM * 0.38, 10, 8));
        const flashMesh = new THREE.Mesh(flashGeo, flashMat);
        flashMesh.position.set(c.xOffset - avgX, deckHeight - 0.01, c.zOffset);
        bankGroup.add(flashMesh);

        pistonHandles.push({
          index: c.index,
          bankAngleRad,
          xOffset: c.xOffset - avgX,
          zOffset: c.zOffset,
          throwRad: (c.crankThrowDeg * Math.PI) / 180,
          firingPhaseDeg: c.firingPhaseDeg,
          pistonGroup,
          rodGroup,
          brokenRodMesh,
          flashMesh,
          flashMaterial: flashMat,
          valves,
          valveBaseY,
        });

        // World port anchors
        const portY = deckHeight + headHeight * 0.45;
        intakePorts.push({
          pos: toWorld(intakeLocalX, portY, c.zOffset),
          dir: dirToWorld(intakeLocalDirX, specs.bankCount > 1 ? 0.45 : 0.12),
          bankIndex,
        });
        exhaustPorts.push({
          pos: toWorld(exhaustLocalX, portY - 0.015, c.zOffset),
          dir: dirToWorld(exhaustLocalDirX, isRightSideBank || isLeftSideBank ? -0.15 : 0.0),
          bankIndex,
        });
      }

      const bankWorldTop = toWorld(0, deckHeight + headHeight + 0.06, bankCenterZ);
      topY = Math.max(topY, Math.abs(bankWorldTop.y) + 0.12);
      widthX = Math.max(widthX, Math.abs(bankWorldTop.x) * 2 + 0.35);
    }
  }

  // Apply initial material assignments helper
  const setCutawayMode = (mode: CutawayMode): void => {
    const applyGroup = (
      meshes: THREE.Mesh[],
      solidMat: THREE.Material,
      xrayMat: THREE.Material,
      allowPartialHide: boolean
    ): void => {
      for (const m of meshes) {
        if (mode === 'solid') {
          m.visible = true;
          m.material = solidMat;
        } else if (mode === 'xray') {
          m.visible = true;
          m.material = xrayMat;
        } else if (mode === 'cutaway') {
          if (allowPartialHide && cutawayFrontMeshes.includes(m)) {
            m.visible = true;
            m.material = xrayMat;
          } else {
            m.visible = true;
            m.material = solidMat;
          }
        } else {
          // internals only
          m.visible = false;
        }
      }
    };

    applyGroup(blockMeshes, pal.block, pal.blockXray, true);
    applyGroup(headMeshes, pal.head, pal.headXray, true);
    applyGroup(coverMeshes, pal.valveCover, pal.valveCoverXray, true);
    applyGroup(panMeshes, pal.oilPan, pal.oilPanXray, true);
  };

  setCutawayMode('xray');

  const updateAnimation = (
    crankAngleRad: number,
    crankAngleDeg: number,
    flashes: number[],
    statuses: CylinderStatus[],
    knockIntensity: number,
    valveFloatActive: boolean
  ): void => {
    crankGroup.rotation.z = -crankAngleRad;

    for (const c of camSpinners) {
      c.mesh.rotation.z = -crankAngleRad * c.mult;
    }
    for (const a of accessorySpinners) {
      a.mesh.rotation.z = -crankAngleRad * a.mult;
    }

    if (specs.isRotary) {
      const e = boreM * 0.174;
      for (const rh of rotaryHandles) {
        const status = statuses[rh.index] ?? 'intact';
        const alpha = crankAngleRad + rh.phaseRad;
        const wobble =
          status === 'apex_blown' ? Math.sin(crankAngleRad * 7) * 0.004 : 0;
        rh.rotorGroup.position.set(
          e * Math.cos(alpha) + wobble,
          e * Math.sin(alpha) - wobble,
          rh.zOffset
        );
        rh.rotorGroup.rotation.z = alpha / 3;

        for (let a = 0; a < rh.apexMeshes.length; a++) {
          rh.apexMeshes[a].material =
            status === 'apex_blown' && a === 0 ? pal.steelDarkForged : pal.apexSeal;
        }

        const f = flashes[rh.index] ?? 0;
        rh.flashMaterial.opacity = Math.min(0.95, f);
        rh.flashMaterial.color.setHex(knockIntensity > 0.28 ? 0xf97316 : 0x38bdf8);
        rh.flashMesh.scale.setScalar(0.6 + f * 0.8);
      }
      return;
    }

    // Piston kinematics along each bank's local Y axis
    for (const ph of pistonHandles) {
      const status = statuses[ph.index] ?? 'intact';
      const isThrown = status === 'thrown_rod';
      ph.brokenRodMesh.visible = isThrown;
      ph.rodGroup.visible = !isThrown;

      if (isThrown) {
        ph.pistonGroup.position.y = crankR + rodL + boreM * 0.18;
        ph.pistonGroup.rotation.z = 0.25;
      } else {
        ph.pistonGroup.rotation.z = 0;
        // Crankpin angle relative to this bank's local axis
        const bankTheta = crankAngleRad + ph.throwRad - ph.bankAngleRad;
        const pinLocalX = crankR * Math.sin(bankTheta);
        const pinLocalY = crankR * Math.cos(bankTheta);

        // Slider-crank wrist pin height: y_wrist = pinY + sqrt(L^2 - pinX^2)
        const underSqrt = Math.max(0.0001, rodL * rodL - pinLocalX * pinLocalX);
        const wristY = pinLocalY + Math.sqrt(underSqrt);

        ph.pistonGroup.position.y = wristY;
        ph.rodGroup.position.y = wristY;
        // Tilt rod toward crankpin
        ph.rodGroup.rotation.z = Math.atan2(pinLocalX, wristY - pinLocalY);
      }

      // Valvetrain lift over 720 deg cycle
      const cycleDeg = ((crankAngleDeg - ph.firingPhaseDeg) % 720 + 720) % 720;
      let intakeLift = 0;
      let exhaustLift = 0;
      // Intake opens ~340..560 deg, Exhaust opens ~130..350 deg after firing TDC (0)
      if (cycleDeg > 340 && cycleDeg < 570) {
        intakeLift = Math.sin(((cycleDeg - 340) / 230) * Math.PI) * 0.012;
      }
      if (cycleDeg > 130 && cycleDeg < 360) {
        exhaustLift = Math.sin(((cycleDeg - 130) / 230) * Math.PI) * 0.012;
      }
      if (valveFloatActive) {
        // Valve bounce/float keeps valves hanging open erratically
        intakeLift = Math.max(intakeLift, 0.005 + Math.abs(Math.sin(crankAngleDeg * 0.35)) * 0.006);
        exhaustLift = Math.max(exhaustLift, 0.004 + Math.abs(Math.cos(crankAngleDeg * 0.31)) * 0.006);
      }

      const halfValves = Math.floor(ph.valves.length / 2);
      for (let v = 0; v < ph.valves.length; v++) {
        const lift = v < halfValves ? intakeLift : exhaustLift;
        ph.valves[v].position.y = ph.valveBaseY - lift;
      }

      const f = flashes[ph.index] ?? 0;
      ph.flashMaterial.opacity = Math.min(0.95, f);
      ph.flashMaterial.color.setHex(knockIntensity > 0.28 ? 0xf97316 : 0x38bdf8);
      ph.flashMesh.scale.setScalar(0.55 + f * 0.75);
    }
  };

  const boundingRadius = Math.max(0.75, Math.hypot(engineLen * 0.65, Math.max(topY, widthX * 0.6)));

  return {
    root,
    anchors: {
      frontZ,
      rearZ,
      topY,
      widthX,
      boundingRadius,
      intakePorts,
      exhaustPorts,
      frontCrankPulleyPos,
      frontPulleyRadius,
    },
    setCutawayMode,
    updateAnimation,
    dispose: () => {
      for (const g of geometriesToDispose) g.dispose();
      for (const m of extraMaterialsToDispose) m.dispose();
    },
  };
}
