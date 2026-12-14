import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { FrameKey } from './worldPins';

/**
 * The world hero's live emblem.
 *
 * The GLB holds the emblem exactly as it stands in the Blender scene, plus the
 * scene's two cameras. The canvas covers only the emblem's box inside the
 * hero frame, and the camera renders only that part of its view
 * (`setViewOffset`), so the live emblem lands on the same pixels the rendered
 * layers left for it — no re-framing, no drift between WebGL and the images.
 *
 * Motion: a faint light crosses the face now and then, and the emblem leans a
 * little toward the pointer. The loop follows the site's rules (see
 * BaghNoorCanvas): it stops when the tab is hidden, when the hero is
 * offscreen and under the footer's pause control; reduced motion renders one
 * still frame. Everything is disposed on unmount.
 */

const MODEL_URL = '/models/world-emblem.glb';
const CAMERA_NAME: Record<FrameKey, string> = { wide: 'Hero_Cam', tall: 'Mobile_Cam' };

export interface EmblemRegion {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

interface EmblemCanvasProps {
  frame: FrameKey;
  /** The canvas's box inside the frame, as fractions of the frame. */
  region: EmblemRegion;
  /** The scene camera's vertical field of view for this frame, in radians. */
  yfov: number;
  /** Pointer position over the hero, -1..1 on both axes; read every frame. */
  pointer: React.RefObject<{ x: number; y: number }>;
  onReady?: () => void;
}

const FACE_VERTEX = /* glsl */ `
  // The logo's own 2D coordinates, from the mesh's local position: x runs
  // across the image, and the image's up is the mesh's -z after the Y-up
  // conversion. (The optimiser drops UVs no texture reads.)
  uniform vec3 uMin;
  uniform vec3 uMax;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vUv = vec2((position.x - uMin.x) / (uMax.x - uMin.x), (uMax.z - position.z) / (uMax.z - uMin.z));
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = -mv.xyz;
    vNormal = normalMatrix * normal;
    gl_Position = projectionMatrix * mv;
  }
`;

// The face carries the gradient logo's two inks at full strength, left to
// right: copper on the globe, sea blue on the griffin, with a short crossing. The
// stops are the logo file's colours as the lit sculpture shows them in the
// rendered scene, so the live emblem and the rendered still are one object.
// A faint band of light now and then crosses it, like a passing reflection.
const EMBLEM_STOPS: readonly (readonly [number, string])[] = [
  [0.0, '#c2742f'],
  [0.3, '#b76932'],
  [0.42, '#a8643e'],
  [0.54, '#4c86c0'],
  [1.0, '#64a0d4'],
];
const FACE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uStops[5];
  uniform float uAt[5];
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  vec3 gradient(float x) {
    vec3 c = uStops[0];
    for (int i = 1; i < 5; i++) {
      c = mix(c, uStops[i], smoothstep(uAt[i - 1], uAt[i], x));
    }
    return c;
  }
  void main() {
    vec3 c = gradient(vUv.x);
    float band = vUv.x * 0.85 - vUv.y * 0.45 - (mod(uTime * 0.07, 3.0) - 0.6);
    float sweep = exp(-band * band * 90.0);
    float rim = pow(1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0), 3.0);
    c = c + vec3(1.0) * sweep * 0.18 + c * rim * 0.25;
    gl_FragColor = vec4(c, 1.0);
    // uniforms arrive linear; write the canvas's sRGB like the stills
    #include <colorspace_fragment>
  }
`;

export default function EmblemCanvas({ frame, region, yfov, pointer, onReady }: EmblemCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0x9fd8ff, 0x1a1020, 1.1));
    const key = new THREE.DirectionalLight(0xcfe8ff, 2.2);
    key.position.set(0, 20, 40);
    scene.add(key);
    const warm = new THREE.DirectionalLight(0xffb36b, 1.2);
    warm.position.set(-30, 5, 20);
    scene.add(warm);

    const faceMaterial = new THREE.ShaderMaterial({
      vertexShader: FACE_VERTEX,
      fragmentShader: FACE_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uStops: { value: EMBLEM_STOPS.map(([, hex]) => new THREE.Color(hex)) },
        uAt: { value: EMBLEM_STOPS.map(([at]) => at) },
        uMin: { value: new THREE.Vector3(-1, -1, -1) },
        uMax: { value: new THREE.Vector3(1, 1, 1) },
      },
    });
    const bodyMaterial = new THREE.MeshStandardMaterial({
      // The logo's pale outline: satin aluminium edges.
      color: 0x9aa6b2,
      metalness: 0.6,
      roughness: 0.45,
      emissive: 0x2a3542,
    });

    let camera: THREE.PerspectiveCamera | null = null;
    const pivot = new THREE.Group();
    scene.add(pivot);
    let disposed = false;
    let ready = false;
    const geometries: THREE.BufferGeometry[] = [];

    // ---- size: the canvas is a window onto the full frame
    const resize = () => {
      if (!camera) return;
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      const fullW = w / (region.x1 - region.x0);
      const fullH = h / (region.y1 - region.y0);
      camera.fov = THREE.MathUtils.radToDeg(yfov);
      camera.aspect = fullW / fullH;
      camera.setViewOffset(fullW, fullH, region.x0 * fullW, region.y0 * fullH, w, h);
      camera.updateProjectionMatrix();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);

    // ---- frame loop
    const clock = new THREE.Clock();
    const tilt = { x: 0, y: 0 };
    const restY = { value: 0 };
    const animate = () => {
      if (!camera) return;
      const t = clock.getElapsedTime();
      faceMaterial.uniforms.uTime.value = t;
      const p = pointer.current ?? { x: 0, y: 0 };
      tilt.x += (p.x - tilt.x) * 0.06;
      tilt.y += (p.y - tilt.y) * 0.06;
      pivot.rotation.y = tilt.x * 0.09;
      pivot.rotation.x = tilt.y * 0.05;
      pivot.position.y = restY.value + Math.sin(t * 0.8) * 0.12;
      renderer.render(scene, camera);
    };

    // ---- run control: tab hidden, offscreen, the footer's pause, reduced motion
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let offscreen = false;
    let hiddenTab = document.hidden;
    let paused = document.documentElement.getAttribute('data-motion') === 'paused';
    const syncLoop = () => {
      if (!ready) return;
      if (offscreen || hiddenTab || paused) {
        renderer.setAnimationLoop(null);
      } else if (reducedMotion.matches) {
        animate();
        renderer.setAnimationLoop(null);
      } else {
        renderer.setAnimationLoop(animate);
      }
    };
    const intersection = new IntersectionObserver(
      ([entry]) => {
        offscreen = !entry?.isIntersecting;
        syncLoop();
      },
      { rootMargin: '80px' }
    );
    intersection.observe(host);
    const onVisibility = () => {
      hiddenTab = document.hidden;
      syncLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);
    const control = new MutationObserver(() => {
      paused = document.documentElement.getAttribute('data-motion') === 'paused';
      syncLoop();
    });
    control.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
    reducedMotion.addEventListener('change', syncLoop);

    // ---- load the emblem and the scene's camera
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.load(
      MODEL_URL,
      (gltf) => {
        if (disposed) return;
        gltf.scene.updateMatrixWorld(true);
        let found: THREE.PerspectiveCamera | null = null;
        gltf.scene.traverse((o) => {
          const named = o.name === CAMERA_NAME[frame] || o.parent?.name === CAMERA_NAME[frame];
          if (!found && named && (o as THREE.PerspectiveCamera).isPerspectiveCamera) {
            found = o as THREE.PerspectiveCamera;
          }
        });
        const mesh = gltf.scene.getObjectsByProperty('isMesh', true) as THREE.Mesh[];
        if (!found || mesh.length === 0) return;
        const cam = found as THREE.PerspectiveCamera;
        // Detach the camera with its world transform intact.
        const world = cam.matrixWorld.clone();
        camera = cam;
        camera.removeFromParent();
        world.decompose(camera.position, camera.quaternion, camera.scale);
        camera.updateMatrixWorld(true);

        // Re-home the emblem under a pivot at its own centre, so tilting
        // turns it in place instead of swinging it around the scene origin.
        const box = new THREE.Box3();
        for (const m of mesh) box.expandByObject(m);
        const centre = box.getCenter(new THREE.Vector3());
        pivot.position.copy(centre);
        restY.value = centre.y;
        const local = new THREE.Box3();
        for (const m of mesh) {
          m.geometry.computeBoundingBox();
          if (m.geometry.boundingBox) local.union(m.geometry.boundingBox);
        }
        faceMaterial.uniforms.uMin.value.copy(local.min);
        faceMaterial.uniforms.uMax.value.copy(local.max);
        for (const m of mesh) {
          const mWorld = m.matrixWorld.clone();
          m.removeFromParent();
          mWorld.decompose(m.position, m.quaternion, m.scale);
          m.position.sub(centre);
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          const swapped = mats.map((mat) => (/face/i.test(mat.name) ? faceMaterial : bodyMaterial));
          for (const mat of mats) mat.dispose();
          m.material = swapped.length === 1 ? swapped[0] : swapped;
          geometries.push(m.geometry);
          pivot.add(m);
        }
        resize();
        ready = true;
        animate();
        onReady?.();
        syncLoop();
      },
      undefined,
      () => {
        // The rendered emblem image stays on screen: nothing to hand over to.
      }
    );

    return () => {
      disposed = true;
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      intersection.disconnect();
      control.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      reducedMotion.removeEventListener('change', syncLoop);
      for (const g of geometries) g.dispose();
      faceMaterial.dispose();
      bodyMaterial.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [frame, region, yfov, pointer, onReady]);

  return <div ref={hostRef} className="absolute inset-0" />;
}
