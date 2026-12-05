import * as THREE from 'three';
import type { BlockMaterial } from '../engine/types';
import type { ProceduralTextureSet } from './textures';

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
  braidedLine: THREE.MeshStandardMaterial;
  siliconeCoupler: THREE.MeshStandardMaterial;
  coilPack: THREE.MeshStandardMaterial;
  scorchBreach: THREE.MeshStandardMaterial;
  thermalMaterials: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

export function createMaterialPalette(
  blockMatType: BlockMaterial,
  textures: ProceduralTextureSet
): MaterialPalette {
  const blockColor =
    blockMatType === 'cast_iron'
      ? 0x2c3038
      : blockMatType === 'billet_aluminum'
        ? 0xa1aab8
        : 0x737d8c;
  const blockRough =
    blockMatType === 'cast_iron' ? 0.72 : blockMatType === 'billet_aluminum' ? 0.25 : 0.42;
  const blockMetal = blockMatType === 'cast_iron' ? 0.65 : 0.88;
  const isBillet = blockMatType === 'billet_aluminum';

  const block = new THREE.MeshStandardMaterial({
    color: blockColor,
    roughness: blockRough,
    metalness: blockMetal,
    bumpMap: isBillet ? textures.billetSwirlBump : textures.castMetalBump,
    bumpScale: isBillet ? 0.0022 : 0.0045,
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
    color: 0x828c9c,
    roughness: 0.34,
    metalness: 0.84,
    bumpMap: textures.castMetalBump,
    bumpScale: 0.003,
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
    map: textures.carbonAlbedo,
    bumpMap: textures.carbonBump,
    bumpScale: 0.0028,
    roughness: 0.32,
    metalness: 0.36,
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
    color: 0x1a1f28,
    roughness: 0.52,
    metalness: 0.64,
    bumpMap: textures.castMetalBump,
    bumpScale: 0.0025,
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
    color: 0xd1dae6,
    roughness: 0.2,
    metalness: 0.95,
    bumpMap: textures.billetSwirlBump,
    bumpScale: 0.001,
  });

  const steelDarkForged = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.42,
    metalness: 0.88,
    bumpMap: textures.castMetalBump,
    bumpScale: 0.002,
  });

  const pistonAlum = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.22,
    metalness: 0.92,
    bumpMap: textures.billetSwirlBump,
    bumpScale: 0.0012,
  });

  const rotorIron = new THREE.MeshStandardMaterial({
    color: 0x525d6d,
    roughness: 0.36,
    metalness: 0.86,
    bumpMap: textures.castMetalBump,
    bumpScale: 0.0025,
  });

  const apexSeal = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.22,
    metalness: 0.9,
  });

  const brass = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    roughness: 0.25,
    metalness: 0.9,
  });

  const rubberBelt = new THREE.MeshStandardMaterial({
    color: 0x111317,
    roughness: 0.9,
    metalness: 0.04,
  });

  const anodizedAmber = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.26,
    metalness: 0.86,
  });

  const anodizedBlue = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.24,
    metalness: 0.86,
  });

  const anodizedRed = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.26,
    metalness: 0.84,
  });

  const chromePipe = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    roughness: 0.16,
    metalness: 0.95,
  });

  const intercoolerFin = new THREE.MeshStandardMaterial({
    map: textures.intercoolerFinAlbedo,
    bumpMap: textures.intercoolerFinBump,
    bumpScale: 0.0048,
    roughness: 0.42,
    metalness: 0.84,
  });

  const exhaustHeader = new THREE.MeshStandardMaterial({
    color: 0x9c846c,
    roughness: 0.32,
    metalness: 0.88,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
  });

  const exhaustPipe = new THREE.MeshStandardMaterial({
    color: 0x8b95a3,
    roughness: 0.3,
    metalness: 0.9,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0,
  });

  const exhaustTitaniumTip = new THREE.MeshStandardMaterial({
    map: textures.titaniumHeatAlbedo,
    roughness: 0.2,
    metalness: 0.92,
  });

  const turboCompressor = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.92,
    bumpMap: textures.castMetalBump,
    bumpScale: 0.0018,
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
    color: 0x52453d,
    roughness: 0.64,
    metalness: 0.74,
    bumpMap: textures.castMetalBump,
    bumpScale: 0.0045,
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
    roughness: 0.36,
    metalness: 0.86,
  });

  const braidedLine = new THREE.MeshStandardMaterial({
    color: 0xb0bac8,
    roughness: 0.38,
    metalness: 0.92,
    bumpMap: textures.carbonBump,
    bumpScale: 0.003,
  });

  const siliconeCoupler = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.26,
    metalness: 0.08,
  });

  const coilPack = new THREE.MeshStandardMaterial({
    color: 0x171b22,
    roughness: 0.6,
    metalness: 0.22,
  });

  const scorchBreach = new THREE.MeshStandardMaterial({
    color: 0x09090b,
    roughness: 0.95,
    metalness: 0.15,
    emissive: new THREE.Color(0x451a03),
    emissiveIntensity: 0.35,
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
    braidedLine,
    siliconeCoupler,
    coilPack,
    scorchBreach,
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
    braidedLine,
    siliconeCoupler,
    coilPack,
    scorchBreach,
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
  const norm = Math.max(0, Math.min(1, (egtC - 470) / 570));
  if (norm <= 0.005) {
    for (const mat of materials) {
      mat.emissiveIntensity = 0;
    }
    return;
  }

  // HDR blackbody ramp pushing > 1.0 luminance cleanly into UnrealBloomPass
  const r = Math.min(1, 0.6 + norm * 0.4);
  const g = Math.max(0, Math.pow(norm, 1.75) * 0.78);
  const b = Math.max(0, Math.pow(Math.max(0, norm - 0.55) / 0.45, 2) * 0.48);
  _glowColor.setRGB(r, g, b);

  const intensity = Math.pow(norm, 1.4) * 3.6;
  for (let i = 0; i < materials.length; i++) {
    const mat = materials[i];
    mat.emissive.copy(_glowColor);
    mat.emissiveIntensity = i === 1 ? intensity * 1.2 : intensity;
  }
}
