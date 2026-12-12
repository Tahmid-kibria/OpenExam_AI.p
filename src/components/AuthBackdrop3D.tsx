import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { useDevicePerfTier } from '../utils/deviceTier';

interface AuthBackdrop3DProps {
  mode: 'login' | 'signup' | 'guest';
  role?: 'student' | 'teacher';
  signupStep?: number;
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

export const AuthBackdrop3D: React.FC<AuthBackdrop3DProps> = ({
  mode,
  role = 'student',
  signupStep = 1,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ mode, role, signupStep });
  const perfTier = useDevicePerfTier();

  useEffect(() => {
    stateRef.current = { mode, role, signupStep };
  }, [mode, role, signupStep]);

  useEffect(() => {
    if (perfTier === 'low') return;
    const mount = mountRef.current;
    if (!mount) return;

    const isMid = perfTier === 'mid';
    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && !isMid,
        alpha: false,
        powerPreference: isMid ? 'default' : 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    const maxDpr = isSoftwareGl ? 1 : isMid ? 1.15 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030716);
    scene.fog = new THREE.FogExp2(0x030716, 0.022);

    const camera = new THREE.PerspectiveCamera(
      48,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      90
    );
    camera.position.set(0, 0, 12.2);

    const disposables: Array<{ dispose: () => void }> = [];
    if (!isMid) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      pmrem.dispose();
      disposables.push(envTarget);
    }

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x0b122b, isMid ? 1.55 : 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, isMid ? 3.1 : 2.6);
    keyLight.position.set(7, 10, 12);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.8);
    rimLight.position.set(-8, -4, -6);
    scene.add(rimLight);

    const accentCyan = new THREE.PointLight(0x38bdf8, 36, 36, 1.35);
    accentCyan.position.set(-7.5, 4.5, 5.5);
    scene.add(accentCyan);

    const accentViolet = new THREE.PointLight(0xa855f7, 36, 36, 1.35);
    accentViolet.position.set(7.5, -3.5, 5.5);
    scene.add(accentViolet);

    // Procedural Cosmic Nebula Backdrop Sphere (ensures rich depth even without CSS overlays)
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 512;
    skyCanvas.height = 256;
    const skyCtx = skyCanvas.getContext('2d');
    if (skyCtx) {
      const grad = skyCtx.createLinearGradient(0, 0, 512, 256);
      grad.addColorStop(0, '#020617');
      grad.addColorStop(0.35, '#071330');
      grad.addColorStop(0.65, '#110b2e');
      grad.addColorStop(1, '#030716');
      skyCtx.fillStyle = grad;
      skyCtx.fillRect(0, 0, 512, 256);

      const glow1 = skyCtx.createRadialGradient(130, 80, 5, 130, 80, 140);
      glow1.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
      glow1.addColorStop(1, 'rgba(56, 189, 248, 0)');
      skyCtx.fillStyle = glow1;
      skyCtx.fillRect(0, 0, 512, 256);

      const glow2 = skyCtx.createRadialGradient(385, 175, 5, 385, 175, 155);
      glow2.addColorStop(0, 'rgba(168, 85, 247, 0.32)');
      glow2.addColorStop(1, 'rgba(168, 85, 247, 0)');
      skyCtx.fillStyle = glow2;
      skyCtx.fillRect(0, 0, 512, 256);
    }
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyGeo = new THREE.SphereGeometry(42, 32, 20);
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDome);
    disposables.push(skyTex, skyGeo, skyMat);

    // Studio PBR Materials
    const glassCyanMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.42,
      roughness: 0.14,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const glassVioletMat = new THREE.MeshPhysicalMaterial({
      color: 0xc084fc,
      emissive: 0x7c3aed,
      emissiveIntensity: 0.4,
      roughness: 0.16,
      metalness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
    });
    const coralMat = new THREE.MeshPhysicalMaterial({
      color: 0xfb7185,
      emissive: 0xe11d48,
      emissiveIntensity: 0.36,
      roughness: 0.2,
      metalness: 0.24,
      clearcoat: 0.9,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.32,
      roughness: 0.22,
      metalness: 0.88,
    });
    const pearlMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0x1e293b,
      emissiveIntensity: 0.12,
      roughness: 0.32,
      metalness: 0.12,
    });
    const navyMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.48,
      metalness: 0.25,
    });
    disposables.push(glassCyanMat, glassVioletMat, coralMat, goldMat, pearlMat, navyMat);

    // 1. Left Hero: Composite 3D Kepler Academic Gyroscope (visible clearly on left flank)
    const gyroGroup = new THREE.Group();
    const coreGeo = new THREE.IcosahedronGeometry(0.92, 1);
    const ringGeoA = new THREE.TorusGeometry(1.55, 0.07, 18, 64);
    const ringGeoB = new THREE.TorusGeometry(2.02, 0.055, 18, 64);
    const ringGeoC = new THREE.TorusGeometry(2.45, 0.04, 16, 64);
    const satGeo = new THREE.OctahedronGeometry(0.22, 0);

    const coreMesh = new THREE.Mesh(coreGeo, glassCyanMat);
    const ringA = new THREE.Mesh(ringGeoA, goldMat);
    ringA.rotation.x = Math.PI / 3;
    const ringB = new THREE.Mesh(ringGeoB, glassVioletMat);
    ringB.rotation.y = Math.PI / 4;
    const ringC = new THREE.Mesh(ringGeoC, coralMat);
    ringC.rotation.x = -Math.PI / 5;
    const satA = new THREE.Mesh(satGeo, goldMat);
    satA.position.set(2.02, 0, 0);
    const satB = new THREE.Mesh(satGeo, pearlMat);
    satB.position.set(-1.55, 0.45, 0.55);

    gyroGroup.add(coreMesh, ringA, ringB, ringC, satA, satB);
    gyroGroup.position.set(-6.4, 1.8, 0.6);
    scene.add(gyroGroup);
    disposables.push(coreGeo, ringGeoA, ringGeoB, ringGeoC, satGeo);

    // 2. Right Hero: Composite 3D Graduation Cap + Open Academic Tome (visible clearly on right flank)
    const scholarGroup = new THREE.Group();
    const mortarGeo = new THREE.BoxGeometry(1.9, 0.12, 1.9);
    const capCrownGeo = new THREE.CylinderGeometry(0.62, 0.68, 0.56, 24);
    const capBtnGeo = new THREE.SphereGeometry(0.14, 16, 16);
    const tasselGeo = new THREE.CylinderGeometry(0.04, 0.055, 0.78, 12);

    const mortar = new THREE.Mesh(mortarGeo, glassVioletMat);
    mortar.position.set(0, 0.88, 0);
    mortar.rotation.y = Math.PI / 4;
    const crown = new THREE.Mesh(capCrownGeo, navyMat);
    crown.position.set(0, 0.56, 0);
    const capBtn = new THREE.Mesh(capBtnGeo, goldMat);
    capBtn.position.set(0, 0.96, 0);
    const tassel = new THREE.Mesh(tasselGeo, goldMat);
    tassel.position.set(0.74, 0.48, 0.38);
    tassel.rotation.z = -0.32;

    const coverGeo = new THREE.BoxGeometry(1.05, 1.42, 0.08);
    const pageGeo = new THREE.BoxGeometry(0.96, 1.32, 0.14);
    const spineGeo = new THREE.CylinderGeometry(0.1, 0.1, 1.44, 16);

    const bookLeft = new THREE.Mesh(coverGeo, glassCyanMat);
    bookLeft.position.set(-0.52, -1.1, 0);
    bookLeft.rotation.y = 0.38;
    const bookRight = new THREE.Mesh(coverGeo, glassCyanMat);
    bookRight.position.set(0.52, -1.1, 0);
    bookRight.rotation.y = -0.38;
    const pageLeft = new THREE.Mesh(pageGeo, pearlMat);
    pageLeft.position.set(-0.48, -1.1, 0.08);
    pageLeft.rotation.y = 0.34;
    const pageRight = new THREE.Mesh(pageGeo, pearlMat);
    pageRight.position.set(0.48, -1.1, 0.08);
    pageRight.rotation.y = -0.34;
    const spine = new THREE.Mesh(spineGeo, goldMat);
    spine.position.set(0, -1.1, -0.02);

    scholarGroup.add(mortar, crown, capBtn, tassel, bookLeft, bookRight, pageLeft, pageRight, spine);
    scholarGroup.position.set(6.4, 0.9, 0.8);
    scene.add(scholarGroup);
    disposables.push(mortarGeo, capCrownGeo, capBtnGeo, tasselGeo, coverGeo, pageGeo, spineGeo);

    // 3. Lower-Left Composite 3D Crystal Knowledge Prism Cluster
    const prismGroup = new THREE.Group();
    const prismGeo = new THREE.OctahedronGeometry(0.82, 0);
    const haloGeo = new THREE.TorusGeometry(1.25, 0.045, 14, 52);
    const prismMain = new THREE.Mesh(prismGeo, coralMat);
    const prismHalo1 = new THREE.Mesh(haloGeo, goldMat);
    prismHalo1.rotation.x = Math.PI / 2.4;
    const prismHalo2 = new THREE.Mesh(haloGeo, glassCyanMat);
    prismHalo2.rotation.y = Math.PI / 2.2;
    const prismOrbitDot = new THREE.Mesh(capBtnGeo, goldMat);
    prismOrbitDot.position.set(1.25, 0, 0);
    prismGroup.add(prismMain, prismHalo1, prismHalo2, prismOrbitDot);
    prismGroup.position.set(-5.8, -3.0, 0.2);
    scene.add(prismGroup);
    disposables.push(prismGeo, haloGeo);

    // 4. Lower-Right Composite 3D Atomic Knowledge Helix
    const atomGroup = new THREE.Group();
    const nucleusGeo = new THREE.SphereGeometry(0.44, 24, 24);
    const orbitGeo = new THREE.TorusGeometry(1.28, 0.038, 14, 56);
    const electronGeo = new THREE.SphereGeometry(0.14, 16, 16);

    const nucleus = new THREE.Mesh(nucleusGeo, goldMat);
    const orbit1 = new THREE.Mesh(orbitGeo, glassCyanMat);
    orbit1.rotation.set(0.65, 0.35, 0);
    const orbit2 = new THREE.Mesh(orbitGeo, glassVioletMat);
    orbit2.rotation.set(-0.7, 0.9, 0.4);
    const orbit3 = new THREE.Mesh(orbitGeo, coralMat);
    orbit3.rotation.set(0.15, -0.5, 1.1);
    const electron1 = new THREE.Mesh(electronGeo, pearlMat);
    electron1.position.set(1.28, 0, 0);
    orbit1.add(electron1);

    atomGroup.add(nucleus, orbit1, orbit2, orbit3);
    atomGroup.position.set(5.9, -2.9, 0.3);
    scene.add(atomGroup);
    disposables.push(nucleusGeo, orbitGeo, electronGeo);

    // 5. Sweeping Background Orbital Ring Framing the Center Card
    const grandRingGeo = new THREE.TorusGeometry(6.8, 0.028, 12, 120);
    const grandRing = new THREE.Mesh(grandRingGeo, glassCyanMat);
    grandRing.position.set(0, 0, -2.6);
    grandRing.rotation.set(0.95, 0.22, 0.15);
    scene.add(grandRing);
    disposables.push(grandRingGeo);

    // 6. Luminous Multi-Color Starfield Particles
    const starCount = isMid ? 120 : 260;
    const starPos = new Float32Array(starCount * 3);
    const starCols = new Float32Array(starCount * 3);
    const c1 = new THREE.Color(0x38bdf8);
    const c2 = new THREE.Color(0xc084fc);
    const c3 = new THREE.Color(0xfb7185);
    const c4 = new THREE.Color(0xfbbf24);
    const pal = [c1, c2, c3, c4];
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 30;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 20;
      starPos[i * 3 + 2] = -1 - Math.random() * 16;
      const col = pal[i % 4];
      starCols[i * 3] = col.r;
      starCols[i * 3 + 1] = col.g;
      starCols[i * 3 + 2] = col.b;
    }
    const starsGeo = new THREE.BufferGeometry();
    starsGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starsGeo.setAttribute('color', new THREE.BufferAttribute(starCols, 3));
    const starsMat = new THREE.PointsMaterial({
      size: 0.15,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const starPoints = new THREE.Points(starsGeo, starsMat);
    scene.add(starPoints);
    disposables.push(starsGeo, starsMat);

    let pointerX = 0;
    let pointerY = 0;
    let smoothX = 0;
    let smoothY = 0;

    const updateResponsivePlacement = () => {
      const aspect = window.innerWidth / Math.max(1, window.innerHeight);
      const spreadX = THREE.MathUtils.clamp(aspect * 3.8, 3.6, 6.8);
      gyroGroup.position.x = -spreadX;
      scholarGroup.position.x = spreadX;
      prismGroup.position.x = -spreadX * 0.9;
      atomGroup.position.x = spreadX * 0.9;
    };
    updateResponsivePlacement();

    const onPointerMove = (e: PointerEvent) => {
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
      updateResponsivePlacement();
    };

    if (!isMid) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let disposed = false;
    let lastRenderAt = 0;
    let lastScrollAt = 0;
    const minFrameMs = isMid ? 33 : 0;
    const clock = new THREE.Clock();

    const onScrollPause = () => {
      lastScrollAt = performance.now();
    };
    window.addEventListener('scroll', onScrollPause, { passive: true });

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

      if (document.hidden || (isMid && now - lastScrollAt < 100)) {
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
      const { mode: curMode, signupStep: curStep, role: curRole } = stateRef.current;

      if (!isMid) {
        smoothX = THREE.MathUtils.damp(smoothX, pointerX, 4.2, delta);
        smoothY = THREE.MathUtils.damp(smoothY, pointerY, 4.2, delta);
      }

      const modeXOffset = curMode === 'signup' ? 1.1 : curMode === 'guest' ? -1.0 : 0;
      const stepZoom = curMode === 'signup' ? (curStep - 1) * 0.25 : 0;

      camera.position.x = THREE.MathUtils.damp(camera.position.x, smoothX * 1.15 + modeXOffset * 0.4, 3.5, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, smoothY * 0.85, 3.5, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, 12.2 - stepZoom, 3.5, delta);
      camera.lookAt(smoothX * 0.25, smoothY * 0.2, 0);

      // Animate Gyroscope
      gyroGroup.position.y = 1.9 + Math.sin(elapsed * 0.9) * 0.38;
      gyroGroup.rotation.y = elapsed * 0.4 + (curStep - 1) * 0.35;
      gyroGroup.rotation.x = Math.sin(elapsed * 0.55) * 0.26;
      ringA.rotation.z += delta * 0.95;
      ringB.rotation.z -= delta * 0.72;
      ringC.rotation.y += delta * 0.6;

      // Animate Scholar Cap & Tome
      scholarGroup.position.y = 1.0 + Math.cos(elapsed * 0.85) * 0.35;
      scholarGroup.rotation.y = -0.45 + Math.sin(elapsed * 0.48) * 0.32 + (curMode === 'signup' ? 0.3 : 0);
      scholarGroup.rotation.z = Math.sin(elapsed * 0.6) * 0.08;

      // Animate Knowledge Prism Cluster
      prismGroup.position.y = -2.9 + Math.sin(elapsed * 1.1 + 1.4) * 0.32;
      prismGroup.rotation.y -= delta * 0.68;
      prismGroup.rotation.x = Math.cos(elapsed * 0.7) * 0.22;

      // Animate Atomic Helix
      atomGroup.position.y = -2.85 + Math.cos(elapsed * 0.95 + 0.8) * 0.3;
      atomGroup.rotation.y += delta * 0.55;
      orbit1.rotation.z += delta * 1.1;
      orbit2.rotation.x -= delta * 0.85;
      orbit3.rotation.y += delta * 0.75;

      // Animate Grand Orbital Ring & Stars
      grandRing.rotation.z = elapsed * 0.12;
      grandRing.rotation.x = 0.95 + Math.sin(elapsed * 0.35) * 0.12;
      starPoints.rotation.y = elapsed * 0.032;
      starPoints.rotation.x = elapsed * 0.015;

      accentCyan.position.x = -7.5 + Math.cos(elapsed * 0.5) * 2.5;
      accentViolet.color.setHex(curRole === 'teacher' ? 0xfb7185 : 0xa855f7);
      accentViolet.position.x = 7.5 + Math.sin(elapsed * 0.5) * 2.5;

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
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScrollPause);
      for (const d of disposables) d.dispose();
      renderer?.dispose();
      if (renderer?.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [perfTier]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#030716]"
      style={
        perfTier === 'low'
          ? {
              backgroundImage:
                'radial-gradient(circle at 18% 22%, rgba(56, 189, 248, 0.24), transparent 46%), radial-gradient(circle at 82% 76%, rgba(168, 85, 247, 0.22), transparent 50%), linear-gradient(155deg, #020617 0%, #071330 48%, #110b2e 100%)',
            }
          : undefined
      }
    >
      {perfTier !== 'low' && <div ref={mountRef} className="w-full h-full" />}
    </div>
  );
};
