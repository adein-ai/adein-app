"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * The fixed background stage: a particle field that morphs orb → galaxy → brain
 * as the three dark sections scroll past.
 *
 * Ported from the Claude Design source (CleraEO Website (Motion).dc.html). The
 * GLSL, the geometry generators and the tuning constants are carried over
 * verbatim; only the React/TypeScript scaffolding around them is new.
 *
 * three is imported from npm rather than a CDN — the app's CSP is
 * `default-src 'self'` and would block a cdnjs script tag.
 *
 * Load this via next/dynamic with `ssr: false` so shader compilation happens
 * after the hero text has painted; the H1 must be the LCP element, not the canvas.
 */
export function ParticleStage() {
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    let raf = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let disposed = false;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isLow =
      typeof navigator.hardwareConcurrency === "number" &&
      navigator.hardwareConcurrency <= 4;
    const N = reduced ? 20000 : isLow ? 45000 : 90000;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    camera.position.set(0, 0, 5.2);

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      // No WebGL (or context creation blocked) — the page is fully readable
      // without the stage, so fail silently rather than breaking the route.
      return;
    }

    renderer.setPixelRatio(Math.min(1.8, window.devicePixelRatio));
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    wrap.appendChild(renderer.domElement);

    /* ---------------------------------------------------------- geometry */

    const posA = new Float32Array(N * 3);
    const posB = new Float32Array(N * 3);
    const posC = new Float32Array(N * 3);
    const seed = new Float32Array(N);

    for (let i = 0; i < N; i++) {
      // ORB: hollow spherical shell + wispy strands
      const isWisp = Math.random() > 0.94;
      const phi = Math.acos(2 * Math.random() - 1);
      const theta = Math.random() * Math.PI * 2;
      const shellR = isWisp
        ? 1.15 + Math.pow(Math.random(), 2) * 0.9
        : 1.05 + (Math.random() - 0.5) * 0.06;
      posA[i * 3] = shellR * Math.sin(phi) * Math.cos(theta);
      posA[i * 3 + 1] = shellR * Math.cos(phi) * 0.85;
      posA[i * 3 + 2] = shellR * Math.sin(phi) * Math.sin(theta);

      // GALAXY: two tightly-wound arms narrowing with radius, bright bulge, halo spray
      const gRoll = Math.random();
      let gx: number, gy: number, gz: number;
      if (gRoll < 0.18) {
        const ph = Math.acos(2 * Math.random() - 1);
        const th = Math.random() * Math.PI * 2;
        const rr = Math.pow(Math.random(), 2.2) * 0.34;
        gx = rr * Math.sin(ph) * Math.cos(th);
        gy = rr * Math.cos(ph) * 0.55;
        gz = rr * Math.sin(ph) * Math.sin(th);
      } else if (gRoll < 0.24) {
        const rad = 0.2 + Math.pow(Math.random(), 1.8) * 0.9;
        const ang = Math.random() * Math.PI * 2;
        gx = Math.cos(ang) * rad;
        gy =
          (Math.random() < 0.5 ? 1 : -1) *
          (0.08 + Math.pow(Math.random(), 2) * 0.5);
        gz = Math.sin(ang) * rad;
      } else {
        const arm = Math.random() < 0.5 ? 0 : Math.PI;
        const rad = 0.3 + Math.pow(Math.random(), 0.62) * 1.9;
        const tight = 1 - Math.min(1, rad / 2.3);
        const spread = (Math.random() - 0.5) * (0.14 + 0.34 * tight);
        const spin = rad * 2.6 + arm + spread;
        const thick = (Math.random() - 0.5) * 0.045 * (0.4 + tight);
        gx = Math.cos(spin) * rad;
        gy = thick;
        gz = Math.sin(spin) * rad;
      }
      posB[i * 3] = gx;
      posB[i * 3 + 1] = gy;
      posB[i * 3 + 2] = gz;

      // BRAIN: two lobes with sulci noise
      const side = Math.random() < 0.5 ? -1 : 1;
      const th2 = Math.acos(2 * Math.random() - 1);
      const ph2 = Math.random() * Math.PI * 2;
      const rr2 = 0.85 + (Math.random() - 0.5) * 0.15;
      const bx = rr2 * Math.sin(th2) * Math.cos(ph2) * 0.75 + side * 0.45;
      const by = rr2 * Math.cos(th2) * 0.9;
      const bz = rr2 * Math.sin(th2) * Math.sin(ph2) * 0.9;
      const noise =
        Math.sin(bx * 7 + by * 5) * 0.05 + Math.cos(by * 8 + bz * 6) * 0.05;
      posC[i * 3] = bx + noise * bx;
      posC[i * 3 + 1] = by + noise * by;
      posC[i * 3 + 2] = bz + noise * bz;

      seed[i] = Math.random();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("posA", new THREE.BufferAttribute(posA, 3));
    geo.setAttribute("posB", new THREE.BufferAttribute(posB, 3));
    geo.setAttribute("posC", new THREE.BufferAttribute(posC, 3));
    geo.setAttribute("seed", new THREE.BufferAttribute(seed, 1));
    geo.setAttribute("position", new THREE.BufferAttribute(posA, 3));

    const uniforms = {
      uTime: { value: 0 },
      uMorph: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uPointerForce: { value: 0 },
      uSize: { value: renderer.getPixelRatio() * (isLow ? 6.0 : 8.0) },
      // 0 = dark theme (additive glow), 1 = light theme (ink-on-paper)
      uLight: { value: document.documentElement.classList.contains("site-dark") ? 0 : 1 },
      uBurst: { value: 0 },
      uFogNear: { value: 3.0 },
      uFogFar: { value: 9.5 },
      uWaveDir: {
        value: [
          new THREE.Vector3(0, 0, 1),
          new THREE.Vector3(0, 0, 1),
          new THREE.Vector3(0, 0, 1),
          new THREE.Vector3(0, 0, 1),
        ],
      },
      uWaveTime: { value: [-100, -100, -100, -100] },
    };

    const vert = `
      attribute vec3 posA;
      attribute vec3 posB;
      attribute vec3 posC;
      attribute float seed;
      uniform float uTime;
      uniform float uMorph;
      uniform vec2 uPointer;
      uniform float uPointerForce;
      uniform float uSize;
      uniform float uBurst;
      uniform vec3 uWaveDir[4];
      uniform float uWaveTime[4];
      varying float vDepth;
      varying float vY;
      varying float vSeed;
      varying float vSpark;
      varying float vBurst;
      varying float vCore;
      varying float vWaveGlow;

      float hash(float n){ return fract(sin(n)*43758.5453); }

      void main(){
        vec3 pA = posA;
        vec3 pB = posB;
        vec3 pC = posC;
        float t = uTime * 0.35 + seed * 6.28;
        vec3 wobble = vec3(sin(t + pA.y*3.0), cos(t*1.1 + pA.z*2.5), sin(t*0.9 + pA.x*3.0)) * 0.03;
        pA += wobble;

        float shellFade = 1.0 - smoothstep(0.0, 0.6, uMorph);
        float waveGlow = 0.0;
        if (shellFade > 0.001){
          vec3 nA = normalize(pA);
          float disp = 0.0;
          for (int k = 0; k < 4; k++){
            float age = uTime - uWaveTime[k];
            if (age > 0.0 && age < 2.4){
              float angDist = acos(clamp(dot(nA, uWaveDir[k]), -1.0, 1.0));
              float front = age * 2.4;
              float band = exp(-pow((angDist - front) * 4.5, 2.0));
              float decay = exp(-age * 1.5);
              disp += band * decay;
            }
          }
          vec3 tang = normalize(cross(nA, vec3(0.3, 1.0, 0.15)));
          pA += nA * disp * 0.34 * shellFade;
          pA += tang * disp * 0.14 * shellFade * (hash(seed*91.0) - 0.5) * 2.0;
          waveGlow = min(1.0, disp) * shellFade;
        }
        vWaveGlow = waveGlow;

        vec3 p;
        if (uMorph < 1.0){
          float m = smoothstep(0.0, 1.0, uMorph);
          p = mix(pA, pB, m);
          p.y += (hash(seed*13.0) - 0.5) * 0.05 * m * (1.0 - abs(p.y)*3.0);
        } else {
          float m = smoothstep(0.0, 1.0, uMorph - 1.0);
          p = mix(pB, pC, m);
        }

        float breath = 1.0 + sin(uTime*0.6 + seed*3.14) * 0.015;
        p *= breath;

        vec3 rdir = vec3(
          hash(seed*11.0) - 0.5,
          hash(seed*23.0) - 0.5,
          hash(seed*47.0) - 0.5
        );
        rdir = normalize(rdir + normalize(p + vec3(0.0001)) * 0.6);
        float burstMag = uBurst * (2.0 + hash(seed*7.0) * 6.0);
        p += rdir * burstMag;
        vBurst = uBurst;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vec2 screen = mv.xy / -mv.z;
        vec2 d = screen - uPointer;
        float dist = length(d);
        float push = exp(-dist*4.0) * uPointerForce * 0.35;
        mv.xy += normalize(d + 0.0001) * push;
        mv.xy += uPointer * 0.06 * (1.0 + seed*0.3);

        vec4 proj = projectionMatrix * mv;
        gl_Position = proj;

        vDepth = -mv.z;
        vY = p.y;
        vSeed = seed;
        vSpark = smoothstep(1.4, 2.0, uMorph) * step(0.995, hash(floor(uTime*3.0) + seed*100.0));
        float galaxyW = smoothstep(0.35, 1.0, uMorph) * (1.0 - smoothstep(1.0, 1.6, uMorph));
        vCore = exp(-dot(p.xz, p.xz) * 3.2) * galaxyW;

        float size = uSize * (2.4 / max(0.3, -mv.z)) * (0.7 + 0.6 * hash(seed*7.0));
        size += vSpark * 6.0;
        gl_PointSize = size;
      }
    `;

    const frag = `
      precision highp float;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform float uLight;
      varying float vDepth;
      varying float vY;
      varying float vSeed;
      varying float vSpark;
      varying float vBurst;
      varying float vCore;
      varying float vWaveGlow;
      void main(){
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv);
        if (d > 0.5) discard;
        float alpha = smoothstep(0.5, 0.0, d);
        alpha = pow(alpha, 1.6);

        float y = clamp((vY + 1.2) / 2.4, 0.0, 1.0);
        vec3 mint    = vec3(0.66, 0.87, 0.84);
        vec3 signal  = vec3(0.13, 0.74, 0.66);
        vec3 teal    = vec3(0.07, 0.54, 0.49);
        vec3 ink     = vec3(0.10, 0.20, 0.22);
        vec3 col;
        if (y > 0.66) col = mix(signal, mint, (y-0.66)/0.34);
        else if (y > 0.33) col = mix(teal, signal, (y-0.33)/0.33);
        else col = mix(ink, teal, y/0.33);

        col += vec3(0.66, 0.87, 0.84) * vSpark * 0.9;
        col += vec3(0.66, 0.87, 0.84) * vBurst * 0.9;
        col += vec3(0.92, 1.0, 0.97) * vCore * 0.85;
        col += vec3(0.95, 1.0, 0.98) * vWaveGlow * 0.7;

        // Light theme: additive glow becomes invisible on paper, so pull the
        // ramp down to deep teal/ink and let normal blending carry it.
        col = mix(col, col * vec3(0.34, 0.5, 0.47), uLight);

        float fog = 1.0 - clamp((vDepth - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
        fog = pow(fog, 1.4);
        float depthAlpha = mix(0.15, 1.0, fog);
        gl_FragColor = vec4(col * mix(0.55, 1.15, fog), alpha * (0.75 + 0.25*vSeed) * depthAlpha);
      }
    `;

    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geo, mat);
    scene.add(points);

    /* ------------------- the signal: a dot bouncing inside the orb shell */

    const dotGeo = new THREE.BufferGeometry();
    dotGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array([0, 0, 0]), 3),
    );
    const dotUniforms = {
      uFade: { value: 1 },
      uPx: { value: renderer.getPixelRatio() },
      uLight: { value: document.documentElement.classList.contains("site-dark") ? 0 : 1 },
    };
    const dotMat = new THREE.ShaderMaterial({
      uniforms: dotUniforms,
      vertexShader: `
        uniform float uPx;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uPx * 300.0 / max(0.3, -mv.z);
        }`,
      fragmentShader: `
        uniform float uFade;
        uniform float uLight;
        void main(){
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float a = pow(smoothstep(0.5, 0.0, d), 2.2);
          vec3 col = mix(vec3(0.66,0.87,0.84), vec3(1.0), smoothstep(0.35, 0.0, d));
          col = mix(col, vec3(0.05, 0.36, 0.32), uLight);
          gl_FragColor = vec4(col, a * uFade);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const signalDot = new THREE.Points(dotGeo, dotMat);
    points.add(signalDot); // inherits orb rotation so bounces track the shell

    const dotPos = new THREE.Vector3(0.2, -0.1, 0.15);
    const dotVel = new THREE.Vector3(0.8, 0.55, -0.6).normalize().multiplyScalar(1.15);
    let waveIdx = 0;

    /* ------------------------------------------------------------ input */

    let scrollY = 0;
    let morph = 0;
    let targetMorph = 0;
    let burst = 0;
    let burstTarget = 0;
    let lastZone = 0;
    const targetPointer = { x: 0, y: 0 };
    const pointer = { x: 0, y: 0 };
    let lastMove = performance.now();

    const onScroll = () => {
      scrollY = window.scrollY || 0;
      const vh = window.innerHeight;
      // Morph is driven only across the 3 dark motion sections (orb→galaxy→brain),
      // independent of the tall light content below, so the brain always fully forms.
      const zone = Math.max(0, Math.min(2, scrollY / vh));
      targetMorph = zone;
      const zi = Math.round(zone);
      if (zi !== lastZone && Math.abs(zone - zi) < 0.18) {
        burstTarget = 1.0;
        lastZone = zi;
      }
    };

    const onPointer = (e: PointerEvent) => {
      targetPointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      targetPointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
      lastMove = performance.now();
    };

    const onResize = () => {
      if (!renderer) return;
      renderer.setSize(window.innerWidth, window.innerHeight);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    };

    // Follow the site theme live: light mode swaps additive glow for
    // normal-blended ink so the field stays visible on the paper background.
    const applyTheme = () => {
      const light = !document.documentElement.classList.contains("site-dark");
      uniforms.uLight.value = light ? 1 : 0;
      dotUniforms.uLight.value = light ? 1 : 0;
      mat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
      dotMat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
      mat.needsUpdate = true;
      dotMat.needsUpdate = true;
    };
    applyTheme();
    const themeObserver = new MutationObserver(applyTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("resize", onResize);
    onScroll();

    /* ------------------------------------------------------------- loop */

    const clock = new THREE.Clock();
    const animate = () => {
      if (disposed || !renderer) return;

      // The stage sits behind the page; once the light content stage has
      // scrolled over it (past the three dark sections) there is nothing to
      // see, so idle instead of rendering at 60fps under opaque content.
      if (scrollY > window.innerHeight * 3.4) {
        raf = requestAnimationFrame(animate);
        clock.getDelta(); // keep dt continuous for when we resume
        return;
      }

      const dt = clock.getDelta();
      const et = clock.getElapsedTime();

      pointer.x += (targetPointer.x - pointer.x) * 0.06;
      pointer.y += (targetPointer.y - pointer.y) * 0.06;
      const idle = (performance.now() - lastMove) / 1000;
      const force = Math.max(0, 1 - idle * 0.8);

      morph += (targetMorph - morph) * 0.045;
      burstTarget *= 0.94;
      burst += (burstTarget - burst) * 0.22;
      if (burst < 0.001) burst = 0;

      uniforms.uTime.value = reduced ? 0 : et;
      uniforms.uMorph.value = reduced ? 0 : morph;
      uniforms.uPointer.value.set(pointer.x, pointer.y);
      uniforms.uPointerForce.value = reduced ? 0 : force;
      uniforms.uBurst.value = reduced ? 0 : burst;

      const shellFade = Math.max(0, 1 - morph / 0.6);
      dotUniforms.uFade.value = reduced ? 0.9 : shellFade;
      if (!reduced && shellFade > 0.001) {
        dotPos.addScaledVector(dotVel, Math.min(dt, 0.05));
        const innerR = 0.98;
        if (dotPos.length() >= innerR) {
          const n = dotPos.clone().normalize();
          dotPos.copy(n).multiplyScalar(innerR - 0.001);
          dotVel.reflect(n);
          dotVel.x += (Math.random() - 0.5) * 0.25;
          dotVel.y += (Math.random() - 0.5) * 0.25;
          dotVel.z += (Math.random() - 0.5) * 0.25;
          dotVel.normalize().multiplyScalar(1.15);
          const k = waveIdx % 4;
          uniforms.uWaveDir.value[k].copy(n);
          uniforms.uWaveTime.value[k] = et;
          waveIdx++;
        }
        signalDot.position.copy(dotPos);
      }

      if (!reduced) {
        points.rotation.y += dt * 0.09;
        const targetTiltX =
          morph < 1 ? morph * 0.85 : 0.85 - (morph - 1) * 0.4;
        points.rotation.x += (targetTiltX - points.rotation.x) * 0.03;
      }

      renderer.render(scene, camera);
      // Under prefers-reduced-motion every uniform above is pinned static, so
      // one frame is the whole show — no reason to keep a 60fps loop alive.
      if (!reduced) raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      themeObserver.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("resize", onResize);
      geo.dispose();
      mat.dispose();
      dotGeo.dispose();
      dotMat.dispose();
      if (renderer) {
        renderer.domElement.remove();
        renderer.dispose();
      }
    };
  }, []);

  return <div ref={wrapRef} className="site-stage-canvas" aria-hidden />;
}
