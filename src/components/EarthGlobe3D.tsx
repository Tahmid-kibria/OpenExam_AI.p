import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { motion } from 'motion/react';
import { Compass, Globe, LocateFixed, MapPin, Navigation } from 'lucide-react';
import { useDevicePerfTier } from '../utils/deviceTier';

interface EarthGlobe3DProps {
  lat: number;
  lng: number;
  countryName?: string;
  cityName?: string;
  regionLabel?: string;
  timezone?: string;
  streetAddress?: string;
  zoomMode: 'idle' | 'country' | 'city';
  role?: 'student' | 'teacher';
  heightClass?: string;
  hideChrome?: boolean;
}

function detectSoftwareGl(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Deterministic 2D value noise & FBM for realistic terrain, coastal feathering, and clouds
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * noise2D(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

// High-detail equirectangular world land & ice polygons [lng, lat]
const WORLD_POLYGONS: Array<{ points: Array<[number, number]>; ice?: boolean }> = [
  // North America
  {
    points: [
      [-168, 65], [-164, 70], [-156, 71], [-141, 70], [-130, 70], [-120, 74], [-96, 74],
      [-82, 71], [-78, 63], [-64, 60], [-55, 52], [-60, 46], [-67, 44], [-70, 42],
      [-74, 40], [-76, 35], [-81, 30], [-80, 25], [-82, 27], [-85, 30], [-90, 29],
      [-97, 26], [-96, 19], [-90, 21], [-87, 21], [-88, 16], [-83, 14], [-83, 9],
      [-78, 8], [-80, 7], [-85, 10], [-93, 15], [-105, 19], [-110, 24], [-114, 31],
      [-117, 32], [-122, 37], [-124, 42], [-124, 48], [-130, 54], [-138, 59],
      [-151, 60], [-161, 56], [-165, 60],
    ],
  },
  // Baffin & Canadian Arctic Islands
  {
    points: [
      [-80, 62], [-68, 62], [-62, 67], [-72, 72], [-85, 73], [-86, 68],
    ],
  },
  // Greenland
  {
    points: [
      [-44, 60], [-36, 65], [-21, 70], [-18, 77], [-24, 82], [-45, 83],
      [-68, 77], [-56, 72], [-53, 66],
    ],
    ice: true,
  },
  // Cuba & Hispaniola
  { points: [[-85, 22], [-75, 20], [-74, 21], [-82, 23]] },
  { points: [[-74, 18], [-68, 18], [-69, 20], [-74, 20]] },
  // South America
  {
    points: [
      [-78, 9], [-75, 11], [-71, 12], [-66, 10], [-61, 10], [-52, 4], [-49, 0],
      [-41, -3], [-35, -6], [-38, -13], [-40, -21], [-45, -24], [-49, -28],
      [-53, -34], [-58, -38], [-64, -41], [-66, -46], [-69, -52], [-66, -55],
      [-74, -53], [-75, -46], [-72, -37], [-70, -29], [-70, -18], [-77, -12],
      [-81, -5], [-79, 2],
    ],
  },
  // Iceland
  { points: [[-24, 65], [-14, 66], [-14, 64], [-22, 63]], ice: true },
  // Great Britain & Ireland
  { points: [[-5.6, 50.1], [1.7, 51.1], [1.7, 52.8], [-1.5, 55.6], [-2.1, 57.7], [-5.2, 58.6], [-5.8, 55.3], [-4.8, 52.0]] },
  { points: [[-10.2, 51.6], [-6.1, 52.2], [-5.7, 55.1], [-9.7, 54.4]] },
  // Continental Europe & Scandinavia
  {
    points: [
      [-9.3, 37], [-9.3, 43], [-2, 43.4], [-1.3, 46.2], [-4.7, 48.3], [2.2, 51], [8.1, 54.1],
      [8.6, 57.1], [12.3, 56], [10.4, 59], [5.1, 60.4], [6.2, 63], [14.2, 68], [21.2, 70.5],
      [29.5, 71.1], [33.5, 69], [42, 67], [46, 68], [60, 69], [60, 55], [46, 46],
      [39, 45], [35, 46], [30, 46], [28.8, 41], [25, 40.3], [23.5, 37.2], [20.2, 39.8],
      [14, 45.2], [16.2, 40.5], [15.5, 38], [12.3, 41.5], [9, 44.4], [5, 43.3], [3.2, 42.4],
      [-0.5, 38.5], [-5.5, 36.1],
    ],
  },
  // Africa
  {
    points: [
      [-17.5, 14.7], [-16.2, 21], [-12.5, 28], [-5.8, 35.8], [3, 36.9], [10.5, 37.2], [11.2, 33.2],
      [20, 31.8], [25.2, 31.6], [32.3, 31.3], [34.2, 27.6], [38.2, 21.3], [42.8, 12.6], [49.2, 11.9],
      [51.3, 11.8], [46.2, 3.2], [41, -1.8], [40.4, -10.8], [35.4, -18.5], [35, -24.8], [31.5, -29.8],
      [26, -34], [18.4, -34.4], [14.9, -26.5], [13.2, -16], [12.2, -6], [9.2, 4], [3.4, 6.4],
      [-5, 5.2], [-11, 6.4], [-16.5, 11.8],
    ],
  },
  // Madagascar
  { points: [[44, -25], [47.2, -25.1], [50.4, -15.4], [49.3, -12.0], [44.2, -17.5]] },
  // Asia + Middle East + Refined India & Bangladesh Delta + SE Asia
  {
    points: [
      [26.2, 40.1], [36.0, 36.8], [35.0, 33.0], [34.8, 31.5], [34.9, 29.5], [36.5, 26.0], [39.2, 21.5],
      [43.0, 13.0], [45.0, 12.7], [49.2, 14.5], [54.5, 17.0], [59.8, 22.5], [56.3, 26.2], [51.3, 25.3],
      [48.6, 30.0], [53.8, 26.8], [58.0, 25.3], [61.5, 25.2], [66.8, 24.8], [68.2, 23.8], [69.0, 22.8],
      [70.2, 20.8], [72.8, 21.0], [72.8, 19.0], [73.5, 16.0], [74.8, 13.0], [76.2, 10.0], [77.5, 8.1],
      [78.5, 9.2], [79.9, 10.3], [80.3, 13.1], [81.5, 15.8], [82.3, 17.0], [84.0, 18.5], [85.0, 19.3],
      [86.8, 20.8], [87.9, 21.6], [88.5, 21.6], [89.0, 21.8], [89.5, 21.8], [90.2, 21.9], [90.8, 22.1],
      [91.4, 22.4], [91.8, 22.3], [91.9, 21.5], [92.3, 20.8], [92.8, 19.5], [93.6, 18.5], [94.3, 16.1],
      [96.5, 16.5], [97.5, 16.0], [98.2, 14.1], [99.5, 10.0], [100.5, 6.0], [103.8, 1.3], [104.3, 3.0],
      [103.3, 6.2], [101.5, 10.0], [100.6, 13.4], [103.5, 10.5], [105.1, 8.6], [107.0, 10.5], [109.2, 12.2],
      [108.3, 16.2], [106.7, 20.8], [108.5, 21.5], [110.0, 21.0], [114.2, 22.3], [117.0, 23.5], [119.5, 25.1],
      [121.8, 31.2], [120.2, 34.8], [122.4, 37.2], [118.0, 39.0], [122.0, 39.8], [124.3, 39.8], [125.5, 38.0],
      [126.5, 35.1], [129.1, 35.1], [129.2, 38.5], [130.5, 42.0], [131.9, 43.1], [135.5, 44.2], [140.8, 52.1],
      [138.2, 56.5], [146.5, 59.3], [155.5, 59.2], [161.2, 56.1], [162.2, 60.1], [172.0, 64.2], [178.5, 66.2],
      [168.0, 70.0], [142.0, 72.3], [115.0, 74.0], [104.2, 77.5], [86.0, 73.2], [72.0, 73.0], [60.0, 70.0],
      [58.0, 55.0], [46.0, 44.0], [38.0, 43.0],
    ],
  },
  // Sri Lanka & Taiwan
  { points: [[79.7, 9.7], [81.8, 7.6], [80.6, 5.9], [79.8, 7.3]] },
  { points: [[120.1, 22.0], [121.9, 25.1], [120.9, 25.2], [120.0, 23.2]] },
  // Japan Archipelago
  { points: [[130.2, 31.3], [132.2, 33.4], [136.5, 34.4], [140.8, 35.8], [141.5, 40.9], [139.8, 40.1], [136.3, 36.8], [131.0, 34.0]] },
  { points: [[140.1, 41.5], [145.5, 43.3], [144.0, 45.3], [141.2, 45.4]] },
  // Sumatra, Java, Borneo, Sulawesi, Philippines
  { points: [[95.3, 5.5], [100.2, 1.8], [105.8, -5.8], [102.2, -4.1], [97.1, 2.2]] },
  { points: [[105.4, -6.1], [114.5, -7.8], [114.0, -8.6], [106.0, -7.2]] },
  { points: [[109.0, -3.1], [117.2, -3.5], [118.6, 4.6], [115.4, 6.9], [110.2, 1.6]] },
  { points: [[119.2, -5.4], [123.1, -4.1], [125.1, 1.6], [120.2, 1.2]] },
  { points: [[120.0, 18.4], [122.6, 14.2], [126.2, 6.4], [122.0, 7.1], [120.1, 14.5]] },
  // New Guinea
  { points: [[131.0, -1.8], [141.0, -2.6], [150.5, -10.5], [143.2, -9.1], [136.0, -4.8]] },
  // Australia & Tasmania
  {
    points: [
      [114.1, -22.2], [122.2, -17.3], [130.8, -12.3], [136.5, -12.2], [137.0, -15.3], [141.0, -16.2],
      [142.5, -10.7], [146.2, -18.2], [153.5, -26.5], [151.3, -33.9], [149.8, -37.5], [144.2, -38.4],
      [138.4, -35.4], [134.1, -33.2], [124.0, -33.9], [115.1, -34.2], [113.2, -26.1],
    ],
  },
  { points: [[144.8, -40.8], [148.3, -41.0], [147.2, -43.5], [145.3, -42.6]] },
  // New Zealand
  { points: [[172.6, -34.4], [178.5, -37.7], [175.2, -41.5], [173.1, -38.0]] },
  { points: [[170.2, -42.0], [174.1, -41.3], [168.1, -46.6], [166.5, -45.2]] },
  // Antarctica
  {
    points: [
      [-180, -72], [-130, -74], [-90, -72], [-60, -64], [-40, -74], [0, -70],
      [45, -68], [90, -66], [135, -66], [170, -72], [180, -74], [180, -90], [-180, -90],
    ],
    ice: true,
  },
];

function createPhotorealisticEarthMaps(): {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  cloudMap: THREE.CanvasTexture;
} {
  const w = 2048;
  const h = 1024;

  const toXY = (lng: number, lat: number): [number, number] => [
    ((lng + 180) / 360) * w,
    ((90 - lat) / 180) * h,
  ];

  // 1. Render raw land and ice masks to intermediate canvases
  const rawLandCanvas = document.createElement('canvas');
  rawLandCanvas.width = w;
  rawLandCanvas.height = h;
  const rlCtx = rawLandCanvas.getContext('2d')!;
  rlCtx.fillStyle = '#000000';
  rlCtx.fillRect(0, 0, w, h);

  const rawIceCanvas = document.createElement('canvas');
  rawIceCanvas.width = w;
  rawIceCanvas.height = h;
  const riCtx = rawIceCanvas.getContext('2d')!;
  riCtx.fillStyle = '#000000';
  riCtx.fillRect(0, 0, w, h);

  for (const poly of WORLD_POLYGONS) {
    const targetCtx = poly.ice ? riCtx : rlCtx;
    targetCtx.beginPath();
    poly.points.forEach(([lng, lat], idx) => {
      const [x, y] = toXY(lng, lat);
      if (idx === 0) targetCtx.moveTo(x, y);
      else targetCtx.lineTo(x, y);
    });
    targetCtx.closePath();
    targetCtx.fillStyle = '#ffffff';
    targetCtx.fill();

    // Ensure polar ice polygons also register as land mass for bump & elevation
    if (poly.ice) {
      rlCtx.beginPath();
      poly.points.forEach(([lng, lat], idx) => {
        const [x, y] = toXY(lng, lat);
        if (idx === 0) rlCtx.moveTo(x, y);
        else rlCtx.lineTo(x, y);
      });
      rlCtx.closePath();
      rlCtx.fillStyle = '#ffffff';
      rlCtx.fill();
    }
  }

  // 2. Hardware-accelerated smooth Gaussian blur onto blurred mask canvases via drawImage
  const landCanvas = document.createElement('canvas');
  landCanvas.width = w;
  landCanvas.height = h;
  const lCtx = landCanvas.getContext('2d')!;
  lCtx.fillStyle = '#000000';
  lCtx.fillRect(0, 0, w, h);
  lCtx.filter = 'blur(4px)';
  lCtx.drawImage(rawLandCanvas, 0, 0);
  lCtx.filter = 'none';

  const iceCanvas = document.createElement('canvas');
  iceCanvas.width = w;
  iceCanvas.height = h;
  const iCtx = iceCanvas.getContext('2d')!;
  iCtx.fillStyle = '#000000';
  iCtx.fillRect(0, 0, w, h);
  iCtx.filter = 'blur(4px)';
  iCtx.drawImage(rawIceCanvas, 0, 0);
  iCtx.filter = 'none';

  const landData = lCtx.getImageData(0, 0, w, h).data;
  const iceData = iCtx.getImageData(0, 0, w, h).data;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(w, h);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(w, h);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(w, h);

  const gauss = (lng: number, lat: number, cx: number, cy: number, sx: number, sy: number) => {
    const dx = (lng - cx) / sx;
    const dy = (lat - cy) / sy;
    return Math.exp(-(dx * dx + dy * dy));
  };

  for (let y = 0; y < h; y++) {
    const lat = 90 - (y / h) * 180;
    const absLat = Math.abs(lat);
    const vNorm = y / h;
    for (let x = 0; x < w; x++) {
      const lng = (x / w) * 360 - 180;
      const idx = (y * w + x) * 4;
      const rawLand = landData[idx] / 255;
      const rawIce = iceData[idx] / 255;

      // Seam-safe 3D cylindrical projection for continuous multi-octave terrain noise
      const phi = (x / w) * Math.PI * 2;
      const nx = Math.cos(phi) * 2.4 + 4.1;
      const nz = Math.sin(phi) * 2.4 + 4.1;
      const ny = vNorm * 4.8;

      const detailN = fbm(nx * 3.1 + ny * 0.65, nz * 3.1 + ny * 2.3, 4);
      const microN = fbm(nx * 9.0 + 11, nz * 9.0 + ny * 7.8, 3);

      // Smoothly perturbed coastal field + anti-aliased blend factor [0=deep ocean .. 1=inland]
      const perturbed = rawLand + (detailN - 0.5) * 0.045 + (microN - 0.5) * 0.015;
      const landT = smoothstep(0.44, 0.56, perturbed);
      const polarSnowT = smoothstep(72, 78, absLat + (detailN - 0.5) * 5);
      const iceT = Math.max(smoothstep(0.35, 0.65, rawIce), polarSnowT * landT);

      // 1. Ocean color (Deep Oceanic Bathymetric Shelf -> Sapphire -> Deep Abyss)
      const shelf = smoothstep(0.06, 0.48, rawLand);
      const abyss = (detailN * 0.3 + microN * 0.15) * (1 - shelf);
      let ocR = 4 + shelf * 10 + abyss * 5;
      let ocG = 16 + shelf * 54 + abyss * 10;
      let ocB = 42 + shelf * 74 + abyss * 20;

      // Arctic sea ice pack
      const seaIceT = smoothstep(79, 84, absLat + (detailN - 0.5) * 4);
      if (seaIceT > 0) {
        const siR = 205 + microN * 26;
        const siG = 223 + microN * 20;
        const siB = 240 + microN * 12;
        ocR = ocR * (1 - seaIceT) + siR * seaIceT;
        ocG = ocG * (1 - seaIceT) + siG * seaIceT;
        ocB = ocB * (1 - seaIceT) + siB * seaIceT;
      }

      // 2. Land biome color (Tropical Forest, Temperate Plains, Deserts, Himalayan Snow Peaks)
      const himalayaMask = gauss(lng, lat, 86, 31, 14, 5) * 0.85;
      const elev = Math.max(
        0,
        Math.min(1, detailN * 0.62 + microN * 0.38 - 0.18 + himalayaMask * 0.55)
      );

      const desertMask = Math.min(
        1,
        gauss(lng, lat, 14, 23, 28, 9) * 0.95 + // Sahara & Sahel
          gauss(lng, lat, 47, 24, 15, 9) * 0.88 + // Arabian Peninsula
          gauss(lng, lat, 62, 31, 14, 7) * 0.55 + // Iranian / Thar edge
          gauss(lng, lat, 94, 41, 18, 6) * 0.65 + // Gobi / Taklamakan
          gauss(lng, lat, 130, -24, 14, 6) * 0.85 // Australian Outback
      );
      const subtropFactor = Math.exp(-Math.pow((absLat - 24) / 11, 2)) * 0.14;
      const aridity = desertMask * 0.72 + subtropFactor + (detailN - 0.48) * 0.32;

      let vegR = 24 + microN * 22 + elev * 16;
      let vegG = 86 + detailN * 36 + microN * 14;
      let vegB = 34 + microN * 16;
      if (absLat >= 24 && absLat < 52) {
        vegR = 44 + microN * 28 + elev * 22;
        vegG = 96 + detailN * 32;
        vegB = 45 + microN * 18;
      } else if (absLat >= 52) {
        vegR = 52 + microN * 24;
        vegG = 78 + detailN * 24;
        vegB = 56 + microN * 18;
      }

      const aridT = smoothstep(0.32, 0.74, aridity);
      const desR = 172 + microN * 28 + elev * 16;
      const desG = 144 + microN * 22 + elev * 12;
      const desB = 100 + microN * 16;

      let lndR = vegR * (1 - aridT) + desR * aridT;
      let lndG = vegG * (1 - aridT) + desG * aridT;
      let lndB = vegB * (1 - aridT) + desB * aridT;

      // Alpine / Himalayan snow-capped ridges
      const alpineT = absLat > 20 ? smoothstep(0.68, 0.84, elev) : 0;
      if (alpineT > 0) {
        lndR = lndR * (1 - alpineT) + (218 + elev * 32) * alpineT;
        lndG = lndG * (1 - alpineT) + (225 + elev * 28) * alpineT;
        lndB = lndB * (1 - alpineT) + (234 + elev * 20) * alpineT;
      }

      // Polar ice blend
      if (iceT > 0) {
        const glR = 228 + microN * 22;
        const glG = 238 + microN * 15;
        const glB = 248 + microN * 7;
        lndR = lndR * (1 - iceT) + glR * iceT;
        lndG = lndG * (1 - iceT) + glG * iceT;
        lndB = lndB * (1 - iceT) + glB * iceT;
      }

      // Smooth anti-aliased ocean-to-land blend (zero jagged pixels!)
      const finalR = ocR * (1 - landT) + lndR * landT;
      const finalG = ocG * (1 - landT) + lndG * landT;
      const finalB = ocB * (1 - landT) + lndB * landT;

      const bump = Math.round(35 * (1 - landT) + (96 + elev * 150) * landT);
      const rough = Math.round(52 * (1 - landT) + (222 - iceT * 45) * landT);

      cImg.data[idx] = Math.max(0, Math.min(255, Math.round(finalR)));
      cImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(finalG)));
      cImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(finalB)));
      cImg.data[idx + 3] = 255;

      bImg.data[idx] = bump;
      bImg.data[idx + 1] = bump;
      bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;

      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Delicate glowing regional city lights along populated global hubs
  const hubCoords: Array<[number, number]> = [
    [90.41, 23.81], [88.36, 22.57], [77.21, 28.61], [72.88, 19.08],
    [55.27, 25.2], [46.67, 24.71], [28.98, 41.01], [37.62, 55.76],
    [2.35, 48.86], [-0.13, 51.51], [13.4, 52.52], [-74.01, 40.71],
    [-122.42, 37.77], [-46.63, -23.55], [139.65, 35.68], [126.98, 37.57],
    [121.47, 31.23], [103.82, 1.35], [151.21, -33.87], [31.24, 30.04],
  ];
  for (const [lng, lat] of hubCoords) {
    const [cx, cy] = toXY(lng, lat);
    const grad = cCtx.createRadialGradient(cx, cy, 0, cx, cy, 2.2);
    grad.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
    grad.addColorStop(0.4, 'rgba(251, 191, 36, 0.30)');
    grad.addColorStop(1, 'rgba(254, 240, 138, 0)');
    cCtx.fillStyle = grad;
    cCtx.beginPath();
    cCtx.arc(cx, cy, 2.2, 0, Math.PI * 2);
    cCtx.fill();
  }

  // Subtle crisp lat/lng graticule lines for geographic precision
  cCtx.strokeStyle = 'rgba(125, 211, 252, 0.08)';
  cCtx.lineWidth = 1;
  for (let lat = -60; lat <= 60; lat += 30) {
    const [, y] = toXY(0, lat);
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(w, y);
    cCtx.stroke();
  }
  for (let lng = -150; lng <= 150; lng += 30) {
    const [x] = toXY(lng, 0);
    cCtx.beginPath();
    cCtx.moveTo(x, 0);
    cCtx.lineTo(x, h);
    cCtx.stroke();
  }

  // 2. Crisp 1024x512 Procedural 3D Swirled Cloud Layer Texture
  const cw = 1024;
  const ch = 512;
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = cw;
  cloudCanvas.height = ch;
  const clCtx = cloudCanvas.getContext('2d')!;
  const clImg = clCtx.createImageData(cw, ch);

  for (let y = 0; y < ch; y++) {
    const vNorm = y / ch;
    for (let x = 0; x < cw; x++) {
      const phi = (x / cw) * Math.PI * 2;
      const nx = Math.cos(phi) * 2.7 + 9.2;
      const nz = Math.sin(phi) * 2.7 + 9.2;
      const ny = vNorm * 5.4;
      const swirl = fbm(nx * 1.5, nz * 1.5 + ny * 0.9, 3);
      const wisps = fbm(nx * 3.4 + swirl * 1.9, nz * 3.4 + ny * 2.6, 4);
      const alpha = Math.max(0, Math.min(255, Math.round((wisps - 0.53) * 420)));
      const idx = (y * cw + x) * 4;
      clImg.data[idx] = 248;
      clImg.data[idx + 1] = 252;
      clImg.data[idx + 2] = 255;
      clImg.data[idx + 3] = alpha;
    }
  }
  clCtx.putImageData(clImg, 0, 0);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.minFilter = THREE.LinearMipmapLinearFilter;
  colorMap.magFilter = THREE.LinearFilter;
  colorMap.generateMipmaps = true;
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.needsUpdate = true;

  const cloudMap = new THREE.CanvasTexture(cloudCanvas);
  cloudMap.colorSpace = THREE.SRGBColorSpace;
  cloudMap.minFilter = THREE.LinearMipmapLinearFilter;
  cloudMap.magFilter = THREE.LinearFilter;
  cloudMap.needsUpdate = true;

  return { colorMap, bumpMap, roughnessMap, cloudMap };
}

function latLngToSphereVector(lat: number, lng: number, radius = 1): THREE.Vector3 {
  const phi = ((lng + 180) / 360) * Math.PI * 2;
  const theta = ((90 - lat) / 180) * Math.PI;
  const x = -radius * Math.cos(phi) * Math.sin(theta);
  const y = radius * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  return new THREE.Vector3(x, y, z);
}

export const EarthGlobe3D: React.FC<EarthGlobe3DProps> = ({
  lat,
  lng,
  countryName = 'World',
  cityName = 'Global View',
  regionLabel = '',
  timezone = 'UTC',
  streetAddress,
  zoomMode,
  role = 'student',
  heightClass = 'h-[320px] sm:h-[400px]',
  hideChrome = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const targetRef = useRef({ lat, lng, zoomMode });
  const perfTier = useDevicePerfTier();

  useEffect(() => {
    targetRef.current = { lat, lng, zoomMode };
  }, [lat, lng, zoomMode]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const isLow = perfTier === 'low';
    const isMid = perfTier === 'mid';
    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && !isLow && !isMid,
        alpha: true,
        powerPreference: isLow || isMid ? 'default' : 'high-performance',
      });
    } catch {
      return;
    }

    const width = Math.max(240, mount.clientWidth);
    const height = Math.max(220, mount.clientHeight);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    const maxDpr = isSoftwareGl || isLow ? 1 : isMid ? 1.25 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(width, height);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, 0, targetRef.current.zoomMode === 'idle' ? 3.7 : 3.15);

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x060d1f, 0.95);
    scene.add(hemi);
    const sunLight = new THREE.DirectionalLight(0xfff7ed, 2.85);
    sunLight.position.set(5.2, 2.6, 4.6);
    scene.add(sunLight);
    const rimLight = new THREE.DirectionalLight(role === 'teacher' ? 0xfda4af : 0x38bdf8, 1.0);
    rimLight.position.set(-4.5, -2.2, -3.2);
    scene.add(rimLight);

    const disposables: Array<{ dispose: () => void }> = [];

    const pitchGroup = new THREE.Group();
    const yawGroup = new THREE.Group();
    pitchGroup.add(yawGroup);
    scene.add(pitchGroup);

    const { colorMap, bumpMap, roughnessMap, cloudMap } = createPhotorealisticEarthMaps();
    const maxAniso = isLow
      ? 1
      : isMid
        ? Math.min(2, renderer.capabilities.getMaxAnisotropy() || 1)
        : Math.min(16, renderer.capabilities.getMaxAnisotropy() || 1);
    colorMap.anisotropy = maxAniso;
    bumpMap.anisotropy = maxAniso;
    cloudMap.anisotropy = maxAniso;
    disposables.push(colorMap, bumpMap, roughnessMap, cloudMap);

    const segW = isLow ? 64 : isMid ? 96 : 128;
    const segH = isLow ? 48 : isMid ? 64 : 96;
    const sphereGeo = new THREE.SphereGeometry(1, segW, segH);
    const earthMat = new THREE.MeshStandardMaterial({
      map: colorMap,
      bumpMap,
      bumpScale: 0.028,
      roughnessMap,
      roughness: 0.92,
      metalness: 0.05,
    });
    const earthMesh = new THREE.Mesh(sphereGeo, earthMat);
    yawGroup.add(earthMesh);
    disposables.push(sphereGeo, earthMat);

    // Drifting Translucent 3D Cloud Shell
    const cloudGeo = new THREE.SphereGeometry(1.014, isLow ? 36 : 64, isLow ? 24 : 48);
    const cloudMat = new THREE.MeshStandardMaterial({
      map: cloudMap,
      transparent: true,
      opacity: 0.56,
      roughness: 0.95,
      metalness: 0,
      depthWrite: false,
    });
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    yawGroup.add(cloudMesh);
    disposables.push(cloudGeo, cloudMat);

    // Rayleigh Atmospheric Fresnel Glow Shader
    const atmosGeo = new THREE.SphereGeometry(1.085, isLow ? 36 : 64, isLow ? 24 : 48);
    const atmosMat = new THREE.ShaderMaterial({
      uniforms: {
        glowColor: { value: new THREE.Color(role === 'teacher' ? 0x60a5fa : 0x38bdf8) },
      },
      vertexShader: `
        varying vec3 vNormal;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 glowColor;
        varying vec3 vNormal;
        void main() {
          float intensity = pow(0.68 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.2);
          gl_FragColor = vec4(glowColor, clamp(intensity * 0.85, 0.0, 0.72));
        }
      `,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
    scene.add(atmosMesh);
    disposables.push(atmosGeo, atmosMat);

    // Selected Location 3D Beacon Pin
    const pinGroup = new THREE.Group();
    const pinCoreGeo = new THREE.SphereGeometry(0.022, 18, 18);
    const pinCoreMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const pinCore = new THREE.Mesh(pinCoreGeo, pinCoreMat);

    const spireGeo = new THREE.CylinderGeometry(0.003, 0.009, 0.09, 14);
    const spireMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const spire = new THREE.Mesh(spireGeo, spireMat);
    spire.position.y = 0.045;

    const pulseGeo = new THREE.RingGeometry(0.026, 0.038, 36);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const pulseRing = new THREE.Mesh(pulseGeo, pulseMat);
    pulseRing.rotation.x = -Math.PI / 2;
    pulseRing.position.y = 0.006;

    pinGroup.add(pinCore, spire, pulseRing);
    yawGroup.add(pinGroup);
    disposables.push(pinCoreGeo, pinCoreMat, spireGeo, spireMat, pulseGeo, pulseMat);

    // Deep-space starfield
    const starCount = isLow ? 90 : isMid ? 160 : 260;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 20;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 15;
      starPos[i * 3 + 2] = -3 - Math.random() * 11;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xe0f2fe,
      size: 0.032,
      transparent: true,
      opacity: 0.78,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);
    disposables.push(starGeo, starMat);

    // Interactive pointer drag & wheel zoom offset
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let dragYaw = 0;
    let dragPitch = 0;
    let zoomOffset = 0;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragYaw += dx * 0.006;
      dragPitch = THREE.MathUtils.clamp(dragPitch + dy * 0.004, -0.65, 0.65);
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomOffset = THREE.MathUtils.clamp(zoomOffset + e.deltaY * 0.0018, -0.45, 1.35);
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!renderer || !mount) return;
      const w = Math.max(200, mount.clientWidth);
      const h = Math.max(200, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    yawGroup.rotation.y = Math.PI;
    pitchGroup.rotation.x = 0.36;

    let frameId = 0;
    let disposed = false;
    let isVisible = true;
    let lastRenderAt = 0;
    let lastScrollAt = 0;
    const minFrameMs = isLow ? 42 : isMid ? 33 : 0;
    const clock = new THREE.Clock();

    const onScrollPause = () => {
      lastScrollAt = performance.now();
    };
    window.addEventListener('scroll', onScrollPause, { passive: true });

    let visObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      visObserver = new IntersectionObserver(
        (entries) => {
          isVisible = entries[0]?.isIntersecting ?? true;
        },
        { rootMargin: '120px 0px 120px 0px', threshold: 0.01 }
      );
      visObserver.observe(mount);
    }

    const upVec = new THREE.Vector3(0, 1, 0);
    const pinNorm = new THREE.Vector3();

    function afterDraw(cb: () => void) {
      if (disposed || !renderer) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 6);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 6);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    const tick = (now = performance.now()) => {
      if (disposed || !renderer) return;

      const scrollYieldMs = isLow ? 130 : isMid ? 100 : 0;
      if (document.hidden || !isVisible || (scrollYieldMs > 0 && now - lastScrollAt < scrollYieldMs)) {
        frameId = window.requestAnimationFrame(tick);
        return;
      }

      if (minFrameMs > 0 && lastRenderAt > 0 && now - lastRenderAt < minFrameMs) {
        frameId = window.requestAnimationFrame(tick);
        return;
      }
      lastRenderAt = now;

      const delta = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const { lat: curLat, lng: curLng, zoomMode: curZoom } = targetRef.current;

      const pinPos = latLngToSphereVector(curLat, curLng, 1.005);
      pinGroup.position.copy(pinPos);
      pinNorm.copy(pinPos).normalize();
      pinGroup.quaternion.setFromUnitVectors(upVec, pinNorm);

      const pulseScale = 1 + ((elapsed * 1.3) % 1) * 1.9;
      pulseRing.scale.setScalar(pulseScale);
      pulseMat.opacity = 1 - ((elapsed * 1.3) % 1);

      cloudMesh.rotation.y = elapsed * 0.028;

      if (!dragging) {
        dragYaw = THREE.MathUtils.damp(dragYaw, 0, 2.5, delta);
        dragPitch = THREE.MathUtils.damp(dragPitch, 0, 2.5, delta);
      }

      if (curZoom === 'idle') {
        pinGroup.visible = false;
        yawGroup.rotation.y += delta * 0.24;
        pitchGroup.rotation.x = THREE.MathUtils.damp(pitchGroup.rotation.x, 0.28 + dragPitch, 3.6, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, 3.7 + zoomOffset, 3.4, delta);
      } else {
        pinGroup.visible = true;
        const unit = latLngToSphereVector(curLat, curLng, 1);
        const targetYaw = Math.atan2(-unit.x, unit.z) + dragYaw;
        const targetPitch = THREE.MathUtils.degToRad(curLat) + dragPitch;

        let diffY = (targetYaw - yawGroup.rotation.y) % (Math.PI * 2);
        if (diffY > Math.PI) diffY -= Math.PI * 2;
        if (diffY < -Math.PI) diffY += Math.PI * 2;

        yawGroup.rotation.y += diffY * Math.min(1, delta * 4.2);
        pitchGroup.rotation.x = THREE.MathUtils.damp(pitchGroup.rotation.x, targetPitch, 4.0, delta);

        const baseZ = curZoom === 'city' ? 2.28 : 2.75;
        const targetCamZ = THREE.MathUtils.clamp(baseZ + zoomOffset, 1.85, 4.4);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 3.5, delta);
      }

      stars.rotation.y = elapsed * 0.014;
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      visObserver?.disconnect();
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScrollPause);
      for (const d of disposables) d.dispose();
      renderer?.dispose();
      if (renderer?.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [role, perfTier]);

  const latLabel = `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}`;
  const lngLabel = `${Math.abs(lng).toFixed(2)}° ${lng >= 0 ? 'E' : 'W'}`;

  return (
    <div
      className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-sky-400/25 bg-gradient-to-b from-[#030816] via-[#061129] to-[#020612] shadow-inner select-none`}
    >
      {/* 3D WebGL Earth Mount */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {!hideChrome && (
        <>
          {/* Top Left Satellite Telemetry Badges */}
          <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#061024]/90 border border-sky-400/35 text-[10px] sm:text-[11px] font-mono text-sky-300">
              <Globe className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>
                {zoomMode === 'city'
                  ? '3D EARTH · CITY ZOOM'
                  : zoomMode === 'country'
                    ? '3D EARTH · COUNTRY ZOOM'
                    : '3D EARTH · FULL ORBIT'}
              </span>
            </div>
            {zoomMode !== 'idle' && (
              <div className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#061024]/90 border border-emerald-400/35 text-[10px] font-mono text-emerald-300">
                <Compass className="w-3 h-3 shrink-0" />
                <span>
                  {latLabel} · {lngLabel}
                </span>
              </div>
            )}
          </div>

          {/* Single Unified Bottom Coordinates Card */}
          <motion.div
            key={`${countryName}-${cityName}-${zoomMode}-${streetAddress || ''}`}
            initial={{ opacity: 0, scale: 0.94, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 sm:left-auto sm:right-3 sm:w-[245px] rounded-xl bg-[#071126]/92 border border-sky-400/40 p-2.5 shadow-2xl space-y-1"
          >
            <div className="flex items-center justify-between text-[10px] font-mono text-sky-300 gap-2">
              <span className="inline-flex items-center gap-1 font-bold truncate">
                <Navigation className="w-3 h-3 text-amber-400 shrink-0" />
                {zoomMode === 'idle'
                  ? 'SELECT A COUNTRY TO ZOOM IN'
                  : zoomMode === 'city'
                    ? 'SURFACE LOCK'
                    : 'COUNTRY LOCK'}
              </span>
              {zoomMode !== 'idle' && timezone && (
                <span className="text-emerald-400 shrink-0">{timezone}</span>
              )}
            </div>

            {zoomMode !== 'idle' ? (
              <div className="flex items-center justify-between gap-1.5 text-[11px]">
                <div className="min-w-0">
                  <p className="font-display font-bold text-white truncate flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-rose-400 shrink-0" />
                    <span className="truncate">{streetAddress || cityName || countryName}</span>
                  </p>
                  <p className="text-[10px] text-slate-400 truncate">
                    {regionLabel ? `${regionLabel}, ` : ''}
                    {countryName}
                  </p>
                </div>
                <LocateFixed className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              </div>
            ) : (
              <p className="text-[11px] text-slate-300 truncate">
                Drag to spin · Scroll to zoom · Pick a country
              </p>
            )}
          </motion.div>
        </>
      )}
    </div>
  );
};
