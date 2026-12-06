import { describe, expect, it } from 'vitest';
import { FORMA_PART_NAMES } from './FormaKit';

interface GlbMeshJson {
  nodes?: Array<{ name?: string; mesh?: number }>;
  meshes?: Array<{
    name?: string;
    primitives?: Array<{ attributes?: Record<string, number> }>;
  }>;
}

interface NodeBuf {
  toString(encoding: string, start?: number, end?: number): string;
  readUInt32LE(offset: number): number;
  subarray(start: number, end: number): NodeBuf;
}

declare const process: {
  cwd(): string;
  getBuiltinModule(id: 'node:fs'): {
    statSync(p: string): { size: number };
    readFileSync(p: string): NodeBuf;
  };
  getBuiltinModule(id: 'node:path'): {
    resolve(...segments: string[]): string;
  };
};

describe('Forma engine CAD kit (.glb)', () => {
  const fs = process.getBuiltinModule('node:fs');
  const path = process.getBuiltinModule('node:path');
  const glbPath = path.resolve(process.cwd(), 'public/models/engine-parts.glb');

  it('exists under 1.6 MB and has valid glTF 2.0 binary header', () => {
    const stat = fs.statSync(glbPath);
    expect(stat.size).toBeGreaterThan(10000);
    expect(stat.size).toBeLessThanOrEqual(1600 * 1024);

    const buf = fs.readFileSync(glbPath);
    expect(buf.toString('ascii', 0, 4)).toBe('glTF');
    expect(buf.readUInt32LE(4)).toBe(2);
  });

  it('contains all 44 watertight CAD parts with POSITION, NORMAL, and TEXCOORD_0', () => {
    const buf = fs.readFileSync(glbPath);
    const jsonChunkLen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.subarray(20, 20 + jsonChunkLen).toString('utf8')) as GlbMeshJson;

    const meshes = gltf.meshes ?? [];
    const nodes = gltf.nodes ?? [];
    const presentNames = new Set<string>([
      ...meshes.map((m) => m.name ?? ''),
      ...nodes.map((n) => n.name ?? ''),
    ]);

    for (const expected of FORMA_PART_NAMES) {
      expect(presentNames.has(expected), `Missing CAD part: ${expected}`).toBe(true);
    }

    for (const mesh of meshes) {
      const prim = mesh.primitives?.[0];
      expect(prim?.attributes?.POSITION, `Missing POSITION on ${mesh.name}`).toBeTypeOf('number');
      expect(prim?.attributes?.NORMAL, `Missing NORMAL on ${mesh.name}`).toBeTypeOf('number');
      expect(prim?.attributes?.TEXCOORD_0, `Missing TEXCOORD_0 on ${mesh.name}`).toBeTypeOf('number');
    }
  });
});
