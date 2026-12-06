import * as THREE from 'three';
import type { BlockMaterial, ValveCoverFinish } from '../engine/types';
import type { BrandBadgeKey, ProceduralTextureSet } from './textures';

export interface MaterialPalette {
  block: THREE.MeshStandardMaterial;
  blockXray: THREE.MeshPhysicalMaterial;
  head: THREE.MeshStandardMaterial;
  headXray: THREE.MeshPhysicalMaterial;
  valveCover: THREE.MeshStandardMaterial;
  valveCoverXray: THREE.MeshPhysicalMaterial;
  timingCover: THREE.MeshStandardMaterial;
  timingCoverXray: THREE.MeshPhysicalMaterial;
  oilPan: THREE.MeshStandardMaterial;
  oilPanXray: THREE.MeshPhysicalMaterial;
  steelMachined: THREE.MeshStandardMaterial;
  steelDarkForged: THREE.MeshStandardMaterial;
  gunmetalGear: THREE.MeshStandardMaterial;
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
  mufflerCarbon: THREE.MeshStandardMaterial;
  mufflerStainless: THREE.MeshStandardMaterial;
  mufflerRawTi: THREE.MeshStandardMaterial;
  mufflerOemSteel: THREE.MeshStandardMaterial;
  mufflerBadgeMats: Record<BrandBadgeKey, THREE.MeshStandardMaterial>;
  knCottonFilter: THREE.MeshStandardMaterial;
  turboCompressor: THREE.MeshStandardMaterial;
  turboCompressorXray: THREE.MeshPhysicalMaterial;
  turboTurbine: THREE.MeshStandardMaterial;
  turboPlaqueMat: THREE.MeshStandardMaterial;
  dynoFrame: THREE.MeshStandardMaterial;
  dynoDrum: THREE.MeshStandardMaterial;
  dynoCaliperRed: THREE.MeshStandardMaterial;
  caliperBadgeMat: THREE.MeshStandardMaterial;
  braidedLine: THREE.MeshStandardMaterial;
  siliconeCoupler: THREE.MeshStandardMaterial;
  coilPack: THREE.MeshStandardMaterial;
  scorchBreach: THREE.MeshStandardMaterial;
  rubberCapBlack: THREE.MeshStandardMaterial;
  castTankAlloy: THREE.MeshStandardMaterial;
  thermalMaterials: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

export function createMaterialPalette(
  blockMatType: BlockMaterial,
  valveCoverFinish: ValveCoverFinish,
  textures: ProceduralTextureSet
): MaterialPalette {
  const blockColor =
    blockMatType === 'cast_iron'
      ? 0x2c3038
      : blockMatType === 'billet_aluminum'
        ? 0x949eae
        : 0x6c7584;
  const blockRough =
    blockMatType === 'cast_iron' ? 0.72 : blockMatType === 'billet_aluminum' ? 0.28 : 0.44;
  const blockMetal = blockMatType === 'cast_iron' ? 0.65 : 0.86;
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

  const vcProps: THREE.MeshStandardMaterialParameters =
    valveCoverFinish === 'crinkle_red'
      ? {
          color: 0xa91d24,
          bumpMap: textures.crinkleCoatBump,
          bumpScale: 0.004,
          roughness: 0.76,
          metalness: 0.12,
        }
      : valveCoverFinish === 'spoon_yellow'
        ? {
            color: 0xd4a216,
            bumpMap: textures.crinkleCoatBump,
            bumpScale: 0.0038,
            roughness: 0.64,
            metalness: 0.16,
          }
        : valveCoverFinish === 'matte_black'
          ? {
              color: 0x1c2028,
              bumpMap: textures.crinkleCoatBump,
              bumpScale: 0.004,
              roughness: 0.78,
              metalness: 0.18,
            }
          : valveCoverFinish === 'billet_silver'
            ? {
                color: 0x9ea8b6,
                bumpMap: textures.billetSwirlBump,
                bumpScale: 0.0022,
                roughness: 0.28,
                metalness: 0.9,
              }
            : valveCoverFinish === 'wrinkle_blue'
              ? {
                  color: 0x1d4d8f,
                  bumpMap: textures.crinkleCoatBump,
                  bumpScale: 0.0038,
                  roughness: 0.72,
                  metalness: 0.15,
                }
              : {
                  map: textures.carbonAlbedo,
                  bumpMap: textures.carbonBump,
                  bumpScale: 0.0028,
                  roughness: 0.28,
                  metalness: 0.34,
                };

  const valveCover =
    valveCoverFinish === 'carbon_weave'
      ? new THREE.MeshPhysicalMaterial({
          ...vcProps,
          clearcoat: 0.45,
          clearcoatRoughness: 0.28,
        })
      : new THREE.MeshStandardMaterial(vcProps);

  const valveCoverXray = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.14,
    roughness: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const timingCover = new THREE.MeshStandardMaterial({
    color: 0x76808f,
    roughness: 0.4,
    metalness: 0.82,
    bumpMap: textures.castMetalBump,
    bumpScale: 0.0032,
  });

  const timingCoverXray = new THREE.MeshPhysicalMaterial({
    color: 0x93c5fd,
    transparent: true,
    opacity: 0.15,
    roughness: 0.16,
    metalness: 0.1,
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

  const gunmetalGear = new THREE.MeshStandardMaterial({
    color: 0x3b4656,
    roughness: 0.3,
    metalness: 0.88,
    bumpMap: textures.billetSwirlBump,
    bumpScale: 0.0012,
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
    color: 0xaeb8c5,
    roughness: 0.25,
    metalness: 0.9,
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
    roughness: 0.22,
    metalness: 0.92,
  });

  const mufflerCarbon = new THREE.MeshPhysicalMaterial({
    map: textures.carbonAlbedo,
    bumpMap: textures.carbonBump,
    bumpScale: 0.003,
    roughness: 0.26,
    metalness: 0.34,
    clearcoat: 0.45,
    clearcoatRoughness: 0.28,
  });

  const mufflerStainless = new THREE.MeshStandardMaterial({
    color: 0xb6c0cc,
    roughness: 0.2,
    metalness: 0.93,
  });

  const mufflerRawTi = new THREE.MeshStandardMaterial({
    color: 0xa79c8e,
    roughness: 0.32,
    metalness: 0.9,
    bumpMap: textures.billetSwirlBump,
    bumpScale: 0.001,
  });

  const mufflerOemSteel = new THREE.MeshStandardMaterial({
    color: 0x5c6470,
    roughness: 0.62,
    metalness: 0.76,
    bumpMap: textures.castMetalBump,
    bumpScale: 0.0025,
  });

  const makeBadgeMat = (key: BrandBadgeKey): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({
      map: textures.mufflerBadges[key],
      roughness: 0.34,
      metalness: 0.58,
    });

  const mufflerBadgeMats: Record<BrandBadgeKey, THREE.MeshStandardMaterial> = {
    akrapovic: makeBadgeMat('akrapovic'),
    hks: makeBadgeMat('hks'),
    tomei: makeBadgeMat('tomei'),
    yoshimura: makeBadgeMat('yoshimura'),
    borla: makeBadgeMat('borla'),
  };

  const knCottonFilter = new THREE.MeshStandardMaterial({
    map: textures.knFilterAlbedo,
    bumpMap: textures.knFilterBump,
    bumpScale: 0.0055,
    roughness: 0.86,
    metalness: 0.08,
  });

  const turboCompressor = new THREE.MeshStandardMaterial({
    color: 0xb8c2cf,
    roughness: 0.26,
    metalness: 0.9,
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

  const dynoCaliperRed = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.34,
    metalness: 0.32,
  });

  const turboPlaqueMat = new THREE.MeshStandardMaterial({
    map: textures.turboPlaqueAlbedo,
    roughness: 0.35,
    metalness: 0.65,
  });

  const caliperBadgeMat = new THREE.MeshStandardMaterial({
    map: textures.caliperBadgeAlbedo,
    roughness: 0.36,
    metalness: 0.25,
  });

  const braidedLine = new THREE.MeshStandardMaterial({
    color: 0xb0bac8,
    roughness: 0.38,
    metalness: 0.92,
    bumpMap: textures.carbonBump,
    bumpScale: 0.003,
  });

  const siliconeCoupler = new THREE.MeshStandardMaterial({
    color: 0x162944,
    roughness: 0.48,
    metalness: 0.06,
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

  const rubberCapBlack = new THREE.MeshStandardMaterial({
    color: 0x15181e,
    roughness: 0.85,
    metalness: 0.04,
  });

  const castTankAlloy = new THREE.MeshStandardMaterial({
    color: 0x9aa4b2,
    roughness: 0.34,
    metalness: 0.84,
    bumpMap: textures.castMetalBump,
    bumpScale: 0.0025,
  });

  const allMaterials: THREE.Material[] = [
    block,
    blockXray,
    head,
    headXray,
    valveCover,
    valveCoverXray,
    timingCover,
    timingCoverXray,
    oilPan,
    oilPanXray,
    steelMachined,
    steelDarkForged,
    gunmetalGear,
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
    mufflerCarbon,
    mufflerStainless,
    mufflerRawTi,
    mufflerOemSteel,
    mufflerBadgeMats.akrapovic,
    mufflerBadgeMats.hks,
    mufflerBadgeMats.tomei,
    mufflerBadgeMats.yoshimura,
    mufflerBadgeMats.borla,
    knCottonFilter,
    turboCompressor,
    turboCompressorXray,
    turboTurbine,
    turboPlaqueMat,
    dynoFrame,
    dynoDrum,
    dynoCaliperRed,
    caliperBadgeMat,
    braidedLine,
    siliconeCoupler,
    coilPack,
    scorchBreach,
    rubberCapBlack,
    castTankAlloy,
  ];

  return {
    block,
    blockXray,
    head,
    headXray,
    valveCover,
    valveCoverXray,
    timingCover,
    timingCoverXray,
    oilPan,
    oilPanXray,
    steelMachined,
    steelDarkForged,
    gunmetalGear,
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
    mufflerCarbon,
    mufflerStainless,
    mufflerRawTi,
    mufflerOemSteel,
    mufflerBadgeMats,
    knCottonFilter,
    turboCompressor,
    turboCompressorXray,
    turboTurbine,
    turboPlaqueMat,
    dynoFrame,
    dynoDrum,
    dynoCaliperRed,
    caliperBadgeMat,
    braidedLine,
    siliconeCoupler,
    coilPack,
    scorchBreach,
    rubberCapBlack,
    castTankAlloy,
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
