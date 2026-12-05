import * as THREE from 'three';

export interface ProceduralTextureSet {
  castMetalBump: THREE.CanvasTexture;
  billetSwirlBump: THREE.CanvasTexture;
  carbonAlbedo: THREE.CanvasTexture;
  carbonBump: THREE.CanvasTexture;
  intercoolerFinAlbedo: THREE.CanvasTexture;
  intercoolerFinBump: THREE.CanvasTexture;
  titaniumHeatAlbedo: THREE.CanvasTexture;
  concreteFloorAlbedo: THREE.CanvasTexture;
  concreteFloorRough: THREE.CanvasTexture;
  softSmokeSprite: THREE.CanvasTexture;
  sparkSprite: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function wrapRepeat(tex: THREE.CanvasTexture, rx: number, ry: number): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(): ProceduralTextureSet {
  // 1. Sand-cast aluminum/iron pitted grain bump map
  const [castCanvas, castCtx] = makeCanvas(256, 256);
  const castImg = castCtx.createImageData(256, 256);
  for (let i = 0; i < castImg.data.length; i += 4) {
    const v = 112 + Math.floor((Math.random() - 0.5) * 64);
    castImg.data[i] = v;
    castImg.data[i + 1] = v;
    castImg.data[i + 2] = v;
    castImg.data[i + 3] = 255;
  }
  castCtx.putImageData(castImg, 0, 0);
  const castMetalBump = wrapRepeat(new THREE.CanvasTexture(castCanvas), 3, 3);

  // 2. CNC Billet Machined Swirl / Toolpath bump map
  const [billetCanvas, billetCtx] = makeCanvas(256, 256);
  billetCtx.fillStyle = '#808080';
  billetCtx.fillRect(0, 0, 256, 256);
  billetCtx.strokeStyle = 'rgba(255,255,255,0.16)';
  billetCtx.lineWidth = 1;
  for (let y = 0; y < 256; y += 3) {
    billetCtx.beginPath();
    billetCtx.moveTo(0, y);
    billetCtx.lineTo(256, y);
    billetCtx.stroke();
  }
  for (let x = -64; x < 320; x += 48) {
    for (let y = -64; y < 320; y += 48) {
      billetCtx.beginPath();
      billetCtx.arc(x, y, 22, 0, Math.PI * 2);
      billetCtx.strokeStyle = 'rgba(200,200,200,0.09)';
      billetCtx.stroke();
    }
  }
  const billetSwirlBump = wrapRepeat(new THREE.CanvasTexture(billetCanvas), 4, 4);

  // 3. Woven 2x2 Carbon Fiber Albedo & Bump
  const [carbCanvas, carbCtx] = makeCanvas(64, 64);
  const [carbBCanvas, carbBCtx] = makeCanvas(64, 64);
  const cell = 8;
  for (let y = 0; y < 64; y += cell) {
    for (let x = 0; x < 64; x += cell) {
      const diag = ((x / cell + y / cell) % 2) === 0;
      const g = carbCtx.createLinearGradient(
        x,
        y,
        diag ? x + cell : x,
        diag ? y : y + cell
      );
      g.addColorStop(0, '#0f1218');
      g.addColorStop(0.5, '#2b323f');
      g.addColorStop(1, '#11151d');
      carbCtx.fillStyle = g;
      carbCtx.fillRect(x, y, cell, cell);

      carbBCtx.fillStyle = diag ? '#b8b8b8' : '#585858';
      carbBCtx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
    }
  }
  const carbonAlbedo = wrapRepeat(new THREE.CanvasTexture(carbCanvas), 6, 6);
  carbonAlbedo.colorSpace = THREE.SRGBColorSpace;
  const carbonBump = wrapRepeat(new THREE.CanvasTexture(carbBCanvas), 6, 6);

  // 4. Intercooler Core Fin Albedo & Bump
  const [icCanvas, icCtx] = makeCanvas(256, 256);
  const [icBCanvas, icBCtx] = makeCanvas(256, 256);
  icCtx.fillStyle = '#475569';
  icCtx.fillRect(0, 0, 256, 256);
  icBCtx.fillStyle = '#202020';
  icBCtx.fillRect(0, 0, 256, 256);
  // Horizontal charge rows
  for (let y = 0; y < 256; y += 16) {
    icCtx.fillStyle = '#cbd5e1';
    icCtx.fillRect(0, y, 256, 5);
    icBCtx.fillStyle = '#f0f0f0';
    icBCtx.fillRect(0, y, 256, 5);
    // Zigzag louver cooling fins between bars
    icCtx.strokeStyle = '#94a3b8';
    icCtx.lineWidth = 1.5;
    icCtx.beginPath();
    for (let x = 0; x <= 256; x += 6) {
      icCtx.lineTo(x, y + 6 + ((x / 6) % 2 === 0 ? 0 : 9));
    }
    icCtx.stroke();
  }
  const intercoolerFinAlbedo = wrapRepeat(new THREE.CanvasTexture(icCanvas), 3, 2);
  intercoolerFinAlbedo.colorSpace = THREE.SRGBColorSpace;
  const intercoolerFinBump = wrapRepeat(new THREE.CanvasTexture(icBCanvas), 3, 2);

  // 5. Burnt Titanium Heat-Tinted Exhaust Band Texture
  const [tiCanvas, tiCtx] = makeCanvas(256, 64);
  const tiGrad = tiCtx.createLinearGradient(0, 0, 256, 0);
  tiGrad.addColorStop(0.0, '#94a3b8');
  tiGrad.addColorStop(0.28, '#a89f91');
  tiGrad.addColorStop(0.48, '#d97706');
  tiGrad.addColorStop(0.68, '#7c3aed');
  tiGrad.addColorStop(0.86, '#2563eb');
  tiGrad.addColorStop(1.0, '#1e3a8a');
  tiCtx.fillStyle = tiGrad;
  tiCtx.fillRect(0, 0, 256, 64);
  tiCtx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let y = 0; y < 64; y += 2) {
    tiCtx.fillRect(0, y, 256, 1);
  }
  const titaniumHeatAlbedo = new THREE.CanvasTexture(tiCanvas);
  titaniumHeatAlbedo.colorSpace = THREE.SRGBColorSpace;
  titaniumHeatAlbedo.needsUpdate = true;

  // 6. Sealed Dyno-Cell Concrete Floor Albedo & Roughness
  const [flCanvas, flCtx] = makeCanvas(512, 512);
  const [flRCanvas, flRCtx] = makeCanvas(512, 512);
  flCtx.fillStyle = '#0e131a';
  flCtx.fillRect(0, 0, 512, 512);
  flRCtx.fillStyle = '#999999';
  flRCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 12 + Math.floor(Math.random() * 18);
    flCtx.fillStyle = `rgb(${shade},${shade + 3},${shade + 7})`;
    flCtx.fillRect(x, y, 3, 3);
    const r = 130 + Math.floor(Math.random() * 65);
    flRCtx.fillStyle = `rgb(${r},${r},${r})`;
    flRCtx.fillRect(x, y, 4, 4);
  }
  // Subtle bay expansion seams
  flCtx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  flCtx.lineWidth = 2;
  flCtx.strokeRect(2, 2, 508, 508);
  const concreteFloorAlbedo = wrapRepeat(new THREE.CanvasTexture(flCanvas), 10, 10);
  concreteFloorAlbedo.colorSpace = THREE.SRGBColorSpace;
  const concreteFloorRough = wrapRepeat(new THREE.CanvasTexture(flRCanvas), 10, 10);

  // 7. Soft Volumetric Cloud Sprite Texture (multi-lobe organic puff)
  const [smCanvas, smCtx] = makeCanvas(128, 128);
  smCtx.clearRect(0, 0, 128, 128);
  const lobes = [
    [64, 64, 52, 0.48],
    [50, 58, 36, 0.34],
    [78, 60, 34, 0.32],
    [64, 46, 32, 0.28],
    [62, 78, 34, 0.28],
  ];
  for (const [cx, cy, rad, alpha] of lobes) {
    const g = smCtx.createRadialGradient(cx, cy, 2, cx, cy, rad);
    g.addColorStop(0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.5, `rgba(255,255,255,${alpha * 0.45})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    smCtx.fillStyle = g;
    smCtx.beginPath();
    smCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    smCtx.fill();
  }
  const softSmokeSprite = new THREE.CanvasTexture(smCanvas);
  softSmokeSprite.needsUpdate = true;

  // 8. Bright Radial Incandescent Spark / Flow Droplet Sprite
  const [spCanvas, spCtx] = makeCanvas(64, 64);
  const spG = spCtx.createRadialGradient(32, 32, 1, 32, 32, 30);
  spG.addColorStop(0, 'rgba(255,255,255,1)');
  spG.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  spG.addColorStop(0.6, 'rgba(255,255,255,0.22)');
  spG.addColorStop(1, 'rgba(255,255,255,0)');
  spCtx.fillStyle = spG;
  spCtx.fillRect(0, 0, 64, 64);
  const sparkSprite = new THREE.CanvasTexture(spCanvas);
  sparkSprite.needsUpdate = true;

  const all: THREE.Texture[] = [
    castMetalBump,
    billetSwirlBump,
    carbonAlbedo,
    carbonBump,
    intercoolerFinAlbedo,
    intercoolerFinBump,
    titaniumHeatAlbedo,
    concreteFloorAlbedo,
    concreteFloorRough,
    softSmokeSprite,
    sparkSprite,
  ];

  return {
    castMetalBump,
    billetSwirlBump,
    carbonAlbedo,
    carbonBump,
    intercoolerFinAlbedo,
    intercoolerFinBump,
    titaniumHeatAlbedo,
    concreteFloorAlbedo,
    concreteFloorRough,
    softSmokeSprite,
    sparkSprite,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}
