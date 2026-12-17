import * as THREE from 'three';

export interface ProceduralTexturePack {
  roadMap: THREE.CanvasTexture;
  roadRoughnessMap: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  hazardChevronMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  lightPoolMap: THREE.CanvasTexture;
  gantrySignMap: THREE.CanvasTexture;
  buildingFacades: Array<{
    map: THREE.CanvasTexture;
    emissiveMap: THREE.CanvasTexture;
  }>;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable');
  }
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function createRoadTextures(anisotropy: number): {
  roadMap: THREE.CanvasTexture;
  roadRoughnessMap: THREE.CanvasTexture;
} {
  const W = 512;
  const H = 512;
  const [canvas, ctx] = makeCanvas(W, H);
  const [roughCanvas, rCtx] = makeCanvas(W, H);

  // Deep rain-slicked urban asphalt base
  ctx.fillStyle = '#141821';
  ctx.fillRect(0, 0, W, H);

  // Subtle wet sheen variation across asphalt (0.28..0.68 roughness)
  rCtx.fillStyle = '#909090';
  rCtx.fillRect(0, 0, W, H);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Asphalt micro-aggregate grain + subtle wet reflection patches
  for (let i = 0; i < 8500; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const v = 16 + Math.floor(rand() * 22);
    ctx.fillStyle = `rgb(${v}, ${v + 3}, ${v + 10})`;
    ctx.fillRect(x, y, 2, 2);

    const rv = 115 + Math.floor(rand() * 85);
    rCtx.fillStyle = `rgb(${rv}, ${rv}, ${rv})`;
    rCtx.fillRect(x, y, 2, 2);
  }

  // Subtle glossy puddles / damp patches for crisp streetlight & taillight reflections
  for (let p = 0; p < 14; p++) {
    const px = rand() * W;
    const py = rand() * H;
    const pr = 24 + rand() * 38;
    const pGrad = rCtx.createRadialGradient(px, py, 2, px, py, pr);
    pGrad.addColorStop(0, 'rgba(35,35,35,0.75)');
    pGrad.addColorStop(1, 'rgba(130,130,130,0)');
    rCtx.fillStyle = pGrad;
    rCtx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }

  // Polished tire-track wear paths in each of the 4 lanes
  const laneU = [
    (7 - 4.8) / 14,
    (7 - 1.6) / 14,
    (7 + 1.6) / 14,
    (7 + 4.8) / 14,
  ];
  for (const u of laneU) {
    const cx = u * W;
    const grad = ctx.createLinearGradient(cx - 28, 0, cx + 28, 0);
    grad.addColorStop(0, 'rgba(7,9,14,0)');
    grad.addColorStop(0.32, 'rgba(7,9,14,0.32)');
    grad.addColorStop(0.5, 'rgba(14,17,24,0.08)');
    grad.addColorStop(0.68, 'rgba(7,9,14,0.32)');
    grad.addColorStop(1, 'rgba(7,9,14,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - 28, 0, 56, H);

    // Polished tire lanes reflect more specular light
    rCtx.fillStyle = 'rgba(55,55,55,0.48)';
    rCtx.fillRect(cx - 18, 0, 12, H);
    rCtx.fillRect(cx + 6, 0, 12, H);
  }

  // Outer amber-gold shoulder lines + subtle reflective curb cats-eye studs
  const leftEdgeX = ((7 - 6.45) / 14) * W;
  const rightEdgeX = ((7 + 6.45) / 14) * W;
  ctx.fillStyle = '#e59a24';
  ctx.fillRect(leftEdgeX - 3, 0, 6, H);
  ctx.fillRect(rightEdgeX - 3, 0, 6, H);

  // Dashed lane dividers + reflective lane studs
  const dividerUs = [(7 - 3.2) / 14, 0.5, (7 + 3.2) / 14];
  for (let idx = 0; idx < dividerUs.length; idx++) {
    const x = dividerUs[idx] * W;
    const isCenter = idx === 1;
    const lineW = isCenter ? 5 : 4;
    for (let d = 0; d < 4; d++) {
      const y = d * 128 + 20;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(x - lineW / 2, y, lineW, 64);
      rCtx.fillStyle = '#707070';
      rCtx.fillRect(x - lineW / 2, y, lineW, 64);

      // Small reflective stud between dashes
      ctx.fillStyle = isCenter ? '#fbbf24' : '#cbd5e1';
      ctx.fillRect(x - 2, d * 128 + 100, 4, 6);
    }
  }

  const roadMap = configureTexture(canvas, anisotropy, true, 1, 2);
  const roadRoughnessMap = configureTexture(roughCanvas, anisotropy, false, 1, 2);
  return { roadMap, roadRoughnessMap };
}

function createSidewalkTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#282f3c';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#181c24';
  ctx.lineWidth = 3;
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const shade = ((row * 7 + col * 13) % 5) * 3;
      ctx.fillStyle = `rgba(255,255,255,${0.015 + shade * 0.003})`;
      ctx.fillRect(col * 64 + 3, row * 64 + 3, 58, 58);
    }
  }

  // Curb edge warning paint strip along inner edge
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 12, 256);

  return configureTexture(canvas, anisotropy, true, 1, 4);
}

function createHazardChevronTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 256, 64);

  ctx.fillStyle = '#ea580c';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x + 56, 64);
    ctx.lineTo(x + 32, 64);
    ctx.closePath();
    ctx.fill();
  }
  return configureTexture(canvas, anisotropy, true, 1, 1);
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(2, 4, 10, 0.84)');
  grad.addColorStop(0.55, 'rgba(2, 4, 10, 0.45)');
  grad.addColorStop(1, 'rgba(2, 4, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createLightPoolTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(254, 243, 199, 0.34)');
  grad.addColorStop(0.45, 'rgba(253, 224, 71, 0.12)');
  grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGantrySignTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#064e3b';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#ecfdf5';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('METRO EXPRESSWAY  ·  4 LANES', 256, 56);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('DOWNTOWN   ·   HARBOR   ·   NORTHGATE', 256, 94);

  return configureTexture(canvas, anisotropy, true, 1, 1);
}

interface BuildingPalette {
  wallColor: string;
  mullionColor: string;
  darkWindow: string;
  litColors: string[];
  cols: number;
  rows: number;
  seedOffset: number;
}

function createBuildingFacade(
  palette: BuildingPalette,
  anisotropy: number
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const W = 256;
  const H = 512;
  const [albedo, aCtx] = makeCanvas(W, H);
  const [emissive, eCtx] = makeCanvas(W, H);

  aCtx.fillStyle = palette.wallColor;
  aCtx.fillRect(0, 0, W, H);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, W, H);

  const padX = 12;
  const padY = 14;
  const cellW = (W - padX * 2) / palette.cols;
  const cellH = (H - padY * 2) / palette.rows;

  let seed = 4201 + palette.seedOffset;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let r = 0; r < palette.rows; r++) {
    const isMechFloor = r === Math.floor(palette.rows * 0.45) || r === 0;
    const floorLitBias = rand();
    for (let c = 0; c < palette.cols; c++) {
      const wx = padX + c * cellW + 3;
      const wy = padY + r * cellH + 4;
      const ww = cellW - 6;
      const wh = cellH - 8;

      if (isMechFloor) {
        aCtx.fillStyle = palette.mullionColor;
        aCtx.fillRect(wx, wy + wh * 0.25, ww, wh * 0.5);
        continue;
      }

      const roll = rand();
      const litChance = floorLitBias > 0.62 ? 0.68 : 0.28;
      if (roll < litChance) {
        const litColor = palette.litColors[Math.floor(rand() * palette.litColors.length)];
        aCtx.fillStyle = litColor;
        aCtx.fillRect(wx, wy, ww, wh);
        eCtx.fillStyle = litColor;
        eCtx.fillRect(wx, wy, ww, wh);
      } else {
        aCtx.fillStyle = palette.darkWindow;
        aCtx.fillRect(wx, wy, ww, wh);
      }

      aCtx.fillStyle = palette.mullionColor;
      aCtx.fillRect(wx, wy, ww, 2);
    }
  }

  return {
    map: configureTexture(albedo, anisotropy, true, 1, 1),
    emissiveMap: configureTexture(emissive, anisotropy, true, 1, 1),
  };
}

export function createProceduralTexturePack(maxAnisotropy: number): ProceduralTexturePack {
  const anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  const { roadMap, roadRoughnessMap } = createRoadTextures(anisotropy);
  const sidewalkMap = createSidewalkTexture(anisotropy);
  const hazardChevronMap = createHazardChevronTexture(anisotropy);
  const contactShadowMap = createContactShadowTexture();
  const lightPoolMap = createLightPoolTexture();
  const gantrySignMap = createGantrySignTexture(anisotropy);

  const buildingFacades = [
    createBuildingFacade(
      {
        wallColor: '#252c38',
        mullionColor: '#171c24',
        darkWindow: '#0f1520',
        litColors: ['#fde68a', '#fcd34d', '#bae6fd', '#fef3c7'],
        cols: 6,
        rows: 16,
        seedOffset: 10,
      },
      anisotropy
    ),
    createBuildingFacade(
      {
        wallColor: '#161b26',
        mullionColor: '#0c1018',
        darkWindow: '#090e16',
        litColors: ['#7dd3fc', '#e0f2fe', '#fed7aa', '#fde047'],
        cols: 8,
        rows: 18,
        seedOffset: 77,
      },
      anisotropy
    ),
    createBuildingFacade(
      {
        wallColor: '#362727',
        mullionColor: '#211717',
        darkWindow: '#151218',
        litColors: ['#fbbf24', '#fde68a', '#fdba74'],
        cols: 5,
        rows: 12,
        seedOffset: 155,
      },
      anisotropy
    ),
    createBuildingFacade(
      {
        wallColor: '#2b323e',
        mullionColor: '#1b2029',
        darkWindow: '#111722',
        litColors: ['#fef08a', '#bae6fd', '#e2e8f0'],
        cols: 7,
        rows: 14,
        seedOffset: 233,
      },
      anisotropy
    ),
  ];

  const dispose = () => {
    roadMap.dispose();
    roadRoughnessMap.dispose();
    sidewalkMap.dispose();
    hazardChevronMap.dispose();
    contactShadowMap.dispose();
    lightPoolMap.dispose();
    gantrySignMap.dispose();
    for (const f of buildingFacades) {
      f.map.dispose();
      f.emissiveMap.dispose();
    }
  };

  return {
    roadMap,
    roadRoughnessMap,
    sidewalkMap,
    hazardChevronMap,
    contactShadowMap,
    lightPoolMap,
    gantrySignMap,
    buildingFacades,
    dispose,
  };
}
