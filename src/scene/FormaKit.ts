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
  'coil_pack',
  'fuel_injector',
  'rotary_housing',
  'rotary_rotor',
  'rotary_plate',
  'turbo_volute',
  'turbo_chra',
  'turbo_impeller',
  'air_filter_cone',
  'sc_blower_case',
  'sc_helical_rotor',
  'wastegate_bov',
  'intercooler_core',
  'intake_plenum',
  'velocity_stack',
  'exhaust_flange',
  'exhaust_canister',
  'exhaust_tip',
  'muffler_akrapovic',
  'muffler_hks',
  'muffler_tomei',
  'muffler_yoshimura',
  'muffler_borla',
  'muffler_oem',
  'crank_pulley',
  'accessory_starter',
  'accessory_alternator',
  'oil_filter',
  'dyno_brake_drum',
] as const;

export type FormaPartName = (typeof FORMA_PART_NAMES)[number];

export interface FormaPartKit {
  geometries: Readonly<Record<FormaPartName, THREE.BufferGeometry>>;
}

let kitPromise: Promise<FormaPartKit> | null = null;

function resolvePartKey(name: string): FormaPartName | null {
  for (const partName of FORMA_PART_NAMES) {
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
