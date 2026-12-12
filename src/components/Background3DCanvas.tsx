import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { ThemeMode, UserRole } from '../types/workspace';
import { useDevicePerfTier } from '../utils/deviceTier';

interface Background3DCanvasProps {
  reduceMotion?: boolean;
  themeMode?: ThemeMode;
  role?: UserRole;
  intensity?: 'full' | 'soft' | 'off';
}

interface ModelSpec {
  url: string;
  targetSize: number;
}

// Student-specific studio photorealistic 3D academic models
const STUDENT_MODELS: ModelSpec[] = [
  { url: '/models/student/classic_laptop/classic_laptop_1k.gltf', targetSize: 2.05 },
  { url: '/models/student/binder_notebook/binder_notebook_1k.gltf', targetSize: 1.9 },
  { url: '/models/student/stationery_supplies/stationery_supplies_1k.gltf', targetSize: 1.85 },
  { url: '/models/student/alarm_clock_01/alarm_clock_01_1k.gltf', targetSize: 1.75 },
  { url: '/models/student/chemistry_set/chemistry_set_1k.gltf', targetSize: 2.15 },
  { url: '/models/student/headphones/headphones.gltf', targetSize: 1.75 },
];

// Teacher-specific studio photorealistic classroom & lab 3D models
const TEACHER_MODELS: ModelSpec[] = [
  { url: '/models/teacher/standing_chalkboard_01/standing_chalkboard_01_1k.gltf', targetSize: 2.25 },
  { url: '/models/teacher/clipboard/clipboard_1k.gltf', targetSize: 1.85 },
  { url: '/models/teacher/book_encyclopedia_set_01/book_encyclopedia_set_01_1k.gltf', targetSize: 2.0 },
  { url: '/models/teacher/desk_lamp_arm_01/desk_lamp_arm_01_1k.gltf', targetSize: 2.05 },
  { url: '/models/teacher/round_spectacles/round_spectacles_1k.gltf', targetSize: 1.8 },
  { url: '/models/teacher/industrial_microscope/industrial_microscope_1k.gltf', targetSize: 2.2 },
];

interface ChoreographedProp {
  pivot: THREE.Group;
  modelIdx: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  baseScale: number;
  driftX: number; // Left <-> Right glide across scroll
  driftY: number; // Up <-> Down vertical parallax travel across scroll
  driftZ: number; // Forward/back Z zoom wave on scroll
  phase: number;
  floatFreq: number;
  floatAmp: number;
  spinSpeedY: number;
  scrollSpinY: number;
  scrollTiltX: number;
  baseRotX: number;
  baseRotY: number;
  baseRotZ: number;
  ptrAmp: number;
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

function createBokehSprite(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(220,242,255,0.75)');
    grad.addColorStop(0.65, 'rgba(130,190,255,0.18)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function normalizeModelRoot(rawRoot: THREE.Object3D, targetSize: number): THREE.Group {
  const box = new THREE.Box3().setFromObject(rawRoot);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scale = targetSize / maxDim;

  const wrapper = new THREE.Group();
  rawRoot.position.sub(center);
  wrapper.add(rawRoot);
  wrapper.scale.setScalar(scale);
  return wrapper;
}

export const Background3DCanvas: React.FC<Background3DCanvasProps> = ({
  reduceMotion = false,
  themeMode = 'dark',
  role = 'student',
  intensity = 'full',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const perfTier = useDevicePerfTier();

  useEffect(() => {
    if (intensity === 'off' || perfTier === 'low') return;
    const mount = mountRef.current;
    if (!mount) return;

    const isMid = perfTier === 'mid';
    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && !isMid,
        alpha: true,
        powerPreference: isMid ? 'default' : 'high-performance',
      });
    } catch {
      return;
    }

    const isLight = themeMode === 'light';
    const isTeacher = role === 'teacher';
    const isMobile = window.innerWidth < 640;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isLight ? 1.32 : 1.48;
    const maxDpr = isSoftwareGl ? 1 : isMid ? 1.15 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    mount.appendChild(renderer.domElement);

    const maxAnisotropy = isMid
      ? 1
      : Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(isLight ? 0xeef3fc : 0x05091e, isLight ? 0.008 : 0.01);

    const camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      90
    );
    camera.position.set(0, 0, 14.5);

    const disposables: Array<{ dispose: () => void }> = [];

    if (!isMid) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.035);
      scene.environment = envTarget.texture;
      pmrem.dispose();
      disposables.push(envTarget);
    }

    const hemi = new THREE.HemisphereLight(
      0xf8fafc,
      isLight ? 0x94a3b8 : 0x1e293b,
      isMid ? 2.2 : 1.8
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, isMid ? 2.6 : 2.8);
    keyLight.position.set(7, 9, 10);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(
      isTeacher ? 0xfb7185 : 0x38bdf8,
      isLight ? 1.55 : 2.1
    );
    rimLight.position.set(-8, 2, -4);
    scene.add(rimLight);

    if (!isMid) {
      const accentFill = new THREE.DirectionalLight(
        isTeacher ? 0xfbbf24 : 0xc084fc,
        1.35
      );
      accentFill.position.set(5, -5, 5);
      scene.add(accentFill);
    }

    // Subtle spatial bokeh particles
    const particleCount = isMid ? 34 : isMobile ? 65 : 120;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const cPrimary = new THREE.Color(isLight ? 0x0284c7 : 0x38bdf8);
    const cSecondary = new THREE.Color(
      isTeacher ? (isLight ? 0xe11d48 : 0xfb7185) : isLight ? 0x7c3aed : 0xc084fc
    );
    const cAccent = new THREE.Color(isLight ? 0x0ea5e9 : 0xfbbf24);
    const paletteCols = [cPrimary, cSecondary, cAccent];

    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 32;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 20;
      positions[i * 3 + 2] = -5 - Math.random() * 18;
      const c = i % 7 === 0 ? cAccent : paletteCols[i % 2];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const bokehTex = createBokehSprite();
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const starMat = new THREE.PointsMaterial({
      size: intensity === 'soft' ? 0.2 : isLight ? 0.26 : 0.25,
      map: bokehTex,
      vertexColors: true,
      transparent: true,
      opacity: intensity === 'soft' ? (isLight ? 0.22 : 0.42) : isLight ? 0.34 : 0.58,
      blending: isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);
    disposables.push(bokehTex, starGeo, starMat);

    // Delicate orbital hairline rings in background depth
    const ribbonGroup = new THREE.Group();
    ribbonGroup.position.set(0, 0, -15);
    const ringGeoA = new THREE.TorusGeometry(7.6, 0.016, 8, 128);
    const ringGeoB = new THREE.TorusGeometry(10.2, 0.013, 8, 128);
    const ringMatA = new THREE.MeshBasicMaterial({
      color: isLight ? 0x0284c7 : 0x38bdf8,
      transparent: true,
      opacity: intensity === 'soft' ? 0.08 : isLight ? 0.12 : 0.2,
    });
    const ringMatB = new THREE.MeshBasicMaterial({
      color: isTeacher ? (isLight ? 0xe11d48 : 0xfb7185) : isLight ? 0x7c3aed : 0xa855f7,
      transparent: true,
      opacity: intensity === 'soft' ? 0.06 : isLight ? 0.1 : 0.16,
    });
    const ringA = new THREE.Mesh(ringGeoA, ringMatA);
    const ringB = new THREE.Mesh(ringGeoB, ringMatB);
    ringA.rotation.x = 0.65;
    ringB.rotation.y = 0.55;
    ribbonGroup.add(ringA, ringB);
    scene.add(ribbonGroup);
    disposables.push(ringGeoA, ringGeoB, ringMatA, ringMatB);

    // Carefully framed Left/Right/Up/Down 3D Showcase Tracks (never clipped at top/bottom edge)
    const propsGroup = new THREE.Group();
    scene.add(propsGroup);

    const modelSpecs = isTeacher ? TEACHER_MODELS : STUDENT_MODELS;
    const scaleBias = intensity === 'soft' ? 0.72 : isMobile ? 0.62 : 0.96;
    const zBias = intensity === 'soft' ? -4.0 : 0;

    const desktopSlots: Array<Omit<ChoreographedProp, 'pivot'>> = [
      // Left upper showcase (cleanly framed, sweeps right & down on scroll)
      { modelIdx: 0, baseX: -7.5, baseY: 2.35, baseZ: 0.4 + zBias, baseScale: 1.05 * scaleBias, driftX: 2.4, driftY: 4.4, driftZ: 1.8, phase: 0.0, floatFreq: 0.85, floatAmp: 0.22, spinSpeedY: 0.24, scrollSpinY: 2.9, scrollTiltX: 0.75, baseRotX: 0.2, baseRotY: 0.55, baseRotZ: -0.1, ptrAmp: 0.5 },
      // Right upper showcase (sweeps left & up on scroll)
      { modelIdx: 1, baseX: 7.5, baseY: 2.25, baseZ: 0.3 + zBias, baseScale: 1.02 * scaleBias, driftX: -2.5, driftY: -4.2, driftZ: 2.0, phase: 0.9, floatFreq: 0.9, floatAmp: 0.24, spinSpeedY: -0.26, scrollSpinY: -3.1, scrollTiltX: -0.7, baseRotX: 0.18, baseRotY: -0.5, baseRotZ: 0.12, ptrAmp: 0.55 },
      // Left mid-lower showcase
      { modelIdx: 2, baseX: -8.0, baseY: -2.25, baseZ: -0.8 + zBias, baseScale: 1.06 * scaleBias, driftX: 2.9, driftY: -4.0, driftZ: 1.9, phase: 1.7, floatFreq: 0.76, floatAmp: 0.2, spinSpeedY: 0.22, scrollSpinY: 2.6, scrollTiltX: 0.68, baseRotX: 0.3, baseRotY: 0.8, baseRotZ: 0.08, ptrAmp: 0.45 },
      // Right mid-lower showcase
      { modelIdx: 3, baseX: 8.1, baseY: -2.15, baseZ: -0.6 + zBias, baseScale: 1.02 * scaleBias, driftX: -2.8, driftY: 4.4, driftZ: 1.9, phase: 2.5, floatFreq: 0.84, floatAmp: 0.22, spinSpeedY: -0.24, scrollSpinY: -2.8, scrollTiltX: -0.65, baseRotX: -0.14, baseRotY: -0.75, baseRotZ: -0.14, ptrAmp: 0.48 },
      // Far left flank
      { modelIdx: 4, baseX: -9.8, baseY: 0.15, baseZ: -3.0 + zBias, baseScale: 1.12 * scaleBias, driftX: 3.4, driftY: 5.0, driftZ: 2.4, phase: 3.2, floatFreq: 0.72, floatAmp: 0.24, spinSpeedY: 0.28, scrollSpinY: 3.4, scrollTiltX: 0.85, baseRotX: 0.32, baseRotY: 0.3, baseRotZ: 0.15, ptrAmp: 0.38 },
      // Far right flank
      { modelIdx: 5, baseX: 9.8, baseY: -0.15, baseZ: -3.2 + zBias, baseScale: 1.1 * scaleBias, driftX: -3.4, driftY: -5.0, driftZ: 2.4, phase: 4.0, floatFreq: 0.78, floatAmp: 0.22, spinSpeedY: -0.27, scrollSpinY: -3.2, scrollTiltX: -0.82, baseRotX: 0.14, baseRotY: -0.45, baseRotZ: -0.15, ptrAmp: 0.4 },
      // Secondary mid-scroll wave — Left
      { modelIdx: 1, baseX: -6.2, baseY: 3.6, baseZ: -2.8 + zBias, baseScale: 0.92 * scaleBias, driftX: 2.5, driftY: -5.8, driftZ: 2.2, phase: 4.8, floatFreq: 0.9, floatAmp: 0.2, spinSpeedY: 0.24, scrollSpinY: 2.9, scrollTiltX: 0.72, baseRotX: -0.2, baseRotY: 1.0, baseRotZ: 0.08, ptrAmp: 0.4 },
      // Secondary mid-scroll wave — Right
      { modelIdx: 0, baseX: 6.3, baseY: -3.5, baseZ: -2.7 + zBias, baseScale: 0.92 * scaleBias, driftX: -2.5, driftY: 5.8, driftZ: 2.2, phase: 5.4, floatFreq: 0.82, floatAmp: 0.2, spinSpeedY: -0.23, scrollSpinY: -2.8, scrollTiltX: -0.7, baseRotX: 0.22, baseRotY: -0.95, baseRotZ: -0.1, ptrAmp: 0.4 },
    ];

    const slotCount = isMid ? 3 : intensity === 'soft' ? 6 : isMobile ? 6 : desktopSlots.length;
    const activeSlotConfigs = isMobile || isMid
      ? desktopSlots.slice(0, slotCount).map((s, idx) => ({
          ...s,
          baseX: (idx % 2 === 0 ? -1 : 1) * (2.9 + (idx % 3) * 0.4),
          baseY: idx < 2 ? 2.5 : idx < 4 ? -2.4 : 0.2,
          baseZ: -2.0 - idx * 0.7 + zBias,
          driftX: (idx % 2 === 0 ? 1 : -1) * 1.25,
          driftY: (idx % 2 === 0 ? 1 : -1) * 3.2,
        }))
      : desktopSlots.slice(0, slotCount);

    const props: ChoreographedProp[] = [];
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('/draco/');
    const gltfLoader = new GLTFLoader();
    gltfLoader.setDRACOLoader(dracoLoader);

    let disposed = false;

    const registerDisposables = (root: THREE.Object3D) => {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          if (mesh.geometry) disposables.push(mesh.geometry);
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            if (!m) return;
            if ('envMapIntensity' in m) {
              (m as THREE.MeshStandardMaterial).envMapIntensity = isLight ? 1.35 : 1.55;
            }
            disposables.push(m);
            const std = m as THREE.MeshStandardMaterial;
            [std.map, std.normalMap, std.roughnessMap, std.metalnessMap, std.aoMap].forEach((tex) => {
              if (tex) {
                tex.anisotropy = maxAnisotropy;
                disposables.push(tex);
              }
            });
          });
        }
      });
    };

    const templateCache = new Map<number, THREE.Group>();

    const attachSlot = (cfg: Omit<ChoreographedProp, 'pivot'>, template: THREE.Group) => {
      const pivot = new THREE.Group();
      const instance = template.clone(true);
      pivot.add(instance);
      pivot.position.set(cfg.baseX, cfg.baseY, cfg.baseZ);
      pivot.rotation.set(cfg.baseRotX, cfg.baseRotY, cfg.baseRotZ);
      pivot.scale.setScalar(cfg.baseScale);
      propsGroup.add(pivot);
      props.push({ ...cfg, pivot });
    };

    const neededModelIndices = Array.from(new Set(activeSlotConfigs.map((c) => c.modelIdx)));
    for (const mIdx of neededModelIndices) {
      const spec = modelSpecs[mIdx % modelSpecs.length];
      gltfLoader.load(
        spec.url,
        (gltf) => {
          if (disposed) {
            registerDisposables(gltf.scene);
            return;
          }
          const normalized = normalizeModelRoot(gltf.scene, spec.targetSize);
          registerDisposables(normalized);
          templateCache.set(mIdx, normalized);

          for (const cfg of activeSlotConfigs) {
            if (cfg.modelIdx === mIdx) {
              attachSlot(cfg, normalized);
            }
          }
        },
        undefined,
        () => {
          // Graceful skip if an individual mesh fails
        }
      );
    }

    let targetScrollNorm = 0;
    let currentScrollNorm = 0;
    let lastScrollY = window.scrollY;
    let scrollVelocity = 0;
    let smoothVelocity = 0;
    let pointerX = 0;
    let pointerY = 0;
    let smoothPointerX = 0;
    let smoothPointerY = 0;

    let lastScrollActiveAt = 0;

    const updateScroll = () => {
      const y = window.scrollY;
      const dy = y - lastScrollY;
      lastScrollY = y;
      scrollVelocity = THREE.MathUtils.clamp(scrollVelocity + dy * 0.011, -1.6, 1.6);
      lastScrollActiveAt = performance.now();

      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      targetScrollNorm = THREE.MathUtils.clamp(y / maxScroll, 0, 1);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isMid) return;
      pointerX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      pointerY = -(e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };

    const onResize = () => {
      if (!renderer) return;
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const onContextLost = (e: Event) => e.preventDefault();
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('resize', onResize);
    updateScroll();

    let frameId = 0;
    const clock = new THREE.Clock();
    let lastDrawTime = 0;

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
            frameId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 8);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    const tick = (now = performance.now()) => {
      if (disposed || !renderer) return;

      // On mid-range phones: yield GPU briefly during active flick scrolling and cap to ~30fps
      if (isMid) {
        if (document.hidden || now - lastScrollActiveAt < 110) {
          frameId = window.requestAnimationFrame(tick);
          return;
        }
        if (now - lastDrawTime < 32) {
          frameId = window.requestAnimationFrame(tick);
          return;
        }
      }
      lastDrawTime = now;

      const delta = Math.min(0.05, clock.getDelta());
      const elapsed = clock.getElapsedTime();

      currentScrollNorm = THREE.MathUtils.damp(currentScrollNorm, targetScrollNorm, 5.4, delta);
      scrollVelocity = THREE.MathUtils.damp(scrollVelocity, 0, 5.5, delta);
      smoothVelocity = THREE.MathUtils.damp(smoothVelocity, scrollVelocity, 8, delta);
      smoothPointerX = THREE.MathUtils.damp(smoothPointerX, pointerX, 4.2, delta);
      smoothPointerY = THREE.MathUtils.damp(smoothPointerY, pointerY, 4.2, delta);

      const motionScale = reduceMotion ? 0.08 : 1;

      camera.position.x = smoothPointerX * 0.7 + Math.sin(currentScrollNorm * Math.PI * 1.5) * 0.65;
      camera.position.y = smoothPointerY * 0.45 + (0.5 - currentScrollNorm) * 1.9;
      camera.position.z = 14.5 - Math.sin(currentScrollNorm * Math.PI) * 1.25;
      camera.lookAt(smoothPointerX * 0.2, (0.5 - currentScrollNorm) * 0.9, -4);

      for (let i = 0; i < props.length; i++) {
        const p = props[i];
        const waveX = Math.sin(currentScrollNorm * Math.PI * 2 + p.phase) * p.driftX;
        const travelY = (0.5 - currentScrollNorm) * p.driftY;
        const bobY = Math.cos(elapsed * p.floatFreq + p.phase) * p.floatAmp * motionScale;
        const waveZ = Math.cos(currentScrollNorm * Math.PI * 2 + p.phase) * p.driftZ;

        p.pivot.position.x = p.baseX + waveX + smoothPointerX * p.ptrAmp;
        p.pivot.position.y = p.baseY + travelY + bobY + smoothPointerY * (p.ptrAmp * 0.65);
        p.pivot.position.z = p.baseZ + waveZ;

        p.pivot.rotation.y =
          p.baseRotY +
          elapsed * p.spinSpeedY * motionScale +
          currentScrollNorm * p.scrollSpinY +
          smoothVelocity * 0.55;
        p.pivot.rotation.x =
          p.baseRotX +
          Math.sin(elapsed * 0.55 + p.phase) * 0.14 * motionScale +
          currentScrollNorm * p.scrollTiltX +
          smoothVelocity * 0.42 +
          smoothPointerY * 0.16;
        p.pivot.rotation.z =
          p.baseRotZ + Math.cos(currentScrollNorm * Math.PI * 1.6 + p.phase) * 0.18;
      }

      ribbonGroup.rotation.z = elapsed * 0.035 * motionScale + currentScrollNorm * Math.PI * 0.55;
      ribbonGroup.rotation.x = 0.25 + currentScrollNorm * 0.42 + smoothPointerY * 0.06;
      ringA.rotation.x = 0.65 + currentScrollNorm * 0.85;
      ringB.rotation.y = 0.55 - currentScrollNorm * 0.95;

      stars.rotation.y = elapsed * 0.02 * motionScale + currentScrollNorm * 0.36;
      stars.rotation.x = currentScrollNorm * 0.18;
      stars.position.z = Math.sin(currentScrollNorm * Math.PI) * 2.2;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(() => tick());
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(() => tick());
    } else {
      frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('scroll', updateScroll);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      renderer?.domElement.removeEventListener('webglcontextlost', onContextLost);

      templateCache.clear();
      dracoLoader.dispose();
      for (const d of disposables) {
        d.dispose();
      }
      renderer?.dispose();
      if (renderer?.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [reduceMotion, themeMode, role, intensity, perfTier]);

  if (intensity === 'off') {
    return null;
  }

  if (perfTier === 'low') {
    const isLight = themeMode === 'light';
    const isTeacher = role === 'teacher';
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
        style={{
          background: isLight
            ? isTeacher
              ? 'radial-gradient(circle at 18% 12%, rgba(225,29,72,0.12), transparent 52%), radial-gradient(circle at 82% 24%, rgba(2,132,199,0.12), transparent 55%)'
              : 'radial-gradient(circle at 18% 12%, rgba(2,132,199,0.12), transparent 52%), radial-gradient(circle at 82% 24%, rgba(124,58,237,0.12), transparent 55%)'
            : isTeacher
              ? 'radial-gradient(circle at 18% 12%, rgba(251,113,133,0.16), transparent 52%), radial-gradient(circle at 82% 24%, rgba(56,189,248,0.14), transparent 55%)'
              : 'radial-gradient(circle at 18% 12%, rgba(56,189,248,0.16), transparent 52%), radial-gradient(circle at 82% 24%, rgba(168,85,247,0.15), transparent 55%)',
        }}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
    >
      <div ref={mountRef} className="w-full h-full" />
      <div
        className={`absolute inset-0 transition-colors duration-300 ${
          themeMode === 'light'
            ? 'bg-radial from-[#EEF3FC]/30 via-[#EEF3FC]/15 to-transparent'
            : 'bg-radial from-[#05091E]/40 via-[#05091E]/22 to-[#05091E]/15'
        }`}
      />
    </div>
  );
};
