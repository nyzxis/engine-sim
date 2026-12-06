import * as THREE from 'three';

export type BrandBadgeKey = 'akrapovic' | 'hks' | 'tomei' | 'yoshimura' | 'borla';

export interface ProceduralTextureSet {
  castMetalBump: THREE.CanvasTexture;
  billetSwirlBump: THREE.CanvasTexture;
  crinkleCoatBump: THREE.CanvasTexture;
  carbonAlbedo: THREE.CanvasTexture;
  carbonBump: THREE.CanvasTexture;
  intercoolerFinAlbedo: THREE.CanvasTexture;
  intercoolerFinBump: THREE.CanvasTexture;
  knFilterAlbedo: THREE.CanvasTexture;
  knFilterBump: THREE.CanvasTexture;
  titaniumHeatAlbedo: THREE.CanvasTexture;
  concreteFloorAlbedo: THREE.CanvasTexture;
  concreteFloorRough: THREE.CanvasTexture;
  mufflerBadges: Record<BrandBadgeKey, THREE.CanvasTexture>;
  turboPlaqueAlbedo: THREE.CanvasTexture;
  caliperBadgeAlbedo: THREE.CanvasTexture;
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

  // 2.5 High-frequency Powder-Coat Crinkle Bump (Type-R Red / Spoon / Matte Black)
  const [crinkleCanvas, crinkleCtx] = makeCanvas(256, 256);
  const crinkleImg = crinkleCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const idx = (y * 256 + x) * 4;
      const cellWave = Math.sin(x * 0.9) * Math.cos(y * 0.9) * 28;
      const grain = (Math.random() - 0.5) * 95;
      const v = Math.max(20, Math.min(240, Math.round(128 + cellWave + grain)));
      crinkleImg.data[idx] = v;
      crinkleImg.data[idx + 1] = v;
      crinkleImg.data[idx + 2] = v;
      crinkleImg.data[idx + 3] = 255;
    }
  }
  crinkleCtx.putImageData(crinkleImg, 0, 0);
  const crinkleCoatBump = wrapRepeat(new THREE.CanvasTexture(crinkleCanvas), 5, 5);

  // 2.6 K&N Oiled Dark-Crimson Pleated Cotton Filter Albedo & Bump
  const [knCanvas, knCtx] = makeCanvas(256, 256);
  const [knBCanvas, knBCtx] = makeCanvas(256, 256);
  for (let x = 0; x < 256; x += 8) {
    const g = knCtx.createLinearGradient(x, 0, x + 8, 0);
    g.addColorStop(0.0, '#2e080d');
    g.addColorStop(0.5, '#7c1823');
    g.addColorStop(1.0, '#27070b');
    knCtx.fillStyle = g;
    knCtx.fillRect(x, 0, 8, 256);

    const gb = knBCtx.createLinearGradient(x, 0, x + 8, 0);
    gb.addColorStop(0.0, '#303030');
    gb.addColorStop(0.5, '#ececec');
    gb.addColorStop(1.0, '#303030');
    knBCtx.fillStyle = gb;
    knBCtx.fillRect(x, 0, 8, 256);
  }
  knCtx.strokeStyle = 'rgba(22, 26, 32, 0.58)';
  knCtx.lineWidth = 1.5;
  for (let d = -256; d < 512; d += 12) {
    knCtx.beginPath();
    knCtx.moveTo(d, 0);
    knCtx.lineTo(d + 256, 256);
    knCtx.stroke();
    knCtx.beginPath();
    knCtx.moveTo(d + 256, 0);
    knCtx.lineTo(d, 256);
    knCtx.stroke();
  }
  const knFilterAlbedo = wrapRepeat(new THREE.CanvasTexture(knCanvas), 3, 2);
  knFilterAlbedo.colorSpace = THREE.SRGBColorSpace;
  const knFilterBump = wrapRepeat(new THREE.CanvasTexture(knBCanvas), 3, 2);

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

  // 6. Sealed Epoxy Concrete Dyno-Cell Floor Albedo & Roughness
  const [flCanvas, flCtx] = makeCanvas(512, 512);
  const [flRCanvas, flRCtx] = makeCanvas(512, 512);
  flCtx.fillStyle = '#11161d';
  flCtx.fillRect(0, 0, 512, 512);
  flRCtx.fillStyle = '#9e9e9e';
  flRCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 14 + Math.floor(Math.random() * 19);
    flCtx.fillStyle = `rgb(${shade},${shade + 3},${shade + 6})`;
    flCtx.fillRect(x, y, 2.5, 2.5);
    const r = 135 + Math.floor(Math.random() * 75);
    flRCtx.fillStyle = `rgb(${r},${r},${r})`;
    flRCtx.fillRect(x, y, 4, 4);
  }
  flCtx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
  flCtx.lineWidth = 3;
  flCtx.strokeRect(1.5, 1.5, 509, 509);
  flCtx.strokeStyle = 'rgba(245, 158, 11, 0.08)';
  flCtx.lineWidth = 1.5;
  flCtx.strokeRect(12, 12, 488, 488);
  const concreteFloorAlbedo = wrapRepeat(new THREE.CanvasTexture(flCanvas), 9, 9);
  concreteFloorAlbedo.colorSpace = THREE.SRGBColorSpace;
  const concreteFloorRough = wrapRepeat(new THREE.CanvasTexture(flRCanvas), 9, 9);

  // 6.5 Riveted Metallic Muffler Badges & Mechanical Nameplates (512x128)
  const makeBrandBadge = (brand: BrandBadgeKey): THREE.CanvasTexture => {
    const [c, ctx] = makeCanvas(512, 128);
    const grad = ctx.createLinearGradient(0, 0, 512, 128);
    if (brand === 'tomei') {
      grad.addColorStop(0, '#a3998b');
      grad.addColorStop(0.5, '#beb4a5');
      grad.addColorStop(1, '#8c8376');
    } else if (brand === 'borla') {
      grad.addColorStop(0, '#cbd5e1');
      grad.addColorStop(0.5, '#e2e8f0');
      grad.addColorStop(1, '#94a3b8');
    } else {
      grad.addColorStop(0, '#14171d');
      grad.addColorStop(0.5, '#222731');
      grad.addColorStop(1, '#111419');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 128);

    ctx.strokeStyle = brand === 'tomei' ? '#4b453d' : '#94a3b8';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 504, 120);

    for (const [rx, ry] of [
      [18, 18],
      [494, 18],
      [18, 110],
      [494, 110],
    ]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = '#cbd5e1';
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.textBaseline = 'middle';
    if (brand === 'akrapovic') {
      // Stylized red scorpion emblem + bold AKRAPOVIC wordmark
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(70, 64, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fef2f2';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(68, 66, 14, -Math.PI * 0.2, Math.PI * 1.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(84, 54);
      ctx.lineTo(94, 46);
      ctx.moveTo(82, 74);
      ctx.lineTo(94, 82);
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '900 44px sans-serif';
      ctx.fillText('AKRAPOVIC', 120, 56);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(120, 84, 355, 6);
      ctx.font = '700 18px sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('EVOLUTION TITANIUM', 120, 104);
    } else if (brand === 'hks') {
      // Classic HKS tri-stripe blocks + wordmark
      const cols = ['#38bdf8', '#a855f7', '#ef4444'];
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = cols[i];
        ctx.beginPath();
        ctx.moveTo(42 + i * 24, 96);
        ctx.lineTo(60 + i * 24, 96);
        ctx.lineTo(78 + i * 24, 32);
        ctx.lineTo(60 + i * 24, 32);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#f8fafc';
      ctx.font = '900 54px sans-serif';
      ctx.fillText('HKS', 132, 56);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '800 22px sans-serif';
      ctx.fillText('HI-POWER EXHAUST', 132, 98);
    } else if (brand === 'tomei') {
      ctx.fillStyle = '#18181b';
      ctx.font = '900 50px sans-serif';
      ctx.fillText('TOMEI', 48, 52);
      ctx.fillStyle = '#b45309';
      ctx.font = '900 26px sans-serif';
      ctx.fillText('EXPREME Ti  POWERED BY PASSION', 48, 96);
    } else if (brand === 'yoshimura') {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(36, 22, 440, 48);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 38px sans-serif';
      ctx.fillText('YOSHIMURA', 54, 48);
      ctx.fillStyle = '#facc15';
      ctx.font = '800 24px sans-serif';
      ctx.fillText('R-77 RACE SERIES', 54, 98);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 52px sans-serif';
      ctx.fillText('BORLA', 46, 54);
      ctx.fillStyle = '#dc2626';
      ctx.font = '900 32px sans-serif';
      ctx.fillText('ATAK', 260, 56);
      ctx.fillStyle = '#475569';
      ctx.font = '700 18px sans-serif';
      ctx.fillText('T-304 STAINLESS • POLYPHONIC', 46, 98);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  const mufflerBadges: Record<BrandBadgeKey, THREE.CanvasTexture> = {
    akrapovic: makeBrandBadge('akrapovic'),
    hks: makeBrandBadge('hks'),
    tomei: makeBrandBadge('tomei'),
    yoshimura: makeBrandBadge('yoshimura'),
    borla: makeBrandBadge('borla'),
  };

  // Garrett-style turbo plaque & Dyno caliper badge
  const [tpC, tpCtx] = makeCanvas(256, 64);
  tpCtx.fillStyle = '#cbd5e1';
  tpCtx.fillRect(0, 0, 256, 64);
  tpCtx.strokeStyle = '#334155';
  tpCtx.lineWidth = 4;
  tpCtx.strokeRect(2, 2, 252, 60);
  tpCtx.fillStyle = '#dc2626';
  tpCtx.fillRect(10, 10, 40, 44);
  tpCtx.fillStyle = '#f8fafc';
  tpCtx.font = '900 28px sans-serif';
  tpCtx.textBaseline = 'middle';
  tpCtx.fillText('G', 19, 34);
  tpCtx.fillStyle = '#0f172a';
  tpCtx.font = '900 24px sans-serif';
  tpCtx.fillText('GARRETT', 60, 34);
  const turboPlaqueAlbedo = new THREE.CanvasTexture(tpC);
  turboPlaqueAlbedo.colorSpace = THREE.SRGBColorSpace;
  turboPlaqueAlbedo.needsUpdate = true;

  const [cbC, cbCtx] = makeCanvas(256, 64);
  cbCtx.fillStyle = '#991b1b';
  cbCtx.fillRect(0, 0, 256, 64);
  cbCtx.fillStyle = '#ffffff';
  cbCtx.font = '900 30px sans-serif';
  cbCtx.textBaseline = 'middle';
  cbCtx.fillText('APEX DYNO', 36, 33);
  const caliperBadgeAlbedo = new THREE.CanvasTexture(cbC);
  caliperBadgeAlbedo.colorSpace = THREE.SRGBColorSpace;
  caliperBadgeAlbedo.needsUpdate = true;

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
    crinkleCoatBump,
    carbonAlbedo,
    carbonBump,
    intercoolerFinAlbedo,
    intercoolerFinBump,
    knFilterAlbedo,
    knFilterBump,
    titaniumHeatAlbedo,
    concreteFloorAlbedo,
    concreteFloorRough,
    mufflerBadges.akrapovic,
    mufflerBadges.hks,
    mufflerBadges.tomei,
    mufflerBadges.yoshimura,
    mufflerBadges.borla,
    turboPlaqueAlbedo,
    caliperBadgeAlbedo,
    softSmokeSprite,
    sparkSprite,
  ];

  return {
    castMetalBump,
    billetSwirlBump,
    crinkleCoatBump,
    carbonAlbedo,
    carbonBump,
    intercoolerFinAlbedo,
    intercoolerFinBump,
    knFilterAlbedo,
    knFilterBump,
    titaniumHeatAlbedo,
    concreteFloorAlbedo,
    concreteFloorRough,
    mufflerBadges,
    turboPlaqueAlbedo,
    caliperBadgeAlbedo,
    softSmokeSprite,
    sparkSprite,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}
