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
 * The emblem is white crystal glass. Glass shows what is behind it, so the
 * shader is handed the hero's own city (the back and mid layers, composited
 * once into a texture) and samples it through each fragment's normal: the
 * live emblem bends the same city the rendered layers show around it. On top:
 * a Fresnel sheen, a soft inner light along the outline, and the rainbow
 * "fire" on the chamfered cut.
 *
 * Motion: a faint light crosses the glass now and then, and the emblem leans a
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

const GLASS_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = -mv.xyz;
    vNormal = normalMatrix * normal;
    gl_Position = projectionMatrix * mv;
  }
`;

/**
 * One shader for the three glass parts (Blender's Crystal_Face, _Side and
 * _Facet), told apart by uKind: 0 the clear front, 1 the sides, 2 the cut.
 * uRegion is the canvas's box in the hero frame (x0, y0, x1, y1 from the top
 * left), so a fragment finds the city pixel behind it in the frame texture.
 */
const GLASS_FRAGMENT = /* glsl */ `
  uniform sampler2D uScene;
  uniform vec4 uRegion;
  uniform vec2 uCanvas;
  uniform float uKind;
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vView;
  vec3 hue(float h) {
    return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  }
  void main() {
    vec3 n = normalize(vNormal);
    if (!gl_FrontFacing) n = -n;
    vec3 v = normalize(vView);
    float facing = max(dot(n, v), 0.0);
    float fres = pow(1.0 - facing, 3.0);

    // the city behind this fragment, bent through the glass
    vec2 c = gl_FragCoord.xy / uCanvas;
    vec2 frame = vec2(mix(uRegion.x, uRegion.z, c.x), mix(uRegion.w, uRegion.y, c.y));
    float bend = uKind > 1.5 ? 0.035 : (uKind > 0.5 ? 0.02 : 0.008);
    vec3 city = texture2D(uScene, vec2(frame.x, 1.0 - frame.y) + n.xy * bend).rgb;

    vec3 col = city * vec3(0.84, 0.9, 1.0) * (1.0 - fres * 0.5) + vec3(0.02, 0.025, 0.035);
    vec3 sheen = mix(vec3(0.35, 0.45, 0.65), vec3(1.0), fres);
    col += sheen * fres * 0.85;
    if (uKind > 1.5) {
      // the cut: brighter, with the fire of a gem
      col += vec3(0.82, 0.9, 1.0) * (0.12 + fres * 0.9);
      col += hue(facing * 2.2 + n.x * 0.6 + uTime * 0.03) * 0.22;
    } else if (uKind > 0.5) {
      col += vec3(0.8, 0.9, 1.0) * (0.08 + fres * 0.7);
    } else {
      col += vec3(0.8, 0.9, 1.0) * fres * 0.25;
    }
    // now and then a band of light crosses the glass
    float band = c.x * 0.85 - c.y * 0.45 - (mod(uTime * 0.07, 3.0) - 0.6);
    col += vec3(1.0) * exp(-band * band * 90.0) * 0.22;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

/** The hero frame behind the emblem: back and mid layers, composited once. */
function loadCityTexture(frame: FrameKey): Promise<THREE.CanvasTexture> {
  const load = (layer: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = `/world/${frame}-${layer}.webp`;
    });
  return Promise.all([load('back'), load('mid')]).then(([back, mid]) => {
    // half size is plenty for what the glass bends
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(back.naturalWidth / 2);
    canvas.height = Math.round(back.naturalHeight / 2);
    const g = canvas.getContext('2d');
    if (!g) throw new Error('no 2d context');
    g.drawImage(back, 0, 0, canvas.width, canvas.height);
    g.drawImage(mid, 0, 0, canvas.width, canvas.height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    return texture;
  });
}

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

    // shared uniforms: one city texture, one clock, one canvas size
    const shared = {
      uScene: { value: null as THREE.Texture | null },
      uRegion: { value: new THREE.Vector4(region.x0, region.y0, region.x1, region.y1) },
      uCanvas: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 },
    };
    const glass = (kind: number) =>
      new THREE.ShaderMaterial({
        vertexShader: GLASS_VERTEX,
        fragmentShader: GLASS_FRAGMENT,
        side: THREE.DoubleSide,
        uniforms: { ...shared, uKind: { value: kind } },
      });
    const faceMaterial = glass(0);
    const sideMaterial = glass(1);
    const facetMaterial = glass(2);
    const materialFor = (name: string) =>
      /facet/i.test(name) ? facetMaterial : /face/i.test(name) ? faceMaterial : sideMaterial;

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
      renderer.getDrawingBufferSize(shared.uCanvas.value);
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
      shared.uTime.value = t;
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
    Promise.all([loader.loadAsync(MODEL_URL), loadCityTexture(frame)]).then(
      ([gltf, city]) => {
        if (disposed) {
          city.dispose();
          return;
        }
        shared.uScene.value = city;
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
        for (const m of mesh) {
          const mWorld = m.matrixWorld.clone();
          m.removeFromParent();
          mWorld.decompose(m.position, m.quaternion, m.scale);
          m.position.sub(centre);
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          const swapped = mats.map((mat) => materialFor(mat.name));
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
      sideMaterial.dispose();
      facetMaterial.dispose();
      shared.uScene.value?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [frame, region, yfov, pointer, onReady]);

  return <div ref={hostRef} className="absolute inset-0" />;
}
