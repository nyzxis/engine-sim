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

function createHelicalSpringGeometry(
  coilRadius: number,
  wireRadius: number,
  height: number,
  turns = 3.5
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const totalPts = 36;
  for (let i = 0; i <= totalPts; i++) {
    const t = i / totalPts;
    const ang = t * Math.PI * 2 * turns;
    pts.push(
      new THREE.Vector3(
        Math.cos(ang) * coilRadius,
        t * height,
        Math.sin(ang) * coilRadius
      )
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 36, wireRadius, 6, false);
}

function createTeardropCounterweightGeometry(crankR: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const rInner = 0.022;
  const rOuter = crankR + 0.036;
  s.absarc(0, 0, rInner, 0, Math.PI, false);
  s.lineTo(-rOuter * 0.65, -rOuter);
  s.quadraticCurveTo(0, -rOuter * 1.18, rOuter * 0.65, -rOuter);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.006);
  return geo;
}

function createRotaryEpitrochoidShape(e: number, R: number): THREE.Shape {
  const outerShape = new THREE.Shape();
  const outerPad = Math.max(0.045, R * 0.28);
  const steps = 96;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const rib = 1 + 0.035 * Math.cos(t * 24);
    const x = e * Math.cos(3 * t) + (R + outerPad * rib) * Math.cos(t);
    const y = e * Math.sin(3 * t) + (R + outerPad * rib) * Math.sin(t);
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
    new THREE.CylinderGeometry(0.022, 0.022, engineLen + 0.18, 22)
  );
  shaftGeo.rotateX(Math.PI / 2);
  const shaftMesh = new THREE.Mesh(shaftGeo, pal.steelMachined);
  shaftMesh.position.z = midZ;
  crankGroup.add(shaftMesh);

  // Sculpted Spoked Flywheel + Perimeter Ring Gear Teeth
  const fwRadius = Math.max(0.125, boreM * 1.48);
  const fwRimGeo = trackGeo(new THREE.TorusGeometry(fwRadius * 0.88, 0.018, 10, 36));
  const fwRim = new THREE.Mesh(fwRimGeo, pal.steelDarkForged);
  fwRim.position.z = rearZ + 0.04;
  crankGroup.add(fwRim);

  const fwDiscGeo = trackGeo(new THREE.CylinderGeometry(fwRadius * 0.82, fwRadius * 0.82, 0.016, 28));
  fwDiscGeo.rotateX(Math.PI / 2);
  const fwDisc = new THREE.Mesh(fwDiscGeo, pal.steelMachined);
  fwDisc.position.z = rearZ + 0.04;
  crankGroup.add(fwDisc);

  const toothGeo = trackGeo(new THREE.BoxGeometry(0.012, 0.018, 0.024));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const t = new THREE.Mesh(toothGeo, i % 4 === 0 ? pal.anodizedAmber : pal.steelMachined);
    t.position.set(Math.cos(a) * fwRadius, Math.sin(a) * fwRadius, rearZ + 0.04);
    t.rotation.z = a;
    crankGroup.add(t);
  }

  // Starter motor + Solenoid pig-back cylinder
  const starterGroup = new THREE.Group();
  const starterBodyGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.16, 18));
  starterBodyGeo.rotateX(Math.PI / 2);
  const starterBody = new THREE.Mesh(starterBodyGeo, pal.steelDarkForged);
  starterBody.position.set(fwRadius + 0.032, -0.055, rearZ - 0.05);
  starterGroup.add(starterBody);

  const solenoidGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.11, 14));
  solenoidGeo.rotateX(Math.PI / 2);
  const solenoid = new THREE.Mesh(solenoidGeo, pal.anodizedAmber);
  solenoid.position.set(fwRadius + 0.032, -0.008, rearZ - 0.04);
  starterGroup.add(solenoid);

  const pinionGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.04, 14));
  pinionGeo.rotateX(Math.PI / 2);
  const pinion = new THREE.Mesh(pinionGeo, pal.steelMachined);
  pinion.position.set(fwRadius + 0.032, -0.055, rearZ + 0.04);
  starterGroup.add(pinion);
  root.add(starterGroup);

  // Front Harmonic Balancer Pulley + Spoke Ribs
  const frontPulleyRadius = Math.max(0.058, boreM * 0.72);
  const frontPulleyRimGeo = trackGeo(
    new THREE.TorusGeometry(frontPulleyRadius * 0.85, 0.014, 10, 28)
  );
  const frontPulleyRim = new THREE.Mesh(frontPulleyRimGeo, pal.anodizedAmber);
  frontPulleyRim.position.z = frontZ - 0.04;
  crankGroup.add(frontPulleyRim);

  const frontHubGeo = trackGeo(
    new THREE.CylinderGeometry(frontPulleyRadius * 0.45, frontPulleyRadius * 0.45, 0.03, 18)
  );
  frontHubGeo.rotateX(Math.PI / 2);
  const frontHub = new THREE.Mesh(frontHubGeo, pal.steelDarkForged);
  frontHub.position.z = frontZ - 0.04;
  crankGroup.add(frontHub);

  const spokeGeo = trackGeo(new THREE.BoxGeometry(frontPulleyRadius * 1.5, 0.012, 0.018));
  for (let s = 0; s < 3; s++) {
    const sp = new THREE.Mesh(spokeGeo, pal.anodizedAmber);
    sp.position.z = frontZ - 0.04;
    sp.rotation.z = (s * Math.PI) / 3;
    crankGroup.add(sp);
  }

  const frontCrankPulleyPos = new THREE.Vector3(0, 0, frontZ - 0.04);

  // Alternator, Water Pump & Belt Tensioner
  const altPulleyGeo = trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.026, 20));
  altPulleyGeo.rotateX(Math.PI / 2);
  const altPulley = new THREE.Mesh(altPulleyGeo, pal.steelMachined);
  altPulley.position.set(0.15, 0.04, frontZ - 0.04);
  root.add(altPulley);
  accessorySpinners.push({ mesh: altPulley, mult: 2.1 });

  const altBodyGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.056, 0.095, 18));
  altBodyGeo.rotateX(Math.PI / 2);
  const altBody = new THREE.Mesh(altBodyGeo, pal.head);
  altBody.position.set(0.15, 0.04, frontZ + 0.04);
  root.add(altBody);

  const wpPulleyGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.024, 20));
  wpPulleyGeo.rotateX(Math.PI / 2);
  const wpPulley = new THREE.Mesh(wpPulleyGeo, pal.steelMachined);
  wpPulley.position.set(-0.13, 0.06, frontZ - 0.04);
  root.add(wpPulley);
  accessorySpinners.push({ mesh: wpPulley, mult: 1.5 });

  const tensionerGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.022, 16));
  tensionerGeo.rotateX(Math.PI / 2);
  const tensioner = new THREE.Mesh(tensionerGeo, pal.anodizedBlue);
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

  // Rear Eddy-Current Dyno Brake Unit & Test Stand
  const standGroup = new THREE.Group();
  const baseFloorY = -(crankR + 0.26);
  const drumRadius = Math.max(0.19, fwRadius * 1.42);
  const drumGeo = trackGeo(new THREE.CylinderGeometry(drumRadius, drumRadius, 0.24, 30));
  drumGeo.rotateX(Math.PI / 2);
  const drumMesh = new THREE.Mesh(drumGeo, pal.dynoDrum);
  drumMesh.position.set(0, 0, rearZ + 0.34);
  drumMesh.castShadow = true;
  standGroup.add(drumMesh);

  // Cooling fin rings on dyno brake drum
  const drumFinGeo = trackGeo(new THREE.TorusGeometry(drumRadius * 1.02, 0.008, 6, 30));
  for (let f = -1; f <= 1; f++) {
    const df = new THREE.Mesh(drumFinGeo, pal.anodizedAmber);
    df.position.set(0, 0, rearZ + 0.34 + f * 0.065);
    standGroup.add(df);
  }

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

  // Spin-on Anodized Oil Filter + Dipstick Tube on lower block side
  const oilFilterPos = new THREE.Vector3(-0.135, -0.055, frontZ + 0.14);
  const filterGeo = trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.082, 16));
  filterGeo.rotateZ(Math.PI / 2.6);
  const filterMesh = new THREE.Mesh(filterGeo, pal.anodizedBlue);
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
    // SCULPTED WANKEL ROTARY ASSEMBLY (R2 / R3 / R4)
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

    const pocketGeo = trackGeo(new THREE.BoxGeometry(R * 0.45, 0.012, rotorDepth * 0.65));
    const apexGeo = trackGeo(new THREE.BoxGeometry(0.013, 0.007, rotorDepth * 0.94));
    const hubGearGeo = trackGeo(new THREE.TorusGeometry(0.036, 0.007, 6, 18));
    const plateGeo = trackGeo(
      new THREE.CylinderGeometry(R * 1.38, R * 1.38, 0.018, 28)
    );
    plateGeo.rotateX(Math.PI / 2);

    const lobeGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, rotorDepth * 0.78, 18));
    lobeGeo.rotateX(Math.PI / 2);

    const plugBootGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.01, 0.045, 10));
    plugBootGeo.rotateZ(Math.PI / 2);

    for (let i = 0; i < specs.cylinders.length; i++) {
      const c = specs.cylinders[i];
      const phaseRad = (c.crankThrowDeg * Math.PI) / 180;

      const housingMesh = new THREE.Mesh(housingGeo, pal.block);
      housingMesh.position.z = c.zOffset;
      housingMesh.castShadow = true;
      root.add(housingMesh);
      blockMeshes.push(housingMesh);
      if (i === 0) cutawayFrontMeshes.push(housingMesh);

      // Twin Leading & Trailing Spark Plug Coil Boots
      for (const py of [-0.035, 0.035]) {
        const boot = new THREE.Mesh(plugBootGeo, pal.anodizedRed);
        boot.position.set(-(R * 1.18), py, c.zOffset);
        root.add(boot);
      }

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

      const lobeMesh = new THREE.Mesh(lobeGeo, pal.steelDarkForged);
      lobeMesh.position.set(e * Math.cos(phaseRad), e * Math.sin(phaseRad), c.zOffset);
      crankGroup.add(lobeMesh);

      const rotorGroup = new THREE.Group();
      rotorGroup.position.set(e * Math.cos(phaseRad), e * Math.sin(phaseRad), c.zOffset);
      const rotorMesh = new THREE.Mesh(rotorGeo, pal.rotorIron);
      rotorGroup.add(rotorMesh);
      rotorGroup.add(new THREE.Mesh(hubGearGeo, pal.anodizedAmber));

      // Combustion flank recesses on the 3 faces
      for (let f = 0; f < 3; f++) {
        const fa = (f * 2 * Math.PI) / 3 + Math.PI / 3;
        const pock = new THREE.Mesh(pocketGeo, pal.steelDarkForged);
        pock.position.set(R * 0.56 * Math.cos(fa), R * 0.56 * Math.sin(fa), 0);
        pock.rotation.z = fa + Math.PI / 2;
        rotorGroup.add(pock);
      }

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

    const panGeo = trackGeo(new THREE.BoxGeometry(R * 2.1, 0.065, engineLen * 0.85));
    const panMesh = new THREE.Mesh(panGeo, pal.oilPan);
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
    // SCULPTED PISTON ENGINE ASSEMBLY (I1..I6, V6..V16, F4, F6, W16)
    // =========================================================================
    const deckHeight = crankR + rodL + boreM * 0.42;
    const headHeight =
      config.valvetrain.headType === 'ohv_pushrod' ? 0.075 : 0.115;

    const sumpWidth = Math.max(0.18, boreM * (specs.bankCount > 1 ? 2.5 : 1.7));
    const sumpHeight = crankR + 0.09;
    const panGeo = trackGeo(new THREE.BoxGeometry(sumpWidth, sumpHeight, engineLen * 0.92));
    const panMesh = new THREE.Mesh(panGeo, pal.oilPan);
    panMesh.position.set(0, -(crankR + sumpHeight * 0.45), midZ);
    root.add(panMesh);
    panMeshes.push(panMesh);
    cutawayFrontMeshes.push(panMesh);

    const bankMap = new Map<number, typeof specs.cylinders>();
    for (const c of specs.cylinders) {
      const list = bankMap.get(c.bankIndex) ?? [];
      list.push(c);
      bankMap.set(c.bankIndex, list);
    }

    // Shared Sculpted Internals Geometries
    const pistonH = Math.max(0.036, boreM * 0.52);
    const pistonGeo = trackGeo(
      new THREE.CylinderGeometry(boreM * 0.46, boreM * 0.45, pistonH, 24)
    );
    const domeFactor = Math.max(0.002, ((config.architecture.compressionRatio - 7.5) / 7) * 0.012);
    const crownDomeGeo = trackGeo(
      new THREE.CylinderGeometry(boreM * 0.28, boreM * 0.43, domeFactor, 20)
    );
    const wristPinGeo = trackGeo(
      new THREE.CylinderGeometry(0.0085, 0.0085, boreM * 0.78, 12)
    );
    wristPinGeo.rotateZ(Math.PI / 2);

    const ringGeo = trackGeo(
      new THREE.TorusGeometry(boreM * 0.462, 0.0022, 6, 22)
    );
    ringGeo.rotateX(Math.PI / 2);

    // Sculpted H-Beam Connecting Rod parts
    const rodWebGeo = trackGeo(new THREE.BoxGeometry(0.006, rodL * 0.84, 0.015));
    const rodFlangeGeo = trackGeo(new THREE.BoxGeometry(0.004, rodL * 0.84, 0.02));
    const rodSmallEndGeo = trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.022, 14));
    rodSmallEndGeo.rotateX(Math.PI / 2);
    const rodBigEndGeo = trackGeo(new THREE.CylinderGeometry(0.023, 0.023, 0.024, 18));
    rodBigEndGeo.rotateX(Math.PI / 2);
    const rodBoltGeo = trackGeo(new THREE.CylinderGeometry(0.0032, 0.0032, 0.024, 6));

    const valveGeo = trackGeo(new THREE.CylinderGeometry(0.0045, 0.013, 0.056, 12));
    const springHeight = 0.034;
    const springGeo = trackGeo(createHelicalSpringGeometry(0.011, 0.0021, springHeight, 3.5));

    const brokenRodArmGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.09, 0.018));
    const scorchGeo = trackGeo(new THREE.CylinderGeometry(boreM * 0.42, boreM * 0.36, 0.012, 10));
    scorchGeo.rotateZ(Math.PI / 2);

    // Teardrop Crankshaft Counterweights & Crankpins
    const pinGeo = trackGeo(new THREE.CylinderGeometry(0.019, 0.019, 0.028, 16));
    pinGeo.rotateX(Math.PI / 2);
    const cwGeo = trackGeo(createTeardropCounterweightGeometry(crankR));

    for (const c of specs.cylinders) {
      const throwRad = (c.crankThrowDeg * Math.PI) / 180;
      const pinX = crankR * Math.sin(throwRad);
      const pinY = crankR * Math.cos(throwRad);

      const pin = new THREE.Mesh(pinGeo, pal.steelMachined);
      pin.position.set(pinX, pinY, c.zOffset);
      crankGroup.add(pin);

      for (const sideZ of [-0.019, 0.019]) {
        const cw = new THREE.Mesh(cwGeo, pal.steelDarkForged);
        cw.position.set(0, 0, c.zOffset + sideZ);
        cw.rotation.z = -throwRad;
        crankGroup.add(cw);
      }
    }

    const coilGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.024, 0.038));
    const coilTopGeo = trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.014, 10));
    const injectorGeo = trackGeo(new THREE.CylinderGeometry(0.007, 0.006, 0.034, 10));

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

      // Reinforcing Cast Block Ribs on exterior sides
      const ribGeo = trackGeo(new THREE.BoxGeometry(blockW + 0.012, 0.012, bankLen * 0.94));
      const rib = new THREE.Mesh(ribGeo, pal.block);
      rib.position.set(0, blockLowerY + blockH * 0.25, bankCenterZ);
      bankGroup.add(rib);
      blockMeshes.push(rib);

      // Cylinder Head & Carbon Valve Cover
      const headW = boreM * 1.48;
      const headGeo = trackGeo(new THREE.BoxGeometry(headW, headHeight, bankLen));
      const headMesh = new THREE.Mesh(headGeo, pal.head);
      headMesh.position.set(0, deckHeight + headHeight * 0.5, bankCenterZ);
      bankGroup.add(headMesh);
      headMeshes.push(headMesh);
      cutawayFrontMeshes.push(headMesh);

      const vcGeo = trackGeo(new THREE.BoxGeometry(headW * 0.9, 0.046, bankLen * 0.96));
      const vcMesh = new THREE.Mesh(vcGeo, pal.valveCover);
      vcMesh.position.set(0, deckHeight + headHeight + 0.023, bankCenterZ);
      bankGroup.add(vcMesh);
      coverMeshes.push(vcMesh);
      cutawayFrontMeshes.push(vcMesh);

      // Anodized Billet Fuel Rail + Injectors along bank intake side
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

      const railGeo = trackGeo(new THREE.BoxGeometry(0.018, 0.018, bankLen * 0.9));
      const fuelRail = new THREE.Mesh(railGeo, pal.anodizedRed);
      fuelRail.position.set(
        intakeLocalX * 0.85,
        deckHeight + headHeight * 0.9,
        bankCenterZ
      );
      bankGroup.add(fuelRail);

      // Camshafts & Cam Gears inside head
      const camOffsetsX =
        config.valvetrain.headType === 'dohc'
          ? [-headW * 0.24, headW * 0.24]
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

        const lobeGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.036, 0.014));
        for (const c of bankCyls) {
          const lobe = new THREE.Mesh(lobeGeo, pal.steelDarkForged);
          lobe.position.set(0, 0.006, c.zOffset - bankCenterZ);
          lobe.rotation.z = (c.firingPhaseDeg * Math.PI) / 360;
          camMesh.add(lobe);
        }

        const gearGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.016, 20));
        gearGeo.rotateX(Math.PI / 2);
        const camGear = new THREE.Mesh(gearGeo, pal.anodizedBlue);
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

      for (const c of bankCyls) {
        const cx = c.xOffset - avgX;

        // Bore cylinder liner
        const sleeveGeo = trackGeo(
          new THREE.CylinderGeometry(boreM * 0.49, boreM * 0.49, crankR * 2.2, 20, 1, true)
        );
        const sleeveMat = new THREE.MeshStandardMaterial({
          color: 0x334155,
          roughness: 0.38,
          metalness: 0.86,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
        });
        extraMaterialsToDispose.push(sleeveMat);
        const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
        sleeve.position.set(cx, deckHeight - crankR * 1.15, c.zOffset);
        bankGroup.add(sleeve);

        // Ignition coil pack on valve cover + Fuel injector on intake runner
        const coil = new THREE.Mesh(coilGeo, pal.coilPack);
        coil.position.set(cx, deckHeight + headHeight + 0.052, c.zOffset);
        bankGroup.add(coil);
        const coilTop = new THREE.Mesh(coilTopGeo, pal.anodizedRed);
        coilTop.position.set(cx, deckHeight + headHeight + 0.068, c.zOffset);
        bankGroup.add(coilTop);

        const inj = new THREE.Mesh(injectorGeo, pal.anodizedBlue);
        inj.position.set(intakeLocalX * 0.78, deckHeight + headHeight * 0.72, c.zOffset);
        inj.rotation.z = intakeLocalDirX * 0.35;
        bankGroup.add(inj);

        // Sculpted Piston + Dome + Wrist Pin + 3 Rings
        const pistonGroup = new THREE.Group();
        pistonGroup.add(new THREE.Mesh(pistonGeo, pal.pistonAlum));
        const dome = new THREE.Mesh(crownDomeGeo, pal.pistonAlum);
        dome.position.y = pistonH * 0.5 + domeFactor * 0.5;
        pistonGroup.add(dome);
        pistonGroup.add(new THREE.Mesh(wristPinGeo, pal.steelMachined));
        for (let ri = 0; ri < 3; ri++) {
          const rMesh = new THREE.Mesh(
            ringGeo,
            ri === 2 ? pal.anodizedAmber : pal.steelDarkForged
          );
          rMesh.position.y = pistonH * (0.36 - ri * 0.11);
          pistonGroup.add(rMesh);
        }
        pistonGroup.position.set(cx, deckHeight - pistonH * 0.5, c.zOffset);
        bankGroup.add(pistonGroup);

        // Sculpted H-Beam Conrod + Bolted Big-End Cap
        const rodGroup = new THREE.Group();
        const web = new THREE.Mesh(rodWebGeo, pal.steelDarkForged);
        web.position.y = -rodL * 0.5;
        rodGroup.add(web);
        for (const fx of [-0.0055, 0.0055]) {
          const fl = new THREE.Mesh(rodFlangeGeo, pal.steelMachined);
          fl.position.set(fx, -rodL * 0.5, 0);
          rodGroup.add(fl);
        }
        rodGroup.add(new THREE.Mesh(rodSmallEndGeo, pal.brass));
        const bigEnd = new THREE.Mesh(rodBigEndGeo, pal.steelMachined);
        bigEnd.position.y = -rodL;
        rodGroup.add(bigEnd);
        for (const bx of [-0.017, 0.017]) {
          const bolt = new THREE.Mesh(rodBoltGeo, pal.anodizedAmber);
          bolt.position.set(bx, -rodL + 0.003, 0);
          rodGroup.add(bolt);
        }
        rodGroup.position.copy(pistonGroup.position);
        bankGroup.add(rodGroup);

        // Broken protruding rod + scorched block breach plate
        const brokenRodGroup = new THREE.Group();
        const bArm = new THREE.Mesh(brokenRodArmGeo, pal.anodizedRed);
        bArm.position.set(exhaustLocalX * 1.12, blockLowerY + blockH * 0.35, c.zOffset);
        bArm.rotation.z = exhaustLocalDirX * -0.95;
        brokenRodGroup.add(bArm);
        const scorch = new THREE.Mesh(scorchGeo, pal.scorchBreach);
        scorch.position.set(exhaustLocalX * 0.9, blockLowerY + blockH * 0.35, c.zOffset);
        brokenRodGroup.add(scorch);
        brokenRodGroup.visible = false;
        bankGroup.add(brokenRodGroup);

        // Valves + Real Helical Coil Springs
        const valves: THREE.Mesh[] = [];
        const springs: THREE.Mesh[] = [];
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
          vm.position.set(cx + vx, valveBaseY, c.zOffset + vz);
          bankGroup.add(vm);
          valves.push(vm);

          const sp = new THREE.Mesh(springGeo, pal.anodizedAmber);
          sp.position.set(cx + vx, valveBaseY + 0.002, c.zOffset + vz);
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
        ph.springs[v].scale.y = Math.max(0.55, 1 - lift * 28);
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
