import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const FORMA_PART_NAMES = [
  'piston_forged',
  'wrist_pin',
  'conrod_hbeam',
  'conrod_broken',
  'crank_web',
  'valve_poppet',
  'valve_spring',
  'cam_lobe',
  'cam_gear',
  'flywheel_ring',
  'block_bay',
  'head_bay',
  'valve_cover_bay',
  'timing_cover',
  'oil_pan',
  'bellhousing_adapter',
  'oil_filler_cap',
  'coil_pack',
  'fuel_injector',
  'fuel_regulator',
  'rotary_housing',
  'rotary_rotor',
  'rotary_plate',
  'turbo_volute',
  'turbo_chra',
  'turbo_impeller',
  'air_filter_cone',
  'air_filter_cap',
  'sc_blower_case',
  'sc_helical_rotor',
  'sc_snout_drive',
  'wastegate_bov',
  'intercooler_core',
  'intercooler_tanks',
  'intake_plenum',
  'throttle_body',
  'velocity_stack',
  'exhaust_flange',
  'exhaust_canister',
  'exhaust_tip',
  'exhaust_hanger_clamp',
  'muffler_akrapovic',
  'muffler_akrapovic_tip',
  'muffler_hks',
  'muffler_hks_tip',
  'muffler_tomei',
  'muffler_tomei_tip',
  'muffler_yoshimura',
  'muffler_yoshimura_tip',
  'muffler_borla',
  'muffler_borla_tips',
  'muffler_oem',
  'crank_pulley',
  'accessory_starter',
  'accessory_alternator',
  'oil_filter',
  'dyno_brake_drum',
  'dyno_caliper',
  'dyno_stand_foot',
  'engine_mount_bracket',
] as const;

export type FormaPartName = (typeof FORMA_PART_NAMES)[number];

export interface FormaPartKit {
  geometries: Readonly<Record<FormaPartName, THREE.BufferGeometry>>;
}

let kitPromise: Promise<FormaPartKit> | null = null;

const PARTS_BY_DESC_LENGTH = [...FORMA_PART_NAMES].sort((a, b) => b.length - a.length);

export function resolvePartKey(name: string): FormaPartName | null {
  for (const partName of PARTS_BY_DESC_LENGTH) {
    if (name === partName || name.startsWith(`${partName}_`) || name.startsWith(`${partName}.`)) {
      return partName;
    }
  }
  return null;
}

export function loadFormaKit(): Promise<FormaPartKit> {
  if (kitPromise) return kitPromise;

  const baseUrl = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const glbUrl = `${baseUrl}models/engine-parts.glb`;

  kitPromise = new Promise<FormaPartKit>((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      glbUrl,
      (gltf) => {
        const geometries: Partial<Record<FormaPartName, THREE.BufferGeometry>> = {};

        gltf.scene.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
          const candidate =
            resolvePartKey(obj.name) ??
            (obj.parent ? resolvePartKey(obj.parent.name) : null);
          if (candidate && !geometries[candidate]) {
            const geo = obj.geometry;
            geo.computeBoundingSphere();
            geometries[candidate] = geo;
          }
        });

        const missing = FORMA_PART_NAMES.filter((name) => !geometries[name]);
        if (missing.length > 0) {
          kitPromise = null;
          reject(
            new Error(`[FormaKit] Missing ${missing.length} CAD parts in ${glbUrl}: ${missing.join(', ')}`)
          );
          return;
        }

        resolve({
          geometries: geometries as Readonly<Record<FormaPartName, THREE.BufferGeometry>>,
        });
      },
      undefined,
      (err) => {
        kitPromise = null;
        reject(err instanceof Error ? err : new Error(`Failed loading ${glbUrl}`));
      }
    );
  });

  return kitPromise;
}

export function createKitMesh(
  kit: FormaPartKit,
  name: FormaPartName,
  material: THREE.Material,
  sx = 1,
  sy = 1,
  sz = 1
): THREE.Mesh {
  const mesh = new THREE.Mesh(kit.geometries[name], material);
  mesh.scale.set(sx, sy, sz);
  return mesh;
}
