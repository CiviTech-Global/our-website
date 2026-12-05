import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import logoUrl from '@/assets/logos/concept logo - no bg - white.png';

/**
 * Bagh-e Noor — the hero's WebGL stage (Option C).
 *
 * Three layers of the garden, rendered live:
 *  1. The pool: an eight-sided lapis crystal, the pavilion pool of the
 *     chahar-bagh plan the site's SVG motifs draw. Fresnel rim, gradient
 *     face, an octagonal brass rim.
 *  2. The mark: the real 3D rayan logo (a meshopt-compressed GLB, loaded
 *     with GLTFLoader + MeshoptDecoder) floating above the pool — lit by a
 *     small light rig and a turquoise halo sprite so it reads on both
 *     themes — tilting gently toward the pointer. If the model cannot be
 *     loaded, the previous flat white mark is rebuilt in its place. The
 *     first frame waits for that decision, so the SVG fallback in
 *     BaghNoorStage hands over to a finished centrepiece, never an empty
 *     pool.
 *  3. The field: a custom GLSL wave plane breathing under everything, its
 *     crest turquoise, its trough lapis, fading to nothing at the edges.
 *  Around them, two dotted orbital rings and nine lit octahedral nodes —
 *  one per vertical of the platform — drift on their orbits.
 *
 * Discipline (mirrors the three.js stack guidelines):
 *  - one renderer for the component's life, `alpha: true`, antialias baked
 *    in at construction, device pixel ratio capped at 2;
 *  - the loop is `renderer.setAnimationLoop`, and it stops for three
 *    reasons: the tab hidden, the stage scrolled offscreen
 *    (IntersectionObserver), and the footer's pause control
 *    (`data-motion="paused"`) — resumed by the same three;
 *  - every geometry, material and texture is disposed on teardown;
 *  - `prefers-reduced-motion: reduce` renders exactly one frame, in the
 *    resting pose, and starts no loop;
 *  - the canvas is sized to its host with a ResizeObserver, not the window.
 *
 * Text is never drawn here: Persian type stays in DOM (the holo cards in
 * BaghNoorStage), where it is crisp, theme-aware and readable by screen
 * readers. The canvas gets `role="img"` and the label from the dictionary.
 */

/** WebGL support is decided by `webgl.ts`, before this module is imported. */

/** Theme colours the shaders read. Updated live when the theme flips. */
const PALETTE = {
  light: {
    crest: new THREE.Color('#2ea89b'), // firouzeh, mid
    trough: new THREE.Color('#1e3a8a'), // lajvard, deep
    poolTop: new THREE.Color('#2f4fa8'),
    poolEdge: new THREE.Color('#1b2f6b'),
    rim: new THREE.Color('#d9a13c'), // saffron brass
    halo: new THREE.Color('#3ecfbc'),
    node: new THREE.Color('#35b7a8'),
    logoSky: new THREE.Color('#eaf4ff'),
    logoKey: new THREE.Color('#fff4e0'),
    logoGlow: 0.12,
    waveOpacity: 0.4,
  },
  dark: {
    crest: new THREE.Color('#4fd8c6'),
    trough: new THREE.Color('#17245c'),
    poolTop: new THREE.Color('#3d5cc4'),
    poolEdge: new THREE.Color('#141f4d'),
    rim: new THREE.Color('#e8b455'),
    halo: new THREE.Color('#57e6d2'),
    node: new THREE.Color('#4fd8c6'),
    logoSky: new THREE.Color('#9fd8e8'),
    logoKey: new THREE.Color('#cdeeff'),
    logoGlow: 0.55,
    waveOpacity: 0.5,
  },
};

interface BaghNoorCanvasProps {
  /** Screen-reader description of the scene (from the dictionary). */
  label: string;
  /** Called once, after the first frame reaches the canvas. */
  onReady?: () => void;
}

export default function BaghNoorCanvas({ label, onReady }: BaghNoorCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    // ---- Renderer -------------------------------------------------------
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.setAttribute('role', 'img');
    renderer.domElement.setAttribute('aria-label', label);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 60);
    const CAMERA_BASE = new THREE.Vector3(0, 2.0, 7.4);
    camera.position.copy(CAMERA_BASE);
    camera.lookAt(0, 0.35, 0);

    const timer = new THREE.Timer();
    timer.connect(document);

    const disposables: Array<{ dispose: () => void }> = [];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // ---- Theme ----------------------------------------------------------
    let dark = document.documentElement.classList.contains('dark');
    let palette = dark ? PALETTE.dark : PALETTE.light;
    // Assigned in section 3, once the mark's light rig exists; the theme
    // observer calls it so the GLB stays readable across a live flip.
    let applyLogoTheme = () => {};
    const themeObserver = new MutationObserver(() => {
      const next = document.documentElement.classList.contains('dark');
      if (next !== dark) {
        dark = next;
        palette = dark ? PALETTE.dark : PALETTE.light;
        applyLogoTheme();
      }
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    // ---- 1. The wave field (custom GLSL) ---------------------------------
    const waveGeometry = track(
      new THREE.PlaneGeometry(18, 12, 110, 72)
    );
    const waveUniforms = {
      uTime: { value: 0 },
      uCrest: { value: palette.crest.clone() },
      uTrough: { value: palette.trough.clone() },
      uOpacity: { value: palette.waveOpacity },
    };
    const waveMaterial = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: waveUniforms,
        vertexShader: /* glsl */ `
          uniform float uTime;
          varying float vElevation;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 pos = position;
            // Two crossed wave trains, low frequency: the garden breathing,
            // not the sea. Amplitude is deliberately small — the field is
            // atmosphere, not terrain.
            float wave =
              sin(pos.x * 0.7 + uTime * 0.6) * 0.22 +
              sin(pos.y * 0.9 - uTime * 0.45) * 0.18 +
              sin((pos.x + pos.y) * 0.5 + uTime * 0.3) * 0.12;
            pos.z += wave;
            vElevation = wave;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uCrest;
          uniform vec3 uTrough;
          uniform float uOpacity;
          varying float vElevation;
          varying vec2 vUv;
          void main() {
            // Elevation mixes the two accents; the radial falloff dissolves
            // the plane into the page before its edges arrive.
            vec3 colour = mix(uTrough, uCrest, smoothstep(-0.5, 0.5, vElevation));
            float dist = distance(vUv, vec2(0.5));
            float fade = 1.0 - smoothstep(0.18, 0.5, dist);
            gl_FragColor = vec4(colour, uOpacity * fade);
          }
        `,
      })
    );
    const waveField = new THREE.Mesh(waveGeometry, waveMaterial);
    waveField.rotation.x = -Math.PI / 2;
    waveField.position.y = -2.35;
    scene.add(waveField);

    // ---- 2. The pool: octagonal lapis crystal ----------------------------
    // A shallow 8-sided prism with a gradient face and fresnel rim.
    const poolGeometry = track(new THREE.CylinderGeometry(2.3, 2.45, 0.26, 8, 1));
    const poolUniforms = {
      uTop: { value: palette.poolTop.clone() },
      uEdge: { value: palette.poolEdge.clone() },
      uTime: { value: 0 },
    };
    const poolMaterial = track(
      new THREE.ShaderMaterial({
        transparent: true,
        uniforms: poolUniforms,
        vertexShader: /* glsl */ `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          varying vec2 vUv;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            vUv = uv;
            vec4 worldPosition = modelViewMatrix * vec4(position, 1.0);
            vViewDir = normalize(-worldPosition.xyz);
            gl_Position = projectionMatrix * worldPosition;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uTop;
          uniform vec3 uEdge;
          uniform float uTime;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          varying vec2 vUv;
          void main() {
            // Face: radial from the pool's centre outward to its rim.
            vec3 face = mix(uTop, uEdge, smoothstep(0.05, 0.5, vUv.y));
            // Fresnel: the rim catches the light where the surface turns
            // away from the viewer — the crystal reading.
            float fresnel = pow(1.0 - abs(dot(vNormal, vViewDir)), 2.2);
            face += fresnel * 0.35;
            // A very slow shimmer across the face, so the pool is water.
            face += 0.04 * sin(vUv.x * 24.0 + uTime * 0.8);
            gl_FragColor = vec4(face, 0.96);
          }
        `,
      })
    );
    const pool = new THREE.Mesh(poolGeometry, poolMaterial);
    pool.position.y = -0.55;
    scene.add(pool);

    // The brass rim: an octagonal ring of saffron around the pool's edge —
    // the lapel pin from the studio's film, rendered in metal.
    const rimGeometry = track(new THREE.TorusGeometry(2.38, 0.035, 6, 8));
    const rimMaterial = track(new THREE.MeshBasicMaterial({ color: palette.rim.clone() }));
    const rim = new THREE.Mesh(rimGeometry, rimMaterial);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.42;
    scene.add(rim);

    // ---- 3. The mark: the real 3D rayan logo ------------------------------
    // Teardown flag and the load gate: the loop starts only once the model
    // question is answered (`settle` is wired to the loop below).
    let disposed = false;
    let settled = false;
    let settle = () => {};

    // The group carries the float/tilt animation; whatever ends up inside —
    // the GLB mark or the flat fallback — inherits it.
    const logoGroup = new THREE.Group();
    logoGroup.position.y = 0.5;
    scene.add(logoGroup);

    // A small light rig for the mark, the only PBR material in the scene:
    // the hemisphere keeps the shadow side alive, the key light rakes
    // across the extrusion so the relief reads as depth, not silhouette.
    const hemisphereLight = new THREE.HemisphereLight(palette.logoSky, palette.poolEdge, 1.2);
    const keyLight = new THREE.DirectionalLight(palette.logoKey, 3);
    keyLight.position.set(2.5, 4, 3.5);
    scene.add(hemisphereLight, keyLight);

    // The GLB's own material, tuned after load; a live theme flip re-lights
    // it (the rest of the scene is theme-coloured at construction).
    const logoMaterials: THREE.MeshStandardMaterial[] = [];
    applyLogoTheme = () => {
      hemisphereLight.color.copy(palette.logoSky);
      hemisphereLight.groundColor.copy(palette.poolEdge);
      hemisphereLight.intensity = dark ? 1.9 : 1.1;
      keyLight.color.copy(palette.logoKey);
      keyLight.intensity = 3;
      for (const material of logoMaterials) {
        // The mark's own lapis is deep; a poolTop-coloured glow keeps the
        // relief readable on the night garden without flattening the form.
        material.emissive.copy(palette.poolTop);
        material.emissiveIntensity = palette.logoGlow;
      }
    };
    applyLogoTheme();

    // The flat white mark, as it was before the GLB: kept as the fallback
    // so a failed download never leaves the pool without its centrepiece.
    const buildFlatMark = () => {
      const texture = new THREE.TextureLoader().load(logoUrl, (loaded) => {
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      });
      track(texture);
      const geometry = track(new THREE.PlaneGeometry(2.1, 2.1));
      const material = track(
        new THREE.MeshBasicMaterial({
          map: texture,
          transparent: true,
          depthWrite: false,
          opacity: 0.98,
        })
      );
      logoGroup.add(new THREE.Mesh(geometry, material));
    };

    // The mark arrives meshopt-compressed (see public/models/README.md), so
    // the loader is handed the decoder. The scene's first frame waits for
    // this load to settle — success or failure — so the SVG fallback in
    // BaghNoorStage hands over to a finished centrepiece.
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    // Every resource the GLB brings — geometry, materials, the webp texture
    // maps — so nothing survives teardown, whichever path disposes it.
    const eachModelResource = (root: THREE.Object3D, release: (item: { dispose: () => void }) => void) => {
      root.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        release(object.geometry);
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          for (const value of Object.values(material)) {
            if (value instanceof THREE.Texture) release(value);
          }
          release(material);
        }
      });
    };
    loader.load(
      `${import.meta.env.BASE_URL}models/rayan_logo_3d.glb`,
      (gltf) => {
        if (disposed) {
          // The stage unmounted while the model was in flight.
          eachModelResource(gltf.scene, (item) => item.dispose());
          return;
        }
        // The mark is modelled lying flat; stand it up to face the camera,
        // then centre it and scale it to the space the flat mark occupied.
        const model = gltf.scene;
        model.rotation.x = Math.PI / 2;
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const centre = box.getCenter(new THREE.Vector3());
        model.position.sub(centre);
        eachModelResource(model, track);
        model.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return;
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            const standard = material as THREE.MeshStandardMaterial;
            // 0.75 metalness with no environment map reads black; pull it
            // toward a lit ceramic and let the theme's glow carry the dark.
            standard.metalness = 0.3;
            standard.roughness = 0.32;
            logoMaterials.push(standard);
          }
        });
        const holder = new THREE.Group();
        holder.scale.setScalar(2.2 / Math.max(size.x, size.y));
        holder.add(model);
        logoGroup.add(holder);
        applyLogoTheme();
        settle();
      },
      undefined,
      () => {
        if (disposed) return;
        buildFlatMark();
        settle();
      }
    );

    // The halo behind the mark: a procedurally drawn radial gradient sprite,
    // additive, so the white logo has its noor on every background.
    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 128;
    haloCanvas.height = 128;
    const ctx = haloCanvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
      gradient.addColorStop(0, 'rgba(255,255,255,0.9)');
      gradient.addColorStop(0.4, 'rgba(255,255,255,0.28)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 128, 128);
    }
    const haloTexture = track(new THREE.CanvasTexture(haloCanvas));
    haloTexture.colorSpace = THREE.SRGBColorSpace;
    const haloMaterial = track(
      new THREE.SpriteMaterial({
        map: haloTexture,
        color: palette.halo.clone(),
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    const halo = new THREE.Sprite(haloMaterial);
    halo.scale.setScalar(4.6);
    halo.position.y = 0.5;
    scene.add(halo);

    // ---- 4. The orbits: dotted rings and nine nodes -----------------------
    const makeDottedRing = (radius: number, count: number, tiltX: number, tiltZ: number) => {
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;
        positions[i * 3] = Math.cos(angle) * radius;
        positions[i * 3 + 1] = 0;
        positions[i * 3 + 2] = Math.sin(angle) * radius;
      }
      const geometry = track(new THREE.BufferGeometry());
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const material = track(
        new THREE.PointsMaterial({
          color: palette.node.clone(),
          size: 0.035,
          transparent: true,
          opacity: 0.6,
          depthWrite: false,
        })
      );
      const ring = new THREE.Points(geometry, material);
      ring.rotation.x = tiltX;
      ring.rotation.z = tiltZ;
      return ring;
    };
    const ringA = makeDottedRing(3.1, 120, Math.PI / 2 - 0.22, 0.1);
    const ringB = makeDottedRing(3.65, 150, Math.PI / 2 - 0.05, -0.14);
    scene.add(ringA, ringB);

    // Nine nodes, one per vertical, riding ring B. Shared geometry and
    // material; each mesh only carries a transform.
    const nodeGeometry = track(new THREE.OctahedronGeometry(0.085));
    const nodeMaterial = track(new THREE.MeshBasicMaterial({ color: palette.node.clone() }));
    const NODE_COUNT = 9;
    const nodes: THREE.Mesh[] = [];
    for (let i = 0; i < NODE_COUNT; i++) {
      const node = new THREE.Mesh(nodeGeometry, nodeMaterial);
      node.userData.phase = (i / NODE_COUNT) * Math.PI * 2;
      nodes.push(node);
      scene.add(node);
    }

    // ---- Interaction state ------------------------------------------------
    const pointer = { x: 0, y: 0 }; // normalised, -1..1
    const smoothed = { x: 0, y: 0 };
    let scrollDrift = 0; // 0 = at rest, 1 = hero fully scrolled past

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const rect = host.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    };
    host.addEventListener('pointermove', onPointerMove, { passive: true });

    let scrollTicking = false;
    const onScroll = () => {
      if (scrollTicking) return;
      scrollTicking = true;
      requestAnimationFrame(() => {
        scrollTicking = false;
        const rect = host.getBoundingClientRect();
        // 1 when the stage's top reaches the viewport's top, 0 when it has
        // left the viewport entirely.
        scrollDrift = Math.min(1, Math.max(0, 1 - rect.top / Math.max(1, rect.height)));
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    // ---- Size -------------------------------------------------------------
    const resize = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (width === 0 || height === 0) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();

    // ---- The loop ----------------------------------------------------------
    let ready = false;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const animate = () => {
      timer.update();
      const dt = timer.getDelta();
      const elapsed = timer.getElapsed();

      // Pointer easing: the camera and the logo drift toward the pointer,
      // never snap.
      smoothed.x += (pointer.x - smoothed.x) * Math.min(1, dt * 4.5);
      smoothed.y += (pointer.y - smoothed.y) * Math.min(1, dt * 4.5);

      // Autonomous drift for the tab-holders and the idle: the scene is
      // never frozen, only calm.
      const drift = Math.sin(elapsed * 0.4) * 0.04;

      camera.position.x = CAMERA_BASE.x + smoothed.x * 0.55;
      camera.position.y = CAMERA_BASE.y + scrollDrift * 1.6 + smoothed.y * 0.35;
      camera.position.z = CAMERA_BASE.z + scrollDrift * 1.2;
      camera.lookAt(0, 0.35, 0);

      logoGroup.position.y = 0.5 + Math.sin(elapsed * 0.8) * 0.07;
      logoGroup.rotation.y = smoothed.x * 0.28 + drift;
      logoGroup.rotation.x = -smoothed.y * 0.16;
      halo.position.y = logoGroup.position.y;
      halo.material.opacity = 0.3 + Math.sin(elapsed * 0.9) * 0.05;

      pool.rotation.y = elapsed * 0.06 + drift * 2;
      rim.rotation.z = -elapsed * 0.05;

      ringA.rotation.y = elapsed * 0.1;
      ringB.rotation.y = -elapsed * 0.07;
      for (const node of nodes) {
        const angle = node.userData.phase + elapsed * 0.11;
        node.position.set(
          Math.cos(angle) * 3.65,
          Math.sin(angle * 1.4) * 0.12,
          Math.sin(angle) * 3.65
        );
        // Undo ring B's tilt per node so they ride the ring itself.
        node.position.applyEuler(ringB.rotation);
        node.rotation.y = elapsed * 1.2;
      }

      waveUniforms.uTime.value = elapsed;
      poolUniforms.uTime.value = elapsed;

      renderer.render(scene, camera);

      if (!ready) {
        ready = true;
        onReady?.();
      }
    };

    // ---- Run control: three reasons to stop, three to resume --------------
    let offscreen = false;
    let hiddenTab = document.hidden;
    let pausedByControl =
      document.documentElement.getAttribute('data-motion') === 'paused';

    const syncLoop = () => {
      if (!settled) {
        // The model is still in flight (or its fallback is being built);
        // render nothing — the SVG fallback is still on screen.
        return;
      }
      if (offscreen || hiddenTab || pausedByControl) {
        renderer.setAnimationLoop(null);
      } else if (reducedMotion.matches) {
        // One frame, at rest, and the loop never starts: the still render
        // is the poster for readers who asked for less motion.
        animate();
        renderer.setAnimationLoop(null);
      } else {
        renderer.setAnimationLoop(animate);
      }
    };

    settle = () => {
      if (settled || disposed) return;
      settled = true;
      syncLoop();
    };

    const intersectionObserver = new IntersectionObserver(
      ([entry]) => {
        offscreen = !entry?.isIntersecting;
        syncLoop();
      },
      { rootMargin: '80px' }
    );
    intersectionObserver.observe(host);

    const onVisibility = () => {
      hiddenTab = document.hidden;
      syncLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);

    const controlObserver = new MutationObserver(() => {
      pausedByControl =
        document.documentElement.getAttribute('data-motion') === 'paused';
      syncLoop();
    });
    controlObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-motion'],
    });

    syncLoop();

    // ---- Teardown ----------------------------------------------------------
    return () => {
      disposed = true;
      renderer.setAnimationLoop(null);
      intersectionObserver.disconnect();
      controlObserver.disconnect();
      themeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('scroll', onScroll);
      host.removeEventListener('pointermove', onPointerMove);
      resizeObserver.disconnect();
      for (const item of disposables) item.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [label, onReady]);

  return <div ref={hostRef} className="size-full" aria-hidden="false" />;
}
