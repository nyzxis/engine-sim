import * as THREE from 'three';
import type {
  CutawayMode,
  CylinderStatus,
  DerivedEngineSpecs,
  EngineConfig,
} from '../engine/types';
import { createKitMesh, type FormaPartKit } from './FormaKit';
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
  headSeamPos: THREE.Vector3;
  coreCenterPos: THREE.Vector3;
  cylinderWorldPositions: THREE.Vector3[];
  oilGalleryPos: THREE.Vector3;
  oilPanReturnPos: THREE.Vector3;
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
  brokenRodGroup: THREE.Group;
  flashMesh: THREE.Mesh;
  flashMaterial: THREE.MeshBasicMaterial;
  valves: THREE.Mesh[];
  springs: THREE.Mesh[];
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

const VALVE_SPRING_HEIGHT_M = 0.034;

export function buildEngineAssembly(
  config: EngineConfig,
  specs: DerivedEngineSpecs,
  pal: MaterialPalette,
  kit: FormaPartKit
): EngineAssemblyHandle {
  const root = new THREE.Group();
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const extraMaterialsToDispose: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometriesToDispose.push(g);
    return g;
  };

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
  const midZ = (frontZ + rearZ) * 0.5;

  // --- Crankshaft / Eccentric Shaft Backbone ---
  const shaftGeo = trackGeo(
    new THREE.CylinderGeometry(0.021, 0.021, engineLen + 0.18, 20)
  );
  shaftGeo.rotateX(Math.PI / 2);
  const shaftMesh = new THREE.Mesh(shaftGeo, pal.steelMachined);
  shaftMesh.position.z = midZ;
  crankGroup.add(shaftMesh);

  // --- Sculpted Involute Starter Ring Flywheel (Forma CAD) ---
  const fwRadius = Math.max(0.125, boreM * 1.48);
  const flywheelMesh = createKitMesh(
    kit,
    'flywheel_ring',
    pal.steelDarkForged,
    fwRadius * 2,
    fwRadius * 2,
    0.032 / 0.18
  );
  flywheelMesh.position.z = rearZ + 0.04;
  crankGroup.add(flywheelMesh);

  // --- Starter Motor + Solenoid (Forma CAD) ---
  const starterMesh = createKitMesh(kit, 'accessory_starter', pal.steelDarkForged, 0.11, 0.11, 0.17);
  starterMesh.position.set(fwRadius + 0.036, -0.04, rearZ - 0.03);
  starterMesh.castShadow = true;
  root.add(starterMesh);

  // --- Front Harmonic Balancer Pulley (Forma CAD) ---
  const frontPulleyRadius = Math.max(0.058, boreM * 0.72);
  const frontPulley = createKitMesh(
    kit,
    'crank_pulley',
    pal.anodizedAmber,
    frontPulleyRadius * 2,
    frontPulleyRadius * 2,
    0.032 / 0.26
  );
  frontPulley.position.z = frontZ - 0.04;
  crankGroup.add(frontPulley);

  const frontCrankPulleyPos = new THREE.Vector3(0, 0, frontZ - 0.04);

  // --- Alternator, Water Pump & Belt Tensioner (Forma CAD + Dynamic Belt) ---
  const altPulley = createKitMesh(kit, 'crank_pulley', pal.steelMachined, 0.068, 0.068, 0.026 / 0.26);
  altPulley.position.set(0.15, 0.04, frontZ - 0.04);
  root.add(altPulley);
  accessorySpinners.push({ mesh: altPulley, mult: 2.1 });

  const altBody = createKitMesh(kit, 'accessory_alternator', pal.head, 0.115, 0.115, 0.105);
  altBody.position.set(0.15, 0.04, frontZ + 0.04);
  altBody.castShadow = true;
  root.add(altBody);

  const wpPulley = createKitMesh(kit, 'crank_pulley', pal.steelMachined, 0.084, 0.084, 0.024 / 0.26);
  wpPulley.position.set(-0.13, 0.06, frontZ - 0.04);
  root.add(wpPulley);
  accessorySpinners.push({ mesh: wpPulley, mult: 1.5 });

  const tensioner = createKitMesh(kit, 'crank_pulley', pal.anodizedBlue, 0.046, 0.046, 0.024 / 0.26);
  tensioner.position.set(0.04, 0.115, frontZ - 0.04);
  root.add(tensioner);
  accessorySpinners.push({ mesh: tensioner, mult: 2.8 });

  const beltPts = [
    new THREE.Vector3(0, -frontPulleyRadius * 0.92, frontZ - 0.04),
    new THREE.Vector3(0.17, 0.04, frontZ - 0.04),
    new THREE.Vector3(0.04, 0.135, frontZ - 0.04),
    new THREE.Vector3(-0.135, 0.102, frontZ - 0.04),
    new THREE.Vector3(-0.15, 0.04, frontZ - 0.04),
    new THREE.Vector3(0, -frontPulleyRadius * 0.92, frontZ - 0.04),
  ];
  const beltCurve = new THREE.CatmullRomCurve3(beltPts, true);
  const beltGeo = trackGeo(new THREE.TubeGeometry(beltCurve, 44, 0.0085, 6, true));
  root.add(new THREE.Mesh(beltGeo, pal.rubberBelt));

  // --- Rear Finned Eddy-Current Dyno Brake Unit & Test Stand (Forma CAD) ---
  const standGroup = new THREE.Group();
  const baseFloorY = -(crankR + 0.26);
  const drumRadius = Math.max(0.19, fwRadius * 1.42);
  const drumMesh = createKitMesh(kit, 'dyno_brake_drum', pal.dynoDrum, drumRadius * 2, drumRadius * 2, 0.25);
  drumMesh.position.set(0, 0, rearZ + 0.34);
  drumMesh.castShadow = true;
  standGroup.add(drumMesh);

  const couplerGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.22, 16));
  couplerGeo.rotateX(Math.PI / 2);
  const couplerMesh = new THREE.Mesh(couplerGeo, pal.steelMachined);
  couplerMesh.position.set(0, 0, rearZ + 0.14);
  crankGroup.add(couplerMesh);

  const pedHeight = Math.abs(baseFloorY) + 0.18;
  const pedGeo = trackGeo(new THREE.BoxGeometry(0.28, pedHeight, 0.26));
  const pedMesh = new THREE.Mesh(pedGeo, pal.dynoFrame);
  pedMesh.position.set(0, baseFloorY + pedHeight * 0.5 - 0.14, rearZ + 0.34);
  standGroup.add(pedMesh);

  const railGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.05, engineLen + 0.52));
  for (const sx of [-0.22, 0.22]) {
    const rail = new THREE.Mesh(railGeo, pal.dynoFrame);
    rail.position.set(sx, baseFloorY - 0.06, midZ + 0.12);
    standGroup.add(rail);

    const postH = Math.abs(baseFloorY) * 0.72;
    const postGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.022, postH, 10));
    const post = new THREE.Mesh(postGeo, pal.anodizedAmber);
    post.position.set(sx, baseFloorY + postH * 0.5 - 0.04, midZ);
    standGroup.add(post);
  }
  root.add(standGroup);

  // --- Fluted Spin-on Oil Filter & Dipstick Tube ---
  const oilFilterPos = new THREE.Vector3(-0.135, -0.055, frontZ + 0.14);
  const filterMesh = createKitMesh(kit, 'oil_filter', pal.anodizedBlue, 0.095, 0.088, 0.095);
  filterMesh.rotation.z = Math.PI / 2.6;
  filterMesh.position.copy(oilFilterPos);
  root.add(filterMesh);

  const dipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.11, -0.1, frontZ + 0.11),
    new THREE.Vector3(0.145, 0.02, frontZ + 0.09),
    new THREE.Vector3(0.155, 0.14, frontZ + 0.08),
  ]);
  root.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(dipCurve, 10, 0.0045, 6, false)), pal.steelMachined));
  const dipHandleGeo = trackGeo(new THREE.TorusGeometry(0.012, 0.003, 6, 12));
  const dipHandle = new THREE.Mesh(dipHandleGeo, pal.anodizedAmber);
  dipHandle.position.set(0.155, 0.152, frontZ + 0.08);
  root.add(dipHandle);

  const intakePorts: EnginePortAnchor[] = [];
  const exhaustPorts: EnginePortAnchor[] = [];
  const cylinderWorldPositions: THREE.Vector3[] = [];

  const pistonHandles: PistonAssemblyHandle[] = [];
  const rotaryHandles: RotaryAssemblyHandle[] = [];

  let topY = 0.35;
  let widthX = 0.45;
  let headSeamPos = new THREE.Vector3(0, 0.24, midZ);
  let oilGalleryPos = new THREE.Vector3(0.12, 0.04, midZ);
  let oilPanReturnPos = new THREE.Vector3(0.12, -0.14, midZ);

  if (specs.isRotary) {
    // =========================================================================
    // SCULPTED WANKEL ROTARY ASSEMBLY (Forma CAD)
    // =========================================================================
    const e = boreM * 0.174;
    const R = boreM * 1.22;
    const rotorDepth = strokeM * 0.92;

    const apexGeo = trackGeo(new THREE.BoxGeometry(0.013, 0.007, rotorDepth * 0.94));
    const hubGearGeo = trackGeo(new THREE.TorusGeometry(0.036, 0.007, 6, 18));
    const lobeGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, rotorDepth * 0.78, 18));
    lobeGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < specs.cylinders.length; i++) {
      const c = specs.cylinders[i];
      const phaseRad = (c.crankThrowDeg * Math.PI) / 180;

      const housingMesh = createKitMesh(kit, 'rotary_housing', pal.block, R, R, rotorDepth);
      housingMesh.position.z = c.zOffset;
      housingMesh.castShadow = true;
      root.add(housingMesh);
      blockMeshes.push(housingMesh);
      if (i === 0) cutawayFrontMeshes.push(housingMesh);

      for (const py of [-0.035, 0.035]) {
        const boot = createKitMesh(kit, 'coil_pack', pal.anodizedRed, 0.038, 0.048, 0.038);
        boot.rotation.z = Math.PI / 2;
        boot.position.set(-(R * 1.18), py, c.zOffset);
        root.add(boot);
      }

      const plateFront = createKitMesh(kit, 'rotary_plate', pal.head, R, R, 0.018);
      plateFront.position.z = c.zOffset - rotorDepth * 0.58;
      root.add(plateFront);
      headMeshes.push(plateFront);
      cutawayFrontMeshes.push(plateFront);

      if (i === specs.cylinders.length - 1) {
        const plateRear = createKitMesh(kit, 'rotary_plate', pal.head, R, R, 0.018);
        plateRear.position.z = c.zOffset + rotorDepth * 0.58;
        root.add(plateRear);
        headMeshes.push(plateRear);
      }

      const lobeMesh = new THREE.Mesh(lobeGeo, pal.steelDarkForged);
      lobeMesh.position.set(e * Math.cos(phaseRad), e * Math.sin(phaseRad), c.zOffset);
      crankGroup.add(lobeMesh);

      const rotorGroup = new THREE.Group();
      rotorGroup.position.set(e * Math.cos(phaseRad), e * Math.sin(phaseRad), c.zOffset);
      const rotorMesh = createKitMesh(kit, 'rotary_rotor', pal.rotorIron, R, R, rotorDepth);
      rotorGroup.add(rotorMesh);
      rotorGroup.add(new THREE.Mesh(hubGearGeo, pal.anodizedAmber));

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

      cylinderWorldPositions.push(new THREE.Vector3(0, 0, c.zOffset));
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

    const panMesh = createKitMesh(kit, 'oil_pan', pal.oilPan, R * 2.1, 0.075, engineLen * 0.85);
    panMesh.position.set(0, -(R * 1.25 + 0.04), midZ);
    root.add(panMesh);
    panMeshes.push(panMesh);

    topY = R * 1.35;
    widthX = R * 2.6;
    headSeamPos = new THREE.Vector3(0, R * 0.9, midZ);
    oilGalleryPos = new THREE.Vector3(R * 0.95, 0.02, frontZ + 0.14);
    oilPanReturnPos = new THREE.Vector3(R * 0.85, -R * 1.15, frontZ + 0.14);
  } else {
    // =========================================================================
    // SCULPTED PISTON ENGINE ASSEMBLY (Modular CAD Bays, I1..W16)
    // =========================================================================
    const deckHeight = crankR + rodL + boreM * 0.42;
    const headHeight = config.valvetrain.headType === 'ohv_pushrod' ? 0.078 : 0.118;

    const sumpWidth = Math.max(0.18, boreM * (specs.bankCount > 1 ? 2.5 : 1.7));
    const sumpHeight = Math.max(crankR + 0.09, crankR * 1.78);
    const panMesh = createKitMesh(kit, 'oil_pan', pal.oilPan, sumpWidth, sumpHeight, engineLen * 0.92);
    panMesh.position.set(0, -(crankR + sumpHeight * 0.46), midZ);
    root.add(panMesh);
    panMeshes.push(panMesh);
    cutawayFrontMeshes.push(panMesh);

    const bankMap = new Map<number, typeof specs.cylinders>();
    for (const c of specs.cylinders) {
      const list = bankMap.get(c.bankIndex) ?? [];
      list.push(c);
      bankMap.set(c.bankIndex, list);
    }

    const pistonH = Math.max(0.036, boreM * 0.52);
    const ringGeo = trackGeo(new THREE.TorusGeometry(boreM * 0.465, 0.0022, 6, 20));
    ringGeo.rotateX(Math.PI / 2);

    const scorchGeo = trackGeo(new THREE.CylinderGeometry(boreM * 0.42, boreM * 0.36, 0.012, 10));
    scorchGeo.rotateZ(Math.PI / 2);

    const pinGeo = trackGeo(new THREE.CylinderGeometry(0.019, 0.019, 0.028, 16));
    pinGeo.rotateX(Math.PI / 2);

    for (const c of specs.cylinders) {
      const throwRad = (c.crankThrowDeg * Math.PI) / 180;
      const pinX = crankR * Math.sin(throwRad);
      const pinY = crankR * Math.cos(throwRad);

      const pin = new THREE.Mesh(pinGeo, pal.steelMachined);
      pin.position.set(pinX, pinY, c.zOffset);
      crankGroup.add(pin);

      for (const sideZ of [-0.019, 0.019]) {
        const cw = createKitMesh(kit, 'crank_web', pal.steelDarkForged, crankR, crankR, 0.015 / 0.26);
        cw.position.set(0, 0, c.zOffset + sideZ);
        cw.rotation.z = -throwRad;
        crankGroup.add(cw);
      }
    }

    for (const [bankIndex, bankCyls] of bankMap.entries()) {
      const bankAngleRad = bankCyls[0].bankAngleRad;
      const avgX = bankCyls.reduce((acc, c) => acc + c.xOffset, 0) / bankCyls.length;
      const sortedZ = bankCyls.map((c) => c.zOffset).sort((a, b) => a - b);
      const bayPitchZ =
        sortedZ.length > 1
          ? Math.max(boreM * 1.04, sortedZ[1] - sortedZ[0])
          : Math.max(0.088, boreM * 1.18);

      const minBankZ = sortedZ[0] - bayPitchZ * 0.5;
      const maxBankZ = sortedZ[sortedZ.length - 1] + bayPitchZ * 0.5;
      const bankLen = maxBankZ - minBankZ;
      const bankCenterZ = (minBankZ + maxBankZ) * 0.5;

      const bankGroup = new THREE.Group();
      bankGroup.position.set(avgX, 0, 0);
      bankGroup.rotation.z = -bankAngleRad;
      root.add(bankGroup);

      const blockW = boreM * 1.36;
      const headW = boreM * 1.5;
      const blockLowerY = crankR + rodL * 0.34;
      const blockH = deckHeight - blockLowerY;
      const isFrontCutawayBank = bankIndex === bankMap.size - 1 || specs.bankCount === 1;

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

      // Fuel Rail along bank intake side
      const railGeo = trackGeo(new THREE.BoxGeometry(0.018, 0.018, bankLen * 0.9));
      const fuelRail = new THREE.Mesh(railGeo, pal.anodizedRed);
      fuelRail.position.set(intakeLocalX * 0.85, deckHeight + headHeight * 0.9, bankCenterZ);
      bankGroup.add(fuelRail);

      // Camshafts, Sculpted Egg Lobes & Involute Cam Gears
      const camOffsetsX =
        config.valvetrain.headType === 'dohc' ? [-headW * 0.24, headW * 0.24] : [0];
      const camY =
        config.valvetrain.headType === 'ohv_pushrod'
          ? blockLowerY + 0.04
          : deckHeight + headHeight * 0.65;

      for (const cx of camOffsetsX) {
        const camShaftGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.011, bankLen, 12));
        camShaftGeo.rotateX(Math.PI / 2);
        const camMesh = new THREE.Mesh(camShaftGeo, pal.steelMachined);
        camMesh.position.set(cx, camY, bankCenterZ);

        for (const c of bankCyls) {
          const lobe = createKitMesh(kit, 'cam_lobe', pal.steelDarkForged, 0.042, 0.042, 0.05);
          lobe.position.set(0, 0, c.zOffset - bankCenterZ);
          lobe.rotation.z = (c.firingPhaseDeg * Math.PI) / 360;
          camMesh.add(lobe);
        }

        const camGear = createKitMesh(kit, 'cam_gear', pal.anodizedBlue, 0.074, 0.074, 0.072);
        camGear.position.set(0, 0, -bankLen * 0.52);
        camMesh.add(camGear);

        bankGroup.add(camMesh);
        camSpinners.push({ mesh: camMesh, mult: 0.5 });
      }

      const sinB = Math.sin(bankAngleRad);
      const cosB = Math.cos(bankAngleRad);
      const toWorld = (lx: number, ly: number, lz: number): THREE.Vector3 =>
        new THREE.Vector3(avgX + lx * cosB + ly * sinB, -lx * sinB + ly * cosB, lz);
      const dirToWorld = (dx: number, dy: number): THREE.Vector3 =>
        new THREE.Vector3(dx * cosB + dy * sinB, -dx * sinB + dy * cosB, 0).normalize();

      for (let bIdx = 0; bIdx < bankCyls.length; bIdx++) {
        const c = bankCyls[bIdx];
        const cx = c.xOffset - avgX;

        // Modular Forma CAD Block, Head & Valve Cover Bays per cylinder (never stretches)
        const blockBay = createKitMesh(kit, 'block_bay', pal.block, blockW, blockH, bayPitchZ * 1.003);
        blockBay.position.set(cx, blockLowerY + blockH * 0.5, c.zOffset);
        blockBay.castShadow = true;
        bankGroup.add(blockBay);
        blockMeshes.push(blockBay);

        const headBay = createKitMesh(kit, 'head_bay', pal.head, headW, headHeight, bayPitchZ * 1.003);
        headBay.position.set(cx, deckHeight + headHeight * 0.5, c.zOffset);
        bankGroup.add(headBay);
        headMeshes.push(headBay);

        const vcBay = createKitMesh(
          kit,
          'valve_cover_bay',
          pal.valveCover,
          headW * 0.92,
          0.048,
          bayPitchZ * 1.003
        );
        vcBay.position.set(cx, deckHeight + headHeight + 0.024, c.zOffset);
        bankGroup.add(vcBay);
        coverMeshes.push(vcBay);

        if (isFrontCutawayBank) {
          cutawayFrontMeshes.push(blockBay, headBay, vcBay);
        }

        // Translucent honed cylinder bore liner
        const sleeveGeo = trackGeo(
          new THREE.CylinderGeometry(boreM * 0.49, boreM * 0.49, crankR * 2.2, 20, 1, true)
        );
        const sleeveMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          roughness: 0.38,
          metalness: 0.86,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
        });
        extraMaterialsToDispose.push(sleeveMat);
        const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
        sleeve.position.set(cx, deckHeight - crankR * 1.15, c.zOffset);
        bankGroup.add(sleeve);

        // Coil-on-plug & EV14 Fuel Injector (Forma CAD)
        const coil = createKitMesh(kit, 'coil_pack', pal.coilPack, 0.056, 0.042, 0.056);
        coil.position.set(cx, deckHeight + headHeight + 0.052, c.zOffset);
        bankGroup.add(coil);

        const inj = createKitMesh(kit, 'fuel_injector', pal.anodizedBlue, 0.032, 0.038, 0.032);
        inj.position.set(intakeLocalX * 0.78, deckHeight + headHeight * 0.72, c.zOffset);
        inj.rotation.z = intakeLocalDirX * 0.35;
        bankGroup.add(inj);

        // Forged Slipper-Skirt Piston + Hollow Wrist Pin + 3 Contrast Rings
        const pistonGroup = new THREE.Group();
        pistonGroup.add(
          createKitMesh(kit, 'piston_forged', pal.pistonAlum, boreM * 0.94, pistonH / 0.56, boreM * 0.94)
        );
        pistonGroup.add(createKitMesh(kit, 'wrist_pin', pal.steelMachined, boreM, boreM, boreM));
        for (let ri = 0; ri < 3; ri++) {
          const rMesh = new THREE.Mesh(ringGeo, ri === 2 ? pal.anodizedAmber : pal.steelDarkForged);
          rMesh.position.y = pistonH * (0.36 - ri * 0.11);
          pistonGroup.add(rMesh);
        }
        pistonGroup.position.set(cx, deckHeight - pistonH * 0.5, c.zOffset);
        bankGroup.add(pistonGroup);

        // Sculpted Bolted H-Beam Conrod (Forma CAD, small-end anchored at wrist pin y=0)
        const rodGroup = new THREE.Group();
        rodGroup.add(createKitMesh(kit, 'conrod_hbeam', pal.steelMachined, boreM * 0.44, rodL, boreM * 0.48));
        rodGroup.position.copy(pistonGroup.position);
        bankGroup.add(rodGroup);

        // Snapped H-Beam Rod Stub + Scorched Breach Decal for thrown_rod
        const brokenRodGroup = new THREE.Group();
        const bArm = createKitMesh(kit, 'conrod_broken', pal.anodizedRed, boreM * 0.65, 0.105, boreM * 0.65);
        bArm.position.set(exhaustLocalX * 1.12, blockLowerY + blockH * 0.35, c.zOffset);
        bArm.rotation.z = exhaustLocalDirX * -0.95;
        brokenRodGroup.add(bArm);
        const scorch = new THREE.Mesh(scorchGeo, pal.scorchBreach);
        scorch.position.set(exhaustLocalX * 0.9, blockLowerY + blockH * 0.35, c.zOffset);
        brokenRodGroup.add(scorch);
        brokenRodGroup.visible = false;
        bankGroup.add(brokenRodGroup);

        // Tulip Poppet Valves & Ground-End Helical Coil Springs (Forma CAD)
        const valves: THREE.Mesh[] = [];
        const springs: THREE.Mesh[] = [];
        const valveBaseY = deckHeight + 0.028;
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
          const vm = createKitMesh(kit, 'valve_poppet', pal.steelMachined, boreM * 0.44, 0.058, boreM * 0.44);
          vm.position.set(cx + vx, valveBaseY, c.zOffset + vz);
          bankGroup.add(vm);
          valves.push(vm);

          const sp = createKitMesh(
            kit,
            'valve_spring',
            pal.anodizedAmber,
            0.028,
            VALVE_SPRING_HEIGHT_M,
            0.028
          );
          sp.position.set(cx + vx, valveBaseY - 0.024, c.zOffset + vz);
          bankGroup.add(sp);
          springs.push(sp);
        }

        // Combustion chamber flash
        const flashMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        extraMaterialsToDispose.push(flashMat);
        const flashGeo = trackGeo(new THREE.SphereGeometry(boreM * 0.38, 10, 8));
        const flashMesh = new THREE.Mesh(flashGeo, flashMat);
        flashMesh.position.set(cx, deckHeight - 0.01, c.zOffset);
        bankGroup.add(flashMesh);

        pistonHandles.push({
          index: c.index,
          bankAngleRad,
          xOffset: cx,
          zOffset: c.zOffset,
          throwRad: (c.crankThrowDeg * Math.PI) / 180,
          firingPhaseDeg: c.firingPhaseDeg,
          pistonGroup,
          rodGroup,
          brokenRodGroup,
          flashMesh,
          flashMaterial: flashMat,
          valves,
          springs,
          valveBaseY,
        });

        cylinderWorldPositions.push(toWorld(cx, blockLowerY + blockH * 0.5, c.zOffset));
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
      if (bankIndex === 0) {
        headSeamPos = toWorld(exhaustLocalX * 0.8, deckHeight, bankCenterZ);
        oilGalleryPos = toWorld(exhaustLocalX * 0.72, blockLowerY + 0.04, frontZ + 0.14);
      }
    }
    oilPanReturnPos = new THREE.Vector3(0.11, -(crankR + 0.05), frontZ + 0.14);
  }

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

    for (const ph of pistonHandles) {
      const status = statuses[ph.index] ?? 'intact';
      const isThrown = status === 'thrown_rod';
      ph.brokenRodGroup.visible = isThrown;
      ph.rodGroup.visible = !isThrown;

      if (isThrown) {
        ph.pistonGroup.position.y = crankR + rodL + boreM * 0.18;
        ph.pistonGroup.rotation.z = 0.25;
      } else {
        ph.pistonGroup.rotation.z = 0;
        const bankTheta = crankAngleRad + ph.throwRad - ph.bankAngleRad;
        const pinLocalX = crankR * Math.sin(bankTheta);
        const pinLocalY = crankR * Math.cos(bankTheta);

        const underSqrt = Math.max(0.0001, rodL * rodL - pinLocalX * pinLocalX);
        const wristY = pinLocalY + Math.sqrt(underSqrt);

        ph.pistonGroup.position.y = wristY;
        ph.rodGroup.position.y = wristY;
        ph.rodGroup.rotation.z = Math.atan2(pinLocalX, wristY - pinLocalY);
      }

      const cycleDeg = ((crankAngleDeg - ph.firingPhaseDeg) % 720 + 720) % 720;
      let intakeLift = 0;
      let exhaustLift = 0;
      if (cycleDeg > 340 && cycleDeg < 570) {
        intakeLift = Math.sin(((cycleDeg - 340) / 230) * Math.PI) * 0.012;
      }
      if (cycleDeg > 130 && cycleDeg < 360) {
        exhaustLift = Math.sin(((cycleDeg - 130) / 230) * Math.PI) * 0.012;
      }
      if (valveFloatActive) {
        intakeLift = Math.max(intakeLift, 0.005 + Math.abs(Math.sin(crankAngleDeg * 0.35)) * 0.006);
        exhaustLift = Math.max(exhaustLift, 0.004 + Math.abs(Math.cos(crankAngleDeg * 0.31)) * 0.006);
      }

      const halfValves = Math.floor(ph.valves.length / 2);
      for (let v = 0; v < ph.valves.length; v++) {
        const lift = v < halfValves ? intakeLift : exhaustLift;
        ph.valves[v].position.y = ph.valveBaseY - lift;
        ph.springs[v].scale.y = VALVE_SPRING_HEIGHT_M * Math.max(0.55, 1 - lift * 28);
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
      headSeamPos,
      coreCenterPos: new THREE.Vector3(0, 0.1, midZ),
      cylinderWorldPositions,
      oilGalleryPos,
      oilPanReturnPos,
    },
    setCutawayMode,
    updateAnimation,
    dispose: () => {
      for (const g of geometriesToDispose) g.dispose();
      for (const m of extraMaterialsToDispose) m.dispose();
    },
  };
}
