import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  LineSegments,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
} from "three";

/**
 * The hero's "market terrain": a lit field of glowing points and ridge lines where every top coin raises
 * a peak, wide by market cap, as tall as its 24h move: green if it rose, red if it fell. (Peaks both ways
 * so a falling market still reads; the labels carry the arrows.) A light sweeps over the field, the camera
 * drifts and follows the pointer, and a wave rolls out from the middle each time prices refresh.
 * All of it comes from the market list the page already loaded.
 *
 * createMarketScene(canvas, { reduced })
 *   -> { setData(coins), setLabels(map), setAvoid(rects), setPointer(x, y), intro(), destroy() }
 */

const W = 34;
const Z_NEAR = 4;
const Z_FAR = -24;
const FOCAL = { x: 4.5, z: -8.5 };

const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hash = (s = "") => {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return (h % 10000) / 10000;
};

// Shared by the points and the ridge lines: height from the data, the intro grow, the refresh wave,
// a slow swell, and the sweeping light.
const TERRAIN_HEAD = /* glsl */ `
  uniform float uTime, uGrow, uMorph, uSize, uPR, uWave, uSweep;
  uniform vec2 uFocal;
  attribute float aH0, aH1, aC0, aC1, aDelay;
  varying float vH, vC, vFade, vK, vLight;
  vec4 terrain() {
    float h = mix(aH0, aH1, uMorph);
    float g = clamp(uGrow * 1.7 - aDelay, 0.0, 1.0);
    g = g * g * (3.0 - 2.0 * g);
    vec3 p = position;
    float r = length((p.xz - uFocal) * vec2(1.0, 1.25));
    float swell = sin(r * 0.9 - uTime * 0.9) * 0.06 + sin(p.x * 0.35 + uTime * 0.3) * 0.06;
    // The refresh wave: a ring that runs out from the middle and fades.
    float wr = r - uWave * 11.0;
    float wave = exp(-wr * wr * 0.35) * exp(-uWave * 0.55) * step(0.0, uWave) * step(uWave, 8.0);
    p.y = h * g + (swell + wave * 0.75) * g;
    vH = h * g;
    vC = mix(aC0, aC1, uMorph);
    vK = smoothstep(0.06, 1.1, abs(vH));
    float sweep = exp(-pow(p.z - uSweep, 2.0) * 0.18);
    vLight = sweep * 0.55 + wave * 0.9;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float dist = -mv.z;
    vFade = smoothstep(40.0, 16.0, dist) * smoothstep(1.5, 5.0, dist) * smoothstep(0.0, 0.35, uGrow * 1.7 - aDelay * 0.6);
    return mv;
  }
`;

const POINT_VERT = /* glsl */ `
  ${TERRAIN_HEAD}
  void main() {
    vec4 mv = terrain();
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uPR * (1.0 + vK * 1.3 + vLight * 0.6) / -mv.z;
  }
`;

const POINT_FRAG = /* glsl */ `
  uniform vec3 uBase, uUp, uDown, uHot;
  varying float vH, vC, vFade, vK, vLight;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float core = smoothstep(0.5, 0.0, d);
    core = core * core;
    vec3 col = mix(uBase, vC > 0.0 ? uUp : uDown, vK);
    col = mix(col, uHot, vLight * 0.45);
    float a = core * vFade * (0.38 + 0.9 * vK + vLight * 0.6);
    gl_FragColor = vec4(col, a);
  }
`;

const LINE_VERT = /* glsl */ `
  ${TERRAIN_HEAD}
  void main() {
    vec4 mv = terrain();
    gl_Position = projectionMatrix * mv;
  }
`;

const LINE_FRAG = /* glsl */ `
  uniform vec3 uBase, uUp, uDown, uHot;
  varying float vH, vC, vFade, vK, vLight;
  void main() {
    vec3 col = mix(uBase, vC > 0.0 ? uUp : uDown, vK);
    col = mix(col, uHot, vLight * 0.4);
    gl_FragColor = vec4(col, vFade * (0.16 + 0.62 * vK + vLight * 0.35));
  }
`;

/** Places the coins on the field: the biggest nearest the focal point, which sits right of centre. */
function layoutCoins(coins) {
  const cols = 6;
  const rows = 5;
  const x0 = -5;
  const x1 = 15;
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = x0 + (c + 0.5) * ((x1 - x0) / cols);
      const z = -2.5 - (r + 0.5) * (14 / rows);
      cells.push({ x, z, d: Math.hypot(x - FOCAL.x, (z - FOCAL.z) * 1.3) });
    }
  }
  cells.sort((a, b) => a.d - b.d);
  return coins.slice(0, cells.length).map((coin, i) => {
    const cell = cells[i];
    const change = coin.price_change_percentage_24h_in_currency ?? coin.price_change_percentage_24h ?? 0;
    // Every move shows: even a small one lifts a visible hill, a big one a tall peak.
    const mag = Math.abs(change) < 0.05 ? 0 : 0.3 + 0.7 * Math.pow(clamp(Math.abs(change) / 8, 0, 1), 0.65);
    const cap = Math.max(coin.market_cap || 1e8, 1e8);
    return {
      id: coin.id,
      x: cell.x + (hash(coin.id) - 0.5) * 1.8,
      z: cell.z + (hash(coin.id + "z") - 0.5) * 1.4,
      amp: mag * 3.1,
      dir: Math.sign(change),
      sigma: 0.8 + 0.26 * Math.log10(cap / 1e8),
      change,
    };
  });
}

export function createMarketScene(canvas, { reduced = false } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  const pr = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(pr);
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(36, 1, 0.1, 90);
  const look = new Vector3();
  const lookBase = new Vector3();
  const camBase = new Vector3();

  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const GX = small ? 120 : 200;
  const GZ = small ? 80 : 120;
  const count = GX * GZ;

  const pos = new Float32Array(count * 3);
  const h0 = new Float32Array(count);
  const h1 = new Float32Array(count);
  const c0 = new Float32Array(count);
  const c1 = new Float32Array(count);
  const delay = new Float32Array(count);
  const base = new Float32Array(count);
  let k = 0;
  for (let j = 0; j < GZ; j++) {
    for (let i = 0; i < GX; i++, k++) {
      const x = -W / 2 + (i / (GX - 1)) * W;
      const z = Z_NEAR + (j / (GZ - 1)) * (Z_FAR - Z_NEAR);
      pos[k * 3] = x;
      pos[k * 3 + 2] = z;
      base[k] = 0.14 * Math.sin(x * 0.45 + z * 0.21) * Math.cos(z * 0.33 - x * 0.08);
      h0[k] = h1[k] = base[k];
      delay[k] = clamp(Math.hypot(x - FOCAL.x, z - FOCAL.z) / 24, 0, 0.75);
    }
  }
  const tGeo = new BufferGeometry();
  tGeo.setAttribute("position", new BufferAttribute(pos, 3));
  tGeo.setAttribute("aH0", new BufferAttribute(h0, 1));
  tGeo.setAttribute("aH1", new BufferAttribute(h1, 1));
  tGeo.setAttribute("aC0", new BufferAttribute(c0, 1));
  tGeo.setAttribute("aC1", new BufferAttribute(c1, 1));
  tGeo.setAttribute("aDelay", new BufferAttribute(delay, 1));

  // Ridge lines: every second row of the grid joined along x, sharing the same attributes.
  const ROW_STEP = 2;
  const idx = [];
  for (let j = 0; j < GZ; j += ROW_STEP) {
    for (let i = 0; i < GX - 1; i++) idx.push(j * GX + i, j * GX + i + 1);
  }
  const lGeo = new BufferGeometry();
  for (const name of ["position", "aH0", "aH1", "aC0", "aC1", "aDelay"]) lGeo.setAttribute(name, tGeo.getAttribute(name));
  lGeo.setIndex(new BufferAttribute(new Uint32Array(idx), 1));

  const uniforms = {
    uTime: { value: 0 },
    uGrow: { value: reduced ? 1 : 0 },
    uMorph: { value: 1 },
    uSize: { value: small ? 22 : 19 },
    uPR: { value: pr },
    uWave: { value: -1 },
    uSweep: { value: -40 },
    uFocal: { value: [FOCAL.x, FOCAL.z] },
    uBase: { value: new Color("#4b5d8f") },
    uUp: { value: new Color("#2cf0a2") },
    uDown: { value: new Color("#ff6a5c") },
    uHot: { value: new Color("#cfe0ff") },
  };
  const tMat = new ShaderMaterial({
    vertexShader: POINT_VERT,
    fragmentShader: POINT_FRAG,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms,
  });
  const lMat = new ShaderMaterial({
    vertexShader: LINE_VERT,
    fragmentShader: LINE_FRAG,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms,
  });
  const lines = new LineSegments(lGeo, lMat);
  lines.frustumCulled = false;
  scene.add(lines);
  const terrain = new Points(tGeo, tMat);
  terrain.frustumCulled = false;
  scene.add(terrain);

  let anchors = [];
  let labelEls = new Map();
  let avoid = [];
  const sizes = new WeakMap();
  let width = 1;
  let height = 1;
  let raf = 0;
  let running = false;
  let visible = true;
  let started = false; // the intro has been asked for
  let start = performance.now();
  let morphStart = 0;
  let waveStart = 0;
  let hasData = false;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const tmp = new Vector3();

  function setCamera() {
    const aspect = width / height;
    camera.aspect = aspect;
    if (aspect < 0.8) {
      // Phones: the field fills the top half, above the headline.
      camera.fov = 50;
      camBase.set(4, 6.6, 9.5);
      lookBase.set(4.6, -3.6, -9);
    } else if (aspect < 1.3) {
      camera.fov = 42;
      camBase.set(1.5, 6, 11);
      lookBase.set(3.6, -1.8, -8);
    } else {
      camera.fov = 36;
      camBase.set(0.5, 5.2, 10.5);
      lookBase.set(3.4, -1.15, -7.5);
    }
    camera.position.copy(camBase);
    look.copy(lookBase);
    camera.updateProjectionMatrix();
  }

  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    width = Math.max(1, Math.round(r.width));
    height = Math.max(1, Math.round(r.height));
    renderer.setSize(width, height, false);
    setCamera();
    if (!running) render(performance.now());
  }

  const hits = (box, list, pad) =>
    list.some((r) => box.l < r.r + pad && box.r > r.l - pad && box.t < r.b + pad && box.b > r.t - pad);

  function updateLabels() {
    const placed = [];
    for (const a of anchors) {
      const el = labelEls.get(a.id);
      if (!el) continue;
      tmp.copy(a.pos);
      tmp.y = a.pos.y * a.grow + (a.pos.y >= 0 ? 0.5 : 0.4);
      tmp.project(camera);
      const x = (tmp.x * 0.5 + 0.5) * width;
      const y = (-tmp.y * 0.5 + 0.5) * height;
      let s = sizes.get(el);
      if (!s || !s.w) {
        s = { w: el.offsetWidth, h: el.offsetHeight };
        sizes.set(el, s);
      }
      // The pill is centred above its point: keep it on screen, clear of the nav, the headline,
      // the copy and the Bitcoin card, and clear of the other labels.
      // A peak right under the nav gets its pill below the point instead.
      const flip = y - s.h < 88;
      const box = flip ? { l: x - s.w / 2, r: x + s.w / 2, t: y + 6, b: y + 6 + s.h } : { l: x - s.w / 2, r: x + s.w / 2, t: y - s.h, b: y };
      const on =
        tmp.z < 1 &&
        a.grow > 0.6 &&
        box.l > 12 &&
        box.r < width - 12 &&
        box.t > 80 &&
        box.b < height - 8 &&
        !hits(box, avoid, 14) &&
        !hits(box, placed, 8);
      if (on) placed.push(box);
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      el.dataset.flip = flip ? "1" : "0";
      el.dataset.on = on ? "1" : "0";
    }
  }

  function render(now) {
    const t = (now - start) / 1000;
    if (!reduced) {
      uniforms.uTime.value = t;
      const live = hasData && started;
      const grow = live ? easeOut(clamp((t - 0.1) / 2.8, 0, 1)) : 0;
      uniforms.uGrow.value = Math.max(grow, 0.0001);
      // A light passes from the front to the back of the field every 9 seconds.
      uniforms.uSweep.value = live ? Z_NEAR + 6 - ((t % 9) / 9) * (Z_NEAR - Z_FAR + 14) : -60;
      uniforms.uWave.value = waveStart ? (now - waveStart) / 1000 : -1;
      if (waveStart && now - waveStart > 8000) waveStart = 0;
      if (morphStart) {
        const m = easeOut(clamp((now - morphStart) / 1600, 0, 1));
        uniforms.uMorph.value = m;
        if (m >= 1) morphStart = 0;
      }
      for (const a of anchors) a.grow = clamp(grow * 1.7 - a.delay, 0, 1);
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;
      // Slow drift, plus parallax towards the pointer.
      camera.position.set(
        camBase.x + Math.sin(t * 0.07) * 1.1 + pointer.x * 1.6,
        camBase.y + Math.sin(t * 0.05 + 1) * 0.3 - pointer.y * 0.7,
        camBase.z + Math.cos(t * 0.06) * 0.6
      );
      look.set(lookBase.x + pointer.x * 0.5, lookBase.y - pointer.y * 0.2, lookBase.z);
    }
    camera.lookAt(look);
    renderer.render(scene, camera);
    updateLabels();
  }

  function loop(now) {
    raf = 0;
    render(now);
    if (running) raf = requestAnimationFrame(loop);
  }
  function play() {
    if (reduced || running || !visible || document.hidden) return;
    running = true;
    raf = requestAnimationFrame(loop);
  }
  function pause() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) play();
    else pause();
  });
  io.observe(canvas);
  const onVis = () => (document.hidden ? pause() : play());
  document.addEventListener("visibilitychange", onVis);
  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas.parentElement);
  const onLost = (e) => {
    e.preventDefault();
    pause();
  };
  canvas.addEventListener("webglcontextlost", onLost);

  resize();
  play();

  const restartIntro = () => {
    start = performance.now();
  };

  return {
    setData(coins) {
      const placedCoins = layoutCoins(coins.filter((c) => c && c.id));
      const cur = uniforms.uMorph.value;
      for (let i = 0; i < count; i++) {
        h0[i] = h0[i] + (h1[i] - h0[i]) * cur;
        c0[i] = c0[i] + (c1[i] - c0[i]) * cur;
      }
      for (let i = 0; i < count; i++) {
        const x = pos[i * 3];
        const z = pos[i * 3 + 2];
        let h = base[i];
        let tone = 0;
        for (const c of placedCoins) {
          const dx = x - c.x;
          const dz = z - c.z;
          const d2 = dx * dx + dz * dz;
          if (d2 > 9 * c.sigma * c.sigma) continue;
          const lift = c.amp * Math.exp(-d2 / (2 * c.sigma * c.sigma));
          h += lift;
          tone += c.dir * lift;
        }
        h1[i] = h;
        c1[i] = tone;
      }
      for (const name of ["aH0", "aH1", "aC0", "aC1"]) tGeo.attributes[name].needsUpdate = true;
      if (hasData && !reduced) {
        // A refresh: the hills morph to the new prices and a wave rolls out.
        uniforms.uMorph.value = 0;
        morphStart = performance.now();
        waveStart = performance.now();
      } else {
        uniforms.uMorph.value = 1;
        if (started) restartIntro();
      }
      hasData = true;

      anchors = placedCoins
        .filter((c) => Math.abs(c.change) >= 0.5)
        .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
        .slice(0, small ? 3 : 6)
        .map((c) => ({
          id: c.id,
          pos: new Vector3(c.x, c.amp * 0.98 + 0.02, c.z),
          delay: clamp(Math.hypot(c.x - FOCAL.x, c.z - FOCAL.z) / 24, 0, 0.75),
          grow: reduced ? 1 : 0,
        }));
      if (!running) render(performance.now());
      return anchors.map((a) => a.id);
    },
    /** Start the grow-in (called when the preloader lifts). */
    intro() {
      if (started) return;
      started = true;
      restartIntro();
    },
    setLabels(map) {
      labelEls = map;
      if (!running) render(performance.now());
    },
    /** Boxes (relative to the canvas) that labels must stay out of: the headline, the copy, the card. */
    setAvoid(rects) {
      avoid = rects;
      if (!running) render(performance.now());
    },
    setPointer(x, y) {
      pointer.tx = x;
      pointer.ty = y;
    },
    destroy() {
      pause();
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("webglcontextlost", onLost);
      tGeo.dispose();
      lGeo.dispose();
      tMat.dispose();
      lMat.dispose();
      renderer.dispose();
    },
  };
}
