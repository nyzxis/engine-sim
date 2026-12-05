import * as THREE from 'three';
import type { BlockMaterial } from '../engine/types';

export interface MaterialPalette {
  block: THREE.MeshStandardMaterial;
  blockXray: THREE.MeshPhysicalMaterial;
  head: THREE.MeshStandardMaterial;
  headXray: THREE.MeshPhysicalMaterial;
  valveCover: THREE.MeshStandardMaterial;
  valveCoverXray: THREE.MeshPhysicalMaterial;
  oilPan: THREE.MeshStandardMaterial;
  oilPanXray: THREE.MeshPhysicalMaterial;
  steelMachined: THREE.MeshStandardMaterial;
  steelDarkForged: THREE.MeshStandardMaterial;
  pistonAlum: THREE.MeshStandardMaterial;
  rotorIron: THREE.MeshStandardMaterial;
  apexSeal: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  rubberBelt: THREE.MeshStandardMaterial;
  anodizedAmber: THREE.MeshStandardMaterial;
  anodizedBlue: THREE.MeshStandardMaterial;
  anodizedRed: THREE.MeshStandardMaterial;
  chromePipe: THREE.MeshStandardMaterial;
  intercoolerFin: THREE.MeshStandardMaterial;
  exhaustHeader: THREE.MeshStandardMaterial;
  exhaustPipe: THREE.MeshStandardMaterial;
  exhaustTitaniumTip: THREE.MeshStandardMaterial;
  turboCompressor: THREE.MeshStandardMaterial;
  turboCompressorXray: THREE.MeshPhysicalMaterial;
  turboTurbine: THREE.MeshStandardMaterial;
  dynoFrame: THREE.MeshStandardMaterial;
  dynoDrum: THREE.MeshStandardMaterial;
  thermalMaterials: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

export function createMaterialPalette(blockMatType: BlockMaterial): MaterialPalette {
  const blockColor =
    blockMatType === 'cast_iron'
      ? 0x2c3038
      : blockMatType === 'billet_aluminum'
        ? 0x9aa4b2
        : 0x6f7885;
  const blockRough = blockMatType === 'cast_iron' ? 0.72 : blockMatType === 'billet_aluminum' ? 0.28 : 0.44;
  const blockMetal = blockMatType === 'cast_iron' ? 0.65 : 0.86;

  const block = new THREE.MeshStandardMaterial({
    color: blockColor,
    roughness: blockRough,
    metalness: blockMetal,
  });

  const blockXray = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.16,
    roughness: 0.15,
    metalness: 0.1,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const head = new THREE.MeshStandardMaterial({
    color: 0x7c8594,
    roughness: 0.36,
    metalness: 0.82,
  });

  const headXray = new THREE.MeshPhysicalMaterial({
    color: 0x93c5fd,
    transparent: true,
    opacity: 0.16,
    roughness: 0.18,
    metalness: 0.1,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const valveCover = new THREE.MeshStandardMaterial({
    color: 0x1e2530,
    roughness: 0.42,
    metalness: 0.52,
  });

  const valveCoverXray = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.14,
    roughness: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const oilPan = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    roughness: 0.55,
    metalness: 0.6,
  });

  const oilPanXray = new THREE.MeshPhysicalMaterial({
    color: 0x64748b,
    transparent: true,
    opacity: 0.14,
    roughness: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const steelMachined = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.94,
  });

  const steelDarkForged = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.44,
    metalness: 0.88,
  });

  const pistonAlum = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.24,
    metalness: 0.92,
  });

  const rotorIron = new THREE.MeshStandardMaterial({
    color: 0x525d6d,
    roughness: 0.38,
    metalness: 0.85,
  });

  const apexSeal = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.25,
    metalness: 0.88,
  });

  const brass = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    roughness: 0.26,
    metalness: 0.9,
  });

  const rubberBelt = new THREE.MeshStandardMaterial({
    color: 0x111317,
    roughness: 0.88,
    metalness: 0.05,
  });

  const anodizedAmber = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.28,
    metalness: 0.85,
  });

  const anodizedBlue = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.26,
    metalness: 0.84,
  });

  const anodizedRed = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.28,
    metalness: 0.82,
  });

  const chromePipe = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    roughness: 0.18,
    metalness: 0.94,
  });

  const intercoolerFin = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.48,
    metalness: 0.82,
  });

  const exhaustHeader = new THREE.MeshStandardMaterial({
    color: 0x8f7a66,
    roughness: 0.34,
    metalness: 0.88,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
  });

  const exhaustPipe = new THREE.MeshStandardMaterial({
    color: 0x8b95a3,
    roughness: 0.32,
    metalness: 0.9,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
  });

  const exhaustTitaniumTip = new THREE.MeshStandardMaterial({
    color: 0x6366f1,
    roughness: 0.22,
    metalness: 0.94,
  });

  const turboCompressor = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.92,
  });

  const turboCompressorXray = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.2,
    roughness: 0.12,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const turboTurbine = new THREE.MeshStandardMaterial({
    color: 0x4b423c,
    roughness: 0.65,
    metalness: 0.72,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
  });

  const dynoFrame = new THREE.MeshStandardMaterial({
    color: 0x1e2633,
    roughness: 0.52,
    metalness: 0.72,
  });

  const dynoDrum = new THREE.MeshStandardMaterial({
    color: 0x263142,
    roughness: 0.38,
    metalness: 0.85,
  });

  const allMaterials: THREE.Material[] = [
    block,
    blockXray,
    head,
    headXray,
    valveCover,
    valveCoverXray,
    oilPan,
    oilPanXray,
    steelMachined,
    steelDarkForged,
    pistonAlum,
    rotorIron,
    apexSeal,
    brass,
    rubberBelt,
    anodizedAmber,
    anodizedBlue,
    anodizedRed,
    chromePipe,
    intercoolerFin,
    exhaustHeader,
    exhaustPipe,
    exhaustTitaniumTip,
    turboCompressor,
    turboCompressorXray,
    turboTurbine,
    dynoFrame,
    dynoDrum,
  ];

  return {
    block,
    blockXray,
    head,
    headXray,
    valveCover,
    valveCoverXray,
    oilPan,
    oilPanXray,
    steelMachined,
    steelDarkForged,
    pistonAlum,
    rotorIron,
    apexSeal,
    brass,
    rubberBelt,
    anodizedAmber,
    anodizedBlue,
    anodizedRed,
    chromePipe,
    intercoolerFin,
    exhaustHeader,
    exhaustPipe,
    exhaustTitaniumTip,
    turboCompressor,
    turboCompressorXray,
    turboTurbine,
    dynoFrame,
    dynoDrum,
    thermalMaterials: [exhaustHeader, turboTurbine],
    dispose: () => {
      for (const m of allMaterials) {
        m.dispose();
      }
    },
  };
}

const _glowColor = new THREE.Color();

export function updateThermalGlow(materials: THREE.MeshStandardMaterial[], egtC: number): void {
  // Headers/turbines visibly start glowing around 480C -> 1080C bright orange-yellow
  const norm = Math.max(0, Math.min(1, (egtC - 480) / 580));
  if (norm <= 0.005) {
    for (const mat of materials) {
      mat.emissiveIntensity = 0;
    }
    return;
  }

  // Blackbody ramp: dark cherry red -> bright orange -> yellow-white
  const r = Math.min(1, 0.55 + norm * 0.45);
  const g = Math.max(0, Math.pow(norm, 1.8) * 0.72);
  const b = Math.max(0, Math.pow(Math.max(0, norm - 0.55) / 0.45, 2) * 0.45);
  _glowColor.setRGB(r, g, b);

  const intensity = Math.pow(norm, 1.45) * 3.1;
  for (let i = 0; i < materials.length; i++) {
    const mat = materials[i];
    mat.emissive.copy(_glowColor);
    mat.emissiveIntensity = i === 1 ? intensity * 1.15 : intensity;
  }
}
