// Lilla Spårvägen: the 3D toy diorama (three.js).
import * as THREE from "three";
import { MapControls } from "three/addons/controls/MapControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { W, H, DISTRICTS, LANDMARKS, ZONE, CITY, CITIES } from "./map.js";
import { signalPhase, SIGNAL_CYCLE, isStreetJunction, ctlAt, idx, HAS, TUNNEL, N, E, S, WEST, PATIENCE, VEHICLES, lineById, isWater, stationAt, rampDir, EVENT_TYPES, GAME_HOUR, isOpenDistrict, junctionTiles, trafficLevels, drivesRight, drivable } from "./world.js";
import { MODEL, noseProfile, noseReach, colorOf } from "./fleet.js";

const LAND_TOP = 0.3;
const RAIL_Y = LAND_TOP + 0.08; // where wheels sit
const WATER_Y = 0.04;
const LANE = 0.2; // each direction runs on its own track, this far from the centre line
const UNDER = 0.95; // how deep tunnels go
const MOUTH = 0.6; // depth (0..1) at a tunnel mouth, reached at the end of the ramp tile
const DROP = UNDER * MOUTH; // how far the ramp floor drops across its tile
const PITCH = Math.atan2(DROP, 1);

export const toWorld = (x, y) => [x - W / 2 + 0.5, y - H / 2 + 0.5];

const FACADES = {
  city: ["#e8b04a", "#d9784a", "#f2d27a", "#ece3cc", "#c9573f", "#e9a46a", "#dcc7a6", "#b8cbd6", "#cfa07a", "#9fb7a6", "#e6c9a0"],
  old: ["#e39b3f", "#c8553d", "#f1c75b", "#e8d6a8", "#d27c48", "#f0b27a", "#b9573d"],
  tech: ["#9cc2de", "#b4cfe2", "#86afd0", "#c8dbe8"],
  suburb: ["#f4f1ea", "#e6dccb", "#c9d6df", "#efe3c4"],
  modern: ["#f4f4ef", "#d8e2e6", "#c9a77f", "#c7d9cf", "#e8e3da"],
  villa: ["#b23a2a", "#b23a2a", "#c2452f", "#efe7d2", "#e7c85a"],
};
const ROOFS = { city: ["#596266", "#6fa58f", "#4b5459", "#8f4a36", "#6fa58f", "#5c6b70"], old: ["#9d4b33", "#7a3d2c", "#8a4430"], villa: ["#3d3d3d", "#4a4a4a"] };
const GLASS = ["#2e4356", "#34495c", "#3b5266", "#2b3d4e"];
const LIT = ["#ffd98a", "#ffe6b0", "#ffcf73"];

function hash(i, k = 0) {
  let h = (i * 374761393 + k * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const choose = (arr, r) => arr[Math.floor(r * arr.length) % arr.length];

function colored(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  if (g.attributes.uv) g.deleteAttribute("uv");
  if (g.attributes.uv1) g.deleteAttribute("uv1");
  return g;
}

/** Collect coloured parts and merge them into one geometry. */
function parts() {
  const list = [];
  const api = {
    add(geo, color, { x = 0, y = 0, z = 0, ry = 0, rz = 0, rx = 0 } = {}) {
      const g = geo.clone();
      if (rx) g.rotateX(rx);
      if (rz) g.rotateZ(rz);
      if (ry) g.rotateY(ry);
      g.translate(x, y, z);
      list.push(colored(g, color));
      return api;
    },
    merge: () => mergeGeometries(list),
  };
  return api;
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#cde9f6");
  scene.fog = new THREE.Fog("#cde9f6", 70, 160);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.3, 400);
  camera.position.set(4, 24, 24);
  const controls = new MapControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.minDistance = 4;
  controls.maxDistance = 100;
  controls.maxPolarAngle = 1.22;
  controls.screenSpacePanning = false;
  controls.zoomToCursor = true;
  controls.zoomSpeed = 1.2;
  controls.rotateSpeed = 0.6;
  // left drags the map (in Look mode), middle pans too, right orbits and tilts
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };

  const hemi = new THREE.HemisphereLight("#ffffff", "#7fa36a", 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight("#fff1d8", 1.9);
  sun.position.set(22, 36, 16);
  sun.castShadow = true;
  sun.shadow.mapSize.set(3072, 3072);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 30, bottom: -30, near: 1, far: 140 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  scene.add(sun.target);
  const moon = new THREE.DirectionalLight("#8fa8ff", 0);
  moon.position.set(-20, 30, -10);
  scene.add(moon);

  // soft round glow used for lamps, windows of vehicles and headlights at night
  const glowTex = (() => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const g = cv.getContext("2d");
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, "rgba(255,240,200,1)");
    grd.addColorStop(0.25, "rgba(255,210,140,0.6)");
    grd.addColorStop(1, "rgba(255,190,110,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const glowMat = (size, color = "#ffd79a") =>
    new THREE.PointsMaterial({ size, map: glowTex, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const lampGlowMat = glowMat(0.9);
  const headGlowMat = glowMat(0.45, "#fff3c8");
  const tailGlowMat = glowMat(0.3, "#ff3b30");
  const stationGlowMat = glowMat(1.1, "#ffe2b0");
  const cabinMat = new THREE.MeshBasicMaterial({ color: "#22303b" });
  const glowPoints = (pts, mat) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts.flat(), 3));
    return new THREE.Points(g, mat);
  };

  // building windows: daytime glass colour, and at night either warm light or dark
  const windowMat = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uNight: { value: 0 }, uLit: { value: 0 } }]),
    vertexShader: /* glsl */ `
      attribute float aSeed;
      attribute vec3 aWarm;
      uniform float uNight;
      uniform float uLit;
      varying vec3 vCol;
      #include <fog_pars_vertex>
      void main() {
        vec3 day = vec3(0.2, 0.27, 0.34);
        #ifdef USE_INSTANCING_COLOR
          day = instanceColor;
        #endif
        vec3 night = aSeed < uLit ? aWarm : day * 0.14;
        vCol = mix(day, night, uNight);
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol;
      #include <fog_pars_fragment>
      void main() {
        gl_FragColor = vec4(vCol, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    fog: true,
  });

  // stars for the night sky
  const stars = (() => {
    const n = 700, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = 0.15 + Math.random() * 1.2, r = 160;
      pos[i * 3] = Math.cos(a) * Math.cos(e) * r;
      pos[i * 3 + 1] = Math.sin(e) * r * 0.6 + 10;
      pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color: "#ffffff", size: 1.1, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    scene.add(p);
    return p;
  })();

  const vcMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  const vcSmooth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.05 });
  const plainMat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...extra });

  // ---------------------------------------------------------------- water
  const waterGeo = new THREE.PlaneGeometry(W + 70, H + 70, 134, 110);
  waterGeo.rotateX(-Math.PI / 2);

  // The water never draws on land tiles (so dug-out tunnel ramps stay dry): a W×H land mask
  // is sampled in the water's fragment shader.
  const maskData = new Uint8Array(W * H * 4);
  const landMask = new THREE.DataTexture(maskData, W, H);
  landMask.magFilter = THREE.NearestFilter;
  landMask.minFilter = THREE.NearestFilter;
  const waterMat = plainMat("#6cc3e6", { roughness: 0.35, metalness: 0.05, transparent: true, opacity: 0.93 });
  const waveTime = { value: 0 };
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.landMask = { value: landMask };
    shader.uniforms.mapSize = { value: new THREE.Vector2(W, H) };
    shader.uniforms.waveT = waveTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMaskPos;\nuniform float waveT;")
      .replace("#include <beginnormal_vertex>", "float wx = position.x, wz = position.z;\nvec3 objectNormal = normalize(vec3(-0.0198 * cos(wx * 0.9 + waveT * 1.3), 1.0, 0.0198 * sin(wz * 1.1 + waveT * 1.1)));\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(tangent.xyz);\n#endif")
      .replace("#include <begin_vertex>", "vec3 transformed = vec3(position);\ntransformed.y += sin(position.x * 0.9 + waveT * 1.3) * 0.022 + cos(position.z * 1.1 + waveT * 1.1) * 0.018;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvMaskPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMaskPos;\nuniform sampler2D landMask;\nuniform vec2 mapSize;")
      .replace("void main() {", "void main() {\n  vec2 muv = (vMaskPos.xz + mapSize * 0.5) / mapSize;\n  if (muv.x > 0.0 && muv.x < 1.0 && muv.y > 0.0 && muv.y < 1.0 && texture2D(landMask, muv).r > 0.5) discard;");
  };
  function updateLandMask() {
    for (let i = 0; i < W * H; i++) maskData[i * 4] = st.grid[i] === "~" ? 0 : 255;
    landMask.needsUpdate = true;
  }
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = WATER_Y;
  water.receiveShadow = true;
  scene.add(water);
  const seabed = new THREE.Mesh(new THREE.PlaneGeometry(W + 70, H + 70).rotateX(-Math.PI / 2), plainMat("#4f9fc2"));
  seabed.position.y = -0.9;
  scene.add(seabed);

  const world = new THREE.Group();
  scene.add(world);
  let st = null;
  const festTiles = new Set(); // tiles cleared for a running city event
  const entranceTiles = new Set(); // lots cleared for an underground station's entrance
  const entranceAt = new Map(); // station id -> [x, z] of its entrance, in the world

  const isLot = (i) => st.zone[i] === ZONE.LOT;
  const surface = (i) => (st.track[i] & HAS) && !(st.track[i] & TUNNEL);
  // land tiles where track ramps down into a tunnel (tile -> direction bit towards the mouth)
  let ramps = new Map();
  function computeRamps() {
    ramps = new Map();
    for (let i = 0; i < W * H; i++) {
      const b = rampDir(st, i);
      if (b && !isWater(st, i)) ramps.set(i, b);
    }
  }

  // ---------------------------------------------------------------- street surfaces through the eras
  // 1904: cobbles in town, gravel and dirt lanes outside it. 1950: asphalt arrives in the centre.
  // 1968 on: asphalt with centre lines nearly everywhere. The old town keeps its cobbles.
  function surfaceTex(kind) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    const rnd = (() => { let a = kind.length * 977; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })();
    if (kind === "cobble") {
      g.fillStyle = "#8f897f"; g.fillRect(0, 0, 128, 128);
      for (let row = 0; row < 8; row++) for (let k = -1; k < 9; k++) {
        const x = k * 16 + (row % 2) * 8 + 1, y = row * 16 + 1, v = 200 + Math.floor(rnd() * 40);
        g.fillStyle = `rgb(${v},${v - 6},${v - 14})`;
        g.beginPath(); g.roundRect(x, y, 14, 14, 4); g.fill();
      }
    } else if (kind === "paving") {
      g.fillStyle = "#b9b1a3"; g.fillRect(0, 0, 128, 128);
      for (let row = 0; row < 4; row++) for (let k = 0; k < 4; k++) {
        const v = 226 + Math.floor(rnd() * 22);
        g.fillStyle = `rgb(${v},${v - 4},${v - 12})`;
        g.fillRect(k * 32 + 1.5, row * 32 + 1.5, 29, 29);
      }
    } else if (kind === "gravel") {
      g.fillStyle = "#e6dccb"; g.fillRect(0, 0, 128, 128);
      for (let k = 0; k < 900; k++) { const v = 150 + Math.floor(rnd() * 100); g.fillStyle = `rgb(${v},${v - 8},${v - 20})`; g.fillRect(rnd() * 128, rnd() * 128, 2, 2); }
      g.fillStyle = "rgba(120,100,70,0.18)"; g.fillRect(0, 38, 128, 12); g.fillRect(0, 78, 128, 12); // wheel ruts
    } else {
      g.fillStyle = "#d8dadc"; g.fillRect(0, 0, 128, 128);
      for (let k = 0; k < 1400; k++) { const v = 180 + Math.floor(rnd() * 70); g.fillStyle = `rgb(${v},${v},${v + 2})`; g.fillRect(rnd() * 128, rnd() * 128, 1.5, 1.5); }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  const SURFACES = Object.fromEntries(["cobble", "gravel", "asphalt", "paving"].map((k) => [k, new THREE.MeshStandardMaterial({ map: surfaceTex(k), roughness: 0.95 })]));
  const eraNow = () => (st?.mode === "career" ? st.era ?? 1 : 4);
  /** What a street in this kind of district is paved with in this era, and its tint. */
  function streetSurface(kind, era) {
    if (kind === "old") return ["cobble", "#c9c0b0"];
    if (era === 1) return kind === "city" || kind === "modern" ? ["cobble", "#bdb5a6"] : kind === "park" || kind === "villa" ? ["gravel", "#c9ae82"] : ["gravel", "#cfc4ad"];
    if (era === 2) return kind === "villa" || kind === "park" ? ["gravel", "#cfc4ad"] : ["asphalt", "#8d9195"];
    if (era === 3) return kind === "park" ? ["gravel", "#d2c8b3"] : ["asphalt", "#7f8387"];
    return kind === "park" ? ["gravel", "#d2c8b3"] : ["asphalt", "#73787c"];
  }

  // ---------------------------------------------------------------- land: granite quays + paved/green tops
  let landGroup = null;
  const MIST = new THREE.Color("#dfe6ea");
  function buildLand() {
    if (landGroup) world.remove(landGroup);
    landGroup = new THREE.Group();
    const tiles = [], streetTiles = [];
    for (let i = 0; i < W * H; i++) if (st.grid[i] !== "~") tiles.push(i);
    const base = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), plainMat("#ffffff"), tiles.length);
    const top = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.03, 1), plainMat("#ffffff"), tiles.length);
    const m = new THREE.Matrix4(), c = new THREE.Color();
    tiles.forEach((i, k) => {
      const [wx, wz] = toWorld(i % W, (i / W) | 0);
      const d = DISTRICTS[st.grid[i]];
      const urban = d.kind === "city" || d.kind === "old" || d.kind === "modern";
      // a ramp tile is dug out: its block stops below the sloping trough floor
      const dug = ramps.has(i) ? DROP + 0.05 : 0;
      // over a tunnel the block stops just above the tunnel's roof, so the tunnel is hollow inside
      const tunnelBelow = !dug && (st.track[i] & HAS) && (st.track[i] & TUNNEL);
      const hgt = tunnelBelow ? LAND_TOP - 0.03 - (RAIL_Y - UNDER + 0.6) : 1.2 - dug;
      m.makeScale(1, hgt, 1).setPosition(wx, LAND_TOP - 0.03 - dug - hgt / 2, wz);
      base.setMatrixAt(k, m);
      const open = isOpenDistrict(st, st.grid[i]);
      base.setColorAt(k, c.set(urban ? "#c3bba9" : "#9d968a").offsetHSL(0, 0, (hash(i, 9) - 0.5) * 0.04));
      if (!open) base.setColorAt(k, c.lerp(MIST, 0.55));
      const z = st.zone[i];
      if (dug) m.makeScale(0, 0, 0);
      else m.makeTranslation(wx, LAND_TOP - 0.015, wz);
      if (z === ZONE.STREET && !dug) { streetTiles.push({ i, k, open, kind: d.kind, wx, wz }); m.makeScale(0, 0, 0); }
      top.setMatrixAt(k, m);
      const col = z === ZONE.STREET ? (d.kind === "villa" || d.kind === "suburb" ? "#b4b1a6" : "#9ea2a3") : z === ZONE.YARD ? "#9fcf86" : z === ZONE.PARK ? "#8fc977" : d.ground;
      c.set(col).offsetHSL(0, 0, (hash(i, 3) - 0.5) * 0.035);
      if (!open) c.lerp(MIST, 0.6);
      top.setColorAt(k, c);
    });
    base.receiveShadow = true;
    top.receiveShadow = true;
    landGroup.add(base, top);
    buildGrass(); // the grass follows the parks and lawns
    // paved, cobbled or gravel streets, as the era has them
    const era = eraNow();
    const byKind = {};
    for (const t of streetTiles) {
      const rule = st.streetRule?.[t.i] ?? 0;
      const [kind, tint] = rule === 2 ? ["paving", "#efe7d8"] : rule === 1 ? ["asphalt", "#c4655a"] : streetSurface(t.kind, era);
      (byKind[kind] ??= []).push({ ...t, tint });
    }
    const tileGeo = new THREE.BoxGeometry(1, 0.03, 1);
    for (const [kind, list] of Object.entries(byKind)) {
      const mesh = new THREE.InstancedMesh(tileGeo, SURFACES[kind], list.length);
      list.forEach((t, n) => {
        m.makeRotationY(((t.i * 7) % 4) * (Math.PI / 2)).setPosition(t.wx, LAND_TOP - 0.015, t.wz);
        mesh.setMatrixAt(n, m);
        c.set(t.tint).offsetHSL(0, 0, (hash(t.i, 3) - 0.5) * 0.03);
        if (!t.open) c.lerp(MIST, 0.6);
        mesh.setColorAt(n, c);
      });
      mesh.receiveShadow = true;
      landGroup.add(mesh);
    }
    // centre lines on straight asphalt streets from 1968
    if (era >= 3) {
      const isStreet = (x, y) => x >= 0 && y >= 0 && x < W && y < H && st.zone[idx(x, y)] === ZONE.STREET;
      const dashes = [];
      for (const t of streetTiles) {
        if (streetSurface(t.kind, era)[0] !== "asphalt" || st.track[t.i] & HAS || !t.open || st.streetRule?.[t.i]) continue;
        const x = t.i % W, y = (t.i / W) | 0;
        const h = isStreet(x - 1, y) && isStreet(x + 1, y), v = isStreet(x, y - 1) && isStreet(x, y + 1);
        if (h === v) continue; // crossings and dead ends have no line
        dashes.push([t.wx, t.wz, h]);
      }
      const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.004, 0.035), new THREE.MeshStandardMaterial({ color: "#f2f0e8", roughness: 0.6 }), Math.max(1, dashes.length * 2));
      let n = 0;
      for (const [x, z, h] of dashes) for (const o of [-0.25, 0.25]) {
        m.makeRotationY(h ? 0 : Math.PI / 2).setPosition(x + (h ? o : 0), LAND_TOP + 0.002, z + (h ? 0 : o));
        dash.setMatrixAt(n++, m);
      }
      dash.count = n;
      landGroup.add(dash);
    }
    // bus lanes get white edge lines; car-free streets get planters and benches
    {
      const isStreet = (x, y) => x >= 0 && y >= 0 && x < W && y < H && st.zone[idx(x, y)] === ZONE.STREET;
      const p = parts();
      let any = false;
      for (const t of streetTiles) {
        const rule = st.streetRule?.[t.i] ?? 0;
        if (!rule || !t.open) continue;
        const x = t.i % W, y = (t.i / W) | 0;
        const h = isStreet(x - 1, y) || isStreet(x + 1, y);
        const crossing = (isStreet(x - 1, y) || isStreet(x + 1, y)) && (isStreet(x, y - 1) || isStreet(x, y + 1));
        if (rule === 1 && crossing) continue; // no lane lines across a junction
        if (rule === 3) {
          // green bike lanes along both kerbs
          if (crossing) continue;
          for (const o of [-0.41, 0.41]) p.add(new THREE.BoxGeometry(h ? 1 : 0.13, 0.005, h ? 0.13 : 1), "#4caf6a", { x: t.wx + (h ? 0 : o), y: LAND_TOP + 0.002, z: t.wz + (h ? o : 0) });
          any = true;
        } else if (rule === 1) {
          for (const o of [-0.44, 0.44]) p.add(new THREE.BoxGeometry(h ? 1 : 0.03, 0.004, h ? 0.03 : 1), "#f4f2ea", { x: t.wx + (h ? 0 : o), y: LAND_TOP + 0.002, z: t.wz + (h ? o : 0) });
          any = true;
        } else if ((x + y) % 2 === 0 && !(st.track[t.i] & HAS)) {
          const o = (x * 3 + y) % 2 ? 0.36 : -0.36;
          const px = t.wx + (h ? 0.18 : o), pz = t.wz + (h ? o : 0.18);
          p.add(new RoundedBoxGeometry(0.16, 0.07, 0.16, 1, 0.02), "#a5806a", { x: px, y: LAND_TOP + 0.035, z: pz });
          p.add(new THREE.IcosahedronGeometry(0.1, 0), (x + y) % 4 ? "#6fae5a" : "#e6a3b5", { x: px, y: LAND_TOP + 0.16, z: pz });
          p.add(new THREE.BoxGeometry(h ? 0.2 : 0.06, 0.03, h ? 0.06 : 0.2), "#7a5a3c", { x: t.wx - (h ? 0.22 : o), y: LAND_TOP + 0.03, z: t.wz - (h ? o : 0.22) });
          any = true;
        }
      }
      if (any) {
        const mesh = new THREE.Mesh(p.merge(), vcMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        landGroup.add(mesh);
      }
    }
    world.add(landGroup);
  }

  // ---------------------------------------------------------------- street lamps
  let lampGroup = null;
  function buildLamps() {
    if (lampGroup) world.remove(lampGroup);
    lampGroup = new THREE.Group();
    const spots = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = idx(x, y);
      const d = DISTRICTS[st.grid[i]];
      if (!d || st.zone[i] !== ZONE.STREET || (x * 3 + y) % 2 || !isOpenDistrict(st, st.grid[i])) continue;
      if (d.kind === "park") continue;
      const [wx, wz] = toWorld(x, y);
      spots.push([wx + 0.43, wz + 0.43]);
    }
    const post = new THREE.InstancedMesh(
      (() => { const p = parts(); p.add(new THREE.CylinderGeometry(0.012, 0.018, 0.5, 5), "#3d454c", { y: 0.25 }); p.add(new THREE.BoxGeometry(0.09, 0.02, 0.03), "#3d454c", { x: -0.035, y: 0.5 }); p.add(new THREE.BoxGeometry(0.05, 0.02, 0.05), "#fff3cf", { x: -0.07, y: 0.49 }); return p.merge(); })(),
      vcMat, Math.max(1, spots.length));
    const m = new THREE.Matrix4();
    const glowPos = [];
    spots.forEach(([x, z], k) => { m.makeTranslation(x, LAND_TOP, z); post.setMatrixAt(k, m); glowPos.push(x - 0.07, LAND_TOP + 0.48, z); });
    post.count = spots.length;
    post.castShadow = true;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(glowPos, 3));
    lampGroup.add(post, new THREE.Points(g, lampGlowMat));
    world.add(lampGroup);
  }

  // ---------------------------------------------------------------- buildings
  let bldGroup = null;
  const buildingIndex = new Map(); // tile -> [{mesh, k, pos, q, scale}]
  const pops = new Map();
  const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const prism = (() => {
    const shape = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 0.5)]);
    return new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
  })();
  const trunkGeo = new THREE.CylinderGeometry(0.03, 0.045, 0.22, 5).translate(0, 0.11, 0);
  const crownGeo = new THREE.IcosahedronGeometry(0.19, 0).translate(0, 0.32, 0);
  const paneGeo = new THREE.PlaneGeometry(1, 1);

  function hasBody(j) {
    if (j < 0 || j >= W * H) return false;
    const d = DISTRICTS[st.grid[j]];
    return !!d && (d.kind === "city" || d.kind === "old" || d.kind === "modern") && isLot(j) && st.level[j] > 0 && !surface(j) && st.landmark[j] < 0 && !stationAt(st, j % W, (j / W) | 0);
  }
  function streetSide(i) {
    const x = i % W, y = (i / W) | 0;
    const out = [];
    if (y > 0 && st.zone[i - W] !== ZONE.LOT) out.push("N");
    if (y < H - 1 && st.zone[i + W] !== ZONE.LOT) out.push("S");
    if (x < W - 1 && st.zone[i + 1] !== ZONE.LOT) out.push("E");
    if (x > 0 && st.zone[i - 1] !== ZONE.LOT) out.push("W");
    return out;
  }

  /** A tunnel tile whose mouth opens straight onto a bridge (gets a rocky knoll). */
  function rockPortal(i) {
    const t = st.track[i];
    if (!(t & TUNNEL) || isWater(st, i)) return false;
    const x = i % W, y = (i / W) | 0;
    for (const [bit, dx, dy] of [[N, 0, -1], [E, 1, 0], [S, 0, 1], [WEST, -1, 0]]) {
      if (!(t & bit)) continue;
      const j = idx(x + dx, y + dy);
      if (surface(j) && isWater(st, j)) return true;
    }
    return false;
  }

  /** The airfield: six tiles east of the airport station, two rows deep. */
  function onAirfield(x, y) {
    const ap = st.airport && st.stations.find((q) => q.id === st.airport);
    return !!ap && x > ap.x && x <= ap.x + 6 && y >= ap.y && y <= ap.y + 1;
  }
  function specsFor(i) {
    const out = [];
    const d = DISTRICTS[st.grid[i]];
    if (!d || st.landmark[i] >= 0 || surface(i) || !isOpenDistrict(st, st.grid[i])) return out;
    const x = i % W, y = (i / W) | 0;
    if (stationAt(st, x, y)) return out;
    if (festTiles.has(i)) return out; // cleared for a city event (stage, market square, fan zone)
    if (entranceTiles.has(i)) return out; // a little square with the T-bana entrance
    if (st.places?.some((q) => q.i === i)) return out; // a council project stands here
    if (onAirfield(x, y)) return out; // runway and terminal
    if (rockPortal(i)) return out; // the granite knoll over a bridge-to-tunnel mouth stands here
    const lv = st.level[i];
    const r = (k) => hash(i * 7 + st.variant[i], k);
    const tree = (dx, dz, s = 1) => out.push({ t: "tree", dx, dz, s });
    const trees = (n, spread = 0.32) => { for (let k = 0; k < n; k++) tree((r(10 + k) - 0.5) * 2 * spread, (r(20 + k) - 0.5) * 2 * spread, 0.8 + r(30 + k) * 0.6); };
    const z = st.zone[i];
    if (z === ZONE.YARD) { trees(2 + Math.floor(r(1) * 2), 0.28); return out; }
    if (z === ZONE.PARK) { trees(1 + Math.floor(r(1) * 3), 0.36); return out; }
    if (z === ZONE.STREET) {
      // boulevards get street trees, but never on track
      if ((d.kind === "city" || d.kind === "modern") && !(st.track[i] & HAS) && (x % 8 === 0) !== (y % 8 === 0) && r(2) < 0.7) {
        const alongX = y % 8 === 0;
        for (const side of [-1, 1]) tree(alongX ? 0 : side * 0.4, alongX ? side * 0.4 : 0, 0.75);
      }
      return out;
    }
    if (d.kind === "park") {
      trees(2 + Math.floor(r(1) * 3), 0.36);
      if (lv) out.push({ t: "body", style: "villa", w: 0.4, d: 0.35, h: 0.32, color: "#efe7d2" }, { t: "pitch", w: 0.46, d: 0.4, h: 0.22, y: 0.32, color: "#b23a2a" });
      return out;
    }
    if (!lv) { trees(1 + Math.floor(r(2) * 2)); return out; }
    const sides = streetSide(i);
    const facesNS = sides.includes("N") || sides.includes("S");
    if (d.kind === "city" || d.kind === "modern") {
      const floors = 2 + lv + (r(3) < 0.4 ? 1 : 0);
      const h = 0.18 + floors * 0.24;
      const modern = d.kind === "modern";
      out.push({ t: "body", style: modern ? "modern" : "city", w: 0.98, d: 0.98, h, color: choose(FACADES[d.kind], r(4)), full: true, floors });
      if (modern || r(6) < 0.18) {
        out.push({ t: "flat", w: 1.0, d: 1.0, h: 0.05, y: h, color: modern ? "#7d878b" : "#5c6569" });
      } else {
        out.push({ t: "pitch", w: 1.0, d: 1.0, h: 0.3, y: h, color: choose(ROOFS.city, r(5)), rot: facesNS ? Math.PI / 2 : 0 });
        for (let k = 0; k < 1 + (r(8) < 0.5 ? 1 : 0); k++) {
          const off = (r(9 + k) - 0.5) * 0.6;
          out.push({ t: "body", style: "none", w: 0.08, d: 0.08, h: 0.22, y: h + 0.08, dx: facesNS ? off : 0.18, dz: facesNS ? 0.18 : off, color: "#8a4b3a" });
        }
      }
    } else if (d.kind === "old") {
      // two narrow gabled houses per lot, gables to the street
      for (const half of [-1, 1]) {
        const floors = 2 + lv + (r(40 + half) < 0.5 ? 1 : 0);
        const h = 0.2 + floors * 0.22;
        const col = choose(FACADES.old, r(41 + half));
        const dx = facesNS ? half * 0.245 : 0, dz = facesNS ? 0 : half * 0.245;
        const w = facesNS ? 0.47 : 0.98, dd = facesNS ? 0.98 : 0.47;
        out.push({ t: "body", style: "old", w, d: dd, h, dx, dz, color: col, full: true, floors });
        // ridge runs away from the street so the gable faces it
        out.push({ t: "pitch", w: 0.49, d: 1.0, h: 0.32, y: h, dx, dz, color: choose(ROOFS.old, r(42 + half)), rot: facesNS ? 0 : Math.PI / 2 });
      }
    } else if (d.kind === "tech") {
      const floors = 4 + lv * 3 + Math.floor(r(3) * 3);
      const h = floors * 0.2;
      out.push({ t: "body", style: "tech", w: 0.72, d: 0.72, h, color: choose(FACADES.tech, r(4)), floors });
      out.push({ t: "flat", w: 0.76, d: 0.76, h: 0.06, y: h, color: "#6d8597" });
    } else if (d.kind === "villa") {
      for (let k = 0; k < lv; k++) {
        const dx = lv === 1 ? 0 : (k - (lv - 1) / 2) * 0.34;
        out.push({ t: "body", style: "villa", w: 0.3, d: 0.36, h: 0.3, dx, color: choose(FACADES.villa, r(4 + k)) });
        out.push({ t: "pitch", w: 0.36, d: 0.4, h: 0.2, y: 0.3, dx, color: choose(ROOFS.villa, r(8 + k)) });
      }
      trees(1, 0.38);
    } else {
      const floors = 2 + lv;
      const h = 0.15 + floors * 0.22;
      const rot = r(6) < 0.5 ? 0 : Math.PI / 2;
      out.push({ t: "body", style: "apt", w: 0.86, d: 0.5, h, rot, color: choose(FACADES.suburb, r(4)), floors });
      out.push({ t: "flat", w: 0.9, d: 0.54, h: 0.05, y: h, rot, color: "#8a9497" });
      if (r(7) < 0.5) trees(1, 0.4);
    }
    return out;
  }

  // ---------------------------------------------------------------- seasons
  let season = "spring";
  const CROWNS = {
    spring: ["#8fd16e", "#a6dc82", "#f4b6c8", "#7cc35f", "#f7c9d6"],
    summer: ["#5fae55", "#4f9d4a", "#77bb5c", "#3f8f45"],
    autumn: ["#e0892f", "#d9622b", "#e8b13a", "#b5482a", "#9aa84a"],
    winter: ["#e6ecf0", "#d4dde2", "#eef3f6", "#9aa39a"],
  };
  const DAYLIGHT = { winter: [8.7, 15.2], spring: [5.8, 19.6], summer: [3.8, 21.8], autumn: [7.2, 17.6] };
  const roofTmp = new THREE.Color(), WHITE = new THREE.Color("#f4f7f9");
  const roofColor = (c) => (season === "winter" && c ? "#" + roofTmp.set(c).lerp(WHITE, 0.62).getHexString() : c);
  function setSeason(sz) {
    if (sz === season || !st) { season = sz; grassSeason(); return; }
    season = sz;
    buildBuildings();
    grassSeason();
  }

  // ---- low-poly grass: tufts of blades on every park, courtyard and lawn, swaying in the wind,
  // fresh in spring, deep green in summer, straw-gold in autumn, under the snow in winter; and
  // flowers dotted about in spring and summer
  let nature = 1; // settings: 1 full, 0.5 light, 0 off
  const windT = { value: 0 };
  const grassMat = new THREE.MeshLambertMaterial({ color: "#ffffff", vertexColors: true, side: THREE.DoubleSide });
  grassMat.onBeforeCompile = (sh) => {
    sh.uniforms.windT = windT;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float windT;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 1.3;\n#else\nfloat ph = 0.0;\n#endif\nfloat bend = position.y * position.y * 160.0;\ntransformed.x += sin(windT * 1.9 + ph) * bend * 0.05 + sin(windT * 4.3 + ph * 2.1) * bend * 0.012;\ntransformed.z += cos(windT * 1.4 + ph * 0.7) * bend * 0.025;");
  };
  // one tuft: five thin blades leaning out from a point, darker at the root
  const tuftGeo = (() => {
    const pos = [], col = [], nor = [];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + k * 0.7, lean = 0.014 + (k % 2) * 0.01, h = 0.055 + ((k * 37) % 5) * 0.01, w = 0.012;
      const ox = Math.cos(a) * 0.006, oz = Math.sin(a) * 0.006;
      const px = -Math.sin(a) * w, pz = Math.cos(a) * w;
      pos.push(ox - px, 0, oz - pz, ox + px, 0, oz + pz, ox + Math.cos(a) * lean, h, oz + Math.sin(a) * lean);
      col.push(0.72, 0.76, 0.66, 0.72, 0.76, 0.66, 1, 1, 0.92);
      for (let j = 0; j < 3; j++) nor.push(0, 1, 0); // lit like the ground it grows on
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    return g;
  })();
  const GRASS_TINT = { spring: "#8fdc62", summer: "#6cbc52", autumn: "#a8bb5a", winter: "#9aa89a" };
  const FLOWERS = ["#f7e15e", "#ffffff", "#e8607a", "#9b7be0", "#f29a3a", "#ffd1e3"];
  let grassMesh = null, flowerMesh = null;
  function buildGrass() {
    if (grassMesh) { scene.remove(grassMesh); grassMesh.geometry !== tuftGeo && grassMesh.geometry.dispose(); }
    if (flowerMesh) scene.remove(flowerMesh);
    grassMesh = flowerMesh = null;
    if (!st || !nature) return;
    const tiles = [];
    for (let i = 0; i < W * H; i++) {
      const z = st.zone[i];
      const green = z === ZONE.PARK || z === ZONE.YARD || (DISTRICTS[st.grid[i]]?.kind === "park" && z !== ZONE.STREET);
      if (!green || st.grid[i] === "~" || (st.track[i] & HAS && !(st.track[i] & TUNNEL)) || stationAt(st, i % W, (i / W) | 0) || !isOpenDistrict(st, st.grid[i])) continue;
      tiles.push(i);
    }
    const per = Math.round(18 * nature), fper = Math.round(3 * nature);
    grassMesh = new THREE.InstancedMesh(tuftGeo, grassMat, Math.max(1, tiles.length * per));
    flowerMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.011, 0), new THREE.MeshLambertMaterial({ color: "#ffffff" }), Math.max(1, tiles.length * fper));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Color();
    let n = 0, f = 0;
    for (const i of tiles) {
      const [wx, wz] = toWorld(i % W, (i / W) | 0);
      for (let k = 0; k < per; k++) {
        const x = wx + (hash(i, 50 + k) - 0.5) * 0.92, z = wz + (hash(i, 80 + k) - 0.5) * 0.92, s0 = 0.8 + hash(i, 110 + k) * 0.7;
        m.compose(v.set(x, LAND_TOP, z), q.setFromEuler(e.set(0, hash(i, 140 + k) * 6.28, 0)), sc.set(s0, s0 * (0.8 + hash(i, 170 + k) * 0.6), s0));
        grassMesh.setMatrixAt(n, m);
        grassMesh.setColorAt(n, c.setHSL(0.25 + (hash(i, 200 + k) - 0.5) * 0.08, 0.3, 0.82 + hash(i, 230 + k) * 0.16));
        n++;
      }
      for (let k = 0; k < fper; k++) {
        const x = wx + (hash(i, 260 + k) - 0.5) * 0.85, z = wz + (hash(i, 290 + k) - 0.5) * 0.85;
        m.compose(v.set(x, LAND_TOP + 0.035, z), q.identity(), sc.set(1, 1, 1));
        flowerMesh.setMatrixAt(f, m);
        flowerMesh.setColorAt(f, c.set(FLOWERS[Math.floor(hash(i, 320 + k) * FLOWERS.length)]));
        f++;
      }
    }
    grassMesh.count = n;
    flowerMesh.count = f;
    grassMesh.receiveShadow = true;
    grassMesh.frustumCulled = false;
    flowerMesh.frustumCulled = false;
    scene.add(grassMesh, flowerMesh);
    grassSeason();
  }
  /** The grass's colour for the season, flowers in spring and summer, nothing in the snow. */
  // ---- trees in the wind: the trunk bends a little and the crown sways with it, each tree on its
  // own beat; a little windier in autumn, blustery in a snowstorm. Their shadows sway too.
  const windAmp = { value: 1 };
  const SWAY = `#ifdef USE_INSTANCING
float tph = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 1.1;
#else
float tph = 0.0;
#endif
float th = max(position.y, 0.0);
float tk = 0.12 * th * th * windAmp;
transformed.x += (sin(windT * 1.1 + tph) * 0.7 + sin(windT * 2.7 + tph * 1.7) * 0.3) * tk;
transformed.z += cos(windT * 0.9 + tph * 0.8) * tk * 0.5;`;
  const swaying = (m) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.windT = windT;
      sh.uniforms.windAmp = windAmp;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float windT;\nuniform float windAmp;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n" + SWAY);
    };
    return m;
  };
  const treeMats = {
    trunk: swaying(plainMat("#7a5a3a")),
    crown: swaying(plainMat("#ffffff")),
    depth: swaying(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })),
  };
  function grassSeason() {
    grassMat.color.set(GRASS_TINT[season] ?? GRASS_TINT.summer);
    if (grassMesh) grassMesh.visible = season !== "winter";
    if (flowerMesh) flowerMesh.visible = season === "spring" || season === "summer";
  }
  function setNature(f) { nature = f; buildGrass(); }

  // ---- the air: a sky dome (deep blue overhead, pale at the horizon, a glow round the sun), haze
  // in the distance in the horizon's colour, and things drifting by the season
  const skyU = { top: { value: new THREE.Color("#7fb8e6") }, horizon: { value: new THREE.Color("#dff0f8") }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color("#fff1d8") }, sunAmt: { value: 1 } };
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: "varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; uniform float sunAmt; varying vec3 vDir;\nvoid main() {\n  vec3 d = normalize(vDir);\n  vec3 c = mix(horizon, top, smoothstep(0.0, 0.6, d.y));\n  c = mix(c, horizon * 0.82, smoothstep(0.0, -0.25, d.y));\n  float s = max(dot(d, normalize(sunDir)), 0.0);\n  c += sunCol * (pow(s, 64.0) * 0.9 + pow(s, 8.0) * 0.22) * sunAmt;\n  gl_FragColor = vec4(c, 1.0);\n  #include <colorspace_fragment>\n}",
  }));
  skyDome.renderOrder = -10;
  skyDome.frustumCulled = false;
  scene.add(skyDome);
  const SKY_TOP = { day: new THREE.Color("#6fa9dc"), dusk: new THREE.Color("#5a6aa3"), night: new THREE.Color("#050a1a") };
  const SKY_HZ = { day: new THREE.Color("#dcecf4"), dusk: new THREE.Color("#f4ad7c"), night: new THREE.Color("#14213f") };
  const hzTmp = new THREE.Color();

  // drifting things: petals in spring, golden dust by day and fireflies by night in summer,
  // falling leaves in autumn (winter has its snow); and mist on the water at dawn
  const MOTE_N = 240;
  const moteGeo = (n) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); return g; };
  const motesSoft = new THREE.Points(moteGeo(MOTE_N), new THREE.PointsMaterial({ size: 0.09, map: glowTex, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }));
  const motesGlow = new THREE.Points(moteGeo(MOTE_N), new THREE.PointsMaterial({ size: 0.07, map: glowTex, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
  const MIST_N = 70;
  const mist = new THREE.Points(moteGeo(MIST_N), new THREE.PointsMaterial({ size: 3.2, map: glowTex, color: "#ffffff", transparent: true, opacity: 0, depthWrite: false }));
  for (const o of [motesSoft, motesGlow, mist]) { o.frustumCulled = false; scene.add(o); }
  const MOTE_COLS = { petal: ["#ffd1e3", "#ffffff", "#f7b6cf"], leaf: ["#d9752b", "#c0392b", "#e0a23a", "#8a5a2b"], dust: ["#ffe7a3"], fly: ["#d8ff7a"] };
  const moteC = new THREE.Color();
  function updateAir(t) {
    windT.value = t;
    windAmp.value = (season === "autumn" ? 1.3 : 1) * (1 + snowAmt * 1.4); // windier in autumn, blustery in a snowstorm
    skyDome.position.copy(camera.position);
    // haze: the distance fades into the horizon, scaled to the zoom
    const camDist = camera.position.distanceTo(controls.target);
    scene.fog.near = (camDist * 1.15 + 8) * (1 - snowAmt * 0.55);
    scene.fog.far = (camDist * 3.6 + 50) * (1 - snowAmt * 0.5);
    const lt = lastTime, hour = lt.hour ?? 12;
    const day = lt.day ?? 1, night = lt.night ?? 0;
    // what drifts this season and hour
    const kind = !nature ? null : season === "spring" ? (day > 0.5 ? "petal" : null) : season === "summer" ? (day > 0.5 ? "dust" : night > 0.5 ? "fly" : null) : season === "autumn" ? "leaf" : null;
    const soft = kind === "petal" || kind === "leaf";
    const n = kind ? Math.round(MOTE_N * nature * (kind === "dust" ? 0.6 : 1)) : 0;
    const tgt = controls.target, spanX = Math.min(22, 6 + camDist * 0.5), spanZ = spanX * 0.75;
    const pts = soft ? motesSoft : motesGlow, other = soft ? motesGlow : motesSoft;
    other.geometry.setDrawRange(0, 0);
    if (n) {
      const pa = pts.geometry.attributes.position.array, ca = pts.geometry.attributes.color.array;
      const cols = MOTE_COLS[kind];
      for (let k = 0; k < n; k++) {
        const r1 = hash(k, 901), r2 = hash(k, 902), r3 = hash(k, 903), sp = 0.4 + hash(k, 904) * 0.6;
        let x = (r1 - 0.5) * spanX, z = (r2 - 0.5) * spanZ, y;
        if (kind === "leaf" || kind === "petal") {
          // falling and fluttering, round and round
          const fall = kind === "leaf" ? 0.18 : 0.08, u = (((t * fall * sp + r3) % 1) + 1) % 1;
          y = LAND_TOP + 1.4 * (1 - u);
          x += Math.sin(t * 1.3 * sp + k) * 0.25 + t * 0.06; z += Math.cos(t * 0.9 * sp + k) * 0.15;
        } else if (kind === "dust") {
          y = LAND_TOP + 0.3 + r3 * 1.2 + Math.sin(t * 0.4 * sp + k) * 0.08;
          x += Math.sin(t * 0.2 * sp + k) * 0.3;
        } else {
          // fireflies: low over the grass, wandering, blinking
          y = LAND_TOP + 0.08 + r3 * 0.35 + Math.sin(t * 1.7 * sp + k) * 0.05;
          x += Math.sin(t * 0.5 * sp + k * 2) * 0.4; z += Math.cos(t * 0.45 * sp + k) * 0.3;
        }
        x = ((((x + spanX / 2) % spanX) + spanX) % spanX) - spanX / 2;
        pa[k * 3] = tgt.x + x; pa[k * 3 + 1] = y; pa[k * 3 + 2] = tgt.z + z;
        moteC.set(cols[k % cols.length]);
        const blink = kind === "fly" ? Math.max(0, Math.sin(t * 2.2 * sp + k * 1.7)) ** 3 : kind === "dust" ? 0.55 : 1;
        ca[k * 3] = moteC.r * blink; ca[k * 3 + 1] = moteC.g * blink; ca[k * 3 + 2] = moteC.b * blink;
      }
      pts.material.size = kind === "leaf" ? 0.1 : kind === "petal" ? 0.08 : kind === "fly" ? 0.09 : 0.05;
      pts.geometry.attributes.position.needsUpdate = true;
      pts.geometry.attributes.color.needsUpdate = true;
    }
    pts.geometry.setDrawRange(0, n);
    // mist on the water in the first hours of the day
    const rise = (DAYLIGHT[season] ?? [6, 20])[0]; // mist lies on the water round sunrise, the season's own
    const dawn = nature ? Math.max(0, 1 - Math.abs(hour - (rise + 0.8)) / 2) : 0;
    mist.material.color.set("#8f9bb0").lerp(moteC.set("#ffffff"), day);
    mist.material.opacity = dawn * 0.34 * (season === "summer" ? 0.75 : 1);
    if (dawn > 0.01) {
      const ma = mist.geometry.attributes.position.array;
      let m = 0;
      for (let k = 0; k < 400 && m < MIST_N; k++) {
        const gx = Math.round(tgt.x + W / 2 - 0.5 + (hash(k, 951) - 0.5) * 36), gy = Math.round(tgt.z + H / 2 - 0.5 + (hash(k, 952) - 0.5) * 26);
        if (gx < 0 || gy < 0 || gx >= W || gy >= H || st.grid[idx(gx, gy)] !== "~") continue;
        const [wx, wz] = toWorld(gx, gy);
        ma[m * 3] = wx + Math.sin(t * 0.05 + k) * 0.6; ma[m * 3 + 1] = WATER_Y + 0.25 + hash(k, 953) * 0.25; ma[m * 3 + 2] = wz + Math.cos(t * 0.04 + k) * 0.4;
        m++;
      }
      mist.geometry.setDrawRange(0, m);
      mist.geometry.attributes.position.needsUpdate = true;
    } else mist.geometry.setDrawRange(0, 0);
  }

  function buildBuildings() {
    if (bldGroup) world.remove(bldGroup);
    bldGroup = new THREE.Group();
    buildingIndex.clear();
    const lists = { body: [], pitch: [], flat: [], trunk: [], crown: [], glass: [], frame: [] };
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const push = (kind, i, pos, rotY, scale, color) => lists[kind].push({ i, pos, rotY, scale, color });

    for (let i = 0; i < W * H; i++) {
      const specs = specsFor(i);
      if (!specs.length) continue;
      const [wx, wz] = toWorld(i % W, (i / W) | 0);
      for (const s of specs) {
        const rot = s.rot ?? 0;
        const p = new THREE.Vector3(wx + (s.dx ?? 0), LAND_TOP + (s.y ?? 0), wz + (s.dz ?? 0));
        if (s.t === "body") {
          push("body", i, p, rot, new THREE.Vector3(s.w, s.h, s.d), s.color);
          if (s.style !== "none") windowsFor(i, s, p, rot, lists);
        } else if (s.t === "flat") push("flat", i, p, rot, new THREE.Vector3(s.w, s.h, s.d), roofColor(s.color));
        else if (s.t === "pitch") push("pitch", i, p, rot, new THREE.Vector3(s.w, s.h * 2, s.d), roofColor(s.color));
        else if (s.t === "tree") {
          const tp = new THREE.Vector3(wx + s.dx, LAND_TOP, wz + s.dz);
          push("trunk", i, tp, 0, new THREE.Vector3(s.s, s.s, s.s), null);
          push("crown", i, tp, hash(i, 40) * 3, new THREE.Vector3(s.s, s.s * (0.9 + hash(i, 41) * 0.5), s.s), choose(CROWNS[season], hash(i + s.dx * 100, 42)));
        }
      }
    }

    const meshes = {
      body: new THREE.InstancedMesh(unitBox, plainMat("#ffffff"), Math.max(1, lists.body.length)),
      pitch: new THREE.InstancedMesh(prism, plainMat("#ffffff"), Math.max(1, lists.pitch.length)),
      flat: new THREE.InstancedMesh(unitBox, plainMat("#ffffff"), Math.max(1, lists.flat.length)),
      trunk: new THREE.InstancedMesh(trunkGeo, treeMats.trunk, Math.max(1, lists.trunk.length)),
      crown: new THREE.InstancedMesh(crownGeo, treeMats.crown, Math.max(1, lists.crown.length)),
      frame: new THREE.InstancedMesh(paneGeo, plainMat("#f7f4ec", { flatShading: false }), Math.max(1, lists.frame.length)),
      glass: new THREE.InstancedMesh(paneGeo.clone(), windowMat, Math.max(1, lists.glass.length)),
    };
    meshes.trunk.customDepthMaterial = meshes.crown.customDepthMaterial = treeMats.depth; // their shadows sway too
    {
      // per-window night behaviour: when it lights up, and in which warm colour
      const n = Math.max(1, lists.glass.length);
      const seeds = new Float32Array(n), warm = new Float32Array(n * 3), wc = new THREE.Color();
      lists.glass.forEach((it, k) => { seeds[k] = it.seed ?? 9; wc.set(it.warm ?? "#ffd98a").toArray(warm, k * 3); });
      meshes.glass.geometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));
      meshes.glass.geometry.setAttribute("aWarm", new THREE.InstancedBufferAttribute(warm, 3));
    }
    const m = new THREE.Matrix4(), c = new THREE.Color();
    for (const [kind, list] of Object.entries(lists)) {
      const mesh = meshes[kind];
      list.forEach((it, k) => {
        q.setFromAxisAngle(up, it.rotY);
        m.compose(it.pos, q, it.scale);
        mesh.setMatrixAt(k, m);
        if (it.color) mesh.setColorAt(k, c.set(it.color));
        if (kind !== "glass" && kind !== "frame") {
          if (!buildingIndex.has(it.i)) buildingIndex.set(it.i, []);
          buildingIndex.get(it.i).push({ mesh, k, pos: it.pos.clone(), q: q.clone(), scale: it.scale.clone() });
        }
      });
      mesh.count = list.length;
      const solid = kind !== "glass" && kind !== "frame";
      mesh.castShadow = solid;
      mesh.receiveShadow = solid;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      bldGroup.add(mesh);
    }
    world.add(bldGroup);
  }

  // Window panes (+ white frames) on the faces of a building body.
  function windowsFor(i, s, base, rot, lists) {
    const r = (k) => hash(i * 31 + Math.round((s.dx ?? 0) * 10) * 7 + st.variant[i], k);
    const x = i % W, y = (i / W) | 0;
    const style = s.style;
    const floorH = style === "tech" ? 0.2 : style === "old" ? 0.22 : style === "villa" ? 0.3 : style === "apt" ? 0.22 : 0.24;
    const floors = s.floors ?? Math.max(1, Math.floor((s.h - 0.06) / floorH));
    const ground = style === "city" || style === "modern" ? 0.18 : style === "old" ? 0.2 : style === "apt" ? 0.15 : 0.04;
    const faces = [
      { n: [0, 1], fw: s.w, depth: s.d, nb: y + 1 < H ? i + W : -1, ry: 0 },
      { n: [0, -1], fw: s.w, depth: s.d, nb: y > 0 ? i - W : -1, ry: Math.PI },
      { n: [1, 0], fw: s.d, depth: s.w, nb: x + 1 < W ? i + 1 : -1, ry: Math.PI / 2 },
      { n: [-1, 0], fw: s.d, depth: s.w, nb: x > 0 ? i - 1 : -1, ry: -Math.PI / 2 },
    ];
    const cosR = Math.cos(rot), sinR = Math.sin(rot);
    // seed: the window lights up at night once the share of lit windows passes it (9 = never)
    const place = (lx, ly, lz, ry, sx, sy, kind, color, seed = 9, warm = "#ffd98a") => {
      // rotate local offset around the body centre by rot
      const wx = lx * cosR + lz * sinR, wz = -lx * sinR + lz * cosR;
      lists[kind].push({ i, pos: new THREE.Vector3(base.x + wx, base.y + ly, base.z + wz), rotY: ry + rot, scale: new THREE.Vector3(sx, sy, 1), color, seed, warm });
    };
    faces.forEach((f, fi) => {
      // no windows on party walls: towards the other half of the lot, or towards a neighbouring building
      const dot = (s.dx ?? 0) * f.n[0] + (s.dz ?? 0) * f.n[1];
      if (s.full && dot < -0.01) return;
      if (s.full && f.nb >= 0 && hasBody(f.nb)) return;
      const streetFace = f.nb >= 0 && st.zone[f.nb] !== ZONE.LOT;
      const out = f.depth / 2 + 0.004;
      const [nx, nz] = f.n;
      const along = (a) => (nx === 0 ? [a, nx * out, nz * out] : [nx * out, a, nz * out]);
      if (style === "tech") {
        for (let fl = 0; fl < floors; fl++) {
          const yy = 0.1 + fl * floorH;
          const [lx, , lz] = nx === 0 ? [0, 0, nz * out] : [nx * out, 0, 0];
          place(lx, yy, lz, f.ry, f.fw * 0.9, 0.09, "glass", "#4a6c8a", r(fi * 50 + fl), "#cfe6ff");
        }
        return;
      }
      const ww = style === "modern" ? 0.13 : style === "old" ? 0.06 : style === "villa" ? 0.07 : 0.085;
      const wh = style === "modern" ? 0.12 : style === "villa" ? 0.08 : 0.12;
      const cols = style === "villa" ? 1 : Math.max(1, Math.round(f.fw / (style === "old" ? 0.17 : 0.245)));
      for (let fl = 0; fl < floors; fl++) {
        const yy = ground + floorH * (fl + 0.5);
        if (yy + wh / 2 > s.h - 0.04) break;
        for (let cI = 0; cI < cols; cI++) {
          const a = (cI - (cols - 1) / 2) * (f.fw / cols);
          const [lx, , lz] = along(a).length === 3 && nx === 0 ? [a, 0, nz * out] : [nx * out, 0, a];
          place(lx - nx * 0.001, yy, lz - nz * 0.001, f.ry, ww + 0.03, wh + 0.035, "frame", null);
          place(lx + nx * 0.001, yy, lz + nz * 0.001, f.ry, ww, wh, "glass", choose(GLASS, r(fi + fl + cI)), r(fi * 97 + fl * 13 + cI), choose(LIT, r(fl + cI)));
        }
      }
      // ground floor: shop windows and a door on the street side
      if ((style === "city" || style === "modern" || style === "old") && streetFace) {
        const [lx, , lz] = nx === 0 ? [0, 0, nz * out] : [nx * out, 0, 0];
        const door = (a) => (nx === 0 ? [a, nz * (out + 0.001)] : [nx * (out + 0.001), a]);
        const [dxl, dzl] = door(0);
        place(dxl, 0.075, dzl, f.ry, 0.08, 0.14, "glass", "#5a3b2a");
        if (style !== "old" && f.fw > 0.6) for (const a of [-0.28, 0.28]) {
          const [sx, sz] = door(a);
          // shop windows light up first in the evening
          place(sx, 0.08, sz, f.ry, 0.2, 0.11, "glass", r(fi + a * 10 + 3) < 0.4 ? "#c9b48a" : "#3b5266", r(fi + a * 10 + 3) * 0.25, choose(LIT, r(a + 5)));
        }
        void lx; void lz;
      } else if (style === "villa" && fi === 0) {
        place(0, 0.075, out + 0.001, 0, 0.07, 0.14, "glass", "#f4f1ea");
      }
    });
  }

  // ---------------------------------------------------------------- landmarks
  let wheel = null;
  let landmarkGroup = null, landmarkCity = null;
  function buildLandmarks() {
    if (landmarkGroup) world.remove(landmarkGroup);
    wheel = null;
    landmarkCity = CITY.id;
    const g = new THREE.Group();
    landmarkGroup = g;
    LANDMARKS.forEach((l) => {
      const [x, z] = toWorld(l.x, l.y);
      if (l.type === "tower") {
        const grp = new THREE.Group();
        grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.7, 0.95).translate(0, 0.35, 0), plainMat("#b4513a")));
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.3, 0.34).translate(0.28, 1.15, 0.2), plainMat("#b4513a"));
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.4, 4).translate(0.28, 2.5, 0.2), plainMat("#6fa58f"));
        const crown = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6).translate(0.28, 2.76, 0.2), plainMat("#f2c24a", { metalness: 0.6, roughness: 0.3 }));
        grp.add(tower, cap, crown);
        grp.position.set(x, LAND_TOP, z);
        g.add(grp);
      } else if (l.type === "globe") {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.95, 28, 18), plainMat("#fbfbf7", { flatShading: false, roughness: 0.5 }));
        ball.position.set(x, LAND_TOP + 0.62, z);
        g.add(ball);
      } else if (l.type === "palace") {
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.75, 1.0).translate(0, 0.375, 0), plainMat("#e9d3a1"));
        const roof = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.06, 1.04).translate(0, 0.78, 0), plainMat("#8a8f8a"));
        p.position.set(x, LAND_TOP, z);
        roof.position.set(x, LAND_TOP, z);
        g.add(p, roof);
      } else if (l.type === "lipstick") {
        // Göteborg's red-and-white "Lipstick" tower by the river
        const grp = new THREE.Group();
        for (let k = 0; k < 9; k++) grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 0.62).translate(0, 0.13 + k * 0.26, 0), plainMat(k % 2 ? "#f4f1ea" : "#c8352b")));
        grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.22, 0.66).translate(0, 2.45, 0), plainMat("#c8352b")));
        grp.position.set(x, LAND_TOP, z);
        g.add(grp);
      } else if (l.type === "torso") {
        // Malmö's Turning Torso: nine white cubes, each turned a little more
        const grp = new THREE.Group();
        for (let k = 0; k < 9; k++) {
          const cube = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.5), plainMat("#eef2f4"));
          cube.position.y = 0.2 + k * 0.36;
          cube.rotation.y = (k / 8) * (Math.PI / 2);
          grp.add(cube);
          const glass = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.06, 0.52), plainMat("#3b5266"));
          glass.position.y = 0.04 + k * 0.36 + 0.34;
          glass.rotation.y = cube.rotation.y;
          grp.add(glass);
        }
        const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.3, 8).translate(0, 1.65, 0), plainMat("#9aa4aa"));
        spine.position.set(-0.28, 0, -0.28);
        grp.add(spine);
        grp.position.set(x, LAND_TOP, z);
        g.add(grp);
      } else if (l.type === "wheel") {
        wheel = new THREE.Group();
        wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.04, 6, 28), plainMat("#e4403a")));
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.8, 0.02).translate(0, 0.4, 0), plainMat("#f4f1ea"));
          spoke.rotation.z = a;
          wheel.add(spoke);
          const cab = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.13), plainMat(["#f2a516", "#2f8ae0", "#3fb35a", "#e0559a", "#ffffff"][k % 5]));
          cab.position.set(Math.sin(-a) * 0.8, Math.cos(a) * 0.8, 0);
          cab.userData.gondola = true;
          wheel.add(cab);
        }
        wheel.position.set(x, LAND_TOP + 1.0, z);
        const legs = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.0, 4, 1, true).translate(0, 0.5, 0), plainMat("#f4f1ea", { side: THREE.DoubleSide }));
        legs.position.set(x, LAND_TOP, z);
        legs.scale.set(1, 1, 0.25);
        g.add(wheel, legs);
      }
    });
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    world.add(g);
  }

  // ---------------------------------------------------------------- track geometry (double track)
  const BALLAST = "#8d877e", SLEEPER = "#6b4f3a", RAIL = "#cfd6dc", STREETBED = "#8f9394", GROOVE = "#5d6366";

  function laneStraight(p, x0, x1, z, street) {
    const len = x1 - x0, cx = (x0 + x1) / 2;
    if (street) {
      p.add(new THREE.BoxGeometry(len, 0.012, 0.26), STREETBED, { x: cx, y: 0.006, z });
      for (const dz of [-0.07, 0.07]) p.add(new THREE.BoxGeometry(len, 0.02, 0.02), GROOVE, { x: cx, y: 0.016, z: z + dz });
    } else {
      p.add(new THREE.BoxGeometry(len, 0.045, 0.27), BALLAST, { x: cx, y: 0.0225, z });
      for (let s = x0 + 0.06; s < x1; s += 0.125) p.add(new THREE.BoxGeometry(0.05, 0.022, 0.22), SLEEPER, { x: s, y: 0.056, z });
      for (const dz of [-0.07, 0.07]) p.add(new THREE.BoxGeometry(len, 0.028, 0.022), RAIL, { x: cx, y: 0.075, z: z + dz });
    }
  }
  function laneArc(p, radius, street) {
    // quarter circle around (-0.5, 0.5) from the west edge (angle -90°) to the south edge (0°)
    const n = 10, cx = -0.5, cz = 0.5;
    for (let k = 0; k < n; k++) {
      const a0 = -Math.PI / 2 + (k / n) * (Math.PI / 2), a1 = -Math.PI / 2 + ((k + 1) / n) * (Math.PI / 2), am = (a0 + a1) / 2;
      const ry = Math.atan2(-Math.cos(am), -Math.sin(am)); // box X axis along the tangent
      const at = (rad) => ({ x: cx + rad * Math.cos(am), z: cz + rad * Math.sin(am) });
      const chord = (rad) => 2 * rad * Math.sin((a1 - a0) / 2) + 0.004;
      if (street) {
        const b = at(radius);
        p.add(new THREE.BoxGeometry(chord(radius), 0.012, 0.26), STREETBED, { x: b.x, y: 0.006, z: b.z, ry });
        for (const dr of [-0.07, 0.07]) { const q = at(radius + dr); p.add(new THREE.BoxGeometry(chord(radius + dr), 0.02, 0.02), GROOVE, { x: q.x, y: 0.016, z: q.z, ry }); }
      } else {
        const b = at(radius);
        p.add(new THREE.BoxGeometry(chord(radius) + 0.01, 0.045, 0.27), BALLAST, { x: b.x, y: 0.0225, z: b.z, ry });
        if (k % 2 === 0) p.add(new THREE.BoxGeometry(0.05, 0.022, 0.22), SLEEPER, { x: b.x, y: 0.056, z: b.z, ry });
        for (const dr of [-0.07, 0.07]) { const q = at(radius + dr); p.add(new THREE.BoxGeometry(chord(radius + dr), 0.028, 0.022), RAIL, { x: q.x, y: 0.075, z: q.z, ry }); }
      }
    }
  }
  const GEO = {};
  for (const street of [false, true]) {
    const key = street ? "street" : "ballast";
    GEO[key + "Half"] = (() => { const p = parts(); for (const z of [-LANE, LANE]) laneStraight(p, 0, 0.5, z, street); return p.merge(); })();
    GEO[key + "Arc"] = (() => { const p = parts(); laneArc(p, 0.5 - LANE, street); laneArc(p, 0.5 + LANE, street); return p.merge(); })();
  }
  GEO.buffer = (() => {
    const p = parts();
    for (const z of [-LANE, LANE]) {
      p.add(new THREE.BoxGeometry(0.06, 0.1, 0.24), "#e4403a", { x: -0.02, y: 0.1, z });
      p.add(new THREE.BoxGeometry(0.062, 0.03, 0.242), "#ffffff", { x: -0.02, y: 0.11, z });
    }
    return p.merge();
  })();
  GEO.deck = colored(new THREE.BoxGeometry(1.0, 0.1, 0.9).translate(0, -0.05, 0), "#d7cfc0");
  GEO.deckSquare = colored(new THREE.BoxGeometry(1.0, 0.1, 1.0).translate(0, -0.05, 0), "#d7cfc0");
  GEO.pillar = colored(new THREE.CylinderGeometry(0.07, 0.09, 1, 6).translate(0, 0.5, 0), "#e8e2d6");
  GEO.railing = (() => {
    const p = parts();
    for (const z of [-0.43, 0.43]) {
      p.add(new THREE.BoxGeometry(1.0, 0.025, 0.025), "#f4f1ea", { y: 0.13, z });
      for (const x of [-0.375, -0.125, 0.125, 0.375]) p.add(new THREE.BoxGeometry(0.02, 0.13, 0.02), "#f4f1ea", { x, y: 0.065, z });
    }
    return p.merge();
  })();
  GEO.dash = (() => { const p = parts(); for (const x of [0.12, 0.37]) p.add(new THREE.BoxGeometry(0.14, 0.006, 0.07), "#3c4248", { x, y: 0.003 }); return p.merge(); })();
  GEO.portal = (() => {
    // Where a bridge runs into a tunnel: a granite knoll (think Slussen and the Södermalm cliffs)
    // with the tunnel mouth in its face at the west edge (x = -0.5), opening towards -X.
    const p = parts();
    const rock = "#9b958b", rockDark = "#878177";
    p.add(new THREE.CylinderGeometry(0.5, 0.66, 0.62, 7), rock, { x: 0.14, y: 0.31 });
    p.add(new THREE.CylinderGeometry(0.36, 0.5, 0.2, 6), rockDark, { x: 0.22, y: 0.7, z: 0.08, ry: 0.4 });
    p.add(new THREE.CylinderGeometry(0.46, 0.52, 0.05, 7), "#7fb86a", { x: 0.14, y: 0.635 });
    p.add(new THREE.CylinderGeometry(0.3, 0.36, 0.05, 6), "#8fc27a", { x: 0.22, y: 0.81, z: 0.08, ry: 0.4 });
    for (const [x, z, s] of [[0.3, -0.2, 1], [0.05, 0.3, 0.8], [0.35, 0.3, 0.9]]) {
      p.add(new THREE.CylinderGeometry(0.025 * s, 0.035 * s, 0.14 * s, 5), "#7a5a3a", { x, y: 0.66 + 0.07 * s, z });
      p.add(new THREE.IcosahedronGeometry(0.13 * s, 0), "#4f9d4a", { x, y: 0.66 + 0.2 * s, z });
    }
    // concrete portal and the dark mouth
    p.add(new THREE.BoxGeometry(0.08, 0.56, 0.9), "#c9c3b7", { x: -0.46, y: 0.28 });
    p.add(new THREE.BoxGeometry(0.1, 0.06, 0.96), "#b3ada1", { x: -0.47, y: 0.57 });
    p.add(new THREE.BoxGeometry(0.02, 0.46, 0.74), "#12161a", { x: -0.505, y: 0.23 });
    return p.merge();
  })();
  const dashMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.35, depthWrite: false });

  let trackGroup = null;
  const ROT = { E: 0, N: Math.PI / 2, W: Math.PI, S: -Math.PI / 2 };
  const BIT = { N, E, S, W: WEST };
  // corner piece base joins W and S; each step of -90° rotates it clockwise
  const CORNERS = [[["W", "S"], 0], [["N", "W"], -Math.PI / 2], [["E", "N"], -Math.PI], [["S", "E"], Math.PI / 2]];

  // open cutting where track ramps down to a tunnel mouth; local +X points at the mouth
  GEO.trough = (() => {
    const p = parts();
    const run = 1 / Math.cos(PITCH);
    p.add(new THREE.BoxGeometry(run, 0.04, 0.9), "#9b958a", { y: -DROP / 2 - 0.02, rz: -PITCH });
    for (const z of [-0.47, 0.47]) {
      p.add(new THREE.BoxGeometry(1.0, DROP + 0.05, 0.05), "#cfc9bd", { y: (-DROP + 0.05) / 2, z });
      p.add(new THREE.BoxGeometry(1.0, 0.03, 0.09), "#e4dfd5", { y: 0.04, z });
    }
    p.add(new THREE.BoxGeometry(0.07, DROP + 0.16, 1.0), "#bdb7ab", { x: 0.535, y: (-DROP + 0.16) / 2 });
    p.add(new THREE.BoxGeometry(0.02, 0.5, 0.82), "#15191c", { x: 0.495, y: -DROP + 0.25 });
    p.add(new THREE.BoxGeometry(0.09, 0.05, 1.04), "#a39d91", { x: 0.535, y: 0.17 });
    return p.merge();
  })();

  function buildTrack() {
    if (trackGroup) world.remove(trackGroup);
    trackGroup = new THREE.Group();
    const lists = {};
    // o: { ry, sy, sx, pitch }
    const add = (key, x, y, z, ry = 0, o = {}) => (lists[key] ??= []).push([x, y, z, ry, o.sy ?? 1, o.sx ?? 1, o.pitch ?? 0]);
    const OPP = { N: "S", S: "N", E: "W", W: "E" };
    for (let i = 0; i < W * H; i++) {
      const t = st.track[i];
      if (!(t & HAS)) continue;
      const tx = i % W, ty = (i / W) | 0;
      const [wx, wz] = toWorld(tx, ty);
      const dirs = ["N", "E", "S", "W"].filter((d) => t & BIT[d]);
      if (t & TUNNEL) {
        const yy = isWater(st, i) ? WATER_Y + 0.04 : LAND_TOP + 0.002;
        for (const d of dirs) add("dash", wx, yy, wz, ROT[d]);
        // a bridge running straight into a tunnel: the mouth sits in a granite knoll
        for (const d of dirs) {
          const [dx, dy] = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }[d];
          const j = idx(tx + dx, ty + dy);
          if (surface(j) && !ramps.has(j)) add("portal", wx, LAND_TOP, wz, ROT[d] + Math.PI);
        }
        continue;
      }
      const wet = isWater(st, i);
      const street = !wet && st.zone[i] === ZONE.STREET;
      const k = street ? "street" : "ballast";
      const y = LAND_TOP;
      const has = (d) => dirs.includes(d);
      const station = stationAt(st, tx, ty);
      const straightNS = has("N") && has("S"), straightEW = has("E") && has("W");
      if (ramps.has(i)) {
        // straight ramp down to the tunnel mouth
        const to = Object.keys(BIT).find((d) => BIT[d] === ramps.get(i));
        add("trough", wx, y, wz, ROT[to]);
        const sx = 1 / Math.cos(PITCH);
        add("ballastHalf", wx, y - DROP / 2, wz, ROT[to], { pitch: -PITCH, sx });
        add("ballastHalf", wx, y - DROP / 2, wz, ROT[OPP[to]], { pitch: PITCH, sx });
        continue;
      }
      if (dirs.length === 2 && !straightNS && !straightEW) {
        const c = CORNERS.find(([pair]) => has(pair[0]) && has(pair[1]));
        add(k + "Arc", wx, y, wz, c[1]);
      } else if (dirs.length === 3) {
        // T junction: the through route straight, the branch curving off both ways
        const through = straightNS ? ["N", "S"] : ["E", "W"];
        for (const d of through) add(k + "Half", wx, y, wz, ROT[d]);
        for (const [pair, ry] of CORNERS) if (has(pair[0]) && has(pair[1])) add(k + "Arc", wx, y, wz, ry);
      } else {
        for (const d of dirs) add(k + "Half", wx, y, wz, ROT[d]);
        if (dirs.length === 1) add("buffer", wx, y, wz, ROT[dirs[0]]);
      }
      if (wet) {
        const horiz = straightEW && !has("N") && !has("S");
        const vert = straightNS && !has("E") && !has("W");
        const slim = (horiz || vert) && !station;
        add(slim ? "deck" : "deckSquare", wx, y, wz, vert ? Math.PI / 2 : 0);
        for (const off of [-0.3, 0.3]) {
          const px = vert ? wx : wx + off, pz = vert ? wz + off : wz;
          add("pillar", px, -0.9, pz, 0, { sy: y - 0.1 + 0.9 });
        }
        if (slim) add("railing", wx, y, wz, vert ? Math.PI / 2 : 0);
      }
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YZX"), sc = new THREE.Vector3();
    for (const [key, list] of Object.entries(lists)) {
      const mat = key === "dash" ? dashMat : vcMat;
      const mesh = new THREE.InstancedMesh(GEO[key], mat, list.length);
      list.forEach(([x, y, z, ry, sy, sx, pitch], k) => {
        q.setFromEuler(e.set(0, ry, pitch, "YZX"));
        m.compose(new THREE.Vector3(x, y, z), q, sc.set(sx, sy, 1));
        mesh.setMatrixAt(k, m);
      });
      mesh.castShadow = key !== "dash";
      mesh.receiveShadow = true;
      trackGroup.add(mesh);
    }
    world.add(trackGroup);
  }

  // ---------------------------------------------------------------- stations
  let stationGroup = null;
  const kioskGeo = (() => {
    const p = parts();
    p.add(new THREE.BoxGeometry(0.42, 0.26, 0.3), "#d8e4ea", { y: 0.13 });
    p.add(new THREE.BoxGeometry(0.44, 0.04, 0.34), "#4b5560", { y: 0.28 });
    p.add(new THREE.BoxGeometry(0.16, 0.2, 0.01), "#2a3a46", { y: 0.11, z: 0.155 });
    p.add(new THREE.CylinderGeometry(0.018, 0.018, 0.85, 6), "#4b5560", { x: 0.3, y: 0.425 });
    p.add(new THREE.CylinderGeometry(0.12, 0.12, 0.025, 20), "#1f5fae", { x: 0.3, y: 0.92, rx: Math.PI / 2 });
    for (const zz of [0.014, -0.014]) {
      p.add(new THREE.BoxGeometry(0.13, 0.03, 0.006), "#ffffff", { x: 0.3, y: 0.965, z: zz });
      p.add(new THREE.BoxGeometry(0.03, 0.13, 0.006), "#ffffff", { x: 0.3, y: 0.915, z: zz });
    }
    return p.merge();
  })();
  const portalGeo = (() => {
    const p = parts();
    p.add(new THREE.BoxGeometry(0.27, 0.25, 0.05), "#4b5560", { y: 0.125 });
    p.add(new THREE.BoxGeometry(0.19, 0.19, 0.052), "#1b232b", { y: 0.1 });
    p.add(new THREE.BoxGeometry(0.19, 0.014, 0.054), "#ffe7a8", { y: 0.212 });
    p.add(new THREE.BoxGeometry(0.012, 0.012, 0.13), "#4b5560", { y: 0.34, z: 0.07 }); // the bracket
    p.add(new THREE.CylinderGeometry(0.06, 0.06, 0.014, 20), "#1f5fae", { y: 0.34, z: 0.13, rz: Math.PI / 2 });
    for (const xx of [0.008, -0.008]) {
      p.add(new THREE.BoxGeometry(0.004, 0.022, 0.07), "#ffffff", { x: xx, y: 0.36, z: 0.13 });
      p.add(new THREE.BoxGeometry(0.004, 0.07, 0.022), "#ffffff", { x: xx, y: 0.335, z: 0.13 });
    }
    return p.merge();
  })();
  const platformGeo = (() => {
    const p = parts();
    for (const side of [-1, 1]) {
      p.add(new THREE.BoxGeometry(0.96, 0.1, 0.14), "#e9e4da", { y: 0.05, z: side * 0.43 });
      p.add(new THREE.BoxGeometry(0.96, 0.012, 0.025), "#f2c24a", { y: 0.105, z: side * 0.37 });
      for (const x of [-0.3, 0.3]) p.add(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 5), "#4b5560", { x, y: 0.26, z: side * 0.46 });
      p.add(new THREE.BoxGeometry(0.78, 0.025, 0.17), "#e7ecef", { y: 0.43, z: side * 0.44 });
    }
    p.add(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 5), "#4b5560", { x: 0.44, y: 0.37, z: 0.47 });
    p.add(new THREE.BoxGeometry(0.02, 0.09, 0.16), "#1f5fae", { x: 0.44, y: 0.62, z: 0.47 });
    return p.merge();
  })();

  // platform round the outside of a bend; base orientation is the W–S corner, centred on (-0.5, 0.5)
  const OUTER = 0.5 + LANE + 0.23;
  const curvePlatformGeo = (() => {
    const p = parts();
    const n = 8, cx = -0.5, cz = 0.5;
    for (let k = 0; k < n; k++) {
      const a0 = -Math.PI / 2 + (k / n) * (Math.PI / 2), a1 = a0 + Math.PI / 2 / n, am = (a0 + a1) / 2;
      const ry = Math.atan2(-Math.cos(am), -Math.sin(am));
      const at = (r) => ({ x: cx + r * Math.cos(am), z: cz + r * Math.sin(am) });
      const chord = (r) => 2 * r * Math.sin((a1 - a0) / 2) + 0.01;
      const b = at(OUTER);
      p.add(new THREE.BoxGeometry(chord(OUTER), 0.1, 0.13), "#e9e4da", { x: b.x, y: 0.05, z: b.z, ry });
      const e = at(OUTER - 0.06);
      p.add(new THREE.BoxGeometry(chord(OUTER - 0.06), 0.012, 0.025), "#f2c24a", { x: e.x, y: 0.105, z: e.z, ry });
      if (k >= 2 && k <= 5) {
        const c = at(OUTER + 0.01);
        p.add(new THREE.BoxGeometry(chord(OUTER) + 0.02, 0.025, 0.17), "#e7ecef", { x: c.x, y: 0.43, z: c.z, ry });
        if (k === 2 || k === 5) { const q = at(OUTER + 0.03); p.add(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 5), "#4b5560", { x: q.x, y: 0.26, z: q.z }); }
      }
    }
    const sgn = { x: cx + (OUTER + 0.05) * Math.cos(-Math.PI / 4), z: cz + (OUTER + 0.05) * Math.sin(-Math.PI / 4) };
    p.add(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 5), "#4b5560", { x: sgn.x + 0.12, y: 0.37, z: sgn.z - 0.12 });
    p.add(new THREE.BoxGeometry(0.02, 0.09, 0.16), "#1f5fae", { x: sgn.x + 0.12, y: 0.62, z: sgn.z - 0.12, ry: Math.PI / 4 });
    return p.merge();
  })();
  const cornerOf = (m) => {
    const has = (b) => (m & b) !== 0;
    const pairs = [[WEST, S, 0], [N, WEST, -Math.PI / 2], [E, N, -Math.PI], [S, E, Math.PI / 2]];
    return pairs.find(([a, b]) => has(a) && has(b))?.[2] ?? null;
  };

  // Upgraded stations look the part, in the local style: copper and brick in Gamla stan,
  // steel and glass downtown, timber in the new districts, red wood out in the villas.
  const STATION_STYLE = {
    old: { roof: "#5f9c86", wall: "#c8553d", trim: "#f1e3c2", glass: "#bfe3d6" },
    city: { roof: "#59636b", wall: "#e8d6a8", trim: "#ffffff", glass: "#cfe6f2" },
    modern: { roof: "#f4f4ef", wall: "#c9a77f", trim: "#3b4248", glass: "#dff1f6" },
    tech: { roof: "#dfe9f0", wall: "#9cc2de", trim: "#3b4248", glass: "#d6ecff" },
    suburb: { roof: "#4a4a4a", wall: "#efe3c4", trim: "#3d454c", glass: "#d5e8f0" },
    villa: { roof: "#3d3d3d", wall: "#b23a2a", trim: "#f4f1ea", glass: "#d5e8f0" },
    park: { roof: "#6d4a2a", wall: "#efe7d2", trim: "#2f7a3e", glass: "#d9efdf" },
  };
  const glassMats = new Map();
  const glassMat = (c) => {
    if (!glassMats.has(c)) glassMats.set(c, new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: 0.38, roughness: 0.15, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide }));
    return glassMats.get(c);
  };
  const tierGeoCache = new Map();
  const bench = (p, x, z, ry = 0) => { p.add(new THREE.BoxGeometry(0.16, 0.022, 0.045), "#8a6a4a", { x, y: 0.15, z, ry }); p.add(new THREE.BoxGeometry(0.16, 0.05, 0.01), "#8a6a4a", { x, y: 0.18, z: z + (z > 0 ? 0.022 : -0.022), ry }); };
  const clock = (p, x, y, z, ry = 0) => { p.add(new THREE.CylinderGeometry(0.05, 0.05, 0.018, 14), "#ffffff", { x, y, z, rx: Math.PI / 2, ry }); p.add(new THREE.TorusGeometry(0.05, 0.007, 4, 14), "#2a2f33", { x, y, z, ry }); };

  /** Extra pieces for an upgraded straight station (on top of the basic platform). */
  function straightTier(tier, kind) {
    const key = `s${tier}${kind}`;
    if (tierGeoCache.has(key)) return tierGeoCache.get(key);
    const c = STATION_STYLE[kind] ?? STATION_STYLE.city;
    const p = parts();
    for (const side of [-1, 1]) {
      // full-length canopy on more columns, benches, a ticket machine and a back wall
      p.add(new THREE.BoxGeometry(0.98, 0.03, 0.2), c.roof, { y: 0.455, z: side * 0.45 });
      p.add(new THREE.BoxGeometry(0.98, 0.04, 0.02), c.trim, { y: 0.43, z: side * 0.35 });
      for (const x of [-0.45, 0, 0.45]) p.add(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 6), c.trim, { x, y: 0.27, z: side * 0.48 });
      p.add(new THREE.BoxGeometry(0.98, 0.16, 0.015), c.wall, { y: 0.18, z: side * 0.5 });
      bench(p, -0.22, side * 0.46);
      bench(p, 0.22, side * 0.46);
      p.add(new THREE.BoxGeometry(0.05, 0.13, 0.04), "#ff7a59", { x: 0.36, y: 0.165, z: side * 0.46 });
      clock(p, 0, 0.36, side * 0.36);
    }
    if (tier >= 2) {
      // a grand train shed over both tracks, with a clock tower
      for (let k = 0; k <= 6; k++) p.add(new THREE.TorusGeometry(0.53, 0.014, 4, 20, Math.PI), c.trim, { x: -0.48 + k * 0.16, y: 0.12, ry: Math.PI / 2 });
      p.add(new THREE.BoxGeometry(0.98, 0.02, 0.02), c.trim, { y: 0.65 });
      for (const side of [-1, 1]) p.add(new THREE.BoxGeometry(0.98, 0.05, 0.06), c.wall, { y: 0.14, z: side * 0.52 });
      p.add(new THREE.BoxGeometry(0.13, 0.95, 0.13), c.wall, { x: -0.4, y: 0.47, z: 0.5 });
      p.add(new THREE.ConeGeometry(0.11, 0.2, 4), c.roof, { x: -0.4, y: 1.05, z: 0.5, ry: Math.PI / 4 });
      clock(p, -0.4, 0.82, 0.57);
      clock(p, -0.4, 0.82, 0.43);
      p.add(new THREE.BoxGeometry(0.02, 0.11, 0.32), "#1f5fae", { x: 0.5, y: 0.6 });
    }
    const out = { geo: p.merge(), glass: null };
    if (tier >= 2) out.glass = new THREE.CylinderGeometry(0.535, 0.535, 0.98, 20, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 0.12, 0);
    tierGeoCache.set(key, out);
    return out;
  }
  /** Upgraded underground entrances: a small ticket hall, then a glass pavilion. */
  function kioskTier(tier, kind) {
    const key = `k${tier}${kind}`;
    if (tierGeoCache.has(key)) return tierGeoCache.get(key);
    const c = STATION_STYLE[kind] ?? STATION_STYLE.city;
    const p = parts();
    p.add(new THREE.BoxGeometry(0.9, 0.012, 0.8), "#cfc7b4", { y: 0.006 });
    if (tier === 1) {
      p.add(new THREE.BoxGeometry(0.22, 0.28, 0.3), c.wall, { x: -0.3, y: 0.14 });
      p.add(new THREE.BoxGeometry(0.26, 0.03, 0.34), c.roof, { x: -0.3, y: 0.295 });
      bench(p, 0.05, 0.3);
    } else {
      p.add(new THREE.BoxGeometry(0.8, 0.05, 0.6), c.roof, { y: 0.42 });
      for (const [x, z] of [[-0.38, -0.28], [0.38, -0.28], [-0.38, 0.28], [0.38, 0.28]]) p.add(new THREE.BoxGeometry(0.04, 0.4, 0.04), c.trim, { x, y: 0.2, z });
      p.add(new THREE.BoxGeometry(0.8, 0.14, 0.02), c.wall, { y: 0.07, z: -0.29 });
      clock(p, 0, 0.32, 0.31);
      p.add(new THREE.BoxGeometry(0.3, 0.012, 0.16), "#3b4248", { x: 0.12, y: 0.47, z: 0.0 });
    }
    const out = { geo: p.merge(), glass: tier >= 2 ? new THREE.BoxGeometry(0.74, 0.34, 0.54).translate(0, 0.21, 0) : null };
    tierGeoCache.set(key, out);
    return out;
  }
  /** Upgraded bend stations: canopy all along, then a station house in the free corner. */
  function curveTier(tier, kind) {
    const key = `c${tier}${kind}`;
    if (tierGeoCache.has(key)) return tierGeoCache.get(key);
    const c = STATION_STYLE[kind] ?? STATION_STYLE.city;
    const p = parts();
    const n = 8, cx = -0.5, cz = 0.5;
    for (let k = 0; k < n; k++) {
      const a0 = -Math.PI / 2 + (k / n) * (Math.PI / 2), a1 = a0 + Math.PI / 2 / n, am = (a0 + a1) / 2;
      const ry = Math.atan2(-Math.cos(am), -Math.sin(am));
      const r = OUTER + 0.01;
      p.add(new THREE.BoxGeometry(2 * r * Math.sin((a1 - a0) / 2) + 0.03, 0.03, 0.2), c.roof, { x: cx + r * Math.cos(am), y: 0.455, z: cz + r * Math.sin(am), ry });
      if (k % 2 === 0) p.add(new THREE.CylinderGeometry(0.013, 0.013, 0.34, 6), c.trim, { x: cx + (r + 0.04) * Math.cos(am), y: 0.27, z: cz + (r + 0.04) * Math.sin(am) });
    }
    const bx = 0.3, bz = -0.3, size = tier >= 2 ? 0.3 : 0.2, bh = tier >= 2 ? 0.42 : 0.26;
    p.add(new THREE.BoxGeometry(size, bh, size), c.wall, { x: bx, y: bh / 2, z: bz, ry: Math.PI / 4 });
    p.add(new THREE.ConeGeometry(size * 0.85, 0.16, 4), c.roof, { x: bx, y: bh + 0.08, z: bz });
    if (tier >= 2) {
      p.add(new THREE.BoxGeometry(0.09, 0.85, 0.09), c.wall, { x: bx + 0.12, y: 0.42, z: bz - 0.12, ry: Math.PI / 4 });
      p.add(new THREE.ConeGeometry(0.08, 0.16, 4), c.roof, { x: bx + 0.12, y: 0.93, z: bz - 0.12 });
      clock(p, bx + 0.07, 0.72, bz - 0.07, Math.PI / 4);
    }
    const out = { geo: p.merge(), glass: null };
    tierGeoCache.set(key, out);
    return out;
  }

  // a brick tram hall over the track, doors open at both ends
  const depotGeo = (() => {
    const p = parts();
    for (const side of [-1, 1]) {
      p.add(new THREE.BoxGeometry(1.0, 0.62, 0.08), "#a8513a", { y: 0.31, z: side * 0.46 });
      for (const x of [-0.36, 0, 0.36]) p.add(new THREE.BoxGeometry(0.16, 0.2, 0.012), "#3b5266", { x, y: 0.4, z: side * 0.505 });
    }
    for (const end of [-1, 1]) {
      p.add(new THREE.BoxGeometry(0.04, 0.62, 0.2), "#a8513a", { x: end * 0.48, y: 0.31, z: 0.33 });
      p.add(new THREE.BoxGeometry(0.04, 0.62, 0.2), "#a8513a", { x: end * 0.48, y: 0.31, z: -0.33 });
      p.add(new THREE.BoxGeometry(0.04, 0.14, 0.92), "#a8513a", { x: end * 0.48, y: 0.55, z: 0 });
      p.add(new THREE.BoxGeometry(0.02, 0.05, 0.5), "#f2c24a", { x: end * 0.5, y: 0.66, z: 0 });
    }
    for (const side of [-1, 1]) p.add(new THREE.BoxGeometry(1.04, 0.04, 0.56), "#4b5459", { y: 0.78, z: side * 0.24, rx: side * 0.52 });
    p.add(new THREE.BoxGeometry(1.04, 0.05, 0.06), "#6b4b3a", { y: 0.9 });
    return p.merge();
  })();
  function buildDepots() {
    for (const d of st.depots ?? []) {
      const i = idx(d.x, d.y);
      const m4 = st.track[i] & 15;
      const vertical = (m4 & (N | S)) && !(m4 & (E | WEST));
      const [wx, wz] = toWorld(d.x, d.y);
      const g = new THREE.Group();
      g.add(new THREE.Mesh(depotGeo, vcMat), glowPoints([[-0.5, 0.62, 0], [0.5, 0.62, 0]], stationGlowMat));
      g.position.set(wx, LAND_TOP, wz);
      if (vertical) g.rotation.y = Math.PI / 2;
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      stationGroup.add(g);
    }
  }

  // ---------------------------------------------------------------- bus stops and bus routes
  const busStopGeo = (() => {
    const p = parts();
    p.add(new THREE.BoxGeometry(0.34, 0.02, 0.14), "#9aa4aa", { y: 0.3, z: 0.4 });          // shelter roof
    p.add(new THREE.BoxGeometry(0.34, 0.26, 0.012), "#cfe1ec", { y: 0.15, z: 0.46 });        // glass back
    for (const x of [-0.16, 0.16]) p.add(new THREE.BoxGeometry(0.02, 0.3, 0.02), "#3d454c", { x, y: 0.15, z: 0.4 });
    p.add(new THREE.BoxGeometry(0.2, 0.03, 0.06), "#8a6a4a", { y: 0.08, z: 0.43 });          // bench
    p.add(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 5), "#3d454c", { x: 0.26, y: 0.21, z: 0.38 });
    p.add(new THREE.BoxGeometry(0.02, 0.1, 0.1), "#d23b2e", { x: 0.26, y: 0.42, z: 0.38 });   // the red bus sign
    return p.merge();
  })();
  function pierModel(s) {
    const g = new THREE.Group();
    const [wx, wz] = toWorld(s.x, s.y);
    const bx = (s.berth ?? idx(s.x, s.y + 1)) % W, by = ((s.berth ?? idx(s.x, s.y + 1)) / W) | 0;
    const dx = bx - s.x, dy = by - s.y; // towards the water
    const p = parts();
    const drop = LAND_TOP - WATER_Y;
    // the hut: Falu red with white corners and a dark roof, and a blue sign with a white boat
    p.add(new THREE.BoxGeometry(0.24, 0.2, 0.26), "#9e2f25", { x: -0.18, y: 0.1 });
    for (const [cx, cz] of [[-0.06, -0.13], [-0.06, 0.13], [-0.3, -0.13], [-0.3, 0.13]]) p.add(new THREE.BoxGeometry(0.02, 0.2, 0.02), "#f4f1ea", { x: cx, y: 0.1, z: cz });
    p.add(new THREE.BoxGeometry(0.03, 0.08, 0.1), "#2a3a46", { x: -0.055, y: 0.12 }); // ticket window
    const gable = new THREE.Shape([new THREE.Vector2(-0.15, 0), new THREE.Vector2(0.15, 0), new THREE.Vector2(0, 0.1)]);
    p.add(new THREE.ExtrudeGeometry(gable, { depth: 0.3, bevelEnabled: false }).translate(0, 0, -0.15), "#3a3f44", { x: -0.18, y: 0.2 });
    p.add(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 5), "#d9dde0", { x: 0.2, y: 0.21, z: 0.3 });
    p.add(new THREE.CylinderGeometry(0.07, 0.07, 0.012, 16), "#1f4e8c", { x: 0.2, y: 0.42, z: 0.3, rx: Math.PI / 2 });
    p.add(new THREE.BoxGeometry(0.07, 0.022, 0.014), "#ffffff", { x: 0.2, y: 0.41, z: 0.3 });
    p.add(new THREE.BoxGeometry(0.02, 0.03, 0.014), "#ffffff", { x: 0.2, y: 0.435, z: 0.3 });
    // the quay edge: bollards
    for (const z of [-0.36, 0.36]) p.add(new THREE.CylinderGeometry(0.03, 0.035, 0.06, 8), "#2b3035", { x: 0.44, y: 0.03, z });
    // the gangway down to the pontoon, with handrails
    const run = 0.22, ang = Math.atan2(drop - 0.06, run);
    p.add(new THREE.BoxGeometry(Math.hypot(run, drop - 0.06), 0.014, 0.12), "#8a6a45", { x: 0.5 + run / 2, y: -(drop - 0.06) / 2, rz: -ang });
    for (const z of [-0.065, 0.065]) p.add(new THREE.BoxGeometry(Math.hypot(run, drop - 0.06), 0.008, 0.008), "#d9dde0", { x: 0.5 + run / 2, y: -(drop - 0.06) / 2 + 0.06, z, rz: -ang });
    // the pontoon, floating at the water line, with a lamp post
    p.add(new THREE.BoxGeometry(0.16, 0.05, 0.62), "#6b5a45", { x: 0.8, y: -drop + 0.03 });
    p.add(new THREE.BoxGeometry(0.17, 0.008, 0.63), "#b98a5a", { x: 0.8, y: -drop + 0.058 });
    for (const z of [-0.27, 0.27]) p.add(new THREE.CylinderGeometry(0.014, 0.016, 0.03, 8), "#2b3035", { x: 0.86, y: -drop + 0.075, z });
    p.add(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 5), "#2b3035", { x: 0.76, y: -drop + 0.16, z: -0.25 });
    g.add(new THREE.Mesh(p.merge(), vcMat), glowPoints([[0.76, -drop + 0.27, -0.25], [-0.05, 0.16, 0]], stationGlowMat));
    g.position.set(wx, LAND_TOP, wz);
    g.rotation.y = Math.atan2(-dy, dx);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  function busStopModel(s) {
    const g = new THREE.Group();
    const [wx, wz] = toWorld(s.x, s.y);
    g.add(new THREE.Mesh(busStopGeo, vcMat), glowPoints([[0, 0.28, 0.4]], stationGlowMat));
    g.position.set(wx, LAND_TOP, wz);
    // face the street: shelters sit along the side of the road
    const ew = (x, y) => st.zone[idx(x, y)] === ZONE.STREET;
    if (ew(s.x, s.y - 1) || ew(s.x, s.y + 1)) g.rotation.y = Math.PI / 2;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  /** A coloured stripe along each bus route, so you can see where the buses go. */
  function busRoutes() {
    const g = new THREE.Group();
    for (const l of st.lines) {
      if (l.ferry && l.path?.length > 1) {
        const fp = parts();
        for (let k = 1; k < l.path.length; k++) {
          const [ax, ay] = l.path[k - 1], [bx, by] = l.path[k];
          const [x0, z0] = toWorld(ax, ay), [x1, z1] = toWorld(bx, by);
          for (const f of [0.25, 0.75]) fp.add(new THREE.BoxGeometry(ay === by ? 0.22 : 0.05, 0.004, ay === by ? 0.05 : 0.22), l.color, { x: x0 + (x1 - x0) * f, y: 0, z: z0 + (z1 - z0) * f });
        }
        const fm = new THREE.Mesh(fp.merge(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false }));
        fm.position.y = WATER_Y + 0.006;
        fm.renderOrder = 2;
        g.add(fm);
        continue;
      }
      if (!l.bus || !l.path || l.path.length < 2) continue;
      const p = parts();
      for (let k = 1; k < l.path.length; k++) {
        const [ax, ay] = l.path[k - 1], [bx, by] = l.path[k];
        const [x0, z0] = toWorld(ax, ay), [x1, z1] = toWorld(bx, by);
        const horiz = ay === by;
        p.add(new THREE.BoxGeometry(horiz ? 1.04 : 0.07, 0.006, horiz ? 0.07 : 1.04), l.color, { x: (x0 + x1) / 2, y: 0.012, z: (z0 + z1) / 2 });
      }
      const m = new THREE.Mesh(p.merge(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false }));
      m.position.y = LAND_TOP;
      m.renderOrder = 2;
      g.add(m);
    }
    return g;
  }

  // ---------------------------------------------------------------- the airport
  const airportGeo = (() => {
    const p = parts();
    p.add(new THREE.BoxGeometry(6, 0.02, 0.7), "#4a4f55", { x: 3.5, y: 0.01, z: 1 }); // runway
    for (let k = 0; k < 10; k++) p.add(new THREE.BoxGeometry(0.28, 0.012, 0.05), "#f4f4f4", { x: 0.9 + k * 0.55, y: 0.025, z: 1 });
    p.add(new THREE.BoxGeometry(6, 0.015, 0.25), "#5f656b", { x: 3.5, y: 0.012, z: 0.35 }); // taxiway
    p.add(new THREE.BoxGeometry(2.0, 0.32, 0.55), "#e8edf0", { x: 2.0, y: 0.16, z: -0.05 }); // terminal
    p.add(new THREE.BoxGeometry(2.02, 0.12, 0.57), "#3b5266", { x: 2.0, y: 0.22, z: -0.05 });
    p.add(new THREE.BoxGeometry(2.1, 0.04, 0.62), "#9aa4aa", { x: 2.0, y: 0.34, z: -0.05 });
    p.add(new THREE.CylinderGeometry(0.1, 0.12, 0.9, 8), "#e8edf0", { x: 4.1, y: 0.45, z: -0.1 }); // tower
    p.add(new THREE.CylinderGeometry(0.2, 0.17, 0.16, 8), "#3b5266", { x: 4.1, y: 0.95, z: -0.1 });
    p.add(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 8), "#9aa4aa", { x: 4.1, y: 1.05, z: -0.1 });
    for (const x of [0.6, 6.4]) p.add(new THREE.BoxGeometry(0.06, 0.03, 0.7), "#f2c24a", { x, y: 0.03, z: 1 });
    return p.merge();
  })();
  function airportModel(s) {
    const g = new THREE.Group();
    const [wx, wz] = toWorld(s.x, s.y);
    g.add(new THREE.Mesh(airportGeo, vcMat), glowPoints([[2, 0.4, 0.25], [4.1, 1.0, -0.1], [0.6, 0.06, 1], [6.4, 0.06, 1]], stationGlowMat));
    g.add(new THREE.Mesh(kioskGeo, vcMat));
    g.position.set(wx, LAND_TOP, wz);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }
  // planes: one per flight service, landing and taking off in a loop
  const planeGeo = (() => {
    const p = parts();
    p.add(new THREE.CylinderGeometry(0.07, 0.06, 0.9, 10).rotateZ(Math.PI / 2), "#f4f6f8", {});
    p.add(new THREE.ConeGeometry(0.07, 0.16, 10).rotateZ(-Math.PI / 2), "#f4f6f8", { x: 0.53 });
    p.add(new THREE.BoxGeometry(0.22, 0.02, 0.95), "#dfe5ea", { x: 0.02 });
    p.add(new THREE.BoxGeometry(0.12, 0.02, 0.36), "#dfe5ea", { x: -0.38 });
    p.add(new THREE.BoxGeometry(0.14, 0.2, 0.02), "#1f5fae", { x: -0.38, y: 0.1 });
    p.add(new THREE.BoxGeometry(0.92, 0.03, 0.142), "#1f5fae", { y: -0.02 });
    return p.merge();
  })();
  let planes = [], planeKey = "";
  function syncPlanes() {
    const ap = st.airport && st.stations.find((q) => q.id === st.airport);
    const air = (st.links ?? []).filter((l) => l.mode === "air" && l.services > 0);
    const key = ap ? air.map((l) => l.to + l.services).join(",") : "";
    if (key === planeKey) return;
    planeKey = key;
    for (const pl of planes) scene.remove(pl.mesh);
    planes = [];
    if (!ap) return;
    const here = CITY.region;
    for (const l of air) {
      const there = CITIES[l.to]?.region ?? here;
      const bearing = Math.atan2(there.y - here.y, there.x - here.x);
      for (let k = 0; k < l.services; k++) {
        const mesh = new THREE.Mesh(planeGeo, vcMat);
        mesh.castShadow = true;
        scene.add(mesh);
        planes.push({ mesh, bearing, ph: (planes.length * 0.37) % 1 });
      }
    }
  }
  const pv = new THREE.Vector3();
  function updatePlanes(t) {
    syncPlanes();
    if (!planes.length) return;
    const ap = st.stations.find((q) => q.id === st.airport);
    if (!ap) return;
    const [ax, az] = toWorld(ap.x, ap.y);
    const r0 = new THREE.Vector3(ax + 0.6, LAND_TOP + 0.08, az + 1), r1 = new THREE.Vector3(ax + 6.4, LAND_TOP + 0.08, az + 1);
    for (const pl of planes) {
      const u = (t / 40 + pl.ph) % 1;
      const far = new THREE.Vector3(Math.cos(pl.bearing) * 40, 9, Math.sin(pl.bearing) * 40).add(r0);
      let pos, look;
      if (u < 0.32) { const k = u / 0.32; pos = pv.copy(far).lerp(r0, k * (2 - k)); look = r0; }          // approach and land
      else if (u < 0.45) { const k = (u - 0.32) / 0.13; pos = pv.copy(r0).lerp(r1, 1 - (1 - k) * (1 - k)); look = r1; } // roll out
      else if (u < 0.55) { pos = pv.copy(r1); look = r0; }                                               // turn round at the end
      else if (u < 0.7) { const k = (u - 0.55) / 0.15; pos = pv.copy(r1).lerp(r0, k * k); look = r0; }     // take-off roll
      else { const k = (u - 0.7) / 0.3; const out = new THREE.Vector3(Math.cos(pl.bearing + Math.PI) * 40, 9, Math.sin(pl.bearing + Math.PI) * 40).add(r0); pos = pv.copy(r0).lerp(out, k * k); look = out; } // climb away
      pl.mesh.position.copy(pos);
      const dx = look.x - pos.x, dz = look.z - pos.z;
      if (Math.abs(dx) + Math.abs(dz) > 1e-3) pl.mesh.rotation.y = Math.atan2(-dz, dx);
      pl.mesh.visible = pos.y < 8.5;
    }
  }


  // ---------------------------------------------------------------- private traffic
  // Toy road traffic that follows the same history as your trams: horses and wagons in 1904,
  // humpback cars and Beetles in 1950, boxy saloons and VW vans in 1968, modern cars in 2002.
  // How many there are on each street comes from the traffic model in world.js.
  const CAR_LANE = 0.38; // cars keep to the outer lane, beside the tram track
  const CAR_GAP = 0.42; // tiles from one car's centre to the next one's (a car is about 0.3 long)
  const CAR_GLASS = "#2a3440", TYRE = "#1b1d20", LAMP = "#fff1c4";
  const carWheel = (p, x, z, r = 0.022, t = 0.016, hub = "#9aa1a7") => {
    p.add(new THREE.CylinderGeometry(r, r, t, 12).rotateX(Math.PI / 2), TYRE, { x, y: r, z });
    p.add(new THREE.CylinderGeometry(r * 0.5, r * 0.5, t + 0.004, 8).rotateX(Math.PI / 2), hub, { x, y: r, z });
  };
  const fourWheels = (p, fx, rx, w, r, hub) => { for (const x of [fx, rx]) for (const z of [-w, w]) carWheel(p, x, z, r, 0.016, hub); };
  const carLamps = (p, x, y, w) => { for (const z of [-w, w]) p.add(new THREE.SphereGeometry(0.008, 6, 5), LAMP, { x, y, z }); };
  function horse(p, x, coat = "#7a4b2a") {
    p.add(new RoundedBoxGeometry(0.11, 0.05, 0.045, 2, 0.015), coat, { x, y: 0.085 });
    p.add(new RoundedBoxGeometry(0.03, 0.06, 0.03, 1, 0.008), coat, { x: x + 0.055, y: 0.115, rz: -0.5 });
    p.add(new RoundedBoxGeometry(0.045, 0.022, 0.024, 1, 0.006), coat, { x: x + 0.08, y: 0.14 });
    for (const dx of [-0.04, 0.04]) for (const z of [-0.013, 0.013]) p.add(new THREE.BoxGeometry(0.012, 0.065, 0.012), "#4a2f1c", { x: x + dx, y: 0.032, z });
    p.add(new THREE.BoxGeometry(0.008, 0.04, 0.008), "#3a2416", { x: x - 0.06, y: 0.08, rz: 0.6 }); // tail
  }
  const CAR_TYPES = {
    // ---- 1904
    wagon: (c) => { const p = parts(); horse(p, 0.1);
      p.add(new THREE.BoxGeometry(0.15, 0.025, 0.1), "#9a7448", { x: -0.05, y: 0.065 });
      for (const z of [-0.05, 0.05]) p.add(new THREE.BoxGeometry(0.15, 0.03, 0.008), "#7d5b35", { x: -0.05, y: 0.09, z });
      for (const z of [-0.055, 0.055]) carWheel(p, -0.06, z, 0.04, 0.01, "#6b4a2b");
      p.add(new THREE.CylinderGeometry(0.022, 0.022, 0.045, 8), c, { x: -0.08, y: 0.1 }); p.add(new THREE.CylinderGeometry(0.022, 0.022, 0.045, 8), c, { x: -0.03, y: 0.1, z: 0.02 });
      p.add(new RoundedBoxGeometry(0.025, 0.045, 0.03, 1, 0.008), "#3d4a5c", { x: 0.0, y: 0.11 }); // the driver
      return p.merge(); },
    carriage: (c) => { const p = parts(); horse(p, 0.11, "#2f2420");
      p.add(new RoundedBoxGeometry(0.13, 0.08, 0.1, 2, 0.02), c, { x: -0.05, y: 0.1 });
      p.add(new THREE.BoxGeometry(0.06, 0.035, 0.102), CAR_GLASS, { x: -0.05, y: 0.115 });
      p.add(new RoundedBoxGeometry(0.14, 0.012, 0.11, 1, 0.005), "#1d1a18", { x: -0.05, y: 0.145 });
      for (const x of [-0.1, 0.0]) for (const z of [-0.055, 0.055]) carWheel(p, x, z, 0.035, 0.01, "#b08a3c");
      return p.merge(); },
    model_t: (c) => { const p = parts();
      p.add(new THREE.BoxGeometry(0.1, 0.035, 0.09), c, { x: 0.05, y: 0.065 });
      p.add(new THREE.BoxGeometry(0.02, 0.04, 0.06), "#b08a3c", { x: 0.1, y: 0.07 }); // brass radiator
      p.add(new THREE.BoxGeometry(0.12, 0.05, 0.1), c, { x: -0.04, y: 0.07 });
      p.add(new THREE.BoxGeometry(0.1, 0.008, 0.1), "#15171a", { x: -0.04, y: 0.16 });
      for (const x of [-0.09, 0.01]) for (const z of [-0.045, 0.045]) p.add(new THREE.BoxGeometry(0.006, 0.06, 0.006), "#15171a", { x, y: 0.125, z });
      fourWheels(p, 0.07, -0.07, 0.05, 0.028, "#e8e2d0"); carLamps(p, 0.112, 0.085, 0.03);
      return p.merge(); },
    // ---- 1950
    humpback: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.24, 0.05, 0.12, 3, 0.022), c, { y: 0.055 });
      p.add(new RoundedBoxGeometry(0.14, 0.05, 0.105, 3, 0.024), c, { x: -0.02, y: 0.095 });
      p.add(new THREE.BoxGeometry(0.11, 0.028, 0.108), CAR_GLASS, { x: -0.02, y: 0.1 });
      p.add(new THREE.BoxGeometry(0.01, 0.012, 0.09), "#c9ced2", { x: 0.122, y: 0.045 });
      fourWheels(p, 0.075, -0.075, 0.055, 0.024); carLamps(p, 0.12, 0.065, 0.04);
      return p.merge(); },
    beetle: (c) => { const p = parts();
      p.add(new THREE.SphereGeometry(0.1, 14, 10).scale(1.15, 0.62, 0.62), c, { y: 0.055 });
      p.add(new THREE.SphereGeometry(0.068, 12, 8).scale(1.15, 0.7, 0.85), CAR_GLASS, { x: -0.005, y: 0.085 });
      p.add(new THREE.SphereGeometry(0.066, 12, 8).scale(1.2, 0.72, 0.9), c, { x: -0.005, y: 0.09 });
      fourWheels(p, 0.07, -0.07, 0.055, 0.024); carLamps(p, 0.1, 0.06, 0.035);
      return p.merge(); },
    delivery: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.09, 0.08, 0.12, 2, 0.02), c, { x: 0.09, y: 0.07 });
      p.add(new THREE.BoxGeometry(0.02, 0.03, 0.11), CAR_GLASS, { x: 0.13, y: 0.09 });
      p.add(new RoundedBoxGeometry(0.18, 0.11, 0.13, 2, 0.012), "#e8e2d0", { x: -0.06, y: 0.085 });
      fourWheels(p, 0.09, -0.1, 0.058, 0.026); carLamps(p, 0.135, 0.06, 0.045);
      return p.merge(); },
    // ---- 1968
    amazon: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.27, 0.045, 0.125, 2, 0.012), c, { y: 0.05 });
      p.add(new RoundedBoxGeometry(0.13, 0.045, 0.11, 2, 0.014), "#f2f0ea", { x: -0.015, y: 0.09 });
      p.add(new THREE.BoxGeometry(0.11, 0.03, 0.113), CAR_GLASS, { x: -0.015, y: 0.09 });
      p.add(new THREE.BoxGeometry(0.01, 0.014, 0.11), "#c9ced2", { x: 0.137, y: 0.045 });
      fourWheels(p, 0.085, -0.085, 0.058, 0.024); carLamps(p, 0.135, 0.055, 0.042);
      return p.merge(); },
    vwbus: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.24, 0.07, 0.13, 3, 0.025), c, { y: 0.06 });
      p.add(new RoundedBoxGeometry(0.24, 0.06, 0.128, 3, 0.025), "#f2f0ea", { y: 0.115 });
      p.add(new THREE.BoxGeometry(0.2, 0.03, 0.131), CAR_GLASS, { x: -0.01, y: 0.115 });
      p.add(new THREE.BoxGeometry(0.01, 0.034, 0.1), CAR_GLASS, { x: 0.121, y: 0.115 });
      fourWheels(p, 0.08, -0.08, 0.06, 0.024); carLamps(p, 0.121, 0.06, 0.045);
      return p.merge(); },
    lorry: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.1, 0.09, 0.13, 2, 0.015), c, { x: 0.12, y: 0.08 });
      p.add(new THREE.BoxGeometry(0.02, 0.035, 0.12), CAR_GLASS, { x: 0.165, y: 0.1 });
      p.add(new THREE.BoxGeometry(0.22, 0.1, 0.135), "#7f8a8f", { x: -0.06, y: 0.09 });
      for (const x of [0.12, -0.04, -0.13]) for (const z of [-0.06, 0.06]) carWheel(p, x, z, 0.026);
      carLamps(p, 0.171, 0.06, 0.05);
      return p.merge(); },
    // ---- 2002
    hatch: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.22, 0.05, 0.12, 3, 0.02), c, { y: 0.05 });
      p.add(new RoundedBoxGeometry(0.15, 0.05, 0.11, 3, 0.022), c, { x: -0.025, y: 0.09 });
      p.add(new THREE.BoxGeometry(0.13, 0.028, 0.113), CAR_GLASS, { x: -0.02, y: 0.093 });
      fourWheels(p, 0.07, -0.07, 0.055, 0.024); carLamps(p, 0.11, 0.06, 0.042);
      return p.merge(); },
    estate: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.28, 0.05, 0.125, 3, 0.02), c, { y: 0.05 });
      p.add(new RoundedBoxGeometry(0.2, 0.048, 0.115, 3, 0.02), c, { x: -0.035, y: 0.09 });
      p.add(new THREE.BoxGeometry(0.18, 0.026, 0.118), CAR_GLASS, { x: -0.03, y: 0.093 });
      p.add(new THREE.BoxGeometry(0.16, 0.005, 0.09), "#2a2e33", { x: -0.04, y: 0.118 }); // roof rails
      fourWheels(p, 0.09, -0.09, 0.058, 0.025); carLamps(p, 0.14, 0.06, 0.045);
      return p.merge(); },
    suv: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.26, 0.07, 0.135, 3, 0.022), c, { y: 0.065 });
      p.add(new RoundedBoxGeometry(0.18, 0.05, 0.125, 3, 0.02), c, { x: -0.025, y: 0.115 });
      p.add(new THREE.BoxGeometry(0.16, 0.03, 0.128), CAR_GLASS, { x: -0.02, y: 0.118 });
      fourWheels(p, 0.085, -0.085, 0.062, 0.03); carLamps(p, 0.13, 0.08, 0.048);
      return p.merge(); },
    van: (c) => { const p = parts();
      p.add(new RoundedBoxGeometry(0.28, 0.12, 0.135, 3, 0.022), c, { y: 0.085 });
      p.add(new THREE.BoxGeometry(0.03, 0.035, 0.128), CAR_GLASS, { x: 0.12, y: 0.115 });
      fourWheels(p, 0.09, -0.09, 0.062, 0.026); carLamps(p, 0.14, 0.06, 0.048);
      return p.merge(); },
  };
  // which vehicles each era puts on the streets, how common they are, their paint and pace
  const ERA_TRAFFIC = {
    1: [{ type: "wagon", w: 5, paints: ["#8a6a3c", "#6d5a3e"], speed: 0.45 }, { type: "carriage", w: 2, paints: ["#1d1a18", "#3a2a22"], speed: 0.55 }, { type: "model_t", w: 1.2, paints: ["#15171a", "#263238"], speed: 0.8 }],
    2: [{ type: "humpback", w: 4, paints: ["#1d2a3a", "#2b2f33", "#c9b98f", "#4d6a55"], speed: 1.0 }, { type: "beetle", w: 2, paints: ["#6f8fa8", "#b8a77a", "#2b2f33"], speed: 0.95 }, { type: "delivery", w: 1.5, paints: ["#3f6a4a", "#8a2f2a"], speed: 0.85 }, { type: "wagon", w: 0.5, paints: ["#8a6a3c"], speed: 0.45 }],
    3: [{ type: "amazon", w: 4, paints: ["#b0342c", "#2f5d8a", "#e6d7a8", "#3f6f4a"], speed: 1.15 }, { type: "beetle", w: 1.5, paints: ["#e3b23c", "#7fa8c9", "#c75c3a"], speed: 1.0 }, { type: "vwbus", w: 1.5, paints: ["#d2553a", "#3d8ac2", "#e0b43a"], speed: 1.0 }, { type: "lorry", w: 1.2, paints: ["#c0392b", "#2c5a8a"], speed: 0.9 }],
    4: [{ type: "hatch", w: 3, paints: ["#c3c8cc", "#1f2328", "#b8312f", "#f2f3f4"], speed: 1.25 }, { type: "estate", w: 3, paints: ["#8c939a", "#1d2a3a", "#f2f3f4", "#4a5056"], speed: 1.25 }, { type: "suv", w: 1.5, paints: ["#2b2f33", "#e8e8e6", "#5a6b5e"], speed: 1.2 }, { type: "van", w: 1.2, paints: ["#f2f3f4", "#d9dcdf"], speed: 1.1 }],
  };
  const MAX_CARS = 520, CAR_DENSITY = 2.2; // vehicles per tile of a jammed street
  const RUSH_MAX = 1.6;
  let streetLife = 1; // settings: 1 full, 0.5 light, 0 off
  function setStreetLife(f) { streetLife = f; }
  let carSets = {}, carMeshes = [], cars = [], carKey = "";
  const carGroup = new THREE.Group();
  scene.add(carGroup);
  const carDummy = new THREE.Object3D();
  function carMeshesFor(era) {
    if (carSets[era]) return carSets[era];
    const list = [];
    for (const k of ERA_TRAFFIC[era]) for (const paint of k.paints) {
      const m = new THREE.InstancedMesh(CAR_TYPES[k.type](paint), vcMat, 160);
      m.castShadow = true;
      m.count = 0;
      m.frustumCulled = false;
      list.push({ mesh: m, w: k.w / k.paints.length, speed: k.speed, type: k.type });
    }
    carSets[era] = list;
    return list;
  }
  /** Spread vehicles over the streets in proportion to the traffic on them. */
  function placeCars() {
    const era = st.mode === "career" ? st.era ?? 1 : 4;
    const tl = trafficLevels(st);
    // placed once per traffic update, for the busiest hour; the rush fades them in and out
    const key = `${tl.at}|${era}`;
    if (key === carKey) return;
    const peak = (i) => Math.min(1, (tl.level(i) * RUSH_MAX) / tl.rush);
    carKey = key;
    for (const c of carMeshes) carGroup.remove(c.mesh);
    carMeshes = carMeshesFor(era);
    for (const c of carMeshes) carGroup.add(c.mesh);
    // runs of street (broken at stations and depots), each with its average traffic
    const street = (x, y) => x >= 0 && y >= 0 && x < W && y < H && drivable(st, idx(x, y)) && st.streetRule?.[idx(x, y)] !== 2 && !surfaceStop(x, y);
    const runs = [];
    for (const h of [true, false]) {
      const A = h ? H : W, B = h ? W : H;
      for (let c = 0; c < A; c++) {
        let a = 0;
        while (a < B) {
          const ok = (k) => (h ? street(k, c) : street(c, k));
          if (!ok(a)) { a++; continue; }
          let b = a;
          while (b + 1 < B && ok(b + 1)) b++;
          if (b > a) {
            let lv = 0;
            for (let k = a; k <= b; k++) lv += peak(h ? idx(k, c) : idx(c, k));
            runs.push({ h, c, a, b, level: lv / (b - a + 1), sum: lv });
          }
          a = b + 1;
        }
      }
    }
    markJunctions(runs);
    const want = runs.reduce((s, r) => s + r.sum * CAR_DENSITY, 0);
    const scale = want > MAX_CARS ? MAX_CARS / want : 1;
    const total = carMeshes.reduce((s, c) => s + c.w, 0);
    const rnd = (n) => { const x = Math.sin(n * 127.1 + tl.at * 0.013) * 43758.5453; return x - Math.floor(x); };
    // the cars already out there stay where they are: each street keeps its own, and only the
    // number changes (new ones join, unseen, and show up as they turn round at a street's end)
    const fresh = !cars.length;
    const old = new Map();
    for (const c of cars) { const k = `${c.run.h}|${c.run.c}|${c.run.a}|${c.run.b}`; (old.get(k) ?? old.set(k, []).get(k)).push(c); }
    const kept = new Set();
    const next = [];
    let n = 0;
    for (const r of runs) {
      // a street's loop: up one side and back down the other, with a U-turn at each end
      const loop = loopLen(r, 0.3);
      const room = Math.floor(loop / CAR_GAP); // bumper to bumper, no closer
      const count = Math.min(room, Math.round(r.sum * CAR_DENSITY * scale + rnd(n++) * 0.6 - 0.3));
      const mine = (old.get(`${r.h}|${r.c}|${r.a}|${r.b}`) ?? []).filter((c) => carMeshes.includes(c.kind));
      // too many now: the ones out of sight go first
      mine.sort((a, b) => (a.shown ? 1 : 0) - (b.shown ? 1 : 0));
      const stay = mine.slice(Math.max(0, mine.length - Math.max(0, count)));
      const list = [...stay];
      while (list.length < count) {
        let pick = rnd(n++) * total, kind = carMeshes[0];
        for (const c of carMeshes) { pick -= c.w; if (pick <= 0) { kind = c; break; } }
        // a newcomer goes in the middle of the biggest gap
        let s0 = rnd(n++) * loop;
        if (list.length) {
          const ss = list.map((c) => c.s).sort((a, b) => a - b);
          let best = 0, gap = -1;
          for (let k = 0; k < ss.length; k++) { const g = ((ss[(k + 1) % ss.length] - ss[k] + loop) % loop) || loop; if (g > gap) { gap = g; best = ss[k] + g / 2; } }
          s0 = best % loop;
        }
        list.push({ run: r, phase: s0 / loop, s: s0, loop, v: 0, vmax: 1, kind, need: rnd(n++), seed: Math.floor(rnd(n++) * 1e9), shown: fresh ? undefined : false });
      }
      if (!list.length) continue;
      // the slowest vehicle sets the pace (a horse and cart holds everyone up), slower in a jam
      const pace = Math.min(...list.map((c) => c.kind.speed)) * (0.9 + rnd(n++) * 0.2) * (1 - 0.5 * r.level);
      for (const c of list) { c.run = r; c.loop = loop; c.s %= loop; c.vmax = pace; if (fresh) c.v = pace; kept.add(c); next.push(c); }
    }
    for (const c of cars) if (!kept.has(c)) { leaveCrossing(c); c.gone = true; }
    cars = next;
    // the very first time, nobody may start out inside a crossing that the cross street holds
    if (fresh) for (const c of cars) {
      const side = drivesRight(st) ? 1 : -1;
      for (let tries = 0; tries < 3; tries++) {
        const here = streamTile(c, c.s, CAR_LANE, side, 0.3);
        if (!streetCross[here]) break;
        const j = crossing.get(here);
        if (!j || j.h === c.run.h) { const jj = j ?? { h: c.run.h, users: new Set(), waitSince: null, waitH: null }; if (!j) crossing.set(here, jj); jj.users.add(c); c.claim = here; break; }
        c.s = (c.s - 1 + c.loop) % c.loop; // back up a tile and try again
      }
    }
  }
  /** In a roundabout, keep out of the island: swing round it, facing the way round. */
  function roundIsland(q, r) {
    const tx = Math.round(q.gx), ty = Math.round(q.gy);
    if (ctlAt(st, idx(tx, ty)) !== "roundabout") return q;
    let dx = q.gx - tx, dy = q.gy - ty, d = Math.hypot(dx, dy);
    if (d >= r) return q;
    const fx = Math.cos(q.rot), fy = -Math.sin(q.rot); // which way it's heading (grid x, grid y)
    if (d < 1e-3) { dx = -fy; dy = fx; d = 1; }
    q.gx = tx + (dx / d) * r; q.gy = ty + (dy / d) * r;
    // the tangent that keeps it going roughly the same way
    let ux = -dy / d, uy = dx / d;
    if (ux * fx + uy * fy < 0) { ux = -ux; uy = -uy; }
    q.rot = Math.atan2(-uy, ux);
    return q;
  }
  /** A stop that takes up the street (not an underground station, which traffic drives over). */
  const surfaceStop = (x, y) => { const q = stationAt(st, x, y); return !!q && !q.under; };
  /** Mark the tiles where a horizontal street run and a vertical one meet. */
  function markJunctions(runs) {
    const hor = new Uint8Array(W * H), ver = new Uint8Array(W * H);
    for (const r of runs) for (let k = r.a; k <= r.b; k++) { if (r.h) hor[idx(k, r.c)] = 1; else ver[idx(r.c, k)] = 1; }
    streetCross = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) streetCross[i] = hor[i] & ver[i];
  }
  /**
   * Where a vehicle is on its street right now. Vehicles go up and down their street, turning
   * round at each end (a U-turn across the road), so nobody pops in or out of thin air or water.
   * Returns grid position and heading (rotation about y).
   */
  const pose = { gx: 0, gy: 0, rot: 0, turn: false };
  function runPose(r, phase, speed, dir0, lane, side, gt, margin) {
    const L = Math.max(0.1, r.b - r.a + 1 - 2 * margin), start = r.a - 0.5 + margin;
    const turn = 0.5, loop = 2 * (L + turn);
    let t = ((((phase + (dir0 < 0 ? 0.5 : 0)) * loop + gt * speed) % loop) + loop) % loop;
    let along, lat, th; // along the street, across it (+1 = this leg's own lane), and how far round (0..2π)
    pose.turn = !(t < L || (t >= L + turn && t < 2 * L + turn));
    if (t < L) { along = t; lat = 1; th = 0; }
    else if ((t -= L) < turn) { const a = (t / turn) * Math.PI; along = L + Math.sin(a) * 0.06; lat = Math.cos(a); th = a; }
    else if ((t -= turn) < L) { along = L - t; lat = -1; th = Math.PI; }
    else { const a = ((t - L) / turn) * Math.PI; along = -Math.sin(a) * 0.06; lat = -Math.cos(a); th = Math.PI + a; }
    const off = lat * lane * side;
    if (r.h) { pose.gx = start + along; pose.gy = r.c + off; pose.rot = th * side; }
    else { pose.gx = r.c - off; pose.gy = start + along; pose.rot = -Math.PI / 2 + th * side; }
    return pose;
  }
  // ---- street vehicles that wait their turn. Each keeps its own place along its street's loop,
  // brakes for the one ahead in its lane, and takes turns at junctions: traffic along one street
  // holds the crossing while it's busy, the cross street waits at the stop line, and as soon as
  // someone is waiting the next ones let the crossing clear so they get their go.
  const loopLen = (r, margin) => 2 * (Math.max(0.1, r.b - r.a + 1 - 2 * margin) + 0.5);
  let streetCross = new Uint8Array(0); // street tiles where a street of each direction meets
  const crossing = new Map(); // junction tile -> { h: is it horizontal traffic in there, users: Set, waitSince }
  /** The tile under a point s along a street's loop. */
  function streamTile(c, s, lane, side, margin) {
    const q = runPose(c.run, s / c.loop, 0, 1, lane, side, 0, margin);
    return idx(Math.round(q.gx), Math.round(q.gy));
  }
  function leaveCrossing(c) {
    if (c.claim == null) return;
    const j = crossing.get(c.claim);
    if (j) { j.users.delete(c); if (!j.users.size) crossing.delete(c.claim); }
    c.claim = null;
  }
  /** Move every vehicle in the list on by dt seconds. */
  function stepStream(list, dt, lane, margin, gap, look, side, accel) {
    if (dt <= 0) return;
    // the gap to the next one along each street (only ones you can see count)
    const byRun = new Map();
    for (const c of list) { c.room = Infinity; if (c.shown) (byRun.get(c.run) ?? byRun.set(c.run, []).get(c.run)).push(c); }
    for (const cs of byRun.values()) {
      if (cs.length < 2) continue;
      cs.sort((a, b) => a.s - b.s);
      for (let i = 0; i < cs.length; i++) { const c = cs[i], nx = cs[(i + 1) % cs.length]; c.room = ((nx.s - c.s + c.loop) % c.loop) - gap; }
    }
    const now = st.t;
    for (const c of list) {
      if (!c.shown) {
        leaveCrossing(c);
        c.v = c.vmax;
        c.s = (c.s + c.vmax * dt) % c.loop;
        // may it show up here? only with a clear gap to everyone already on the street
        const cs = byRun.get(c.run);
        c.clear = !cs || cs.every((o) => { const d = Math.abs(o.s - c.s) % c.loop; return Math.min(d, c.loop - d) > gap * 1.15; });
        continue;
      }
      const here = streamTile(c, c.s, lane, side, margin), ahead = streamTile(c, c.s + look, lane, side, margin);
      // out of the crossing (and not about to go back in): let it go
      if (c.claim != null && here !== c.claim && ahead !== c.claim) leaveCrossing(c);
      let want = c.vmax;
      // a zebra crossing by a stop: give way while someone's on it
      const zb = ahead !== here ? zebraAt.get(ahead) : null;
      if (zb && zb.h === c.run.h && zebraBusy(ahead)) want = 0;
      if (ahead !== here && streetCross[ahead] && c.claim !== ahead) {
        const j = crossing.get(ahead);
        const mine = c.run.h;
        // free, or my direction already has it and nobody across is waiting: in I go, but only
        // with room to get out the other side (the yellow box: never get stuck in a crossing).
        // Lights: only on green. A roundabout: anyone, two at a time.
        const ctl = ctlAt(st, ahead);
        const red = (ctl === "lights" || ctl === "priority") && signNow.get(ahead) !== (mine ? "h" : "v");
        const free = !red && (ctl === "roundabout" ? !j || j.users.size < 2 : !j || (j.h === mine && !(j.waitSince != null && j.waitH !== mine)));
        const clear = c.room >= look + 0.85;
        if (!clear && (c.wait ?? 0) < 12) { want = 0; c.wait = (c.wait ?? 0) + dt; }
        else if (free || (!red && (c.wait ?? 0) > 12)) {
          leaveCrossing(c);
          const jj = j ?? { h: mine, users: new Set(), waitSince: null, waitH: null };
          if (!j) crossing.set(ahead, jj);
          if (jj.waitH === mine) { jj.waitSince = null; jj.waitH = null; }
          jj.users.add(c);
          c.claim = ahead;
          c.wait = 0;
        } else {
          // wait at the stop line, and let the crossing know someone's waiting
          want = 0;
          c.wait = (c.wait ?? 0) + dt;
          if (!red && j && j.h !== mine && j.waitSince == null) { j.waitSince = now; j.waitH = mine; }
        }
      } else c.wait = 0;
      // keep your distance from the one ahead
      if (c.room < Infinity) want = Math.min(want, Math.max(0, c.room * 3));
      const dv = want - c.v;
      c.v = Math.max(0, c.v + Math.max(-5 * dt, Math.min(accel * dt, dv)));
      c.s = (c.s + Math.min(c.v * dt, Math.max(0, c.room))) % c.loop;
    }
  }
  // little puffs of exhaust behind engines (none behind horses); 1960s cars are the smokiest
  const EXH_N = 420;
  const exhPos = new Float32Array(EXH_N * 3);
  const exhGeo = new THREE.BufferGeometry();
  exhGeo.setAttribute("position", new THREE.BufferAttribute(exhPos, 3));
  const exhaust = new THREE.Points(exhGeo, new THREE.PointsMaterial({ size: 0.13, map: glowTex, color: "#8d9196", transparent: true, opacity: 0.32, depthWrite: false }));
  exhaust.frustumCulled = false;
  scene.add(exhaust);
  // diesel buses: bigger, darker puffs
  const BUS_EXH_N = 360, busExhPos = new Float32Array(BUS_EXH_N * 3), busExhGeo = new THREE.BufferGeometry();
  busExhGeo.setAttribute("position", new THREE.BufferAttribute(busExhPos, 3));
  const busExhaust = new THREE.Points(busExhGeo, new THREE.PointsMaterial({ size: 0.27, map: glowTex, color: "#c4c7cb", transparent: true, opacity: 0.6, depthWrite: false }));
  busExhaust.frustumCulled = false;
  scene.add(busExhaust);
  // foam behind boats
  const WAKE_N = 400, wakePos = new Float32Array(WAKE_N * 3), wakeGeo = new THREE.BufferGeometry(), tmpV = new THREE.Vector3();
  wakeGeo.setAttribute("position", new THREE.BufferAttribute(wakePos, 3));
  const wake = new THREE.Points(wakeGeo, new THREE.PointsMaterial({ size: 0.12, map: glowTex, color: "#ffffff", transparent: true, opacity: 0.55, depthWrite: false }));
  wake.frustumCulled = false;
  scene.add(wake);
  let humLevel = 0, lastCarT = null, lastBikeT = null;
  const camTarget = new THREE.Vector3();
  function updateCars() {
    if (!st) return;
    placeCars();
    for (const c of carMeshes) c.mesh.count = 0;
    const gt = st.t;
    const era = st.mode === "career" ? st.era ?? 1 : 4;
    const puffs = era === 1 ? 0 : era === 3 ? 2 : 1;
    const side = drivesRight(st) ? 1 : -1;
    let k = 0, near = 0;
    camTarget.copy(controls.target);
    const vis = Math.min(1, trafficLevels(st).rush / RUSH_MAX) * streetLife;
    // smooth game time (between simulation steps), so traffic glides at any frame rate
    const tNow = st.t + (interp.alpha < 1 ? interp.alpha * 0.05 : 0);
    const dt = Math.max(0, Math.min(0.25, tNow - (lastCarT ?? tNow)));
    lastCarT = tNow;
    updateStreetSignals();
    stepStream(cars, dt, CAR_LANE, 0.3, CAR_GAP, 0.55, side, 1.2);
    for (const car of cars) {
      const m = car.kind.mesh;
      if (m.count >= m.instanceMatrix.count) continue;
      // keep to your side in the outer lane, a car's length inside the street's ends, U-turn at each end
      const q = roundIsland(runPose(car.run, car.s / car.loop, 0, 1, CAR_LANE, side, 0, 0.3), 0.33);
      // as the rush grows or fades, cars join or leave only while turning round at a street's end
      const want = car.need <= vis;
      if (car.shown === undefined || (want !== car.shown && q.turn)) {
        const here = idx(Math.round(q.gx), Math.round(q.gy)), j = streetCross[here] ? crossing.get(here) : null;
        if (!(want && ((j && j.h !== car.run.h) || (car.shown === false && car.clear === false)))) car.shown = want;
      }
      if (!car.shown) continue;
      const [wx, wz] = toWorld(q.gx, q.gy);
      carDummy.position.set(wx, LAND_TOP, wz);
      carDummy.rotation.set(0, q.rot, 0);
      carDummy.updateMatrix();
      m.setMatrixAt(m.count++, carDummy.matrix);
      if (Math.abs(wx - camTarget.x) + Math.abs(wz - camTarget.z) < 4) near++;
      // exhaust drifts up and back from the tail pipe
      const fx = Math.cos(carDummy.rotation.y), fz = -Math.sin(carDummy.rotation.y);
      for (let j = 0; j < puffs && k < EXH_N; j++, k++) {
        const u = (((gt * 1.4 + car.phase * 13 + j * 0.5) % 1) + 1) % 1;
        exhPos[k * 3] = wx - fx * (0.15 + u * 0.12);
        exhPos[k * 3 + 1] = LAND_TOP + 0.03 + u * 0.16;
        exhPos[k * 3 + 2] = wz - fz * (0.15 + u * 0.12);
      }
    }
    for (const c of carMeshes) c.mesh.instanceMatrix.needsUpdate = true;
    let bk = 0;
    // buses rumble too, and diesel ones puff from the tail pipe: a little while idling at a stop,
    // a thick dark cloud as they pull away, and most from the old ones with chrome grilles
    let wk = 0;
    for (const v of st.vehicles) {
      const def = modelOf(v);
      if (def.kind === "ferry") {
        const g = vehicleMeshes.get(v.id), sec = g?.userData.secs[0];
        if (!sec || !streetLife) continue;
        const spd = (v.speed ?? 0) / Math.max(0.1, def.speed);
        const fx = Math.cos(sec.rotation.y), fz = -Math.sin(sec.rotation.y), len = def.sections[0].len;
        // the funnel smokes: thick from a steamer, a wisp from a motor boat
        const fu = sec.userData.funnel;
        if (fu) {
          sec.updateWorldMatrix(true, false);
          tmpV.copy(fu);
          sec.localToWorld(tmpV);
          const n = def.shape.boat === "steam" ? 6 : 2;
          for (let j = 0; j < n && bk < BUS_EXH_N; j++, bk++) {
            const u = (((gt * 0.9 + v.id * 0.37 + j / n) % 1) + 1) % 1;
            busExhPos[bk * 3] = tmpV.x - fx * u * 0.25 + Math.sin(v.id + j) * 0.03 * u;
            busExhPos[bk * 3 + 1] = tmpV.y + u * 0.35;
            busExhPos[bk * 3 + 2] = tmpV.z - fz * u * 0.25 + Math.cos(v.id + j) * 0.03 * u;
          }
        }
        // a V of foam behind the stern while under way
        if (spd > 0.1) for (let j = 0; j < 10 && wk < WAKE_N; j++, wk++) {
          const u = (((gt * 0.8 + v.id * 0.13 + j / 10) % 1) + 1) % 1, sg = j % 2 ? 1 : -1;
          const back = len / 2 + u * 0.9, side = sg * (0.05 + u * 0.28) * Math.min(1, spd * 1.5);
          wakePos[wk * 3] = sec.position.x - fx * back + fz * side;
          wakePos[wk * 3 + 1] = WATER_Y + 0.012;
          wakePos[wk * 3 + 2] = sec.position.z - fz * back - fx * side;
        }
        continue;
      }
      if (def.kind !== "bus") continue;
      const g = vehicleMeshes.get(v.id), sec = g?.userData.secs[0];
      if (sec?.visible && Math.abs(sec.position.x - camTarget.x) + Math.abs(sec.position.z - camTarget.z) < 4) near += 2;
      if (def.shape.battery || !streetLife) continue;
      const rear = g?.userData.secs[g.userData.secs.length - 1];
      if (!rear?.visible) continue;
      const len = def.sections[def.sections.length - 1].len;
      const spd = (v.speed ?? 0) / Math.max(0.1, def.speed);
      const pulling = spd > 0.02 && spd < 0.6;
      const n = (def.shape.grille ? 3 : 2) + (pulling ? 4 : 0);
      const fx = Math.cos(rear.rotation.y), fz = -Math.sin(rear.rotation.y);
      const px = rear.position.x - fx * (len / 2 + 0.01) + fz * 0.08, pz = rear.position.z - fz * (len / 2 + 0.01) - fx * 0.08;
      for (let j = 0; j < n && bk < BUS_EXH_N; j++, bk++) {
        const u = (((gt * (pulling ? 2.2 : 1.1) + v.id * 0.37 + j / n) % 1) + 1) % 1;
        const drift = Math.sin(v.id * 3.1 + j * 1.7) * 0.05 * u;
        busExhPos[bk * 3] = px - fx * u * 0.2 + fz * drift;
        busExhPos[bk * 3 + 1] = LAND_TOP + 0.03 + u * (pulling ? 0.32 : 0.18);
        busExhPos[bk * 3 + 2] = pz - fz * u * 0.2 - fx * drift;
      }
    }
    exhGeo.setDrawRange(0, k);
    exhGeo.attributes.position.needsUpdate = true;
    // smoke isn't lit, so fade it at night instead of letting it glow
    const night = lastTime.glow ?? 0;
    busExhaust.material.opacity = 0.6 - night * 0.38;
    exhaust.material.opacity = 0.32 - night * 0.18;
    wakeGeo.setDrawRange(0, wk);
    wakeGeo.attributes.position.needsUpdate = true;
    busExhGeo.setDrawRange(0, bk);
    busExhGeo.attributes.position.needsUpdate = true;
    const camDist = camera.position.distanceTo(controls.target);
    humLevel = Math.min(1, near / 10) * Math.min(1, 7 / Math.max(1, camDist));
  }
  /** How loud the traffic around the view is (0..1), for the engine sound. */
  const trafficHum = () => humLevel;

  // ---- cyclists along the kerbs, and people strolling on car-free streets
  const BIKE_LANE = 0.45, MAX_BIKES = 260, MAX_STROLL = 320;
  function cyclistGeo(coat) {
    const p = parts();
    for (const x of [-0.05, 0.05]) p.add(new THREE.TorusGeometry(0.026, 0.005, 5, 12), "#22262a", { x, y: 0.03 });
    p.add(new THREE.BoxGeometry(0.1, 0.008, 0.008), "#3b4248", { y: 0.05, rz: 0.15 });
    p.add(new RoundedBoxGeometry(0.03, 0.06, 0.035, 1, 0.01), coat, { x: -0.005, y: 0.095 });
    p.add(new THREE.SphereGeometry(0.016, 8, 6), "#e8c4a0", { x: 0.0, y: 0.14 });
    return p.merge();
  }
  function personGeo(coat) {
    const p = parts();
    p.add(new THREE.CylinderGeometry(0.018, 0.022, 0.08, 8), coat, { y: 0.04 });
    p.add(new THREE.SphereGeometry(0.015, 8, 6), "#e8c4a0", { y: 0.095 });
    return p.merge();
  }
  const COATS = ["#e0453a", "#3a7fd0", "#f2c23a", "#4caf6a", "#9a5bc4", "#f4f0e4"];
  const bikeMeshes = COATS.map((c) => { const m = new THREE.InstancedMesh(cyclistGeo(c), vcMat, 80); m.count = 0; m.frustumCulled = false; m.castShadow = true; carGroup.add(m); return m; });
  const strollMeshes = COATS.map((c) => { const m = new THREE.InstancedMesh(personGeo(c), vcMat, 90); m.count = 0; m.frustumCulled = false; m.castShadow = true; carGroup.add(m); return m; });
  let bikes = [], strollers = [], peopleKey = "";
  function placePeople() {
    const tl = trafficLevels(st);
    const key = `${tl.at}|${st.roadCount ?? 0}`;
    if (key === peopleKey) return;
    peopleKey = key;
    const peakBike = (i) => Math.min(1, (tl.bike(i) * RUSH_MAX) / tl.rush);
    const rnd = (n) => { const x = Math.sin(n * 91.7 + tl.at * 0.021) * 43758.5453; return x - Math.floor(x); };
    // cyclists: runs of street (car-free ones too) with their share of bike trips
    const street = (x, y) => x >= 0 && y >= 0 && x < W && y < H && drivable(st, idx(x, y)) && !surfaceStop(x, y);
    const runs = [];
    for (const h of [true, false]) {
      const A = h ? H : W, B = h ? W : H;
      for (let c = 0; c < A; c++) {
        let a = 0;
        while (a < B) {
          const ok = (k) => (h ? street(k, c) : street(c, k));
          if (!ok(a)) { a++; continue; }
          let b = a;
          while (b + 1 < B && ok(b + 1)) b++;
          if (b > a) { let s = 0; for (let k = a; k <= b; k++) s += peakBike(h ? idx(k, c) : idx(c, k)); runs.push({ h, c, a, b, sum: s }); }
          a = b + 1;
        }
      }
    }
    const want = runs.reduce((s, r) => s + r.sum * 2.4, 0), scale = want > MAX_BIKES ? MAX_BIKES / want : 1;
    // cyclists already riding keep riding; only the number on each street changes
    const freshB = !bikes.length;
    const oldB = new Map();
    for (const b of bikes) { const k = `${b.run.h}|${b.run.c}|${b.run.a}|${b.run.b}`; (oldB.get(k) ?? oldB.set(k, []).get(k)).push(b); }
    const keptB = new Set(), nextB = [];
    let n = 0;
    for (const r of runs) {
      const loop = loopLen(r, 0.22);
      const count = Math.min(Math.floor(loop / 0.3), Math.round(r.sum * 2.4 * scale + rnd(n++) * 0.6 - 0.3));
      const mine = (oldB.get(`${r.h}|${r.c}|${r.a}|${r.b}`) ?? []).sort((a, b) => (a.shown ? 1 : 0) - (b.shown ? 1 : 0));
      const list = mine.slice(Math.max(0, mine.length - Math.max(0, count)));
      const pace = list[0]?.vmax ?? 0.5 + rnd(n++) * 0.25;
      while (list.length < count) {
        let s0 = rnd(n++) * loop;
        if (list.length) {
          const ss = list.map((c) => c.s).sort((a, b) => a - b);
          let gap = -1;
          for (let k = 0; k < ss.length; k++) { const g = ((ss[(k + 1) % ss.length] - ss[k] + loop) % loop) || loop; if (g > gap) { gap = g; s0 = (ss[k] + g / 2) % loop; } }
        }
        list.push({ run: r, phase: s0 / loop, s: s0, loop, v: freshB ? pace : 0, vmax: pace, need: rnd(n++), seed: Math.floor(rnd(n++) * 1e9), mesh: bikeMeshes[Math.floor(rnd(n++) * bikeMeshes.length)], shown: freshB ? undefined : false });
      }
      for (const b of list) { b.run = r; b.loop = loop; b.s %= loop; keptB.add(b); nextB.push(b); }
    }
    for (const b of bikes) if (!keptB.has(b)) { leaveCrossing(b); b.gone = true; }
    bikes = nextB;
    // strollers on car-free streets, placed for a busy afternoon; the hour decides how many are out
    const busy = 2.4;
    strollers = [];
    for (let i = 0; i < W * H && strollers.length < MAX_STROLL; i++) {
      if (st.streetRule?.[i] !== 2 || !isOpenDistrict(st, st.grid[i])) continue;
      const count = Math.round(busy + rnd(n++) * 1.2 - 0.4);
      for (let k = 0; k < count; k++) strollers.push({ need: rnd(n++), x: i % W, y: (i / W) | 0, ox: (rnd(n++) - 0.5) * 0.6, oy: (rnd(n++) - 0.5) * 0.6, phase: rnd(n++) * 6.28, r: 0.1 + rnd(n++) * 0.14, sp: 0.15 + rnd(n++) * 0.15, mesh: strollMeshes[Math.floor(rnd(n++) * strollMeshes.length)] });
    }
  }
  const pDummy = new THREE.Object3D();
  // ---- click a car, cyclist or waiting rider: who are they, and where are they going?
  let picked = null; // { kind, ref } — the one we're showing, followed by a marker
  const pickMarker = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 12).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: "#f2c23a", fog: false, depthTest: false }));
  pickMarker.renderOrder = 10;
  pickMarker.visible = false;
  scene.add(pickMarker);
  const pickTmp = new THREE.Vector3();
  /** Where a car, cyclist or rider is in the world right now (or null if it's out of sight). */
  function unitWorld(u) {
    if (!u) return null;
    if (u.kind === "rider") {
      const s = st.stations.find((q) => q.id === u.ref.sid);
      if (!s || !s.waiting.includes(u.ref.p)) return null;
      const k = riderAt.findIndex((q) => q && q.p === u.ref.p);
      if (k < 0 || k >= people.count) { const [x, z] = toWorld(s.x, s.y); return pickTmp.set(x, LAND_TOP + 0.1, z); }
      people.getMatrixAt(k, pickM); return pickTmp.setFromMatrixPosition(pickM);
    }
    const c = u.ref;
    if (!c.shown || c.gone) return null;
    const q = runPose(c.run, c.s / c.loop, 0, 1, u.kind === "bike" ? BIKE_LANE : CAR_LANE, drivesRight(st) ? 1 : -1, 0, u.kind === "bike" ? 0.22 : 0.3);
    const [x, z] = toWorld(q.gx, q.gy);
    return pickTmp.set(x, LAND_TOP, z);
  }
  const pickM = new THREE.Matrix4();
  /** The car, cyclist or rider nearest the pointer on screen, within a finger's width. */
  function pickUnit(clientX, clientY, radius = 16) {
    const r = canvas.getBoundingClientRect();
    let best = null, bd = radius;
    const test = (u, wx, wy, wz) => {
      v3.set(wx, wy + 0.08, wz).project(camera);
      if (v3.z > 1 || v3.z < -1) return;
      const d = Math.hypot(((v3.x + 1) / 2) * r.width + r.left - clientX, ((1 - v3.y) / 2) * r.height + r.top - clientY);
      if (d < bd) { bd = d; best = u; }
    };
    const side = drivesRight(st) ? 1 : -1;
    for (const c of cars) if (c.shown && !c.gone) { const q = runPose(c.run, c.s / c.loop, 0, 1, CAR_LANE, side, 0, 0.3); const [x, z] = toWorld(q.gx, q.gy); test({ kind: "car", ref: c }, x, LAND_TOP, z); }
    for (const b of bikes) if (b.shown && !b.gone) { const q = runPose(b.run, b.s / b.loop, 0, 1, BIKE_LANE, side, 0, 0.22); const [x, z] = toWorld(q.gx, q.gy); test({ kind: "bike", ref: b }, x, LAND_TOP, z); }
    for (let k = 0; k < people.count; k++) { if (!riderAt[k]) continue; people.getMatrixAt(k, pickM); pickTmp.setFromMatrixPosition(pickM); test({ kind: "rider", ref: riderAt[k] }, pickTmp.x, pickTmp.y, pickTmp.z); }
    if (!best) return null;
    const w = unitWorld(best);
    const gx = w ? w.x + W / 2 - 0.5 : 0, gy = w ? w.z + H / 2 - 0.5 : 0;
    const goods = best.kind === "car" && ["wagon", "delivery", "lorry", "van"].includes(best.ref.kind.type);
    return { ...best, kind: goods ? "goods" : best.kind, gx, gy, seed: best.kind === "rider" ? (best.ref.p.hue * 7919 + Math.round(best.ref.p.t0 * 10)) : best.ref.seed, type: best.ref.kind?.type ?? null };
  }
  function selectUnit(u) { picked = u; pickMarker.visible = !!u; }
  function updatePickMarker(t) {
    if (!picked) return;
    const w = unitWorld(picked.kind === "goods" ? { ...picked, kind: "car" } : picked);
    if (!w) { pickMarker.visible = false; return; }
    pickMarker.visible = true;
    pickMarker.position.set(w.x, w.y + 0.42 + Math.sin(t * 4) * 0.03, w.z);
  }
  /**
   * People at lit junctions: four per junction, one per crossing. They wait on the corner and walk
   * over when the cars on their side stop: across the north and south arms while east-west
   * traffic has green, across the east and west arms while north-south has.
   */
  function crossingPeople(gt) {
    const ctl = allCtl();
    if (!streetLife) return;
    zebraPeople(gt);
    const half = SIGNAL_CYCLE / 2, walk = half - 1.1;
    let n = 0;
    for (const [key, kind] of Object.entries(ctl)) {
      if (kind === "roundabout") continue;
      const i = Number(key);
      const [wx, wz] = toWorld(i % W, (i / W) | 0);
      const tt0 = st.t + (i % 7) * 1.3, c = Math.floor(tt0 / SIGNAL_CYCLE), tt = tt0 - c * SIGNAL_CYCLE;
      const end = (cyc) => ((cyc + i) % 2 ? -0.46 : 0.46);
      for (let k = 0; k < 4; k++) {
        const m = strollMeshes[(i + k) % strollMeshes.length];
        if (m.count >= m.instanceMatrix.count) continue;
        const across = k < 2; // 0, 1: crossing the north and south arms (walking east-west)
        const side = k % 2 ? 1 : -1;
        let u;
        if (across) u = tt < walk ? end(c - 1) + (end(c) - end(c - 1)) * (tt / walk) : end(c);
        else u = tt < half ? end(c - 1) : tt < half + walk ? end(c - 1) + (end(c) - end(c - 1)) * ((tt - half) / walk) : end(c);
        const moving = across ? tt < walk : tt >= half && tt < half + walk;
        const x = across ? wx + u : wx + side * 0.46, z = across ? wz + side * 0.46 : wz + u;
        const dir = Math.sign(end(c) - end(c - 1));
        pDummy.position.set(x, LAND_TOP + (moving ? Math.abs(Math.sin(gt * 9 + k)) * 0.008 : 0), z);
        pDummy.rotation.set(0, across ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? -Math.PI / 2 : Math.PI / 2), 0);
        pDummy.scale.setScalar(1.5);
        pDummy.updateMatrix();
        m.setMatrixAt(m.count++, pDummy.matrix);
        n++;
      }
      if (n > 160) break;
    }
  }
  function updateBikesAndPeople() {
    if (!st) return;
    placePeople();
    for (const m of bikeMeshes) m.count = 0;
    for (const m of strollMeshes) m.count = 0;
    const gt = st.t, side = drivesRight(st) ? 1 : -1;
    const hour = (((st.t / (GAME_HOUR * 24)) * 24 + 6) % 24);
    const bikeVis = Math.min(1, trafficLevels(st).rush / RUSH_MAX) * streetLife;
    const tNow = st.t + (interp.alpha < 1 ? interp.alpha * 0.05 : 0);
    const dtB = Math.max(0, Math.min(0.25, tNow - (lastBikeT ?? tNow)));
    lastBikeT = tNow;
    stepStream(bikes, dtB, BIKE_LANE, 0.22, 0.3, 0.42, side, 1.0);
    const strollVis = (hour >= 9 && hour < 21 ? 1 : hour >= 7 && hour < 23 ? 0.5 : 0.12) * streetLife;
    for (const b of bikes) {
      const m = b.mesh;
      if (m.count >= m.instanceMatrix.count) continue;
      const q = roundIsland(runPose(b.run, b.s / b.loop, 0, 1, BIKE_LANE, side, 0, 0.22), 0.4);
      const want = b.need <= bikeVis;
      if (b.shown === undefined || (want !== b.shown && q.turn && !(want && b.clear === false))) b.shown = want;
      if (!b.shown) continue;
      const [wx, wz] = toWorld(q.gx, q.gy);
      pDummy.position.set(wx, LAND_TOP, wz);
      pDummy.rotation.set(0, q.rot, 0);
      pDummy.scale.setScalar(1.9);
      pDummy.updateMatrix();
      m.setMatrixAt(m.count++, pDummy.matrix);
    }
    for (const p of strollers) {
      if (p.need > strollVis) continue;
      const m = p.mesh;
      if (m.count >= m.instanceMatrix.count) continue;
      const a = p.phase + gt * p.sp;
      const [wx, wz] = toWorld(p.x + p.ox * 0.5 + Math.cos(a) * p.r, p.y + p.oy * 0.5 + Math.sin(a * 0.8) * p.r);
      pDummy.position.set(wx, LAND_TOP + Math.abs(Math.sin(gt * 6 + p.phase)) * 0.006, wz);
      pDummy.rotation.set(0, -a, 0);
      pDummy.scale.setScalar(1.5);
      pDummy.updateMatrix();
      m.setMatrixAt(m.count++, pDummy.matrix);
    }
    crossingPeople(gt);
    for (const m of bikeMeshes) m.instanceMatrix.needsUpdate = true;
    for (const m of strollMeshes) m.instanceMatrix.needsUpdate = true;
  }

  const stationPops = new Map(); // station group id -> when it was upgraded (for the grow animation)
  function popStation(id) { stationPops.set(id, performance.now()); }

  /** A plot beside an underground station's street tile for its entrance: {x, y, dx, dy} towards the street. */
  function entranceSpot(s) {
    let best = null;
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const x = s.x + dx, y = s.y + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = idx(x, y);
      if (st.grid[i] === "~" || st.zone[i] === ZONE.STREET || st.landmark[i] >= 0 || stationAt(st, x, y) || surface(i) || !isOpenDistrict(st, st.grid[i])) continue;
      if (st.places?.some((q) => q.i === i) || festTiles.has(i)) continue;
      // a park or courtyard beside the street is the nicest place for it
      const green = st.zone[i] === ZONE.PARK || st.zone[i] === ZONE.YARD || DISTRICTS[st.grid[i]]?.kind === "park";
      if (green) return { x, y, dx: -dx, dy: -dy };
      best ??= { x, y, dx: -dx, dy: -dy };
    }
    if (best) return best;
    // under a junction the sides are all street: try the plots on the corners
    for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = s.x + dx, y = s.y + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = idx(x, y);
      if (st.grid[i] === "~" || st.zone[i] === ZONE.STREET || st.landmark[i] >= 0 || stationAt(st, x, y) || surface(i) || !isOpenDistrict(st, st.grid[i])) continue;
      if (st.places?.some((q) => q.i === i) || festTiles.has(i)) continue;
      return { x, y, dx: -dx, dy: -dy, corner: true };
    }
    return null;
  }
  let nextEntrances = new Set();
  function buildStations() {
    nextEntrances = new Set();
    entranceAt.clear();
    if (stationGroup) world.remove(stationGroup);
    stationGroup = new THREE.Group();
    for (const s of st.stations) {
      const i = idx(s.x, s.y);
      const [wx, wz] = toWorld(s.x, s.y);
      const m = st.track[i] & 15;
      const vertical = (m & (N | S)) && !(m & (E | WEST));
      const corner = !s.under ? cornerOf(m) : null;
      const head = st.stations.find((q) => q.id === (s.group ?? s.id)) ?? s;
      const tier = head.id === st.central ? 2 : head.tier ?? 0; // Centralen always gets the grand hall
      if (s.airport) { stationGroup.add(airportModel(s)); continue; }
      if (s.bus) { stationGroup.add(busStopModel(s)); continue; }
      if (s.ferry) { stationGroup.add(pierModel(s)); continue; }
      const kind = DISTRICTS[st.grid[i]]?.kind ?? "city";
      const g = new THREE.Group();
      g.userData.sid = head.id;
      const addTier = (t) => {
        g.add(new THREE.Mesh(t.geo, vcMat));
        if (t.glass) { const gl = new THREE.Mesh(t.glass, glassMat((STATION_STYLE[kind] ?? STATION_STYLE.city).glass)); gl.renderOrder = 2; g.add(gl); }
      };
      if (corner !== null) {
        g.add(new THREE.Mesh(curvePlatformGeo, vcMat), glowPoints([[0.05, 0.4, -0.05]], stationGlowMat));
        if (tier) { addTier(curveTier(tier, kind)); g.add(glowPoints([[-0.2, 0.4, -0.3], [0.3, 0.4, 0.2], [0.3, 0.25, -0.3]], stationGlowMat)); }
        g.position.set(wx, LAND_TOP, wz);
        g.rotation.y = corner;
      } else if (s.under) {
        // an underground station's way in, to suit where it is. Under a street it goes beside it:
        // a kiosk on the grass if that's a park, a doorway in the house if it's a town house (the
        // way many T-bana entrances are), else a little square with an entrance building. An
        // upgraded station gets its own hall on a square. Off the street, on its own tile.
        const spot = st.zone[i] === ZONE.STREET ? entranceSpot(s) : null;
        const si = spot ? idx(spot.x, spot.y) : -1;
        const green = !!spot && (st.zone[si] === ZONE.PARK || st.zone[si] === ZONE.YARD || DISTRICTS[st.grid[si]]?.kind === "park");
        const inHouse = !!spot && !spot.corner && !green && !tier && st.zone[si] === ZONE.LOT && st.level[si] > 0 && URBAN_KINDS.has(DISTRICTS[st.grid[si]]?.kind);
        if (inHouse) {
          const [ex, ez] = toWorld(spot.x, spot.y);
          g.add(new THREE.Mesh(portalGeo, vcMat), glowPoints([[0, 0.215, 0.04], [0, 0.34, 0.13]], stationGlowMat));
          g.position.set(ex + spot.dx * 0.48, LAND_TOP, ez + spot.dy * 0.48); // on the house front
          g.rotation.y = Math.atan2(spot.dx, spot.dy); // the doorway (the model's +z) towards the street
          entranceAt.set(head.id, [ex + spot.dx * 0.62, ez + spot.dy * 0.62]);
        } else {
          g.add(new THREE.Mesh(kioskGeo, vcMat), glowPoints([[0.3, 0.92, 0], [0, 0.3, 0.2]], stationGlowMat));
          if (tier) { addTier(kioskTier(tier, kind)); g.add(glowPoints([[-0.3, 0.3, 0.2], [0.2, 0.38, 0.2]], stationGlowMat)); }
          g.position.set(wx, LAND_TOP, wz);
          g.rotation.y = vertical ? 0 : Math.PI / 2;
          if (spot) {
            const [ex, ez] = toWorld(spot.x, spot.y);
            nextEntrances.add(si);
            // a kiosk on the grass with a path to the street, or a paved square
            if (green) g.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.36).translate(0, 0.006, 0.32), plainMat("#cfc6b4")));
            else g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.012, 1).translate(0, 0.006, 0), plainMat("#cfc6b4")));
            g.position.set(ex, LAND_TOP, ez);
            g.rotation.y = Math.atan2(spot.dx, spot.dy); // the door (the model's +z) towards the street
            entranceAt.set(head.id, [ex + spot.dx * 0.32, ez + spot.dy * 0.32]);
          } else if (st.zone[i] === ZONE.STREET) {
            // nowhere beside it: a small entrance in the corner of the tile, outside every lane
            // (on a junction's corner, or on the pavement edge of a plain street)
            const junction = isStreetJunction(st, i);
            const side = junction ? [0.44, 0.44] : vertical ? [0.45, 0] : [0, 0.45];
            g.position.set(wx + side[0], LAND_TOP, wz + side[1]);
            g.rotation.y = Math.atan2(-side[0], -side[1]);
            g.scale.setScalar(junction ? 0.38 : 0.5);
            entranceAt.set(head.id, [wx + side[0] * 0.8, wz + side[1] * 0.8]);
          }
        }
      } else {
        g.add(new THREE.Mesh(platformGeo, vcMat), glowPoints([[-0.25, 0.4, -0.44], [0.25, 0.4, -0.44], [-0.25, 0.4, 0.44], [0.25, 0.4, 0.44]], stationGlowMat));
        if (tier) {
          addTier(straightTier(tier, kind));
          g.add(glowPoints([[-0.45, 0.42, -0.44], [0.45, 0.42, -0.44], [-0.45, 0.42, 0.44], [0.45, 0.42, 0.44], ...(tier >= 2 ? [[0, 0.62, 0], [-0.3, 0.6, 0], [0.3, 0.6, 0]] : [])], stationGlowMat));
        }
        const lines = st.lines.filter((l) => l.stations.includes(s.id));
        lines.slice(0, 4).forEach((l, k) => {
          for (const side of [-1, 1]) {
            const band = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.018, 0.012), plainMat(l.color));
            band.position.set(0, (tier ? 0.425 : 0.405) - k * 0.02, side * (tier ? 0.555 : 0.53));
            g.add(band);
          }
        });
        g.position.set(wx, LAND_TOP, wz);
        if (vertical) g.rotation.y = Math.PI / 2;
      }
      g.traverse((o) => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });
      stationGroup.add(g);
    }
    buildDepots();
    stationGroup.add(busRoutes());
    world.add(stationGroup);
    // plots that became (or stopped being) entrance squares: put the houses right
    const changed = nextEntrances.size !== entranceTiles.size || [...nextEntrances].some((i) => !entranceTiles.has(i));
    if (changed) { entranceTiles.clear(); for (const i of nextEntrances) entranceTiles.add(i); if (st) buildBuildings(); }
    if (st) buildTrafficControls(); // zebras by the stops follow the stops
  }
  /** Upgraded stations grow up out of the ground with a little bounce. */
  function animateStationPops(now) {
    if (!stationPops.size || !stationGroup) return;
    for (const g of stationGroup.children) {
      const t0 = stationPops.get(g.userData.sid);
      if (t0 == null) continue;
      const k = Math.min(1, (now - t0) / 900);
      const e = k < 1 ? 1 - Math.pow(1 - k, 3) * Math.cos(k * 5) : 1;
      g.scale.set(1, Math.max(0.05, e), 1);
    }
    for (const [id, t0] of stationPops) if (now - t0 > 900) stationPops.delete(id);
  }

  // ---------------------------------------------------------------- vehicles
  const sectionCache = new Map();
  const ends = (cab) => (cab === 2 ? [1, -1] : cab ? [cab] : []);
  const DARK = "#2a2f33", STEEL = "#3b4248", CHROME = "#c9ced2", RUBBER = "#151719", TAIL = "#c4262c";
  const tint = (hex, toward, k) => "#" + new THREE.Color(hex).lerp(new THREE.Color(toward), k).getHexString();
  const shade = (hex, k) => tint(hex, "#000000", 1 - k);
  const wheelGeo = (r, t, seg = 14) => new THREE.CylinderGeometry(r, r, t, seg).rotateX(Math.PI / 2);
  const Box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

  function headlight(p, x, y, z, r = 0.017) {
    p.add(new THREE.SphereGeometry(r, 10, 8), "#fff4c2", { x, y, z });
  }
  // ---- the body's cross-section: straight sides, a small radius at the bottom and soft
  // rounded shoulders up to the roof. Bodies, noses and gangways all follow it, so they meet.
  const SHOULDER = { vintage: [0.1, 0.08], rounded: [0.36, 0.22], equipment: [0.27, 0.15], flat: [0.2, 0.11], clerestory: [0.1, 0.08] };
  // how much a nose narrows towards its tip, seen from above (0 = not at all)
  const TAPER = { bonnet: 0.45, pointed: 0.42, wedge: 0.46, bullet: 0.4, round: 0.34, pcc: 0.36, slope: 0.2, flat: 0.2, loco: 0.16, vintage: 0.1 };
  function bodyForm(S, inset = 0) {
    const f = S.floor + inset, h = S.height - 2 * inset, top = f + h, wd = S.wd - 2 * inset;
    const [kz, ky] = SHOULDER[S.nose === "vintage" ? "vintage" : S.roof] ?? SHOULDER.equipment;
    const rz = wd * kz, ry = Math.min(h * ky, 0.09), rb = Math.min(0.016, h * 0.06);
    const hw = (y) => {
      if (y <= f) return wd / 2 - rb;
      if (y < f + rb) { const d = f + rb - y; return wd / 2 - rb + Math.sqrt(Math.max(0, rb * rb - d * d)); }
      if (y <= top - ry) return wd / 2;
      if (y >= top) return wd / 2 - rz;
      const t = (y - (top - ry)) / ry;
      return wd / 2 - rz + rz * Math.sqrt(Math.max(0, 1 - t * t));
    };
    return { f, h, top, wd, rz, ry, rb, hw };
  }
  /** The cross-section as a closed outline, with extra corners at the given heights (so paint lines are crisp). */
  function crossShape(B, cuts = []) {
    const ys = new Set([B.f, B.top]);
    for (let i = 1; i <= 3; i++) ys.add(B.f + B.rb * (1 - Math.cos((i / 3) * (Math.PI / 2))));
    for (let i = 0; i < 8; i++) ys.add(B.top - B.ry + B.ry * Math.sin((i / 8) * (Math.PI / 2)));
    for (const y of cuts) if (y > B.f + 0.002 && y < B.top - 0.002) ys.add(y);
    const sorted = [...ys].sort((a, b) => a - b);
    const pts = [...sorted.map((y) => new THREE.Vector2(B.hw(y), y)), ...sorted.reverse().map((y) => new THREE.Vector2(-B.hw(y), y))];
    return new THREE.Shape(pts);
  }
  /** Give each triangle one colour, picked from its centre height, distance from the middle and position along. */
  function paintFaces(geo, pick) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const pos = g.attributes.position, arr = new Float32Array(pos.count * 3), cc = new THREE.Color();
    for (let i = 0; i < pos.count; i += 3) {
      const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3, z = Math.abs(pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
      const ys = [pos.getY(i), pos.getY(i + 1), pos.getY(i + 2)];
      cc.set(pick(y, z, (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3, Math.min(...ys), Math.max(...ys)));
      for (let k = 0; k < 3; k++) { arr[(i + k) * 3] = cc.r; arr[(i + k) * 3 + 1] = cc.g; arr[(i + k) * 3 + 2] = cc.b; }
    }
    g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    for (const a of ["uv", "uv1"]) if (g.attributes[a]) g.deleteAttribute(a);
    return g;
  }
  /**
   * Cut every triangle along the given heights. Afterwards no triangle crosses a paint line,
   * so colouring each one by its centre gives clean, straight edges.
   */
  function sliceAtY(geo, ys) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const P = g.attributes.position, N = g.attributes.normal;
    const cuts = [...new Set(ys)].sort((a, b) => a - b);
    const pos = [], nor = [];
    const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    const clip = (poly, c, below) => {
      const out = [];
      for (let i = 0; i < poly.length; i++) {
        const A = poly[i], B = poly[(i + 1) % poly.length];
        const ina = below ? A.p[1] <= c : A.p[1] >= c, inb = below ? B.p[1] <= c : B.p[1] >= c;
        if (ina) out.push(A);
        if (ina !== inb) { const t = (c - A.p[1]) / (B.p[1] - A.p[1]); out.push({ p: mix(A.p, B.p, t), n: mix(A.n, B.n, t) }); }
      }
      return out;
    };
    for (let i = 0; i < P.count; i += 3) {
      let polys = [[0, 1, 2].map((k) => ({ p: [P.getX(i + k), P.getY(i + k), P.getZ(i + k)], n: N ? [N.getX(i + k), N.getY(i + k), N.getZ(i + k)] : [0, 1, 0] }))];
      for (const c of cuts) {
        const next = [];
        for (const poly of polys) {
          let lo = Infinity, hi = -Infinity;
          for (const v of poly) { lo = Math.min(lo, v.p[1]); hi = Math.max(hi, v.p[1]); }
          if (hi <= c + 1e-6 || lo >= c - 1e-6) { next.push(poly); continue; }
          const a = clip(poly, c, true), b = clip(poly, c, false);
          if (a.length >= 3) next.push(a);
          if (b.length >= 3) next.push(b);
        }
        polys = next;
      }
      for (const poly of polys) for (let k = 1; k + 1 < poly.length; k++) for (const v of [poly[0], poly[k], poly[k + 1]]) { pos.push(...v.p); nor.push(...v.n); }
    }
    const r = new THREE.BufferGeometry();
    r.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    r.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    return r;
  }
  /** A length of body along x, centred, with softly rounded ends. */
  function bodyGeo(S, len, cuts, pick, scale = 1) {
    const bs = 0.008;
    const B = bodyForm(S, bs);
    const g = new THREE.ExtrudeGeometry(crossShape(B, cuts), { depth: Math.max(0.01, len - 2 * bs), bevelEnabled: true, bevelThickness: bs, bevelSize: bs, bevelSegments: 2 });
    g.translate(0, 0, -Math.max(0.01, len - 2 * bs) / 2);
    g.rotateY(Math.PI / 2);
    if (scale !== 1) { const cy = S.floor + S.height / 2; g.translate(0, -cy, 0); g.scale(1, scale, scale); g.translate(0, cy, 0); }
    return paintFaces(cuts.length ? sliceAtY(g, cuts) : g, pick);
  }
  /**
   * Extrude a nose outline across the body and point it out of the end `e` (+1 / -1). Its
   * width follows the body's rounded cross-section and narrows towards the tip.
   */
  function noseGeo(profile, S, pick, e, len, cuts = [], zcuts = []) {
    const B = bodyForm(S), n = S.noseLen, T = TAPER[S.nose] ?? 0.2;
    // extra corners in the outline where the paint changes (windscreen edges), so they come out crisp
    const pts = [];
    for (let i = 0; i < profile.length; i++) {
      pts.push(profile[i]);
      const [u0, y0] = profile[i], [u1, y1] = profile[i + 1] ?? profile[i];
      const mids = cuts.filter((y) => (y - y0) * (y - y1) < 0).sort((a, b) => (y1 > y0 ? a - b : b - a));
      for (const y of mids) pts.push([u0 + ((u1 - u0) * (y - y0)) / (y1 - y0), y]);
    }
    const shape = new THREE.Shape(pts.map(([u, y]) => new THREE.Vector2(u, y)));
    const bt = 0.012, depth = S.wd * 0.9;
    const N = 30;
    const g = new THREE.ExtrudeGeometry(shape, { depth, steps: N, bevelEnabled: true, bevelThickness: bt, bevelSize: 0.012, bevelSegments: 3, curveSegments: 6 });
    g.translate(0, 0, -depth / 2);
    // slide the nearest row of vertices across the width onto each side edge of the paint
    // (windscreen, LED strips, sign), so those edges come out straight instead of stepped
    const rowAt = (k) => (-depth / 2 + (k * depth) / N) / (depth / 2 + bt);
    const ctrl = [[0, 0]];
    let last = N / 2;
    for (const b of [...new Set(zcuts)].map((c) => c / 0.985).filter((c) => c > 0 && c < rowAt(N) - 0.02).sort((a, b) => a - b)) {
      let k = Math.max(last + 1, Math.round(((b * (depth / 2 + bt) + depth / 2) * N) / depth));
      if (k >= N) break;
      ctrl.push([rowAt(k), b]);
      last = k;
    }
    ctrl.push([rowAt(N), rowAt(N)], [1.0001, 1.0001]);
    const remap = (a) => { for (let i = 1; i < ctrl.length; i++) if (a <= ctrl[i][0]) { const [x0, y0] = ctrl[i - 1], [x1, y1] = ctrl[i]; return y0 + ((a - x0) * (y1 - y0)) / (x1 - x0); } return a; };
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = Math.max(0, pos.getX(i)), y = pos.getY(i);
      const k = Math.min(1, u / Math.max(0.01, n));
      const zn = pos.getZ(i) / (depth / 2 + bt);
      pos.setZ(i, Math.sign(zn) * remap(Math.abs(zn)) * B.hw(y) * (1 - T * k * k) * 0.985);
    }
    g.computeVertexNormals();
    const out = paintFaces(sliceAtY(g, cuts), pick);
    if (e < 0) out.rotateY(Math.PI);
    out.translate(e * (len / 2 - 0.01), 0, 0);
    return out;
  }
  /** Half-width of the nose at height y, u out from the body end. */
  const noseHalf = (S, y, u) => { const k = Math.min(1, Math.max(0, u) / Math.max(0.01, S.noseLen)); return bodyForm(S).hw(y) * (1 - (TAPER[S.nose] ?? 0.2) * k * k); };
  /** A thin bar from (ax, ay) to (bx, by) along the side of the vehicle, at depth z. */
  function rod(p, ax, ay, bx, by, z, t, color) {
    p.add(Box(Math.hypot(bx - ax, by - ay), t, t), color, { x: (ax + bx) / 2, y: (ay + by) / 2, z, rz: Math.atan2(by - ay, bx - ax) });
  }
  /** Single-arm pantograph on four insulators, raised to the wire or folded down. */
  function pantograph(p, x0, roofY, wd, raised = true) {
    for (const dx of [-0.05, 0.05]) for (const dz of [-0.04, 0.04]) p.add(new THREE.CylinderGeometry(0.008, 0.011, 0.024, 6), "#d9d2c3", { x: x0 + dx, y: roofY + 0.012, z: dz });
    p.add(Box(0.13, 0.01, 0.1), STEEL, { x: x0, y: roofY + 0.029 });
    const y0 = roofY + 0.036;
    const knee = raised ? [x0 + 0.1, y0 + 0.075] : [x0 + 0.12, y0 + 0.02];
    const head = raised ? [x0 + 0.005, y0 + 0.165] : [x0 - 0.015, y0 + 0.03];
    for (const z of [-0.022, 0.022]) rod(p, x0 - 0.045, y0, knee[0], knee[1], z, 0.009, STEEL);
    for (const z of [-0.012, 0.012]) rod(p, knee[0], knee[1], head[0], head[1], z, 0.007, STEEL);
    rod(p, x0 - 0.02, y0 + 0.004, knee[0] - 0.03, knee[1] - 0.016, 0.034, 0.005, "#6d7378"); // lifting spring
    p.add(Box(0.028, 0.01, wd * 0.7), "#4a5157", { x: head[0], y: head[1] + 0.004 });
    p.add(Box(0.012, 0.006, wd * 0.66), "#b9824a", { x: head[0], y: head[1] + 0.011 }); // contact strip
    for (const sg of [-1, 1]) p.add(Box(0.01, 0.008, 0.055), "#4a5157", { x: head[0], y: head[1] - 0.008, z: sg * (wd * 0.35 + 0.022), rx: sg * 0.7 }); // horns
  }

  /**
   * Geometry for one section of a vehicle, shaped after the real one, in its own livery.
   * tail: this is the back end of the whole vehicle (rear lights, and a bus's rear window).
   */
  function sectionGeo(model, sec, lineColor, tail = false) {
    const key = `${model.id}|${sec.len}|${sec.cab ?? 0}|${sec.panto ? 1 : 0}|${sec.short ? 1 : 0}|${sec.role ?? ""}|${tail ? 1 : 0}|${lineColor}`;
    if (sectionCache.has(key)) return sectionCache.get(key);
    const S = { ...model.shape, ...(sec.shape ?? {}) }, c = { ...model.colors, ...(sec.colors ?? {}) }, len = sec.len;
    const f = S.floor, h = S.height, top = f + h, wd = S.wd;
    const beltY = f + h * (S.belt ?? 1);
    const bus = model.kind === "bus", loco = sec.role === "loco", vintage = S.nose === "vintage";
    const p = parts();
    const glass = parts(); // window glass, in a layer that lights up at night
    const list = [];
    const lamps = [], tails = [];
    const prof = noseProfile(S);
    // x of the nose surface at height y on end e, pushed out a little
    const endX = (e, y, out = 0) => e * (len / 2 - 0.01 + noseReach(prof, y) + out);

    // ---- running gear
    const railBogie = (x, span = 0.1) => {
      const rubber = S.bogies === "rubber";
      const wr = rubber ? 0.04 : 0.033;
      for (const dx of [-span / 2, span / 2]) {
        for (const sg of [-1, 1]) {
          p.add(wheelGeo(wr, rubber ? 0.03 : 0.014), rubber ? RUBBER : "#3f4448", { x: x + dx, y: wr, z: sg * wd * 0.31 });
          if (rubber) p.add(wheelGeo(0.03, 0.01), "#8b9196", { x: x + dx, y: 0.032, z: sg * wd * 0.2 }); // steel safety wheel
          else p.add(wheelGeo(wr * 0.45, 0.004), "#8b9196", { x: x + dx, y: wr, z: sg * (wd * 0.31 + 0.008) });
        }
        p.add(new THREE.CylinderGeometry(0.007, 0.007, wd * 0.62, 6).rotateX(Math.PI / 2), DARK, { x: x + dx, y: wr });
      }
      for (const sg of [-1, 1]) {
        const z = sg * wd * 0.39;
        p.add(Box(span + 0.08, 0.024, 0.014), DARK, { x, y: wr + 0.012, z }); // side frame
        p.add(Box(span * 0.55, 0.014, 0.014), DARK, { x, y: wr - 0.012, z });
        for (const dx of [-span / 2, span / 2]) {
          p.add(Box(0.03, 0.03, 0.02), "#33383c", { x: x + dx, y: wr, z }); // axle box
          p.add(new THREE.CylinderGeometry(0.009, 0.009, 0.02, 8), "#7a8086", { x: x + dx, y: wr + 0.033, z }); // spring
        }
        if (rubber) p.add(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 10), RUBBER, { x, y: 0.03, z: sg * wd * 0.47 }); // guide wheel
      }
      p.add(Box(0.05, 0.03, wd * 0.8), DARK, { x, y: wr + 0.02 }); // bolster
    };
    if (bus) {
      const tr = 0.045;
      const axles = sec.cab ? [len * (S.nose === "round" || S.nose === "bonnet" ? 0.34 : 0.3), -len * 0.27] : [-len * 0.25];
      for (const ax of axles) {
        // dark wheel arch, then the tyre and a shiny hub in front of it
        p.add(new THREE.CylinderGeometry(tr + 0.013, tr + 0.013, wd + 0.004, 16, 1, false, -Math.PI / 2, Math.PI), "#1b1e21", { x: ax, y: tr, rx: -Math.PI / 2 });
        for (const sg of [-1, 1]) {
          p.add(wheelGeo(tr, 0.03, 16), RUBBER, { x: ax, y: tr, z: sg * (wd / 2 - 0.011) });
          p.add(wheelGeo(tr * 0.58, 0.006), CHROME, { x: ax, y: tr, z: sg * (wd / 2 + 0.005) });
          p.add(wheelGeo(tr * 0.22, 0.01, 8), "#5d646a", { x: ax, y: tr, z: sg * (wd / 2 + 0.007) });
        }
      }
    } else if (S.bogies === "single") railBogie(0, 0.17);
    else if (S.bogies === "visible" || S.bogies === "rubber") {
      if (!sec.short) for (const fx of len > 0.5 ? [-0.32, 0.32] : [0]) railBogie(fx * len, len > 0.7 ? 0.12 : 0.1);
    } else {
      // low floor: a skirt hides the wheels, with just a glimpse of them through it
      p.add(Box(len * 0.97, f + 0.022, wd * 0.95), "#2e3338", { y: (f + 0.022) / 2 + 0.003 });
      if (!sec.short) for (const fx of len > 0.5 ? [-0.3, 0.3] : [0]) for (const dx of [-0.045, 0.045]) for (const sg of [-1, 1]) p.add(wheelGeo(0.026, 0.01), "#1a1d20", { x: fx * len + dx, y: 0.026, z: sg * wd * 0.476 });
    }
    if (!bus && f > 0.04) {
      p.add(Box(len * 0.92, 0.03, wd * 0.8), DARK, { y: f - 0.012 });
      // equipment boxes slung under the floor between the bogies
      if (len > 0.5) for (const fx of [-0.09, 0.09]) p.add(Box(len * 0.12, 0.03, wd * 0.66), "#3a3f44", { x: fx * len, y: f - 0.035 });
    }

    // ---- body: the rounded cross-section, painted in the livery (roof, stripes, upper, lower, sill)
    const B = bodyForm(S);
    const stripes = (S.stripes ?? []).map((sp) => ({ lo: f + h * sp.y, hi: f + h * (sp.y + sp.h), col: colorOf({ colors: c }, sp.color) }));
    if (S.roofBand) stripes.push({ lo: top - 0.035, hi: top, col: S.roofBand });
    const roofLine = top - B.ry * 0.45, sill = f + 0.012;
    const cuts = [beltY, roofLine, sill, ...stripes.flatMap((sp) => [sp.lo, sp.hi])];
    list.push(bodyGeo(S, len, cuts, (y) => {
      if (y > roofLine) return c.roof;
      for (let i = stripes.length - 1; i >= 0; i--) if (y > stripes[i].lo && y < stripes[i].hi) return stripes[i].col;
      if (!bus && y < sill) return shade(c.body, 0.72);
      return y > beltY ? c.upper : c.body;
    }));
    if (sec.dropCentre) {
      // Melbourne W-class: a lower middle section with wide doors
      p.add(Box(len * 0.28, f + 0.02, wd * 0.96), c.door, { y: (f + 0.02) / 2 + 0.02 });
    }

    // ---- windows: a dark surround, the glass, and pillars
    const fm = S.frame ?? 0.012;
    const frameCol = c.frame ?? c.window;
    const pillarCol = fm > 0.02 ? frameCol : c.upper;
    const pane = (x, y, w, hh) => {
      p.add(Box(w + fm, hh + fm, wd + 0.003), frameCol, { x, y });
      glass.add(Box(w, hh, wd + 0.006), "#ffffff", { x, y });
    };
    const band = (y, hh) => {
      const w = len * 0.94;
      pane(0, y, w, hh);
      const nm = Math.max(2, Math.round(w / 0.115));
      for (let k = 1; k < nm; k++) p.add(Box(0.012, hh, wd + 0.008), pillarCol, { x: -w / 2 + (k * w) / nm, y });
    };
    let glassTop = f + h * 0.87, glassBottom = null;
    if (loco) {
      // locomotive or power car: cab windows and doors at the ends, cooling grilles in between
      for (const e of ends(sec.cab)) pane(e * (len / 2 - 0.05), f + h * 0.72, 0.05, h * 0.26);
      const span = len - 0.3, n = Math.max(2, Math.round(span / 0.08));
      for (let k = 0; k < n; k++) {
        const x = -span / 2 + ((k + 0.5) * span) / n, gw = (span / n) * 0.78;
        p.add(Box(gw, h * 0.34, wd + 0.005), shade(c.body, 0.6), { x, y: f + h * 0.66 });
        for (let j = 0; j < 4; j++) p.add(Box(gw, 0.004, wd + 0.008), tint(c.body, "#9aa0a6", 0.45), { x, y: f + h * (0.53 + j * 0.087) });
      }
    } else if (S.windows === "separate") {
      const rows = h > 0.45 ? [0.42, 0.8] : [0.72];
      const wh = h * (rows.length > 1 ? 0.18 : 0.3);
      const n = Math.max(2, Math.round(len / 0.085));
      for (const ry of rows) for (let k = 0; k < n; k++) {
        const x = -len / 2 + ((k + 0.5) * len) / n, ww = (len / n) * 0.7;
        pane(x, f + h * ry, ww, wh);
        if (S.roof === "clerestory") pane(x, f + h * 0.935, ww, h * 0.06); // little top lights
      }
    } else if (S.windows === "double") {
      glassTop = f + h * 0.46; glassBottom = f + h * 0.26;
      band(f + h * 0.36, h * 0.2);
      band(f + h * 0.74, h * 0.2);
    } else if (S.windows === "tall") {
      glassTop = f + h * 0.83; glassBottom = f + h * 0.37;
      band(f + h * 0.6, h * 0.46);
    } else {
      glassTop = f + h * 0.82; glassBottom = f + h * 0.44;
      band(f + h * 0.66, h * 0.32);
    }
    // ---- the SL roundel
    if (S.logo && !sec.short) for (const sg of [-1, 1]) {
      p.add(new THREE.CylinderGeometry(0.034, 0.034, 0.004, 20).rotateX(Math.PI / 2), "#ffffff", { x: -len * 0.15, y: f + h * 0.22, z: sg * (wd / 2 + 0.008) });
      p.add(new THREE.CylinderGeometry(0.025, 0.025, 0.004, 20).rotateX(Math.PI / 2), c.body, { x: -len * 0.15, y: f + h * 0.22, z: sg * (wd / 2 + 0.01) });
    }
    // ---- doors: a frame, two leaves with a seam and windows, and a step on high floors
    const doorH = Math.min(h * 0.82, 0.26);
    const doorW = loco ? 0.04 : bus ? 0.09 : 0.085;
    const doorXs = loco ? ends(sec.cab).map((e) => e * (len / 2 - 0.105)) : (sec.short ? [0.5] : S.doors ?? []).map((fx) => -len / 2 + fx * len);
    const dc = c.door ?? c.stripe;
    // the leaves that slide apart at a stop, over a dark doorway (shown only while open)
    const opening = parts(), leafL = parts(), leafR = parts();
    for (const x of loco ? [] : doorXs) {
      const dy = f + doorH / 2 + 0.005;
      opening.add(Box(doorW, doorH, wd + 0.019), "#262c31", { x, y: dy });
      opening.add(Box(doorW * 0.9, 0.006, wd + 0.02), "#ffe7a8", { x, y: f + doorH - 0.004 }); // the light over the door
      const gLo = glassBottom ? Math.max(f + doorH * 0.3, Math.min(glassBottom, f + doorH * 0.6)) : f + doorH * 0.4, gHi = Math.min(glassTop, f + doorH * 0.94);
      for (const [leaf, sg] of [[leafL, -1], [leafR, 1]]) {
        leaf.add(Box(doorW / 2 - 0.002, doorH, wd + 0.022), dc, { x: x + sg * doorW / 4, y: dy });
        leaf.add(Box(doorW * 0.34, gHi - gLo, wd + 0.026), "#3b5566", { x: x + sg * doorW / 4, y: (gLo + gHi) / 2 });
      }
    }
    for (const x of doorXs) {
      const dy = f + doorH / 2 + 0.005;
      p.add(Box(doorW + 0.014, doorH + 0.01, wd + 0.009), shade(dc, 0.55), { x, y: dy + 0.003 });
      p.add(Box(doorW, doorH, wd + 0.012), dc, { x, y: dy });
      if (!loco) p.add(Box(0.004, doorH, wd + 0.014), shade(dc, 0.5), { x, y: dy });
      const gLo = !loco && glassBottom ? Math.max(f + doorH * 0.3, Math.min(glassBottom, f + doorH * 0.6)) : f + doorH * 0.4, gHi = loco ? f + doorH * 0.88 : Math.min(glassTop, f + doorH * 0.94);
      for (const dx of loco ? [0] : [-doorW * 0.25, doorW * 0.25]) glass.add(Box(loco ? doorW * 0.6 : doorW * 0.36, gHi - gLo, wd + 0.016), "#ffffff", { x: x + dx, y: (gLo + gHi) / 2 });
      if (!bus && f > 0.05) p.add(Box(doorW, 0.01, wd + 0.03), DARK, { x, y: f - 0.004 });
    }

    // ---- roof
    let roofTop;
    if (S.roof === "clerestory") {
      p.add(new RoundedBoxGeometry(sec.cab === 2 ? len + 2 * S.noseLen + 0.01 : len * 1.03, 0.04, wd * 1.08, 2, 0.018), c.roof, { y: top + 0.01 });
      p.add(Box(len * 0.72, 0.035, wd * 0.46), c.roof, { y: top + 0.045 });
      p.add(Box(len * 0.7, 0.016, wd * 0.47), c.window, { y: top + 0.04 });
      roofTop = top + 0.063;
    } else {
      // the body's own rounded top is the roof; equipment sits on its flat middle
      roofTop = top;
      const flatW = Math.max(wd * 0.3, wd - 2 * B.rz);
      if (S.roof === "rounded" && !bus && !sec.short && !loco && len > 0.5) for (const fx of [-0.25, 0.25]) p.add(new RoundedBoxGeometry(0.07, 0.016, Math.min(wd * 0.3, flatW), 2, 0.006), shade(c.roof, 0.85), { x: fx * len, y: roofTop + 0.005 });
      if (S.roof === "equipment" && !sec.short) {
        // air conditioning units (and batteries on an electric bus)
        const units = bus ? [-0.22] : sec.panto ? (len > 0.5 ? [-0.3, 0.3] : []) : len > 0.5 ? [-0.22, 0.22] : len >= 0.3 ? [0] : [];
        const uw = Math.min(0.16, len * 0.3);
        for (const fx of units) {
          p.add(new RoundedBoxGeometry(uw, 0.04, Math.min(wd * 0.6, flatW), 2, 0.016), "#c9cfd4", { x: fx * len, y: roofTop + 0.016 });
          p.add(Box(uw * 0.6, 0.004, Math.min(wd * 0.38, flatW * 0.7)), "#6d757c", { x: fx * len, y: roofTop + 0.037 });
        }
        if (S.battery) p.add(new RoundedBoxGeometry(len * 0.42, 0.034, Math.min(wd * 0.7, flatW), 2, 0.014), "#dfe3e6", { x: len * 0.12, y: roofTop + 0.014 });
        if (S.chargeRail && sec.cab) for (const z of [-0.035, 0.035]) p.add(Box(0.14, 0.008, 0.008), STEEL, { x: len * 0.28, y: roofTop + 0.04, z }); // rails for the charger
      }
    }

    // ---- current collector (and where it touches the wire, for the odd spark)
    let spark = null;
    if (sec.panto && S.collector === "panto") spark = [loco ? -len * 0.28 + 0.005 : 0.005, roofTop + 0.036 + 0.175, 0];
    else if (sec.panto && S.collector === "bow") spark = [0, roofTop + 0.135, 0];
    else if (sec.panto && S.collector === "pole") spark = [-0.36, roofTop + 0.25, 0];
    if (sec.panto && S.collector === "panto") {
      if (loco) { pantograph(p, len * 0.24, roofTop, wd, false); pantograph(p, -len * 0.28, roofTop, wd, true); }
      else pantograph(p, 0, roofTop, wd, true);
    } else if (sec.panto && S.collector === "bow") {
      p.add(Box(0.14, 0.012, wd * 0.5), STEEL, { y: roofTop + 0.006 });
      for (const z of [-wd * 0.22, wd * 0.22]) { rod(p, -0.06, roofTop + 0.01, 0, roofTop + 0.12, z, 0.009, STEEL); rod(p, 0.06, roofTop + 0.01, 0, roofTop + 0.12, z, 0.009, STEEL); }
      p.add(Box(0.03, 0.014, wd * 0.85), STEEL, { y: roofTop + 0.125 });
    } else if (sec.panto && S.collector === "pole") {
      p.add(new THREE.CylinderGeometry(0.03, 0.034, 0.02, 10), STEEL, { y: roofTop + 0.01 });
      p.add(Box(0.08, 0.022, 0.03), "#4a5157", { x: -0.03, y: roofTop + 0.028 }); // spring base
      rod(p, 0, roofTop + 0.03, -0.36, roofTop + 0.23, 0, 0.008, STEEL);
      p.add(wheelGeo(0.014, 0.012, 10), STEEL, { x: -0.36, y: roofTop + 0.235 }); // trolley wheel
    }

    // ---- cab ends
    for (const e of ends(sec.cab)) {
      // windscreen: painted onto the nose from S.ws up to just under the roof
      const from = f + h * (S.ws ?? 0.5), to = top - 0.025;
      const maskCol = vintage ? c.window : c.mask ?? "#1b2730", frac = vintage ? 0.7 : S.ledStrips ? 0.92 : 0.86;
      // LED strips beside the windscreen: white at the front of the train, red at the back
      const leading = sec.cab === 1 || (sec.cab === 2 && e > 0);
      const ledCol = leading ? "#f6f8ff" : TAIL, ledLo = from - 0.025;
      // triangles are cut at every paint line, so a plain test on the centre is exact
      const inside = (y, a, b) => y > a && y < b;
      const decks = bus && h > 0.45, deckLo = f + h * 0.52, deckHi = f + h * 0.6;
      const blunt = ["flat", "vintage", "loco", "slope"].includes(S.nose);
      const signLo = top - 0.055, signHi = top - 0.032; // curved noses get the sign painted on
      const cuts = [from, to, roofLine, ...(S.belt ? [beltY] : []), ...(S.ledStrips ? [ledLo] : []), ...(decks ? [deckLo, deckHi] : []), ...(blunt ? [] : [signLo, signHi])];
      list.push(noseGeo(prof, S, (y, z, u) => {
        const hz = noseHalf(S, y, u);
        if (S.nose === "bonnet" && u > S.noseLen * 0.2) return c.front; // the whole hood in the front colour
        if (S.ledStrips && u > 0.004 && inside(y, ledLo, to) && z > hz * 0.76 && z < hz * 0.9) return ledCol;
        if (!blunt && u > 0.004 && inside(y, signLo, signHi) && z < hz * 0.45) return "#ffb347";
        const screen = u > 0.004 && inside(y, S.ledStrips ? ledLo : from, to) && z < hz * frac;
        const between = decks && inside(y, deckLo, deckHi);
        const pillar = decks && S.windows === "separate" && y > deckHi && z < hz * 0.06;
        if (screen && !between && !pillar) return maskCol;
        if (y > roofLine && (blunt || u < S.noseLen * 0.25)) return c.roof;
        if (S.belt && y > beltY) return c.frontUpper ?? c.upper;
        return c.front;
      }, e, len, cuts, [frac, ...(S.ledStrips ? [0.76, 0.9] : []), ...(blunt ? [] : [0.45]), ...(decks && S.windows === "separate" ? [0.06] : [])]));
      if (S.ledStrips && !leading) for (const sg of [-1, 1]) tails.push([endX(e, (ledLo + to) / 2, 0.02), (ledLo + to) / 2, sg * noseHalf(S, (ledLo + to) / 2, noseReach(prof, (ledLo + to) / 2)) * 0.835]);
      if (S.ledStrips && leading) for (const sg of [-1, 1]) lamps.push([endX(e, (ledLo + to) / 2, 0.02), (ledLo + to) / 2, sg * noseHalf(S, (ledLo + to) / 2, noseReach(prof, (ledLo + to) / 2)) * 0.835]);
      if (vintage) {
        // three-pane front with frames, and a step below the platform
        for (const z of [-wd * 0.24, wd * 0.24]) p.add(Box(0.014, h * 0.28, 0.012), c.upper, { x: e * (len / 2 + S.noseLen + 0.004), y: f + h * 0.7, z });
        p.add(Box(0.06, 0.012, wd * 0.8), DARK, { x: e * (len / 2 + S.noseLen * 0.5), y: f - 0.03 });
      } else {
        // wipers
        const wy = from + 0.03;
        for (const z of [-wd * 0.17, wd * 0.17]) p.add(Box(0.006, 0.05, 0.005), "#15191c", { x: endX(e, wy, 0.016), y: wy, z, rx: z > 0 ? 0.5 : -0.5 });
      }
      // destination display in a dark housing (blunt faces; curved noses have it painted on)
      if (blunt) {
        const dy = top - 0.03;
        const dhw = noseHalf(S, dy, noseReach(prof, dy));
        const lean = Math.max(-0.45, Math.min(0.45, -e * Math.atan((noseReach(prof, dy + 0.018) - noseReach(prof, dy - 0.018)) / 0.036)));
        const out = 0.006 + 0.018 * Math.sin(Math.abs(lean));
        p.add(Box(0.012, 0.036, dhw * 1.05), "#15191c", { x: endX(e, dy, out - 0.003), y: dy, rz: lean });
        p.add(Box(0.012, 0.024, dhw * 0.92), "#ffb347", { x: endX(e, dy, out + 0.001), y: dy, rz: lean });
      }
      // headlights (also remembered for the night-time glow) and red tail lights
      const ly = f + h * (S.lights === "eyes" ? 0.32 : S.nose === "pcc" ? 0.3 : bus && h > 0.45 ? 0.1 : 0.16);
      const lampCol = leading ? "#fff4c2" : "#6b5a3a";
      const lu = endX(e, ly, 0.012);
      const lk = noseHalf(S, ly, noseReach(prof, ly)) / (wd / 2); // the nose is narrower out at the lamps
      if (S.lights === "single") { p.add(new THREE.SphereGeometry(0.02, 10, 8), lampCol, { x: lu, y: f + h * 0.22, z: 0 }); if (leading) lamps.push([lu + e * 0.02, f + h * 0.22, 0]); }
      else {
        const zs = (S.lights === "eyes" ? [-wd * 0.3, wd * 0.3] : [-wd * 0.3, wd * 0.3]).map((z) => z * lk);
        for (const z of zs) {
          p.add(Box(0.012, 0.03, 0.07), "#1d2226", { x: endX(e, ly, 0.004), y: ly, z }); // housing
          if (S.lights === "slit") p.add(Box(0.012, 0.014, 0.06), lampCol, { x: lu, y: ly, z });
          else p.add(new THREE.SphereGeometry(S.lights === "eyes" ? 0.028 : 0.017, 10, 8), lampCol, { x: lu, y: ly, z });
          if (leading) lamps.push([lu + e * 0.02, ly, z]);
        }
        for (const z of [-wd * 0.41 * lk, wd * 0.41 * lk]) {
          p.add(leading ? Box(0.01, 0.014, 0.02) : Box(0.012, 0.022, 0.03), TAIL, { x: endX(e, ly, 0.01), y: ly, z });
          if (!leading) tails.push([endX(e, ly, 0.02), ly, z]);
        }
      }
      // mirrors for street vehicles
      if ((bus || model.kind === "tram") && !vintage) for (const sg of [-1, 1]) {
        const my = top - 0.07, mu = bus ? noseReach(prof, my) * 0.5 : 0, hz = bus ? noseHalf(S, my, mu) : wd / 2;
        const mx = e * (len / 2 - 0.01 + mu), reachOut = wd / 2 + 0.03;
        p.add(Box(0.008, 0.007, reachOut - hz + 0.004), DARK, { x: mx, y: my + 0.026, z: sg * (hz + reachOut) / 2 });
        p.add(new RoundedBoxGeometry(0.012, 0.042, 0.016, 1, 0.004), DARK, { x: mx + e * 0.007, y: my, z: sg * (wd / 2 + 0.034) });
      }
      // couplers on metros and trains with a blunt face
      if (!bus && model.kind !== "tram" && !loco && !["pointed", "wedge", "bullet"].includes(S.nose)) p.add(Box(0.04, 0.026, 0.04), DARK, { x: endX(e, f + 0.01, 0.018), y: f + 0.006 });
      // locomotives: red buffer beam, buffers and a snow plough
      if (S.nose === "loco") {
        const bx = e * (len / 2 - 0.01 + S.noseLen);
        p.add(Box(0.018, 0.04, wd * 0.98), c.beam ?? "#a3262a", { x: bx + e * 0.009, y: f - 0.012 });
        for (const z of [-wd * 0.32, wd * 0.32]) {
          p.add(new THREE.CylinderGeometry(0.011, 0.011, 0.03, 8), DARK, { x: bx + e * 0.03, y: f - 0.012, z, rz: Math.PI / 2 });
          p.add(new THREE.CylinderGeometry(0.019, 0.019, 0.006, 10), STEEL, { x: bx + e * 0.047, y: f - 0.012, z, rz: Math.PI / 2 });
        }
        p.add(Box(0.03, 0.025, wd * 0.8), DARK, { x: bx + e * 0.01, y: 0.016 });
      }
      // buses: bumper, number plate, and a chrome grille on the old ones
      if (bus) {
        p.add(new RoundedBoxGeometry(0.024, 0.03, 2 * noseHalf(S, f + 0.014, noseReach(prof, f + 0.014)) * 0.98, 2, 0.01), DARK, { x: endX(e, f + 0.014, 0.004), y: f + 0.014 });
        p.add(Box(0.006, 0.016, 0.06), "#f4f4f4", { x: endX(e, f + 0.014, 0.02), y: f + 0.016 });
        if (S.grille) p.add(Box(0.008, h * 0.26, wd * 0.36), CHROME, { x: endX(e, f + h * 0.22, 0.004), y: f + h * 0.22 });
      }
    }
    // ---- the back of the whole vehicle
    if (tail) {
      const x = -(len / 2 + 0.004);
      for (const sg of [-1, 1]) { p.add(Box(0.008, 0.03, 0.03), TAIL, { x, y: f + h * (bus ? 0.25 : 0.2), z: sg * wd * 0.38 }); tails.push([x - 0.01, f + h * (bus ? 0.25 : 0.2), sg * wd * 0.38]); }
      if (bus) {
        glass.add(Box(0.008, h * 0.24, wd * 0.78), "#ffffff", { x, y: f + h * (h > 0.45 ? 0.8 : 0.72) });
        p.add(Box(0.02, 0.028, wd), DARK, { x: x - 0.006, y: f + 0.014 });
        p.add(Box(0.006, h * 0.14, wd * 0.6), shade(c.body, 0.55), { x, y: f + h * 0.4 }); // engine grille
      }
    }

    // line colour along the roof, so you can tell lines apart from above
    p.add(new RoundedBoxGeometry(len * 0.6, 0.008, 0.04, 1, 0.003), lineColor, { y: roofTop + 0.003 });
    const body = mergeGeometries([p.merge(), ...list].map((g) => (g.attributes.uv ? (g.deleteAttribute("uv"), g) : g)));
    const out = { body, glass: glass.merge(), lamps, tails, spark };
    if (!loco && doorXs.length) out.doors = { opening: opening.merge(), leafL: leafL.merge(), leafR: leafR.merge(), slide: doorW * 0.46 };
    sectionCache.set(key, out);
    return out;
  }

  /**
   * A ferry, toy-sized: a hull with a pointed bow, a deck with railings, a cabin with a band of
   * windows, and a funnel (steam and motor boats) or a sleek glass wheelhouse (modern ones).
   */
  function boatGeo(model, lineColor) {
    const key = `boat|${model.id}|${lineColor}`;
    if (sectionCache.has(key)) return sectionCache.get(key);
    const S = model.shape, c = model.colors, len = model.sections[0].len, wd = S.wd;
    const p = parts(), glass = parts();
    // the deck outline: square-ish stern, pointed bow (shape x along the boat, shape y across)
    const outline = (k) => {
      const L = len * k, B = wd * k;
      const sh = new THREE.Shape();
      sh.moveTo(-L / 2, -B * 0.42);
      sh.lineTo(L * 0.18, -B / 2);
      sh.quadraticCurveTo(L * 0.42, -B * 0.42, L / 2, 0);
      sh.quadraticCurveTo(L * 0.42, B * 0.42, L * 0.18, B / 2);
      sh.lineTo(-L / 2, B * 0.42);
      sh.quadraticCurveTo(-L / 2 - 0.035, 0, -L / 2, -B * 0.42);
      return sh;
    };
    const slab = (k, h) => new THREE.ExtrudeGeometry(outline(k), { depth: h, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2);
    p.add(slab(1, 0.1), c.hull, { y: -0.05 }); // the hull, half under water
    p.add(slab(1.02, 0.014), c.stripe, { y: 0.04 }); // rubbing strake
    p.add(slab(0.95, 0.01), c.deck, { y: 0.05 }); // planked deck
    // railings round the deck
    for (const sg of [-1, 1]) p.add(new THREE.BoxGeometry(len * 0.62, 0.006, 0.006), "#f4f4f4", { x: -len * 0.12, y: 0.1, z: sg * wd * 0.44 });
    for (let k = 0; k < 7; k++) for (const sg of [-1, 1]) p.add(new THREE.BoxGeometry(0.005, 0.045, 0.005), "#f4f4f4", { x: -len * 0.43 + k * len * 0.1, y: 0.078, z: sg * wd * 0.44 });
    const cabLen = S.boat === "modern" ? len * 0.6 : len * 0.46, cabX = S.boat === "modern" ? -len * 0.04 : -len * 0.1;
    // the cabin, with a band of windows that glow at night, and its roof
    p.add(new RoundedBoxGeometry(cabLen, 0.1, wd * 0.7, 2, 0.02), c.body, { x: cabX, y: 0.105 });
    glass.add(new THREE.BoxGeometry(cabLen * 0.94, 0.038, wd * 0.71), "#ffffff", { x: cabX, y: 0.118 });
    p.add(new RoundedBoxGeometry(cabLen * 1.1, 0.018, wd * 0.8, 2, 0.008), c.roof, { x: cabX, y: 0.162 });
    p.add(new RoundedBoxGeometry(cabLen * 0.6, 0.006, 0.035, 1, 0.003), lineColor, { x: cabX, y: 0.173 }); // line colour on the roof
    let funnel = null;
    if (S.boat === "modern") {
      // a glass wheelhouse up top
      p.add(new RoundedBoxGeometry(0.14, 0.05, wd * 0.5, 2, 0.015), c.body, { x: cabX + cabLen * 0.22, y: 0.195 });
      glass.add(new THREE.BoxGeometry(0.142, 0.026, wd * 0.51), "#ffffff", { x: cabX + cabLen * 0.22, y: 0.2 });
      p.add(new THREE.BoxGeometry(0.005, 0.07, 0.005), "#d9dde0", { x: cabX - cabLen * 0.2, y: 0.205 }); // radar mast
      p.add(new THREE.BoxGeometry(0.05, 0.006, 0.01), "#d9dde0", { x: cabX - cabLen * 0.2, y: 0.24 });
    } else {
      // wheelhouse forward of the cabin, then the funnel
      p.add(new RoundedBoxGeometry(0.09, 0.06, wd * 0.46, 2, 0.012), c.body, { x: cabX + cabLen * 0.36, y: 0.195 });
      glass.add(new THREE.BoxGeometry(0.092, 0.024, wd * 0.47), "#ffffff", { x: cabX + cabLen * 0.36, y: 0.205 });
      const tall = S.boat === "steam", fr = tall ? 0.03 : 0.04, fh = tall ? 0.16 : 0.08;
      const fx = cabX - cabLen * 0.05, fy = 0.17;
      p.add(new THREE.CylinderGeometry(fr, fr * 1.08, fh, 12), c.funnel, { x: fx, y: fy + fh / 2 });
      p.add(new THREE.CylinderGeometry(fr * 1.01, fr * 1.01, 0.018, 12), c.band, { x: fx, y: fy + fh * 0.72 });
      if (tall) p.add(new THREE.CylinderGeometry(fr * 1.1, fr, 0.012, 12), "#15191c", { x: fx, y: fy + fh });
      funnel = [fx, fy + fh + 0.01, 0];
    }
    // lifebuoys on the cabin sides, a flag at the stern, a mast light up front
    for (const sg of [-1, 1]) p.add(new THREE.TorusGeometry(0.016, 0.006, 6, 12), "#f26b1d", { x: cabX - cabLen * 0.3, y: 0.11, z: sg * (wd * 0.35 + 0.004) });
    p.add(new THREE.CylinderGeometry(0.003, 0.003, 0.09, 4), "#f4f4f4", { x: -len / 2 + 0.02, y: 0.1 });
    p.add(new THREE.BoxGeometry(0.05, 0.032, 0.004), "#005bac", { x: -len / 2 - 0.006, y: 0.13 });
    p.add(new THREE.BoxGeometry(0.05, 0.007, 0.005), "#ffcd00", { x: -len / 2 - 0.006, y: 0.13 });
    p.add(new THREE.BoxGeometry(0.008, 0.032, 0.005), "#ffcd00", { x: -len / 2 + 0.002, y: 0.13 });
    p.add(new THREE.CylinderGeometry(0.003, 0.003, 0.08, 4), "#f4f4f4", { x: len * 0.3, y: 0.11 });
    const out = {
      body: p.merge(), glass: glass.merge(),
      lamps: [[len * 0.3, 0.155, 0], [len / 2 + 0.01, 0.06, 0]], tails: [[-len / 2 - 0.01, 0.08, 0]],
      spark: null, funnel,
    };
    sectionCache.set(key, out);
    return out;
  }
  const jointCache = new Map();
  function jointGeo(model, kind = model.shape.joints) {
    const ck = model.id + "|" + kind;
    if (jointCache.has(ck)) return jointCache.get(ck);
    const S = { ...model.shape, joints: kind };
    const p = parts();
    if (S.joints === "coupler") {
      p.add(Box(0.07, 0.022, 0.035), DARK, { y: S.floor + 0.03 });
      p.add(Box(0.06, S.height * 0.7, S.wd * 0.34), "#3a4045", { y: S.floor + S.height * 0.45 });
      for (const z of [-0.035, 0.035]) p.add(new THREE.CylinderGeometry(0.005, 0.005, 0.07, 5), "#15191c", { y: S.floor + 0.055, z, rz: Math.PI / 2 }); // jumper cables
    } else if (S.joints === "gangway") {
      p.add(bodyGeo(S, 0.06, [], () => model.colors.body, 0.96), model.colors.body, {});
      for (const x of [-0.014, 0.014]) p.add(bodyGeo(S, 0.018, [], () => "#2b3035", 0.975), "#2b3035", { x });
    } else {
      // concertina bellows, following the body's rounded shape
      for (let k = 0; k < 5; k++) p.add(bodyGeo(S, 0.018, [], () => "#000", k % 2 ? 0.86 : 0.82), k % 2 ? "#2b3035" : "#3d444a", { x: -0.024 + k * 0.012 });
      p.add(Box(0.06, 0.02, S.wd * 0.7), DARK, { y: S.floor + 0.01 });
    }
    const g = p.merge();
    jointCache.set(ck, g);
    return g;
  }
  const vehicleMeshes = new Map();
  const modelOf = (v) => MODEL[v.type] ?? MODEL.tram;
  const G_SPEED = (v) => modelOf(v).speed;
  // where each vehicle was one game step ago, and how far we are into the current step
  let interp = { prev: null, alpha: 1 };
  function setInterp(prev, alpha) { interp = { prev, alpha: Math.min(1, Math.max(0, alpha)) }; }

  function vehicleGroup(v, color) {
    const def = modelOf(v);
    const g = new THREE.Group();
    const last = def.sections.length - 1;
    const secs = def.sections.map((sec, k) => {
      const geo = def.kind === "ferry" ? boatGeo(def, color) : sectionGeo(def, sec, color, k === last && sec.cab !== -1 && sec.cab !== 2);
      const mesh = new THREE.Mesh(geo.body, vcSmooth);
      mesh.castShadow = true;
      mesh.rotation.order = "YZX";
      // window glass that glows warm at night, and headlight halos
      mesh.add(new THREE.Mesh(geo.glass, cabinMat));
      if (geo.tails.length) {
        const tg = new THREE.BufferGeometry();
        tg.setAttribute("position", new THREE.Float32BufferAttribute(geo.tails.flat(), 3));
        mesh.add(new THREE.Points(tg, tailGlowMat));
      }
      if (geo.lamps.length) {
        const lg = new THREE.BufferGeometry();
        lg.setAttribute("position", new THREE.Float32BufferAttribute(geo.lamps.flat(), 3));
        mesh.add(new THREE.Points(lg, headGlowMat));
      }
      if (geo.doors) {
        const d = geo.doors;
        const parts3 = [d.opening, d.leafL, d.leafR].map((gg) => { const m = new THREE.Mesh(gg, vcMat); m.visible = false; mesh.add(m); return m; });
        mesh.userData.doors = { opening: parts3[0], L: parts3[1], R: parts3[2], slide: d.slide };
      }
      if (geo.spark) mesh.userData.spark = new THREE.Vector3(...geo.spark);
      if (geo.funnel) mesh.userData.funnel = new THREE.Vector3(...geo.funnel);
      g.add(mesh);
      return mesh;
    });
    const joints = def.sections.slice(1).map((sec, k) => {
      const loco = sec.role === "loco" || def.sections[k].role === "loco";
      const j = new THREE.Mesh(jointGeo(def, loco ? "coupler" : def.shape.joints), vcMat);
      j.rotation.order = "YZX";
      g.add(j);
      return j;
    });
    g.userData = { secs, joints, color, type: v.type, id: v.id };
    scene.add(g);
    return g;
  }

  // Point on a line's track: straight through tiles, true quarter circles round corners.
  function trackPoint(path, s) {
    const L = path.length - 1;
    if (L < 1) return { x: path[0][0], z: path[0][1], tx: 1, tz: 0 };
    if (s < 0 || s > L) {
      const [a, b] = s < 0 ? [path[1], path[0]] : [path[L - 1], path[L]];
      const over = s < 0 ? -s : s - L;
      const tx = b[0] - a[0], tz = b[1] - a[1];
      return { x: b[0] + tx * over, z: b[1] + tz * over, tx: s < 0 ? -tx : tx, tz: s < 0 ? -tz : tz };
    }
    const k = Math.min(L - 1, Math.floor(s));
    const f = s - k;
    const A = path[k], B = path[k + 1];
    const turn = (p, q, r) => p && r && (q[0] - p[0]) !== (r[0] - q[0]) && (q[1] - p[1]) !== (r[1] - q[1]);
    const arc = (P, T, Q, u) => {
      const sx = (P[0] + T[0]) / 2, sz = (P[1] + T[1]) / 2, ex = (T[0] + Q[0]) / 2, ez = (T[1] + Q[1]) / 2;
      const cx = sx + ex - T[0], cz = sz + ez - T[1];
      const a0 = Math.atan2(sz - cz, sx - cx);
      let da = Math.atan2(ez - cz, ex - cx) - a0;
      if (da > Math.PI) da -= 2 * Math.PI;
      if (da < -Math.PI) da += 2 * Math.PI;
      const a = a0 + da * u;
      const sg = Math.sign(da);
      return { x: cx + 0.5 * Math.cos(a), z: cz + 0.5 * Math.sin(a), tx: -Math.sin(a) * sg, tz: Math.cos(a) * sg };
    };
    if (f < 0.5 && k > 0 && turn(path[k - 1], A, B)) return arc(path[k - 1], A, B, 0.5 + f);
    if (f >= 0.5 && k + 2 <= L && turn(A, B, path[k + 2])) return arc(A, B, path[k + 2], f - 0.5);
    return { x: A[0] + (B[0] - A[0]) * f, z: A[1] + (B[1] - A[1]) * f, tx: B[0] - A[0], tz: B[1] - A[1] };
  }

  // 0 on the surface, 1 deep in a tunnel. Trams dip down the ramp tile's cutting to the
  // mouth (MOUTH), then keep going down inside the tunnel tile.
  const isTunnel = (p) => (st.track[idx(p[0], p[1])] & TUNNEL) !== 0;
  const isRamp = (p) => ramps.has(idx(p[0], p[1]));
  const centreDepth = (p) => (isTunnel(p) ? 1 : isRamp(p) ? MOUTH / 2 : 0);
  function edgeDepth(a, b) {
    const ta = isTunnel(a), tb = isTunnel(b);
    if (ta && tb) return 1;
    if (ta || tb) return isRamp(ta ? b : a) ? MOUTH : 0; // 0: an old bridge-into-tunnel, covered portal
    return 0;
  }
  const busPaths = new WeakSet(); // bus routes stay on the street, even over a tunnel
  function depthAt(path, s) {
    if (busPaths.has(path)) return 0;
    const L = path.length - 1;
    const c = Math.max(0, Math.min(L, s));
    const k = Math.min(Math.max(0, L - 1), Math.floor(c));
    const f = c - k;
    const A = path[k], B = path[k + 1] ?? path[k];
    const edge = edgeDepth(A, B);
    return f < 0.5 ? centreDepth(A) + (edge - centreDepth(A)) * f * 2 : edge + (centreDepth(B) - edge) * (f - 0.5) * 2;
  }

  function lanePoint(path, s, dir) {
    const p = trackPoint(path, s);
    const tx = p.tx * dir, tz = p.tz * dir;
    const n = Math.hypot(tx, tz) || 1;
    // keep right (keep left in Sweden before Dagen H, 1967): the lane is offset to that side
    const side = st && !drivesRight(st) ? -1 : 1;
    const rx = (-tz / n) * side, rz = (tx / n) * side;
    const [wx, wz] = toWorld(p.x + rx * LANE, p.z + rz * LANE);
    return { x: wx, z: wz, y: RAIL_Y - depthAt(path, s) * UNDER, d: depthAt(path, s) };
  }

  /** From path position s, move `dist` world units along the lane used by travel direction laneDir. */
  function walk(path, s, sign, laneDir, dist) {
    const step = 0.02 * Math.sign(sign);
    let p = lanePoint(path, s, laneDir), cur = s, acc = 0;
    for (let n = 0; n < 400; n++) {
      const nxt = cur + step;
      const q = lanePoint(path, nxt, laneDir);
      const d = Math.hypot(q.x - p.x, q.z - p.z) || 1e-6;
      if (acc + d >= dist) return cur + step * ((dist - acc) / d);
      acc += d;
      cur = nxt;
      p = q;
    }
    return cur;
  }

  function placeBetween(mesh, a, b, t, sway) {
    mesh.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    mesh.rotation.y = Math.atan2(-(a.z - b.z), a.x - b.x);
    const run = Math.hypot(a.x - b.x, a.z - b.z) || 1;
    mesh.rotation.z = Math.atan2(a.y - b.y, run);
    mesh.rotation.x = sway;
    mesh.visible = (a.d + b.d) / 2 < 0.88;
  }

  const SPARK_N = 64, sparkPos = new Float32Array(SPARK_N * 3), sparkGeo = new THREE.BufferGeometry(), sparkV = new THREE.Vector3();
  sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.22, map: glowTex, color: "#9fd4ff", transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false;
  scene.add(sparks);
  const snd = { whine: 0, pitchW: 0, diesel: 0, squeal: 0 }; // what the vehicles near the view sound like
  const doorQueue = []; // doors opening and closing near the view, for the sound
  /**
   * What can be heard around the view right now: motors, curve squeal and doors from vehicles
   * nearby, and how much water and green there is close by (for gulls, waves and birdsong).
   */
  function soundscape() {
    const camDist = camera.position.distanceTo(controls.target);
    const ear = Math.min(1, 7 / Math.max(1, camDist));
    const cx = Math.round(controls.target.x + W / 2 - 0.5), cy = Math.round(controls.target.z + H / 2 - 0.5);
    let water = 0, green = 0, n = 0;
    if (st) for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
      const x = cx + dx, y = cy + dy;
      n++;
      if (x < 0 || y < 0 || x >= W || y >= H) { water++; continue; }
      const i = idx(x, y);
      if (st.grid[i] === "~") water++;
      else if (st.zone[i] === ZONE.PARK || st.zone[i] === ZONE.YARD) green++;
    }
    return {
      whine: Math.min(1, snd.whine), pitch: snd.whine > 0 ? snd.pitchW / snd.whine : 0, diesel: Math.min(1, snd.diesel), squeal: snd.squeal,
      water: (water / n) * ear, green: (green / n) * ear, night: lastTime.glow ?? 0, season, cab: !!follow?.cab,
      doors: doorQueue.splice(0),
    };
  }
  function updateVehicles(t) {
    const alive = new Set();
    let sparkN = 0;
    snd.whine = snd.pitchW = snd.diesel = snd.squeal = 0;
    const earShot = Math.min(1, 6 / Math.max(1, camera.position.distanceTo(controls.target)));
    for (const v of st.vehicles) {
      const l = lineById(st, v.line);
      if (!l?.path || v.depot) continue;
      if (l.bus) busPaths.add(l.path);
      alive.add(v.id);
      let g = vehicleMeshes.get(v.id);
      if (!g || g.userData.color !== l.color) {
        if (g) scene.remove(g);
        g = vehicleGroup(v, l.color);
        vehicleMeshes.set(v.id, g);
      }
      const def = modelOf(v);
      const total = def.sections.reduce((a, s) => a + s.len, 0) + def.gap * (def.sections.length - 1);
      // gentle sway that grows with speed
      const spd = Math.min(1, (v.speed ?? 0) / Math.max(0.1, G_SPEED(v)));
      const sway = Math.sin(t * 5.5 + v.id) * 0.011 * spd;
      // blend between the last two game steps so motion is smooth at any frame rate
      const prev = interp.prev?.get(v.id);
      const pos = prev && prev.dir === v.dir && Math.abs(v.pos - prev.pos) < 0.6 ? prev.pos + (v.pos - prev.pos) * interp.alpha : v.pos;
      // lay the sections out by real distance along this lane, so curves don't squash or stretch them
      let front = walk(l.path, pos, v.dir, v.dir, total / 2);
      // where the driver sits and what's straight ahead (for the cab view and following)
      if (follow?.id === v.id) {
        const nose = lanePoint(l.path, front, v.dir);
        const eyeAt = lanePoint(l.path, walk(l.path, front, -v.dir, v.dir, 0.1), v.dir);
        const far = lanePoint(l.path, walk(l.path, front, v.dir, v.dir, 2.2), v.dir);
        const ahead = lanePoint(l.path, walk(l.path, front, v.dir, v.dir, 0.75), v.dir);
        const mid = lanePoint(l.path, pos, v.dir);
        g.userData.cab = { nose, eye: eyeAt, far, ahead, mid, eyeH: (def.shape?.floor ?? 0.08) + (def.shape?.height ?? 0.29) * 0.95 };
      }
      def.sections.forEach((sec, k) => {
        const back = walk(l.path, front, -v.dir, v.dir, sec.len);
        placeBetween(g.userData.secs[k], lanePoint(l.path, front, v.dir), lanePoint(l.path, back, v.dir), t, sway);
        if (k < def.sections.length - 1) {
          const next = walk(l.path, back, -v.dir, v.dir, def.gap);
          placeBetween(g.userData.joints[k], lanePoint(l.path, back, v.dir), lanePoint(l.path, next, v.dir), t, sway);
          front = next;
        }
      });
      {
        const ud0 = g.userData, dtv = Math.min(0.1, Math.max(1e-3, t - (ud0.physT ?? t - 0.016)));
        ud0.physT = t;
        const v0 = v.speed ?? 0, a = (v0 - (ud0.lastV ?? v0)) / dtv;
        ud0.lastV = v0;
        // smoothed longitudinal acceleration (tiles/s²), for the pitch
        ud0.acc = (ud0.acc ?? 0) + (Math.max(-3, Math.min(3, a)) - (ud0.acc ?? 0)) * Math.min(1, dtv * 6);
        const bus = def.kind === "bus", boat = def.kind === "ferry";
        const pitchK = boat ? 0.004 : bus ? 0.016 : 0.008, rollK = boat ? 0.02 : bus ? 0.05 : 0.025;
        const tilts = !!VEHICLES[v.type]?.curve; // the X2 leans into bends
        for (const sec of ud0.secs) {
          const su = sec.userData;
          let yaw = sec.rotation.y - (su.lastYaw ?? sec.rotation.y);
          yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
          su.lastYaw = sec.rotation.y;
          // sideways pull = speed × turn rate; the body rolls away from the bend (or into it, tilting)
          const lateral = Math.max(-4, Math.min(4, (yaw / dtv) * v0));
          su.roll = (su.roll ?? 0) + ((tilts ? -1.6 : 1) * rollK * lateral * 0.25 - (su.roll ?? 0)) * Math.min(1, dtv * 5);
          sec.rotation.x += su.roll;
          sec.rotation.z += ud0.acc * pitchK;
          if (bus && v0 > 0.05) sec.position.y += Math.sin(t * 11 + v.id * 1.3) * 0.0025 * spd; // a bit of road under the tyres
        }
      }
      if (def.kind === "ferry") for (const sec of g.userData.secs) {
        sec.position.y = WATER_Y + Math.sin(t * 1.7 + v.id) * 0.008;
        sec.rotation.x = Math.sin(t * 1.1 + v.id * 2) * 0.03;
        sec.rotation.z = Math.sin(t * 0.9 + v.id) * 0.012 + spd * 0.035;
        sec.visible = true;
      }
      // doors slide open once it has stopped, and shut just before it pulls away
      const ud = g.userData;
      if (v.dwell > 0 && !(v.speed > 0)) ud.stopAt ??= st.t;
      else ud.stopAt = null;
      const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
      const open = ud.stopAt == null ? 0 : ease(Math.min((st.t - ud.stopAt - 0.12) / 0.32, v.dwell / 0.3));
      if (open > 0 || ud.open > 0) for (const sec of ud.secs) {
        const d = sec.userData.doors;
        if (!d) continue;
        const show = open > 0.01;
        d.opening.visible = d.L.visible = d.R.visible = show;
        d.L.position.x = -d.slide * open;
        d.R.position.x = d.slide * open;
      }
      // what you hear of it around the view: its motor, wheels squealing round a curve, its doors
      const s0 = ud.secs[0];
      const near = follow?.id === v.id ? 1 : s0.visible ? Math.max(0, 1 - Math.hypot(s0.position.x - controls.target.x, s0.position.z - controls.target.z) / 4.5) * earShot : 0;
      if (near > 0) {
        if (def.kind === "bus") { if (def.shape.battery) snd.whine += near * spd * 0.6; else snd.diesel += near * (0.35 + 0.65 * spd); }
        else if (def.kind === "ferry") snd.diesel += near * (0.25 + 0.5 * spd);
        else { snd.whine += near * spd; snd.pitchW += near * spd * spd; }
        if (ud.lastRot != null && def.kind === "tram" && spd > 0.08) {
          let da = Math.abs(s0.rotation.y - ud.lastRot) % (Math.PI * 2);
          if (da > Math.PI) da = Math.PI * 2 - da;
          const rate = da / Math.max(1e-3, t - ud.lastT);
          if (rate > 0.45) snd.squeal = Math.max(snd.squeal, near * Math.min(1, rate / 1.4));
        }
      }
      ud.lastRot = s0.rotation.y; ud.lastT = t;
      const was = def.kind === "ferry" ? (ud.open = open) : ud.open ?? 0, manual = def.shape.nose === "vintage";
      if (open > was + 1e-4 && !ud.doorsOpen) { ud.doorsOpen = true; if (near > 0.05) doorQueue.push({ kind: def.kind, open: true, vol: near, manual }); }
      if (open < was - 1e-4 && ud.doorsOpen) { ud.doorsOpen = false; if (near > 0.05) doorQueue.push({ kind: def.kind, open: false, vol: near, manual }); }
      if (doorQueue.length > 12) doorQueue.shift();
      ud.open = open;
      // now and then a blue spark where the collector meets the wire (more on frosty winter wires)
      if (spd > 0.15) for (let k = 0; k < ud.secs.length && sparkN < SPARK_N; k++) {
        const sec = ud.secs[k], sp = sec.userData.spark;
        if (!sp || !sec.visible) continue;
        const tick = Math.floor(t * 9);
        if (hash(tick * 31 + k, v.id + 77) > (season === "winter" ? 0.07 : 0.025) * spd) continue;
        sec.updateWorldMatrix(true, false);
        sparkV.copy(sp);
        sec.localToWorld(sparkV);
        sparkPos[sparkN * 3] = sparkV.x; sparkPos[sparkN * 3 + 1] = sparkV.y; sparkPos[sparkN * 3 + 2] = sparkV.z;
        sparkN++;
      }
    }
    sparkGeo.setDrawRange(0, sparkN);
    sparkGeo.attributes.position.needsUpdate = true;
    for (const [id, g] of vehicleMeshes) if (!alive.has(id)) { scene.remove(g); vehicleMeshes.delete(id); }
  }

  // ---------------------------------------------------------------- following a vehicle, and the view from the cab
  let follow = null; // { id, cab, yaw, pitch, look, deep }
  const BASE_FOV = camera.fov;
  /** The vehicle nearest the pointer on screen (vehicles are small, so be generous). */
  function pickVehicle(clientX, clientY, radius = 28) {
    const r = canvas.getBoundingClientRect();
    // first a real hit on a carriage (close up, vehicles are big)
    v2.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(v2, camera);
    const bodies = [];
    for (const [, g] of vehicleMeshes) for (const sec of g.userData.secs) if (sec.visible) bodies.push(sec);
    const hit = ray.intersectObjects(bodies, false)[0];
    if (hit) for (const [id, g] of vehicleMeshes) if (g.userData.secs.includes(hit.object)) return id;
    // then the nearest one on screen (far away, they're tiny)
    let best = null, bd = radius;
    for (const [id, g] of vehicleMeshes) {
      for (const sec of g.userData.secs) {
        if (!sec.visible) continue;
        v3.copy(sec.position).setY(sec.position.y + 0.15).project(camera);
        if (v3.z > 1 || v3.z < -1) continue;
        const d = Math.hypot(((v3.x + 1) / 2) * r.width + r.left - clientX, ((1 - v3.y) / 2) * r.height + r.top - clientY);
        if (d < bd) { bd = d; best = id; }
      }
    }
    return best;
  }
  function followVehicle(id) {
    if (follow?.cab) setCab(false);
    follow = id == null ? null : { id, cab: false, yaw: 0, pitch: 0, look: null };
    if (follow) {
      // swing in a little closer, keeping the current angle
      const off = new THREE.Vector3().subVectors(camera.position, controls.target);
      if (off.length() > 16) { off.setLength(16); camera.position.copy(controls.target).add(off); }
    }
  }
  function setCab(on) {
    if (!follow) return;
    follow.cab = on;
    if (tunnelGroup) tunnelGroup.visible = on;
    controls.enabled = !on;
    camera.near = on ? 0.02 : 0.3;
    camera.fov = on ? 62 : BASE_FOV;
    camera.updateProjectionMatrix();
    const g = vehicleMeshes.get(follow.id);
    if (on) { follow.yaw = 0; follow.pitch = 0; follow.look = null; follow.headYaw = null; follow.lastEye = null; follow.saved = { pos: camera.position.clone(), target: controls.target.clone() }; }
    else {
      for (const [, gg] of vehicleMeshes) gg.userData.secs[0].visible = true;
      // back out behind the vehicle
      const c = g?.userData.cab;
      if (c) {
        const back = new THREE.Vector3(c.mid.x - c.far.x, 0, c.mid.z - c.far.z).normalize();
        controls.target.set(c.mid.x, 0, c.mid.z);
        camera.position.set(c.mid.x + back.x * 5, 5, c.mid.z + back.z * 5);
      }
    }
  }
  /** Look around from the cab (drag), drifting back to straight ahead. */
  function cabLook(dx, dy) {
    if (!follow?.cab) return;
    follow.yaw = Math.max(-2.2, Math.min(2.2, follow.yaw - dx * 0.005));
    follow.pitch = Math.max(-0.6, Math.min(0.5, follow.pitch - dy * 0.004));
    follow.held = performance.now();
  }
  const lookTmp = new THREE.Vector3(), eyeTmp = new THREE.Vector3();
  function updateFollow(dt) {
    const g = vehicleMeshes.get(follow.id);
    if (!g?.userData.cab) {
      if (!st.vehicles.some((v) => v.id === follow.id)) { if (follow.cab) setCab(false); follow = null; if (tunnelGroup) tunnelGroup.visible = false; }
      return;
    }
    const c = g.userData.cab;
    if (!follow.cab) {
      const k = 1 - Math.exp(-dt * 6);
      const dx = (c.mid.x - controls.target.x) * k, dz = (c.mid.z - controls.target.z) * k;
      controls.target.x += dx; controls.target.z += dz;
      camera.position.x += dx; camera.position.z += dz;
      return;
    }
    // first person: sit behind the windscreen, look down the track
    follow.deep = Math.max(0, Math.min(1, (c.eye.d - 0.35) / 0.4));
    const hx = c.nose.x - c.eye.x, hz = c.nose.z - c.eye.z;
    const hl = Math.hypot(hx, hz) || 1;
    eyeTmp.set(c.eye.x + (hx / hl) * 0.02, c.eye.y + c.eyeH, c.eye.z + (hz / hl) * 0.02);
    if (performance.now() - (follow.held ?? 0) > 1800) { follow.yaw *= 1 - Math.min(1, dt * 1.5); follow.pitch *= 1 - Math.min(1, dt * 1.5); }
    // look the way the track goes a short way ahead, turning smoothly (a driver's eyes lead the
    // bend a little, but never swing across it); snap when we've moved to the other cab
    const ax = c.ahead.x - eyeTmp.x, az = c.ahead.z - eyeTmp.z, ad = Math.hypot(ax, az) || 1;
    const wantYaw = Math.atan2(az, ax);
    const wantPitch = Math.atan2(c.ahead.y - c.eye.y, ad) * 0.8;
    const jumped = follow.lastEye && Math.hypot(eyeTmp.x - follow.lastEye.x, eyeTmp.z - follow.lastEye.z) > 0.35;
    if (follow.headYaw == null || jumped) { follow.headYaw = wantYaw; follow.headPitch = wantPitch; }
    else {
      let d = wantYaw - follow.headYaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      follow.headYaw += d * (1 - Math.exp(-dt * 5));
      follow.headPitch += (wantPitch - follow.headPitch) * (1 - Math.exp(-dt * 4));
    }
    follow.lastEye = { x: eyeTmp.x, z: eyeTmp.z };
    const a = follow.headYaw + follow.yaw, p = follow.headPitch + follow.pitch - 0.04;
    lookTmp.set(eyeTmp.x + Math.cos(a) * Math.cos(p), eyeTmp.y + Math.sin(p), eyeTmp.z + Math.sin(a) * Math.cos(p));
    camera.position.copy(eyeTmp);
    camera.lookAt(lookTmp);
    g.userData.secs[0].visible = false; // we're sitting in it
  }

  // ---------------------------------------------------------------- passengers
  const MAX_PEOPLE = 1600;
  const people = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.035, 0.07, 2, 6).translate(0, 0.07, 0), plainMat("#ffffff", { flatShading: false }), MAX_PEOPLE);
  people.castShadow = true;
  people.count = 0;
  scene.add(people);
  const riderAt = [];
  function updatePeople(t) {
    const m = new THREE.Matrix4(), c = new THREE.Color();
    let k = 0;
    for (const s of st.stations) {
      const [wx, wz] = toWorld(s.x, s.y);
      const i = idx(s.x, s.y);
      const m4 = st.track[i] & 15;
      const vertical = (m4 & (N | S)) && !(m4 & (E | WEST));
      const shown = Math.min(s.waiting.length, 24);
      for (let j = 0; j < shown && k < MAX_PEOPLE; j++) {
        const p = s.waiting[j];
        let lx, lz, y = LAND_TOP + 0.1;
        const corner = !s.under ? cornerOf(m4) : null;
        if (corner !== null) {
          // along the outer platform of a bend, rotated with the corner
          const a = -Math.PI / 2 + (((j % 10) + 0.5) / 10) * (Math.PI / 2);
          const rr = OUTER + Math.floor(j / 10) * 0.035;
          const bx = -0.5 + rr * Math.cos(a), bz = 0.5 + rr * Math.sin(a);
          lx = bx * Math.cos(corner) + bz * Math.sin(corner);
          lz = -bx * Math.sin(corner) + bz * Math.cos(corner);
        } else if (s.under) {
          // a small crowd around the entrance
          const a = j * 2.4, rr = 0.12 + (j % 4) * 0.04;
          const at = entranceAt.get(s.group ?? s.id);
          lx = Math.cos(a) * rr + (at ? at[0] - wx : 0); lz = Math.sin(a) * rr + (at ? at[1] - wz : 0); y = LAND_TOP;
        } else {
          const side = j % 2 ? 1 : -1;
          const row = Math.floor(j / 2);
          const along = ((row % 8) - 3.5) * 0.11;
          const across = side * (0.42 + Math.floor(row / 8) * 0.03);
          lx = vertical ? across : along;
          lz = vertical ? along : across;
        }
        const wait = (st.t - p.t0) / PATIENCE;
        const angry = wait > 0.65;
        const hop = angry ? Math.abs(Math.sin(t * 10 + j * 1.7)) * 0.07 : Math.abs(Math.sin(t * 2.2 + j * 1.7)) * 0.008;
        m.makeTranslation(wx + lx, y + hop, wz + lz);
        people.setMatrixAt(k, m);
        riderAt[k] = { sid: s.id, p };
        people.setColorAt(k, angry ? c.set("#e5484d") : c.setHSL(p.hue / 360, 0.45, 0.5));
        k++;
      }
    }
    people.count = k;
    people.instanceMatrix.needsUpdate = true;
    if (people.instanceColor) people.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- city events: decorations, crowds and snow
  const festGroup = new THREE.Group();
  scene.add(festGroup);
  let festKey = "";
  let fests = [];
  const CROWD_MAX = 1400;
  const crowd = new THREE.InstancedMesh(people.geometry, plainMat("#ffffff", { flatShading: false }), CROWD_MAX);
  crowd.castShadow = true;
  crowd.count = 0;
  crowd.frustumCulled = false;
  scene.add(crowd);
  const beamMat = (color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const festGlows = []; // glow materials that pulse and follow the night
  const festGlow = (size, color) => { const m = glowMat(size, color); festGlows.push(m); return m; };
  const THEMES = {
    concert: { flags: ["#ff5fa2", "#7c5cff", "#3ee0d0", "#ffd23f"], crowd: null, style: "dance" },
    derby: { flags: ["#1f8a4c", "#ffffff", "#111111", "#ffd23f"], crowd: ["#1f8a4c", "#f4f4f4", "#1b1b1b", "#ffd23f"], style: "cheer" },
    midsummer: { flags: ["#005bac", "#ffcd00", "#ffffff", "#7cc36b"], crowd: ["#ffffff", "#f6f2e6", "#ffd8e6", "#cfe8ff"], style: "ring" },
    market: { flags: ["#c8102e", "#ffffff", "#1f7a45", "#ffd23f"], crowd: ["#b23a2a", "#2d4a6b", "#3d3d3d", "#7a5a3a", "#e8d6a8"], style: "mill" },
    fashion: { flags: ["#ff5fa2", "#111111", "#ffffff", "#ffd23f"], crowd: ["#111111", "#ffffff", "#ff5fa2", "#c9a77f"], style: "mill" },
    tech: { flags: ["#2f7de1", "#3ee0d0", "#ffffff", "#1f2c39"], crowd: ["#2f7de1", "#1f2c39", "#9fb7a6", "#e8e3da"], style: "mill" },
    nobel: { flags: ["#1f3f8a", "#d4af37", "#ffffff"], crowd: ["#111111", "#1b1b1b", "#f4f4f4", "#7a1f2b", "#1f3f8a"], style: "mill" },
    pride: { flags: ["#e40303", "#ff8c00", "#ffed00", "#008026", "#004dff", "#750787"], crowd: null, style: "dance" },
    hockey: { flags: ["#005bac", "#ffcd00", "#ffffff", "#d0021b"], crowd: ["#005bac", "#ffcd00", "#f4f4f4", "#d0021b"], style: "cheer" },
    culture: { flags: ["#ff9f43", "#ffd23f", "#ff6b6b", "#feca57"], crowd: ["#2d4a6b", "#7a5a3a", "#b23a2a", "#3d3d3d", "#e8d6a8"], style: "mill" },
    marathon: { flags: ["#2f7de1", "#ffffff", "#ffcd00"], crowd: ["#ff5fa2", "#3ee0d0", "#ffd23f", "#2f7de1", "#7cc36b"], style: "cheer" },
  };

  /** A free 2×2 block near the event's venue: no track, stations or landmarks. */
  function venueFor(e, taken) {
    const type = EVENT_TYPES.find((t) => t.id === e.type);
    const [vx, vy] = type?.venue ?? [W / 2, H / 2];
    let best = null, bd = Infinity;
    for (let y = 1; y < H - 2; y++) for (let x = 1; x < W - 2; x++) {
      const d2 = (x + 1 - vx - 0.5) ** 2 + (y + 1 - vy - 0.5) ** 2;
      if (d2 >= bd || d2 > 100) continue;
      let ok = true;
      for (const [ax, ay] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const i = idx(x + ax, y + ay);
        if (st.grid[i] === "~" || (e.district && st.grid[i] !== e.district) || (st.track[i] & HAS) || st.landmark[i] >= 0 || stationAt(st, x + ax, y + ay) || taken.has(i)) { ok = false; break; }
      }
      if (ok) { bd = d2; best = [x, y]; }
    }
    return best;
  }

  /** Little paper flags strung across the streets around the venue. */
  function bunting(p, e, x0, y0, colors) {
    let n = 0;
    for (let y = y0 - 5; y <= y0 + 6 && n < 22; y++) for (let x = x0 - 5; x <= x0 + 6 && n < 22; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const i = idx(x, y);
      if (st.zone[i] !== ZONE.STREET || st.track[i] & HAS || (e.district && st.grid[i] !== e.district) || (x + y) % 2) continue;
      const [wx, wz] = toWorld(x, y);
      const alongX = y % 2 === 0;
      for (let k = 0; k < 9; k++) {
        const f = k / 8 - 0.5;
        const sag = 0.56 - (0.25 - f * f) * 0.28;
        p.add(FLAG, colors[(k + n) % colors.length], { x: wx - (festX0 - 0) + (alongX ? f : 0), y: sag, z: wz - festZ0 + (alongX ? 0 : f), ry: alongX ? 0 : Math.PI / 2 });
      }
      for (const s of [-0.5, 0.5]) p.add(POLE, "#3d454c", { x: wx - festX0 + (alongX ? s : 0), y: 0.3, z: wz - festZ0 + (alongX ? 0 : s) });
      n++;
    }
  }
  const FLAG = new THREE.ConeGeometry(0.035, 0.07, 3).rotateX(Math.PI).rotateY(Math.PI / 6);
  const POLE = new THREE.CylinderGeometry(0.01, 0.012, 0.6, 5);
  let festX0 = 0, festZ0 = 0; // world origin of the fest being built (bunting is placed relative to it)

  function swedishFlag(p, x, z, h = 0.9) {
    p.add(new THREE.CylinderGeometry(0.012, 0.015, h, 5), "#f4f4f4", { x, y: h / 2, z });
    p.add(new THREE.BoxGeometry(0.24, 0.15, 0.008), "#005bac", { x: x + 0.12, y: h - 0.08, z });
    p.add(new THREE.BoxGeometry(0.24, 0.03, 0.01), "#ffcd00", { x: x + 0.12, y: h - 0.08, z });
    p.add(new THREE.BoxGeometry(0.03, 0.15, 0.01), "#ffcd00", { x: x + 0.08, y: h - 0.08, z });
  }

  /** Build one event's decorations; returns animated bits and where the crowd may stand. */
  function buildFest(e, bx, by) {
    const g = new THREE.Group();
    const [tx, tz] = toWorld(bx, by);
    const cx = tx + 0.5, cz = tz + 0.5; // centre of the 2×2 block
    festX0 = cx; festZ0 = cz;
    g.position.set(cx, LAND_TOP, cz);
    const theme = THEMES[e.type] ?? THEMES.fashion;
    const p = parts();
    const anim = [];
    let free = () => true, score = (x, z) => x * x + z * z;
    // a paved square for all of them
    p.add(new THREE.BoxGeometry(1.98, 0.012, 1.98), e.type === "midsummer" ? "#7cc36b" : e.type === "market" ? "#cfc7b4" : "#bdb8ad", { y: 0.006 });
    bunting(p, e, bx, by, theme.flags);

    if (e.type === "concert") {
      p.add(new THREE.BoxGeometry(1.5, 0.14, 0.7), "#2b2f36", { y: 0.07, z: -0.55 });
      p.add(new THREE.BoxGeometry(1.5, 0.75, 0.05), "#16181d", { y: 0.5, z: -0.88 });
      for (const sx of [-0.76, 0.76]) {
        p.add(new THREE.BoxGeometry(0.05, 1.0, 0.05), "#8b9096", { x: sx, y: 0.5, z: -0.22 });
        p.add(new THREE.BoxGeometry(0.18, 0.4, 0.16), "#111317", { x: sx * 1.12, y: 0.2, z: -0.3 });
      }
      p.add(new THREE.BoxGeometry(1.58, 0.05, 0.05), "#8b9096", { y: 1.0, z: -0.22 });
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.48), new THREE.MeshBasicMaterial({ color: "#7c5cff", fog: false }));
      screen.position.set(0, 0.55, -0.85);
      g.add(screen);
      anim.push((t) => screen.material.color.setHSL((t * 0.08) % 1, 0.8, 0.55));
      // the band
      for (let k = 0; k < 4; k++) p.add(people.geometry, ["#ff5fa2", "#ffd23f", "#3ee0d0", "#f4f4f4"][k], { x: -0.45 + k * 0.3, y: 0.14, z: -0.6 });
      // moving spotlights
      ["#ff5fa2", "#3ee0d0", "#ffd23f", "#7c5cff"].forEach((col, k) => {
        const beam = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.4, 14, 1, true).translate(0, -0.7, 0), beamMat(col));
        beam.position.set(-0.6 + k * 0.4, 1.0, -0.22);
        g.add(beam);
        anim.push((t, night) => { beam.rotation.z = Math.sin(t * 0.9 + k * 1.7) * 0.55; beam.rotation.x = -0.45 + Math.cos(t * 0.7 + k) * 0.25; beam.material.opacity = 0.06 + night * 0.22; });
        g.add(glowPoints([[-0.6 + k * 0.4, 0.98, -0.22]], festGlow(0.5, col)));
      });
      free = (x, z) => z > -0.12;
      score = (x, z) => (z + 0.2) * (z + 0.2) + x * x * 0.6;
    } else if (e.type === "derby") {
      p.add(new THREE.BoxGeometry(1.3, 0.02, 0.8), "#3f9d4a", { y: 0.02 });
      p.add(new THREE.BoxGeometry(0.02, 0.025, 0.8), "#ffffff", { y: 0.02 });
      p.add(new THREE.TorusGeometry(0.12, 0.01, 4, 20), "#ffffff", { y: 0.03, rx: Math.PI / 2 });
      for (const sx of [-0.6, 0.6]) p.add(new THREE.BoxGeometry(0.03, 0.12, 0.22), "#ffffff", { x: sx, y: 0.08 });
      const lamps = [];
      for (const [sx, sz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) {
        p.add(new THREE.CylinderGeometry(0.025, 0.035, 1.5, 6), "#8b9096", { x: sx, y: 0.75, z: sz });
        p.add(new THREE.BoxGeometry(0.26, 0.14, 0.04), "#d9dde1", { x: sx * 0.97, y: 1.5, z: sz * 0.97, ry: Math.atan2(sx, sz) });
        lamps.push([sx * 0.95, 1.5, sz * 0.95]);
      }
      g.add(glowPoints(lamps, festGlow(1.4, "#f2f7ff")));
      // two big fan flags that wave
      ["#1f8a4c", "#ffd23f"].forEach((col, k) => {
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.28, 6, 1).translate(0.22, 0, 0), new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.9 }));
        flag.position.set(k ? 0.75 : -0.75, 1.05, k ? 0.55 : -0.55);
        p.add(new THREE.CylinderGeometry(0.01, 0.012, 1.15, 5), "#f4f4f4", { x: k ? 0.75 : -0.75, y: 0.57, z: k ? 0.55 : -0.55 });
        g.add(flag);
        anim.push((t) => { flag.rotation.y = Math.sin(t * 1.6 + k * 2) * 0.6 + (k ? Math.PI : 0); });
      });
      free = (x, z) => Math.abs(x) > 0.7 || Math.abs(z) > 0.45;
      score = (x, z) => Math.min(Math.abs(Math.abs(x) - 0.7), Math.abs(Math.abs(z) - 0.45));
    } else if (e.type === "midsummer") {
      p.add(new THREE.CylinderGeometry(0.025, 0.03, 1.3, 7), "#6d4a2a", { y: 0.65 });
      p.add(new THREE.CylinderGeometry(0.045, 0.045, 1.0, 7), "#4f9d4a", { y: 0.55 });
      p.add(new THREE.BoxGeometry(0.66, 0.05, 0.05), "#4f9d4a", { y: 1.05 });
      for (const sx of [-0.3, 0.3]) {
        p.add(new THREE.TorusGeometry(0.11, 0.028, 5, 14), "#4f9d4a", { x: sx, y: 0.92 });
        for (let k = 0; k < 5; k++) p.add(new THREE.SphereGeometry(0.018, 5, 4), ["#ffd23f", "#ffffff", "#6a8fe0", "#ff8fb1", "#ffd23f"][k], { x: sx + Math.cos(k * 1.26) * 0.11, y: 0.92 + Math.sin(k * 1.26) * 0.11, z: 0.02 });
      }
      for (let k = 0; k < 10; k++) p.add(new THREE.SphereGeometry(0.02, 5, 4), ["#ffd23f", "#ffffff", "#6a8fe0", "#ff8fb1"][k % 4], { x: Math.cos(k * 0.63) * 0.05, y: 0.15 + k * 0.08, z: Math.sin(k * 0.63) * 0.05 });
      swedishFlag(p, -0.85, -0.85);
      swedishFlag(p, 0.7, -0.85);
      // a long table with strawberries and herring
      p.add(new THREE.BoxGeometry(0.9, 0.05, 0.22), "#f4f1ea", { y: 0.14, z: 0.82 });
      p.add(new THREE.BoxGeometry(0.88, 0.12, 0.2), "#8a6a4a", { y: 0.06, z: 0.82 });
      free = (x, z) => { const r = Math.hypot(x, z); return r > 0.22 && r < 0.72; };
      score = (x, z) => Math.hypot(x, z);
    } else if (e.type === "market") {
      // the tree
      for (let k = 0; k < 3; k++) p.add(new THREE.ConeGeometry(0.32 - k * 0.08, 0.38, 9), "#2f7a3e", { y: 0.3 + k * 0.24 });
      p.add(new THREE.CylinderGeometry(0.04, 0.05, 0.2, 6), "#6d4a2a", { y: 0.1 });
      const tree = [];
      for (let k = 0; k < 18; k++) { const h = 0.2 + (k / 18) * 0.65, r = 0.3 * (1 - (h - 0.2) / 0.8) + 0.02; tree.push([Math.cos(k * 2.4) * r, h, Math.sin(k * 2.4) * r]); }
      const twinkle = festGlow(0.28, "#ffd98a");
      g.add(glowPoints(tree, twinkle), glowPoints([[0, 1.0, 0]], festGlow(0.7, "#fff3c8")));
      p.add(new THREE.OctahedronGeometry(0.05), "#ffd23f", { y: 1.0 });
      // red market stalls with snowy roofs
      const stalls = [[-0.7, -0.7, 0], [0, -0.75, 0], [0.7, -0.7, 0], [-0.75, 0.05, 1], [0.75, 0.05, 1], [-0.7, 0.75, 0], [0.7, 0.75, 0]];
      for (const [sx, sz, rot] of stalls) {
        p.add(new THREE.BoxGeometry(0.34, 0.22, 0.24), "#b23a2a", { x: sx, y: 0.11, z: sz, ry: rot * Math.PI / 2 });
        p.add(new THREE.ConeGeometry(0.28, 0.14, 4), "#f4f1ea", { x: sx, y: 0.29, z: sz, ry: Math.PI / 4 + rot * Math.PI / 2 });
        p.add(new THREE.BoxGeometry(0.3, 0.03, 0.06), "#f2d27a", { x: sx, y: 0.16, z: sz + (rot ? 0 : sz < 0 ? 0.13 : -0.13), ry: rot * Math.PI / 2 });
      }
      g.add(glowPoints(stalls.map(([sx, sz]) => [sx, 0.24, sz]), festGlow(0.6, "#ffcf73")));
      free = (x, z) => Math.hypot(x, z) > 0.36 && !stalls.some(([sx, sz]) => Math.abs(x - sx) < 0.22 && Math.abs(z - sz) < 0.2);
      score = (x, z) => hash(Math.round((x + 1) * 40) * 97 + Math.round((z + 1) * 40), 7);
    } else if (e.type === "fashion") {
      p.add(new THREE.BoxGeometry(1.7, 0.08, 0.3), "#f4f4f4", { y: 0.04 });
      p.add(new THREE.BoxGeometry(1.7, 0.01, 0.16), "#ff5fa2", { y: 0.085 });
      for (let k = 0; k < 3; k++) p.add(people.geometry, ["#111111", "#ffffff", "#ff5fa2"][k], { x: -0.5 + k * 0.5, y: 0.08 });
      for (const [sx, sz] of [[-0.9, -0.5], [0.9, -0.5], [-0.9, 0.5], [0.9, 0.5]]) {
        p.add(new THREE.CylinderGeometry(0.012, 0.015, 1.1, 5), "#3d454c", { x: sx, y: 0.55, z: sz });
        p.add(new THREE.BoxGeometry(0.02, 0.5, 0.18), theme.flags[(sx > 0) + (sz > 0) * 2 & 3], { x: sx, y: 0.8, z: sz + 0.1 });
      }
      ["#ffffff", "#ff5fa2"].forEach((col, k) => {
        const beam = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.2, 12, 1, true).translate(0, -0.6, 0), beamMat(col));
        beam.position.set(k ? 0.6 : -0.6, 1.2, 0);
        g.add(beam);
        anim.push((t, night) => { beam.rotation.z = Math.sin(t * 0.8 + k * 3) * 0.4; beam.material.opacity = 0.05 + night * 0.2; });
      });
      free = (x, z) => Math.abs(z) > 0.2;
      score = (x, z) => Math.abs(z);
    } else if (e.type === "nobel") {
      // a red carpet up to the hall, torches, and blue and gold banners
      p.add(new THREE.BoxGeometry(0.3, 0.012, 1.8), "#b3122e", { y: 0.018 });
      for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
        p.add(new THREE.CylinderGeometry(0.015, 0.02, 0.34, 6), "#3b3b3b", { x: side * 0.3, y: 0.17, z: -0.75 + k * 0.5 });
      }
      g.add(glowPoints([-1, 1].flatMap((side) => [0, 1, 2, 3].map((k) => [side * 0.3, 0.38, -0.75 + k * 0.5])), festGlow(0.5, "#ffb347")));
      for (const sx of [-0.8, 0.8]) {
        p.add(new THREE.CylinderGeometry(0.012, 0.015, 1.0, 5), "#d4af37", { x: sx, y: 0.5, z: -0.6 });
        p.add(new THREE.BoxGeometry(0.02, 0.5, 0.22), "#1f3f8a", { x: sx, y: 0.7, z: -0.48 });
      }
      p.add(new THREE.BoxGeometry(0.9, 0.12, 0.1), "#d4af37", { y: 0.55, z: -0.9 });
      free = (x, z) => Math.abs(x) > 0.38 && Math.abs(x) < 0.95;
      score = (x, z) => Math.abs(Math.abs(x) - 0.4) + Math.abs(z) * 0.3;
    } else if (e.type === "pride") {
      // a rainbow stage and rainbow flags everywhere
      const rainbow = THEMES.pride.flags;
      p.add(new THREE.BoxGeometry(1.4, 0.12, 0.6), "#2b2f36", { y: 0.06, z: -0.6 });
      rainbow.forEach((c, k) => p.add(new THREE.BoxGeometry(1.4, 0.08, 0.04), c, { y: 0.3 + k * 0.08, z: -0.88 }));
      for (const [sx, sz] of [[-0.85, 0.2], [0.85, 0.2], [-0.85, 0.85], [0.85, 0.85]]) {
        p.add(new THREE.CylinderGeometry(0.012, 0.015, 1.0, 5), "#f4f4f4", { x: sx, y: 0.5, z: sz });
        rainbow.forEach((c, k) => p.add(new THREE.BoxGeometry(0.3, 0.03, 0.008), c, { x: sx + 0.15, y: 0.95 - k * 0.03, z: sz }));
      }
      rainbow.slice(0, 4).forEach((col, k) => {
        const beam = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.2, 12, 1, true).translate(0, -0.6, 0), beamMat(col));
        beam.position.set(-0.5 + k * 0.33, 0.95, -0.35);
        g.add(beam);
        anim.push((t, night) => { beam.rotation.z = Math.sin(t * 1.1 + k * 1.5) * 0.5; beam.material.opacity = 0.06 + night * 0.2; });
      });
      free = (x, z) => z > -0.2;
      score = (x, z) => (z + 0.25) * (z + 0.25) + x * x * 0.5;
    } else if (e.type === "hockey") {
      // an outdoor rink with boards, lines and floodlights
      p.add(new THREE.BoxGeometry(1.3, 0.02, 0.8), "#eef6fb", { y: 0.02 });
      p.add(new THREE.BoxGeometry(0.03, 0.025, 0.8), "#d0021b", { y: 0.022 });
      for (const sx of [-0.3, 0.3]) p.add(new THREE.BoxGeometry(0.03, 0.025, 0.8), "#005bac", { x: sx, y: 0.022 });
      for (const sz of [-0.41, 0.41]) p.add(new THREE.BoxGeometry(1.32, 0.08, 0.02), "#f4f4f4", { y: 0.05, z: sz });
      for (const sx of [-0.66, 0.66]) p.add(new THREE.BoxGeometry(0.02, 0.08, 0.84), "#f4f4f4", { x: sx, y: 0.05 });
      const lamps = [];
      for (const [sx, sz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) {
        p.add(new THREE.CylinderGeometry(0.025, 0.035, 1.4, 6), "#8b9096", { x: sx, y: 0.7, z: sz });
        lamps.push([sx * 0.95, 1.4, sz * 0.95]);
      }
      g.add(glowPoints(lamps, festGlow(1.3, "#f2f7ff")));
      free = (x, z) => Math.abs(x) > 0.7 || Math.abs(z) > 0.45;
      score = (x, z) => Math.min(Math.abs(Math.abs(x) - 0.7), Math.abs(Math.abs(z) - 0.45));
    } else if (e.type === "culture") {
      // paper lanterns strung over the square and a small stage for readings
      p.add(new THREE.BoxGeometry(0.7, 0.1, 0.4), "#6b4b3a", { y: 0.05, z: -0.7 });
      const lanterns = [];
      for (let k = 0; k < 4; k++) for (let j = 0; j < 7; j++) {
        const x = -0.85 + j * 0.28, z = -0.6 + k * 0.45, y = 0.62 - Math.sin((j / 6) * Math.PI) * 0.08;
        p.add(new THREE.SphereGeometry(0.035, 6, 5), THEMES.culture.flags[(j + k) % 4], { x, y, z });
        lanterns.push([x, y, z]);
      }
      g.add(glowPoints(lanterns, festGlow(0.32, "#ffb35c")));
      for (const sx of [-0.95, 0.95]) p.add(new THREE.CylinderGeometry(0.012, 0.015, 0.7, 5), "#3d454c", { x: sx, y: 0.35 });
      free = (x, z) => z > -0.45;
      score = (x, z) => hash(Math.round((x + 1) * 40) * 97 + Math.round((z + 1) * 40), 9);
    } else if (e.type === "marathon") {
      // the finish arch, the clock, and a row of flags
      for (const sx of [-0.55, 0.55]) p.add(new THREE.BoxGeometry(0.1, 0.9, 0.1), "#2f7de1", { x: sx, y: 0.45 });
      p.add(new THREE.BoxGeometry(1.2, 0.2, 0.1), "#2f7de1", { y: 0.95 });
      p.add(new THREE.BoxGeometry(0.5, 0.12, 0.012), "#ffffff", { y: 0.95, z: 0.056 });
      p.add(new THREE.BoxGeometry(0.3, 0.14, 0.06), "#111317", { y: 1.15 });
      p.add(new THREE.BoxGeometry(0.2, 0.012, 1.98), "#f4f4f4", { y: 0.014 });
      for (let k = 0; k < 6; k++) swedishFlag(p, -0.9 + k * 0.36, 0.92, 0.6);
      free = (x, z) => Math.abs(x) > 0.18;
      score = (x, z) => Math.abs(Math.abs(x) - 0.25) + Math.abs(z) * 0.2;
    } else {
      // tech fair: a white dome, blue banners and a big screen
      p.add(new THREE.SphereGeometry(0.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1), "#e8f1f8", { z: -0.35 });
      p.add(new THREE.BoxGeometry(0.3, 0.3, 0.05), "#1f2c39", { y: 0.15, z: 0.22 });
      for (const sx of [-0.85, -0.45, 0.45, 0.85]) {
        p.add(new THREE.CylinderGeometry(0.012, 0.015, 1.0, 5), "#3d454c", { x: sx, y: 0.5, z: 0.4 });
        p.add(new THREE.BoxGeometry(0.02, 0.45, 0.16), sx < 0 ? "#2f7de1" : "#3ee0d0", { x: sx, y: 0.72, z: 0.48 });
      }
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.36), new THREE.MeshBasicMaterial({ color: "#2f7de1", fog: false }));
      screen.position.set(0.0, 0.62, 0.1);
      g.add(screen);
      anim.push((t) => screen.material.color.setHSL(0.55 + Math.sin(t * 0.5) * 0.06, 0.75, 0.5 + Math.sin(t * 3) * 0.05));
      free = (x, z) => z > 0.3 || Math.hypot(x, z + 0.35) > 0.66;
      score = (x, z) => Math.hypot(x, z - 0.4);
    }

    const mesh = new THREE.Mesh(p.merge(), vcMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    // places to stand: a jittered grid inside the square, best spots first
    const spots = [];
    for (let z = -0.94; z <= 0.94; z += 0.075) for (let x = -0.94; x <= 0.94; x += 0.075) {
      const jx = x + (hash(spots.length + 1, e.uid) - 0.5) * 0.04, jz = z + (hash(spots.length + 7, e.uid) - 0.5) * 0.04;
      if (free(jx, jz)) spots.push([jx, jz, score(jx, jz)]);
    }
    spots.sort((a, b) => a[2] - b[2]);
    return { group: g, anim, spots, cx, cz, theme };
  }

  /**
   * A walk from tile (sx, sy) to the 2×2 venue at b, over land or road bridges, along streets
   * and parks where it can (cutting through a block costs more). World-space points with their
   * running length, or null when the venue can't be reached on foot.
   */
  function walkPath(sx, sy, b) {
    const walkable = (i) => st.grid[i] !== "~" || drivable(st, i);
    const cost = (i) => (st.zone[i] === ZONE.LOT && st.level[i] ? 4 : 1);
    const start = idx(sx, sy);
    if (!walkable(start)) return null;
    const goal = new Set([[0, 0], [1, 0], [0, 1], [1, 1]].map(([ax, ay]) => idx(b[0] + ax, b[1] + ay)));
    const dist = new Map([[start, 0]]), prev = new Map();
    const open = [[0, start]];
    let end = -1;
    while (open.length) {
      let bi = 0;
      for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
      const [d, i] = open[bi];
      open[bi] = open[open.length - 1]; open.pop();
      if (d > dist.get(i)) continue;
      if (goal.has(i)) { end = i; break; }
      if (d > 60) break;
      const x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = idx(nx, ny);
        if (!walkable(j)) continue;
        const nd = d + cost(j);
        if (nd < (dist.get(j) ?? Infinity)) { dist.set(j, nd); prev.set(j, i); open.push([nd, j]); }
      }
    }
    if (end < 0) return null;
    const tiles = [end];
    while (tiles[tiles.length - 1] !== start) tiles.push(prev.get(tiles[tiles.length - 1]));
    tiles.reverse();
    const [vx, vz] = toWorld(b[0] + 0.5, b[1] + 0.5);
    const pts = tiles.map((i) => toWorld(i % W, (i / W) | 0));
    pts.push([vx, vz]);
    const len = [0];
    for (let k = 1; k < pts.length; k++) len.push(len[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
    return { pts, len, total: len[len.length - 1] };
  }

  /** Rebuild decorations when an event is being set up, starts or ends. */
  function syncFests() {
    const list = (st.happenings ?? []).filter((e) => e.district && !e.done && st.t >= e.start - 3 * GAME_HOUR);
    const key = list.map((e) => e.uid).join(",");
    if (key === festKey) return;
    festKey = key;
    for (const f of fests) festGroup.remove(f.group);
    fests = [];
    festTiles.clear();
    for (const e of list) {
      const b = venueFor(e, festTiles);
      if (!b) continue;
      for (const [ax, ay] of [[0, 0], [1, 0], [0, 1], [1, 1]]) festTiles.add(idx(b[0] + ax, b[1] + ay));
      const f = buildFest(e, b[0], b[1]);
      f.e = e;
      f.tile = b;
      // walkers follow a path over land from each of the district's stations (never across water)
      f.hosts = st.stations.filter((s) => (s.group ?? s.id) === s.id && s.d === e.district).map((s) => walkPath(s.x, s.y, b)).filter(Boolean);
      festGroup.add(f.group);
      fests.push(f);
    }
    buildBuildings(); // clear the square (or put the houses back)
  }

  const crowdColor = new THREE.Color();
  function updateFests(t) {
    syncFests();
    const night = lastTime.glow ?? 0;
    for (const m of festGlows) m.opacity = 0.35 + night * 0.65;
    const m = new THREE.Matrix4();
    let k = 0;
    for (const f of fests) {
      const e = f.e;
      for (const a of f.anim) a(t, night);
      if (!e.started) continue;
      // after the event the crowd thins out over two game hours
      const leaving = st.t >= e.end ? Math.max(0, 1 - (st.t - e.end) / (2 * GAME_HOUR)) : 1;
      const there = Math.min(f.spots.length, Math.round((14 + e.served * 1.1) * leaving));
      const style = f.theme.style;
      const pal = f.theme.crowd;
      for (let j = 0; j < there && k < CROWD_MAX; j++, k++) {
        let [x, z] = f.spots[j];
        let y = 0;
        const ph = hash(j, e.uid + 3) * 6.28;
        if (style === "dance") y = Math.abs(Math.sin(t * 5.5 + ph)) * 0.05;
        else if (style === "cheer") y = Math.max(0, Math.sin(t * 3 + ph)) ** 6 * 0.08;
        else if (style === "ring") {
          const r = Math.hypot(x, z), a = Math.atan2(z, x) + t * (Math.floor(r * 10) % 2 ? 0.35 : -0.35);
          x = Math.cos(a) * r; z = Math.sin(a) * r;
          y = Math.abs(Math.sin(t * 4 + r * 8)) * 0.035; // små grodorna
        } else { x += Math.sin(t * 0.4 + ph) * 0.04; z += Math.cos(t * 0.33 + ph) * 0.04; }
        m.makeTranslation(f.cx + x, LAND_TOP + 0.012 + y, f.cz + z);
        crowd.setMatrixAt(k, m);
        crowd.setColorAt(k, pal ? crowdColor.set(pal[j % pal.length]) : crowdColor.setHSL(hash(j, e.uid) , 0.55, 0.55));
      }
      // people walking between the district's stations and the venue
      if (!f.hosts.length) continue;
      const toVenue = st.t < e.end;
      const walkers = Math.min(160, Math.round((10 + e.served * 0.35) * (toVenue ? 1 : leaving)));
      for (let j = 0; j < walkers && k < CROWD_MAX; j++, k++) {
        const path = f.hosts[j % f.hosts.length];
        let u = (t * 0.32 / Math.max(1, path.total) + hash(j, e.uid + 9)) % 1;
        if (!toVenue) u = 1 - u;
        // along the path, each walker a little to one side of it
        const d = u * path.total, side = (hash(j, e.uid + 11) - 0.5) * 0.5;
        let s = 1;
        while (s < path.len.length - 1 && path.len[s] < d) s++;
        const [ax, az] = path.pts[s - 1], [bx, bz] = path.pts[s];
        const seg = Math.max(1e-6, path.len[s] - path.len[s - 1]), w = Math.min(1, Math.max(0, (d - path.len[s - 1]) / seg));
        const nx = -(bz - az) / seg, nz = (bx - ax) / seg;
        const x = ax + (bx - ax) * w + nx * side, z = az + (bz - az) * w + nz * side;
        m.makeTranslation(x, LAND_TOP + Math.abs(Math.sin(t * 9 + j)) * 0.012, z);
        crowd.setMatrixAt(k, m);
        crowd.setColorAt(k, pal ? crowdColor.set(pal[(j * 3) % pal.length]) : crowdColor.setHSL(hash(j, e.uid + 5), 0.5, 0.55));
      }
    }
    crowd.count = k;
    crowd.instanceMatrix.needsUpdate = true;
    if (crowd.instanceColor) crowd.instanceColor.needsUpdate = true;
  }

  // snow: falling flakes around the view, and a white dusting on land
  const SNOW_N = 2600;
  const snowPos = new Float32Array(SNOW_N * 3);
  for (let i = 0; i < SNOW_N; i++) { snowPos[i * 3] = (Math.random() - 0.5) * 50; snowPos[i * 3 + 1] = Math.random() * 16; snowPos[i * 3 + 2] = (Math.random() - 0.5) * 40; }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  const flakeTex = (() => { const cv = document.createElement("canvas"); cv.width = cv.height = 32; const g = cv.getContext("2d"); const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16); grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.45, "rgba(255,255,255,0.85)"); grd.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = grd; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(cv); })();
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: "#ffffff", map: flakeTex, size: 0.13, transparent: true, opacity: 0, depthWrite: false }));
  snow.frustumCulled = false;
  scene.add(snow);
  const snowCoverMat = new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#3a4450", roughness: 1, transparent: true, opacity: 0, depthWrite: false });
  snowCoverMat.onBeforeCompile = (shader) => {
    shader.uniforms.landMask = { value: landMask };
    shader.uniforms.mapSize = { value: new THREE.Vector2(W, H) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMaskPos;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvMaskPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMaskPos;\nuniform sampler2D landMask;\nuniform vec2 mapSize;")
      .replace("void main() {", "void main() {\n  vec2 muv = (vMaskPos.xz + mapSize * 0.5) / mapSize;\n  if (muv.x < 0.0 || muv.x > 1.0 || muv.y < 0.0 || muv.y > 1.0 || texture2D(landMask, muv).r < 0.5) discard;");
  };
  const snowCover = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), snowCoverMat);
  snowCover.position.y = LAND_TOP + 0.016;
  snowCover.receiveShadow = true;
  snowCover.renderOrder = 1;
  scene.add(snowCover);
  let snowAmt = 0, lastSnowT = 0;
  function updateSnow(t) {
    const storm = (st.happenings ?? []).find((e) => e.slow && e.started && !e.done);
    const target = storm ? 1 : season === "winter" ? 0.62 : 0;
    const dt = Math.min(0.1, Math.max(0, t - lastSnowT));
    lastSnowT = t;
    snowAmt += (target - snowAmt) * Math.min(1, dt * 0.4);
    snow.visible = snowAmt > 0.01;
    snowCover.visible = snowAmt > 0.01;
    if (!snow.visible) return;
    snow.material.opacity = storm ? 0.9 * snowAmt : 0;
    snowCoverMat.opacity = 0.82 * snowAmt;
    const c = controls.target;
    for (let i = 0; i < SNOW_N; i++) {
      let y = snowPos[i * 3 + 1] - dt * (1.1 + (i % 5) * 0.15);
      if (y < 0) y += 16;
      snowPos[i * 3 + 1] = y;
      snowPos[i * 3] += Math.sin(t * 0.8 + i) * dt * 0.25;
    }
    snow.position.set(c.x, 0, c.z);
    snowGeo.attributes.position.needsUpdate = true;
  }

  // ---------------------------------------------------------------- the city grows: clouds over closed districts
  let openBounds = { x0: -W / 2 - 6, x1: W / 2 + 6, z0: -H / 2 - 6, z1: H / 2 + 6 };
  function computeBounds() {
    let x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (let i = 0; i < W * H; i++) {
      if (st.grid[i] === "~" || !isOpenDistrict(st, st.grid[i])) continue;
      const x = i % W, y = (i / W) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const m = 7;
    const [ax, az] = toWorld(x0, y0), [bx, bz] = toWorld(x1, y1);
    openBounds = { x0: ax - m, x1: bx + m, z0: az - m, z1: bz + m };
  }
  const cloudGeo = (() => {
    const p = parts();
    p.add(new THREE.IcosahedronGeometry(0.55, 1), "#ffffff", { y: 0.1 });
    p.add(new THREE.IcosahedronGeometry(0.42, 1), "#f7f9fb", { x: 0.5, y: -0.02, z: 0.1 });
    p.add(new THREE.IcosahedronGeometry(0.4, 1), "#f4f7fa", { x: -0.48, y: -0.04, z: -0.05 });
    p.add(new THREE.IcosahedronGeometry(0.34, 1), "#ffffff", { x: 0.1, y: 0.02, z: 0.42 });
    p.add(new THREE.IcosahedronGeometry(0.32, 1), "#eef2f6", { x: -0.15, y: -0.05, z: -0.4 });
    return p.merge();
  })();
  const cloudMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, transparent: true, opacity: 0.96 });
  const clouds = new Map(); // district -> { mesh, items, fade }
  function buildClouds() {
    for (const [, c] of clouds) scene.remove(c.mesh);
    clouds.clear();
    const by = {};
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = idx(x, y), g = st.grid[i];
      if (g === "~" || isOpenDistrict(st, g)) continue;
      // one puff every couple of tiles, a little jittered
      if ((x + (y % 2) * 1) % 2 || y % 2) continue;
      (by[g] ??= []).push(i);
    }
    for (const [d, tiles] of Object.entries(by)) {
      const mesh = new THREE.InstancedMesh(cloudGeo, cloudMat, tiles.length);
      const items = tiles.map((i) => {
        const [wx, wz] = toWorld(i % W, (i / W) | 0);
        return { x: wx + (hash(i, 51) - 0.5) * 1.2, y: 1.3 + hash(i, 52) * 0.9, z: wz + (hash(i, 53) - 0.5) * 1.2, s: 1.4 + hash(i, 54) * 1.1, r: hash(i, 55) * 6.28, ph: hash(i, 56) * 6.28 };
      });
      mesh.castShadow = true;
      scene.add(mesh);
      clouds.set(d, { mesh, items, fade: null });
    }
  }
  const cm = new THREE.Matrix4(), cq = new THREE.Quaternion(), cs = new THREE.Vector3(), cp = new THREE.Vector3(), yAxis = new THREE.Vector3(0, 1, 0);
  function updateClouds(t, now) {
    for (const [d, c] of clouds) {
      const k = c.fade ? Math.min(1, (now - c.fade) / 2600) : 0;
      c.items.forEach((it, j) => {
        const lift = k * k * 6, shrink = 1 - k;
        cp.set(it.x + Math.sin(t * 0.1 + it.ph) * 0.3 + k * 3 * Math.cos(it.ph), it.y + Math.sin(t * 0.4 + it.ph) * 0.08 + lift, it.z + k * 3 * Math.sin(it.ph));
        cq.setFromAxisAngle(yAxis, it.r);
        cs.setScalar(it.s * Math.max(0.001, shrink));
        cm.compose(cp, cq, cs);
        c.mesh.setMatrixAt(j, cm);
      });
      c.mesh.instanceMatrix.needsUpdate = true;
      if (k >= 1) { scene.remove(c.mesh); clouds.delete(d); }
    }
  }
  /** Buildings that rise out of the ground (when a district opens), staggered by start time. */
  const rises = new Map();
  /** A district joins the city: clouds lift, houses grow up in a wave from where you came from. */
  function openDistrict(d, via) {
    computeBounds();
    computeRamps();
    buildLand();
    buildLamps();
    buildBuildings();
    const now = performance.now();
    const c = clouds.get(d);
    if (c) c.fade = now;
    // the wave starts at the edge nearest the district you grew from
    const from = [];
    for (let i = 0; i < W * H; i++) if (st.grid[i] === via) from.push(i);
    let fx = 0, fy = 0;
    for (const i of from) { fx += i % W; fy += (i / W) | 0; }
    fx /= from.length || 1; fy /= from.length || 1;
    for (let i = 0; i < W * H; i++) {
      if (st.grid[i] !== d || !buildingIndex.has(i)) continue;
      const dist = Math.hypot((i % W) - fx, ((i / W) | 0) - fy);
      rises.set(i, now + 600 + dist * 90 + hash(i, 60) * 300);
    }
  }
  function updateRises(now) {
    if (!rises.size) return;
    const m = new THREE.Matrix4(), sc = new THREE.Vector3();
    for (const [i, start] of rises) {
      const k = (now - start) / 700;
      const f = k <= 0 ? 0.001 : k >= 1 ? 1 : 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
      for (const it of buildingIndex.get(i) ?? []) {
        sc.copy(it.scale);
        sc.y *= f;
        m.compose(it.pos, it.q, sc);
        it.mesh.setMatrixAt(it.k, m);
        it.mesh.instanceMatrix.needsUpdate = true;
      }
      if (k >= 1) rises.delete(i);
    }
  }

  // ---------------------------------------------------------------- new places (council projects)
  let placeGroup = null;
  const placeGeoCache = new Map();
  function placeGeo(kind) {
    if (placeGeoCache.has(kind)) return placeGeoCache.get(kind);
    const p = parts();
    const win = (x, y, z, w, h, ry = 0) => p.add(new THREE.BoxGeometry(w, h, 0.01), "#3b5266", { x, y, z, ry });
    if (kind === "hospital") {
      p.add(new THREE.BoxGeometry(0.84, 0.62, 0.7), "#f4f4ef", { y: 0.31 });
      for (let k = 0; k < 3; k++) win(0, 0.15 + k * 0.18, 0.355, 0.7, 0.07);
      p.add(new THREE.BoxGeometry(0.3, 0.02, 0.08), "#e5484d", { y: 0.63 });
      p.add(new THREE.BoxGeometry(0.08, 0.02, 0.3), "#e5484d", { y: 0.63 });
      p.add(new THREE.CylinderGeometry(0.16, 0.16, 0.012, 16), "#9fa8ad", { x: 0.22, y: 0.625, z: -0.18 }); // helipad
    } else if (kind === "arena") {
      p.add(new THREE.CylinderGeometry(0.46, 0.48, 0.24, 24), "#e9ecef", { y: 0.12 });
      p.add(new THREE.CylinderGeometry(0.36, 0.36, 0.02, 24), "#3fa45a", { y: 0.245 });
      p.add(new THREE.TorusGeometry(0.42, 0.03, 4, 24), "#2f7de1", { y: 0.24, rx: Math.PI / 2 });
    } else if (kind === "school") {
      p.add(new THREE.BoxGeometry(0.86, 0.34, 0.36), "#e8b04a", { y: 0.17, z: -0.2 });
      p.add(new THREE.BoxGeometry(0.36, 0.34, 0.5), "#e8b04a", { x: -0.25, y: 0.17, z: 0.18 });
      p.add(new THREE.BoxGeometry(0.9, 0.05, 0.4), "#8f4a36", { y: 0.365, z: -0.2 });
      for (let k = 0; k < 4; k++) win(-0.3 + k * 0.2, 0.2, -0.015, 0.1, 0.12);
      p.add(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 12), "#ffffff", { x: 0.2, y: 0.3, z: -0.015, rx: Math.PI / 2 });
    } else if (kind === "office park") {
      p.add(new THREE.BoxGeometry(0.32, 1.25, 0.32), "#5d8fb8", { x: -0.2, y: 0.625, z: -0.15 });
      p.add(new THREE.BoxGeometry(0.3, 0.9, 0.3), "#7aa9cc", { x: 0.22, y: 0.45, z: 0.15 });
      for (let k = 0; k < 8; k++) p.add(new THREE.BoxGeometry(0.33, 0.012, 0.33), "#d8e4ea", { x: -0.2, y: 0.1 + k * 0.15, z: -0.15 });
      for (let k = 0; k < 6; k++) p.add(new THREE.BoxGeometry(0.31, 0.012, 0.31), "#d8e4ea", { x: 0.22, y: 0.1 + k * 0.14, z: 0.15 });
    } else if (kind === "shopping centre") {
      p.add(new THREE.BoxGeometry(0.9, 0.28, 0.8), "#d9d2c3", { y: 0.14 });
      ["#e5484d", "#f2a516", "#2f7de1", "#3fb35a"].forEach((c, k) => p.add(new THREE.BoxGeometry(0.2, 0.06, 0.01), c, { x: -0.32 + k * 0.21, y: 0.24, z: 0.405 }));
      win(0, 0.08, 0.405, 0.7, 0.1);
      p.add(new THREE.BoxGeometry(0.4, 0.06, 0.4), "#9fcfe0", { y: 0.31 });
    } else {
      // museum: a little temple of culture
      p.add(new THREE.BoxGeometry(0.8, 0.06, 0.62), "#e8e1d2", { y: 0.03 });
      p.add(new THREE.BoxGeometry(0.66, 0.34, 0.42), "#efe7d6", { y: 0.23, z: -0.06 });
      for (let k = 0; k < 6; k++) p.add(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 8), "#ffffff", { x: -0.3 + k * 0.12, y: 0.23, z: 0.22 });
      p.add(new THREE.BoxGeometry(0.78, 0.05, 0.58), "#e8e1d2", { y: 0.42 });
      p.add(new THREE.ConeGeometry(0.46, 0.18, 3), "#d6cbb2", { y: 0.53, z: 0.0, rz: 0, ry: Math.PI / 2, rx: 0 });
    }
    const g = p.merge();
    placeGeoCache.set(kind, g);
    return g;
  }
  function buildPlaces() {
    if (placeGroup) world.remove(placeGroup);
    placeGroup = new THREE.Group();
    for (const q of st.places ?? []) {
      if (!isOpenDistrict(st, st.grid[q.i])) continue;
      const [wx, wz] = toWorld(q.x, q.y);
      const mesh = new THREE.Mesh(placeGeo(q.kind), vcMat);
      mesh.position.set(wx, LAND_TOP, wz);
      mesh.rotation.y = (q.i % 4) * (Math.PI / 2);
      mesh.castShadow = mesh.receiveShadow = true;
      placeGroup.add(mesh);
    }
    world.add(placeGroup);
  }
  function addPlace() { buildPlaces(); buildBuildings(); }

  // ---------------------------------------------------------------- junctions: yellow boxes and signals
  let junctionGroup = null, junctionList = [], junctionLights = null;
  const boxTex = (() => {
    const cv = document.createElement("canvas");
    cv.width = cv.height = 64;
    const g = cv.getContext("2d");
    g.strokeStyle = "#ffd21f";
    g.lineWidth = 3;
    g.strokeRect(3, 3, 58, 58);
    g.beginPath();
    for (let k = -64; k < 128; k += 16) { g.moveTo(k, 0); g.lineTo(k + 64, 64); g.moveTo(k + 64, 0); g.lineTo(k, 64); }
    g.lineWidth = 2;
    g.stroke();
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const boxMat = new THREE.MeshBasicMaterial({ map: boxTex, transparent: true, opacity: 0.85, depthWrite: false });
  const mastGeo = (() => { const p = parts(); p.add(new THREE.CylinderGeometry(0.014, 0.018, 0.5, 6), "#2a2f33", { y: 0.25 }); p.add(new THREE.BoxGeometry(0.07, 0.12, 0.05), "#1d2226", { y: 0.52 }); return p.merge(); })();
  const signalMat = new THREE.PointsMaterial({ size: 0.38, map: glowTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  function buildJunctions() {
    if (junctionGroup) world.remove(junctionGroup);
    junctionGroup = new THREE.Group();
    junctionList = junctionTiles(st);
    if (junctionList.length) {
      const boxes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2), boxMat, junctionList.length);
      const masts = new THREE.InstancedMesh(mastGeo, vcMat, junctionList.length);
      const m = new THREE.Matrix4();
      const pos = new Float32Array(junctionList.length * 3), col = new Float32Array(junctionList.length * 3);
      junctionList.forEach((i, k) => {
        const [wx, wz] = toWorld(i % W, (i / W) | 0);
        m.makeTranslation(wx, LAND_TOP + 0.006, wz);
        boxes.setMatrixAt(k, m);
        m.makeTranslation(wx + 0.46, LAND_TOP, wz - 0.46);
        masts.setMatrixAt(k, m);
        pos[k * 3] = wx + 0.46; pos[k * 3 + 1] = LAND_TOP + 0.53; pos[k * 3 + 2] = wz - 0.44;
      });
      boxes.renderOrder = 1;
      masts.castShadow = true;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      junctionLights = new THREE.Points(g, signalMat);
      junctionGroup.add(boxes, masts, junctionLights);
    } else junctionLights = null;
    world.add(junctionGroup);
  }
  const RED = new THREE.Color("#ff3b30"), GREEN = new THREE.Color("#3fdc6a");
  function updateSignals() {
    if (!junctionLights) return;
    const waiting = new Set(st.vehicles.filter((v) => v.waitJ != null).map((v) => v.waitJ));
    const col = junctionLights.geometry.attributes.color.array;
    junctionList.forEach((i, k) => { const c = waiting.has(i) ? RED : GREEN; col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b; });
    junctionLights.geometry.attributes.color.needsUpdate = true;
  }

  // ---------------------------------------------------------------- tutorial: glowing tiles to build on, and an arrow
  let guide = null;
  const guideMat = new THREE.MeshBasicMaterial({ color: "#ffd84d", transparent: true, opacity: 0.8, depthWrite: false, fog: false });
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: "#d2a447", fog: false }));
  arrow.visible = false;
  scene.add(arrow);
  function setGuide(tiles) {
    if (guide) scene.remove(guide);
    guide = null;
    arrow.visible = false;
    if (!tiles?.length) return;
    guide = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), guideMat, tiles.length);
    const m = new THREE.Matrix4();
    tiles.forEach(([x, y], k) => { const [wx, wz] = toWorld(x, y); m.makeTranslation(wx, LAND_TOP + 0.05, wz); guide.setMatrixAt(k, m); });
    guide.renderOrder = 4;
    scene.add(guide);
    const [ax, az] = toWorld(tiles[0][0], tiles[0][1]);
    arrow.position.set(ax, LAND_TOP + 1.2, az);
    arrow.userData.y = LAND_TOP + 1.2;
    arrow.visible = true;
  }
  function updateGuide(t) {
    if (!guide) return;
    guideMat.opacity = 0.62 + Math.sin(t * 3) * 0.22;
    arrow.position.y = arrow.userData.y + Math.abs(Math.sin(t * 2.4)) * 0.3;
    arrow.rotation.y = t;
  }

  // ---------------------------------------------------------------- smoke from broken-down vehicles
  const SMOKE_N = 160;
  const smokePos = new Float32Array(SMOKE_N * 3);
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute("position", new THREE.BufferAttribute(smokePos, 3));
  const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({ size: 0.55, map: glowTex, color: "#6b6f75", transparent: true, opacity: 0.75, depthWrite: false }));
  smoke.frustumCulled = false;
  scene.add(smoke);
  function updateSmoke(t) {
    let k = 0;
    for (const v of st.vehicles) {
      if (!(v.broken > 0)) continue;
      const g = vehicleMeshes.get(v.id);
      const sec = g?.userData.secs[0];
      if (!sec?.visible) continue;
      for (let j = 0; j < 8 && k < SMOKE_N; j++, k++) {
        const u = (t * 0.6 + j / 8) % 1;
        smokePos[k * 3] = sec.position.x + Math.sin(j * 2.1 + t) * 0.12 * u;
        smokePos[k * 3 + 1] = sec.position.y + 0.45 + u * 1.1;
        smokePos[k * 3 + 2] = sec.position.z + Math.cos(j * 1.7 + t) * 0.12 * u;
      }
    }
    smokeGeo.setDrawRange(0, k);
    smokeGeo.attributes.position.needsUpdate = true;
  }

  // ---------------------------------------------------------------- problems overlay
  let overlay = null; // { group, rings, arcs, full: Set }
  const ringGeo = new THREE.RingGeometry(0.5, 0.72, 28).rotateX(-Math.PI / 2);
  const RING_COLORS = ["#3fb35a", "#f2a516", "#e5484d"];
  const unservedGeo = new THREE.PlaneGeometry(0.92, 0.92).rotateX(-Math.PI / 2);
  const markerGeo = new THREE.ConeGeometry(0.11, 0.24, 4).rotateX(Math.PI);
  const markers = new THREE.InstancedMesh(markerGeo, new THREE.MeshBasicMaterial({ color: "#e5484d", fog: false }), 96);
  markers.count = 0;
  markers.frustumCulled = false;
  scene.add(markers);
  /** Show (or hide, with null) what's going wrong: from problemReport() in world.js. */
  // ---- traffic on the map: streets glow amber to red with cars; a trip that needs a car gets an arc
  let trafficView = null, trafficOn = false, tripArc = null;
  const tileGeoFlat = new THREE.PlaneGeometry(0.96, 0.96).rotateX(-Math.PI / 2);
  const JAM_AMBER = new THREE.Color("#f2b134"), JAM_RED = new THREE.Color("#e5484d");
  function buildTrafficView() {
    if (trafficView) scene.remove(trafficView.mesh);
    trafficView = null;
    if (!trafficOn || !st) return;
    const tl = trafficLevels(st);
    const list = [];
    for (let i = 0; i < W * H; i++) { const l = tl.level(i); if (l > 0.04) list.push([i, l]); }
    const mesh = new THREE.InstancedMesh(tileGeoFlat, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55, depthWrite: false, fog: false }), Math.max(1, list.length));
    const m = new THREE.Matrix4(), c = new THREE.Color();
    list.forEach(([i, l], k) => {
      const [wx, wz] = toWorld(i % W, (i / W) | 0);
      m.makeTranslation(wx, LAND_TOP + 0.012, wz);
      mesh.setMatrixAt(k, m);
      mesh.setColorAt(k, c.copy(JAM_AMBER).lerp(JAM_RED, Math.min(1, l * 1.6)));
    });
    mesh.count = list.length;
    mesh.renderOrder = 2;
    scene.add(mesh);
    trafficView = { mesh, at: tl.at, rush: Math.round(tl.rush * 10) };
  }
  function setTrafficView(on) { trafficOn = on; buildTrafficView(); }
  function updateTrafficView(t) {
    if (trafficOn && st) { const tl = trafficLevels(st); if (!trafficView || tl.at !== trafficView.at || Math.round(tl.rush * 10) !== trafficView.rush) buildTrafficView(); }
    if (tripArc) {
      const age = t - tripArc.t0;
      tripArc.tube.material.opacity = Math.max(0, 0.7 * Math.min(1, (12 - age) / 2));
      const arr = tripArc.dots.geometry.attributes.position.array;
      for (let k = 0; k < tripArc.n; k++) { tripArc.curve.getPoint((t * 0.18 + k / tripArc.n) % 1, ovP); arr[k * 3] = ovP.x; arr[k * 3 + 1] = ovP.y; arr[k * 3 + 2] = ovP.z; }
      tripArc.dots.geometry.attributes.position.needsUpdate = true;
      if (age > 12) { scene.remove(tripArc.group); tripArc = null; }
    }
  }
  /** Draw an arc for a trip from (ax, ay) to (bx, by) that people would like to make without a car. */
  function showTrip(ax, ay, bx, by) {
    if (tripArc) scene.remove(tripArc.group);
    if (ax == null) { tripArc = null; return; } // just clear it
    const [x0, z0] = toWorld(ax, ay), [x1, z1] = toWorld(bx, by);
    const dist = Math.hypot(x0 - x1, z0 - z1);
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x0, LAND_TOP + 0.3, z0), new THREE.Vector3((x0 + x1) / 2, 2.5 + dist * 0.22, (z0 + z1) / 2), new THREE.Vector3(x1, LAND_TOP + 0.3, z1));
    const group = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.12, 8), new THREE.MeshBasicMaterial({ color: "#d2a447", transparent: true, opacity: 0.7, depthWrite: false, fog: false }));
    const n = 14, g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const dots = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.7, map: glowTex, color: "#fff1c4", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    dots.frustumCulled = false;
    group.add(tube, dots);
    // pins at both ends
    for (const [x, z] of [[x0, z0], [x1, z1]]) { const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 8), new THREE.MeshBasicMaterial({ color: "#d2a447", fog: false })); pin.position.set(x, LAND_TOP + 0.3, z); group.add(pin); }
    scene.add(group);
    tripArc = { group, tube, dots, curve, n, t0: performance.now() / 1000 };
  }

  function setOverlay(rep) {
    if (overlay) scene.remove(overlay.group);
    overlay = null;
    markers.count = 0;
    if (!rep) return;
    const group = new THREE.Group();
    const rings = [];
    for (const q of rep.stations) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: RING_COLORS[q.level], transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
      const [wx, wz] = toWorld(q.x, q.y);
      m.position.set(wx, LAND_TOP + 0.5, wz);
      m.renderOrder = 3;
      group.add(m);
      rings.push({ m, level: q.level, ph: q.x * 0.7 + q.y });
    }
    if (rep.unserved.length) {
      const inst = new THREE.InstancedMesh(unservedGeo, new THREE.MeshBasicMaterial({ color: "#ff5a4a", transparent: true, opacity: 0.32, depthWrite: false, fog: false }), rep.unserved.length);
      const mm = new THREE.Matrix4();
      rep.unserved.forEach((i, k) => { const [wx, wz] = toWorld(i % W, (i / W) | 0); mm.makeTranslation(wx, LAND_TOP + 0.02, wz); inst.setMatrixAt(k, mm); });
      inst.renderOrder = 2;
      group.add(inst);
    }
    const arcs = [];
    for (const d of rep.desire) {
      const [ax, az] = toWorld(d.fx, d.fy), [bx, bz] = toWorld(d.tx, d.ty);
      const dist = Math.hypot(ax - bx, az - bz);
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(ax, LAND_TOP + 0.3, az), new THREE.Vector3((ax + bx) / 2, 2.5 + dist * 0.18, (az + bz) / 2), new THREE.Vector3(bx, LAND_TOP + 0.3, bz));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.05 + 0.1 * d.strength, 6), new THREE.MeshBasicMaterial({ color: "#ff7a59", transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
      group.add(tube);
      const n = 10, pos = new Float32Array(n * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const dots = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.5 + d.strength * 0.4, map: glowTex, color: "#ffd2a8", transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      dots.frustumCulled = false;
      group.add(dots);
      arcs.push({ curve, dots, n, sp: 0.12 + 0.05 * d.strength });
    }
    scene.add(group);
    overlay = { group, rings, arcs, full: new Set(rep.vehicles) };
  }
  const ovM = new THREE.Matrix4(), ovP = new THREE.Vector3();
  function updateOverlay(t) {
    if (!overlay) return;
    for (const r of overlay.rings) {
      const pulse = r.level === 2 ? 1 + Math.sin(t * 5 + r.ph) * 0.12 : 1;
      r.m.scale.set(pulse, 1, pulse);
    }
    for (const a of overlay.arcs) {
      const arr = a.dots.geometry.attributes.position.array;
      for (let k = 0; k < a.n; k++) {
        // people flowing both ways along the wished-for trip
        const u = (t * a.sp + k / a.n) % 1;
        a.curve.getPoint(k % 2 ? u : 1 - u, ovP);
        arr[k * 3] = ovP.x; arr[k * 3 + 1] = ovP.y; arr[k * 3 + 2] = ovP.z;
      }
      a.dots.geometry.attributes.position.needsUpdate = true;
    }
    let k = 0;
    for (const id of overlay.full) {
      const g = vehicleMeshes.get(id);
      if (!g || k >= 96) continue;
      const sec = g.userData.secs[Math.floor(g.userData.secs.length / 2)];
      if (!sec?.visible) continue;
      ovM.makeTranslation(sec.position.x, sec.position.y + 0.75 + Math.abs(Math.sin(t * 4 + id)) * 0.12, sec.position.z);
      markers.setMatrixAt(k++, ovM);
    }
    markers.count = k;
    markers.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- ambient life
  const gulls = [];
  for (let k = 0; k < 8; k++) {
    const g = new THREE.Group();
    const wingGeo = new THREE.BoxGeometry(0.2, 0.012, 0.06).translate(0.1, 0, 0);
    const l = new THREE.Mesh(wingGeo, plainMat("#ffffff")), r = new THREE.Mesh(wingGeo, plainMat("#ffffff"));
    r.rotation.y = Math.PI;
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4).scale(1, 0.8, 1.8), plainMat("#f4f4f4"));
    g.add(l, r, body);
    g.userData = { l, r, cx: (hash(k, 1) - 0.5) * 70, cz: (hash(k, 2) - 0.5) * 44, rad: 2 + hash(k, 3) * 5, sp: 0.25 + hash(k, 4) * 0.35, h: 3 + hash(k, 5) * 2.5, ph: hash(k, 6) * 6 };
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(g);
    gulls.push(g);
  }
  const boats = [];
  function makeBoat(color) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new RoundedBoxGeometry(0.75, 0.15, 0.26, 2, 0.06), plainMat(color, { flatShading: false }));
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.18), plainMat("#ffffff"));
    cabin.position.set(-0.05, 0.13, 0);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 6), plainMat("#222"));
    chimney.position.set(0.02, 0.26, 0);
    g.add(hull, cabin, chimney);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(g);
    return g;
  }
  const boatAt = (tx, ty) => toWorld(tx, ty);
  let boatCity = null;
  function buildBoats() {
    for (const b of boats) scene.remove(b.g);
    boats.length = 0;
    boatCity = CITY.id;
    for (const [tx, ty, rx, rz, color, sp] of CITY.boats ?? []) {
      const [cx, cz] = boatAt(tx, ty);
      boats.push({ g: makeBoat(color), cx, cz, rx, rz, sp, ph: tx });
    }
  }

  // ---------------------------------------------------------------- cursor + preview
  const ghostMat = new THREE.MeshBasicMaterial({ color: "#3fb35a", transparent: true, opacity: 0.45, depthWrite: false });
  const ghost = new THREE.InstancedMesh(new THREE.BoxGeometry(0.92, 0.1, 0.92), ghostMat, 300);
  ghost.count = 0;
  scene.add(ghost);
  const catchMat = new THREE.MeshBasicMaterial({ color: "#2f8ae0", transparent: true, opacity: 0.12, depthWrite: false });
  const catchArea = new THREE.Mesh(new THREE.BoxGeometry(7, 0.04, 7), catchMat);
  catchArea.visible = false;
  scene.add(catchArea);

  function setPreview(tiles, ok, showCatchment = false, tint = null) {
    const m = new THREE.Matrix4();
    ghost.count = Math.min(300, tiles.length);
    ghostMat.color.set(!ok ? "#e5484d" : tint ?? "#3fb35a");
    tiles.slice(0, 300).forEach(([x, y], k) => {
      const [wx, wz] = toWorld(x, y);
      m.makeTranslation(wx, LAND_TOP + 0.12, wz);
      ghost.setMatrixAt(k, m);
    });
    ghost.instanceMatrix.needsUpdate = true;
    catchArea.visible = showCatchment && tiles.length === 1;
    if (catchArea.visible) {
      const [wx, wz] = toWorld(tiles[0][0], tiles[0][1]);
      catchArea.position.set(wx, LAND_TOP + 0.05, wz);
    }
  }

  // ---------------------------------------------------------------- picking + projection
  const ray = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -LAND_TOP);
  const v2 = new THREE.Vector2(), v3 = new THREE.Vector3();
  function pickTile(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    v2.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(v2, camera);
    if (!ray.ray.intersectPlane(groundPlane, v3)) return null;
    const x = Math.floor(v3.x + W / 2), y = Math.floor(v3.z + H / 2);
    if (x < 0 || y < 0 || x >= W || y >= H) return null;
    return { x, y };
  }
  function project(x, y, h = 1) {
    const [wx, wz] = toWorld(x, y);
    v3.set(wx, LAND_TOP + h, wz).project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: ((v3.x + 1) / 2) * r.width, y: ((1 - v3.y) / 2) * r.height, visible: v3.z < 1 && v3.z > -1 };
  }

  // ---------------------------------------------------------------- lifecycle
  /** Graphics settings: shadows on/off and how sharp the picture is (1 = full, 0.75 = faster). */
  function setGraphics({ shadows = true, scale = 1 } = {}) {
    renderer.shadowMap.enabled = shadows;
    sun.castShadow = shadows;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1) * scale);
    scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
    resize();
  }
  // ---- photo mode: a tilt-shift blur above and below a sharp band, for the miniature look.
  // The shaders load only the first time it's switched on.
  let tilt = null; // { composer, h, v, amount, focus }
  async function setTiltShift(amount, focus = 0.5) {
    if (!amount) { if (tilt) tilt.amount = 0; return; }
    if (!tilt) {
      const [{ EffectComposer }, { RenderPass }, { ShaderPass }, { OutputPass }, { HorizontalTiltShiftShader }, { VerticalTiltShiftShader }] = await Promise.all([
        import("three/addons/postprocessing/EffectComposer.js"), import("three/addons/postprocessing/RenderPass.js"), import("three/addons/postprocessing/ShaderPass.js"),
        import("three/addons/postprocessing/OutputPass.js"), import("three/addons/shaders/HorizontalTiltShiftShader.js"), import("three/addons/shaders/VerticalTiltShiftShader.js"),
      ]);
      const composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const h = new ShaderPass(HorizontalTiltShiftShader), v = new ShaderPass(VerticalTiltShiftShader);
      composer.addPass(h); composer.addPass(v);
      composer.addPass(new OutputPass());
      tilt = { composer, h, v, amount, focus };
      resize();
    }
    tilt.amount = amount;
    tilt.focus = focus;
  }
  function drawFrame() {
    if (tilt?.amount) {
      const w = canvas.clientWidth || 1, hh = canvas.clientHeight || 1;
      tilt.h.uniforms.h.value = (tilt.amount * 4) / w;
      tilt.v.uniforms.v.value = (tilt.amount * 4) / hh;
      tilt.h.uniforms.r.value = tilt.v.uniforms.r.value = tilt.focus;
      tilt.composer.render();
    } else renderer.render(scene, camera);
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    if (tilt) { tilt.composer.setPixelRatio(renderer.getPixelRatio()); tilt.composer.setSize(w, h); }
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  function setState(newSt) {
    st = newSt;
    carKey = "";
    peopleKey = "";
    cars = []; bikes = []; crossing.clear(); lastCarT = lastBikeT = null; // a new city starts its traffic afresh
    if (trafficView) { scene.remove(trafficView.mesh); trafficView = null; }
    for (const f of fests) festGroup.remove(f.group);
    fests = [];
    festKey = "";
    festTiles.clear();
    for (const [, g] of vehicleMeshes) scene.remove(g);
    vehicleMeshes.clear();
    updateLandMask();
    computeRamps();
    buildLand();
    buildLamps();
    buildBuildings();
    buildTrack();
    buildStations();
    if (landmarkCity !== CITY.id) buildLandmarks();
    if (boatCity !== CITY.id) buildBoats();
    buildClouds();
    computeBounds();
    rises.clear();
    buildRoadBridges();
    buildPlaces();
    buildJunctions();
    buildTunnels(); // inside the tunnels
    buildTrafficControls(); // lights, roundabouts and signs
  }

  // ---------------------------------------------------------------- day and night
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const C = (hex) => new THREE.Color(hex);
  const SKY = { day: C("#cde9f6"), dusk: C("#f3a77a"), night: C("#0d1730") };
  const WATER = { day: C("#6cc3e6"), night: C("#16305a") };
  const tmpC = new THREE.Color();
  /** Share of homes with the lights on, by hour. */
  function litShare(h) {
    if (h >= 17 && h < 23) return 0.62;
    if (h >= 23 || h < 1) return 0.42;
    if (h < 5) return 0.14;
    if (h < 8) return 0.38;
    return 0.3;
  }
  let lastTime = { night: -1 };
  function setTime(hour) {
    const [rise, set] = DAYLIGHT[season];
    const span = set - rise;
    const el = Math.sin((Math.PI * (hour - rise)) / span); // sun height: up between sunrise and sunset
    const up = hour >= rise && hour <= set ? el : -Math.abs(Math.sin((Math.PI * (((hour - set) + 24) % 24)) / (24 - span))) * 0.6;
    const day = smooth(-0.1, 0.28, up);
    const night = 1 - smooth(-0.22, 0.06, up);
    const glow = 1 - smooth(-0.04, 0.22, up); // lights come on a little before dark
    const dusk = Math.max(0, 1 - Math.abs(up) / 0.32) * (1 - night * 0.5);
    const az = (Math.PI * (hour - rise)) / span;
    const tg = controls.target;
    sun.position.set(tg.x + Math.cos(az) * 48, Math.max(5, up * 50), tg.z + 22 + Math.sin(az) * 6);
    sun.target.position.set(tg.x, 0, tg.z);
    sun.intensity = 1.95 * day;
    sun.color.copy(C("#ff9358")).lerp(C("#fff1d8"), smooth(0.02, 0.45, up));
    hemi.intensity = 0.3 + 0.82 * day;
    hemi.color.copy(C("#5d70a8")).lerp(C("#ffffff"), day);
    hemi.groundColor.copy(C("#1d2438")).lerp(C("#7fa36a"), day);
    moon.intensity = 0.6 * night;
    tmpC.copy(SKY.night).lerp(SKY.day, day).lerp(SKY.dusk, dusk * 0.55);
    scene.background.copy(tmpC);
    if (snowAmt > 0.01) tmpC.lerp(C("#dfe6ee"), snowAmt * 0.55); // a grey-white snowstorm sky
    scene.background.copy(tmpC);
    // the dome: overhead and at the horizon, warmer round sunrise and sunset; haze matches the horizon
    skyU.top.value.copy(SKY_TOP.night).lerp(SKY_TOP.day, day).lerp(SKY_TOP.dusk, dusk * 0.6);
    hzTmp.copy(SKY_HZ.night).lerp(SKY_HZ.day, day).lerp(SKY_HZ.dusk, dusk * 0.75);
    if (snowAmt > 0.01) { hzTmp.lerp(C("#dfe6ee"), snowAmt * 0.6); skyU.top.value.lerp(C("#c9d2dc"), snowAmt * 0.6); }
    skyU.horizon.value.copy(hzTmp);
    skyU.sunDir.value.copy(sun.position).sub(sun.target.position).normalize();
    skyU.sunCol.value.copy(sun.color);
    skyU.sunAmt.value = Math.max(day, dusk) * (1 - snowAmt * 0.8);
    scene.fog.color.copy(hzTmp);
    waterMat.color.copy(WATER.night).lerp(WATER.day, day);
    stars.material.opacity = night * 0.9;
    windowMat.uniforms.uNight.value = glow;
    windowMat.uniforms.uLit.value = litShare(hour);
    lampGlowMat.opacity = glow;
    stationGlowMat.opacity = glow * 0.9;
    headGlowMat.opacity = 0.12 + glow * 0.88;
    tailGlowMat.opacity = 0.1 + glow * 0.8;
    cabinMat.color.copy(C("#22303b")).lerp(C("#ffe2a6"), glow * 0.85);
    lastTime = { hour, night, day, glow };
  }

  // ---------------------------------------------------------------- camera helpers
  let fly = null;
  function forwardRight() {
    const f = new THREE.Vector3().subVectors(controls.target, camera.position).setY(0);
    if (f.lengthSq() < 1e-6) f.set(0, 0, -1);
    f.normalize();
    const r = new THREE.Vector3(-f.z, 0, f.x);
    return { f, r };
  }
  /** Move the view: dx to the right, dz forward, in screen terms (scaled by zoom). */
  function panBy(dx, dz) {
    const { f, r } = forwardRight();
    const dist = camera.position.distanceTo(controls.target);
    const k = dist * 0.9;
    const move = r.multiplyScalar(dx * k).add(f.multiplyScalar(dz * k));
    controls.target.add(move);
    camera.position.add(move);
    clampTarget();
  }
  function rotateBy(a) {
    const off = new THREE.Vector3().subVectors(camera.position, controls.target);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
    camera.position.copy(controls.target).add(off);
  }
  function zoomBy(factor) {
    const off = new THREE.Vector3().subVectors(camera.position, controls.target);
    const len = Math.min(controls.maxDistance, Math.max(controls.minDistance, off.length() * factor));
    off.setLength(len);
    camera.position.copy(controls.target).add(off);
  }
  function clampTarget() {
    const b = openBounds;
    const t = controls.target;
    const cx = Math.max(b.x0, Math.min(b.x1, t.x)), cz = Math.max(b.z0, Math.min(b.z1, t.z));
    if (cx !== t.x || cz !== t.z) {
      camera.position.x += cx - t.x;
      camera.position.z += cz - t.z;
      t.x = cx;
      t.z = cz;
    }
  }
  /** Smoothly glide the view to a tile, optionally changing the zoom. */
  function flyTo(x, y, dist = null, ms = 650) {
    const [wx, wz] = toWorld(x, y);
    const off = new THREE.Vector3().subVectors(camera.position, controls.target);
    fly = {
      t0: performance.now(), ms,
      from: controls.target.clone(), to: new THREE.Vector3(wx, 0, wz),
      d0: off.length(), d1: dist ?? off.length(), dir: off.clone().normalize(),
    };
  }
  function stepFly(now) {
    if (!fly) return;
    const k = Math.min(1, (now - fly.t0) / fly.ms);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    controls.target.lerpVectors(fly.from, fly.to, e);
    const off = new THREE.Vector3().subVectors(camera.position, controls.target).normalize();
    camera.position.copy(controls.target).add(off.multiplyScalar(fly.d0 + (fly.d1 - fly.d0) * e));
    if (k >= 1) fly = null;
  }
  /** Ground footprint of the view in tile coordinates (for the minimap). */
  function footprint() {
    const out = [];
    for (const [nx, ny] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      v2.set(nx, ny);
      ray.setFromCamera(v2, camera);
      const hit = ray.ray.intersectPlane(groundPlane, v3);
      if (hit) out.push([hit.x + W / 2, hit.z + H / 2]);
      else {
        // looking at the sky: project far along the ray's ground direction
        const d = ray.ray.direction.clone().setY(0).normalize().multiplyScalar(80);
        out.push([camera.position.x + d.x + W / 2, camera.position.z + d.z + H / 2]);
      }
    }
    return out;
  }
  function heading() {
    const { f } = forwardRight();
    return Math.atan2(f.x, -f.z);
  }

  function pop(i, now) { pops.set(i, now); }

  function update(dt, now) {
    const t = now / 1000;
    waveTime.value = t; // the waves move on the graphics card

    if (wheel) {
      wheel.rotation.z = t * 0.22;
      wheel.children.forEach((c) => { if (c.userData.gondola) c.rotation.z = -wheel.rotation.z; });
    }
    for (const g of gulls) {
      const u = g.userData, a = t * u.sp + u.ph;
      g.position.set(u.cx + Math.cos(a) * u.rad, u.h + Math.sin(t * 0.7 + u.ph) * 0.3, u.cz + Math.sin(a) * u.rad);
      g.rotation.y = -a;
      const flap = Math.sin(t * 8 + u.ph) * 0.5;
      u.l.rotation.x = flap;
      u.r.rotation.x = -flap;
    }
    for (const b of boats) {
      const a = t * b.sp + b.ph;
      b.g.position.set(b.cx + Math.cos(a) * b.rx, WATER_Y + 0.07 + Math.sin(t * 2 + b.ph) * 0.02, b.cz + Math.sin(a) * b.rz);
      b.g.rotation.y = -Math.atan2(Math.cos(a) * b.rz, -Math.sin(a) * b.rx);
      b.g.rotation.z = Math.sin(t * 1.6 + b.ph) * 0.05;
    }
    if (pops.size) {
      const m = new THREE.Matrix4(), sc = new THREE.Vector3();
      for (const [i, start] of pops) {
        const k = (now - start) / 600;
        const f = k >= 1 ? 1 : 1 + Math.sin(k * Math.PI) * 0.3 * (1 - k);
        for (const it of buildingIndex.get(i) ?? []) {
          sc.copy(it.scale);
          sc.y *= f;
          m.compose(it.pos, it.q, sc);
          it.mesh.setMatrixAt(it.k, m);
          it.mesh.instanceMatrix.needsUpdate = true;
        }
        if (k >= 1) pops.delete(i);
      }
    }
    updateAir(t);
    if (st) { updateVehicles(t); updatePeople(t); updatePickMarker(t); updateFests(t); updateSnow(t); animateStationPops(now); updateClouds(t, now); updateRises(now); updateOverlay(t); updateSmoke(t); updateSignals(); updateGuide(t); updatePlanes(t); updateCars(); updateBikesAndPeople(); updateTrafficView(t); }
    stepFly(now);
    if (follow) updateFollow(dt);
    if (!follow?.cab) {
      controls.update();
      clampTarget();
    }
    drawFrame();
  }

  function focus(x, y, dist = null) {
    const [wx, wz] = toWorld(x, y);
    const d = new THREE.Vector3().subVectors(camera.position, controls.target);
    if (dist) d.setLength(dist);
    controls.target.set(wx, 0, wz);
    camera.position.copy(controls.target).add(d);
  }

  resize();
  // road bridges: an asphalt deck on piers, with railings where the road doesn't continue
  let roadBridgeGroup = null;
  function buildRoadBridges() {
    if (roadBridgeGroup) world.remove(roadBridgeGroup);
    roadBridgeGroup = new THREE.Group();
    const p = parts();
    let n = 0;
    const road = (x, y) => x >= 0 && y >= 0 && x < W && y < H && (st.zone[idx(x, y)] === ZONE.STREET || st.grid[idx(x, y)] !== "~");
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = idx(x, y);
      if (st.grid[i] !== "~" || st.zone[i] !== ZONE.STREET || st.track[i] & HAS) continue;
      const [wx, wz] = toWorld(x, y);
      p.add(new THREE.BoxGeometry(1.0, 0.1, 1.0), "#8b9196", { x: wx, y: LAND_TOP - 0.05, z: wz });
      p.add(new THREE.BoxGeometry(1.0, 0.012, 0.04), "#f2f2f2", { x: wx, y: LAND_TOP + 0.002, z: wz });
      p.add(new THREE.BoxGeometry(0.04, 0.012, 1.0), "#f2f2f2", { x: wx, y: LAND_TOP + 0.002, z: wz });
      if ((x + y) % 2 === 0) p.add(new THREE.CylinderGeometry(0.09, 0.11, 1.2, 8), "#a8a396", { x: wx, y: LAND_TOP - 0.7, z: wz });
      // railings on the sides that face open water
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (road(x + dx, y + dy)) continue;
        const rx = wx + dx * 0.48, rz = wz + dy * 0.48;
        p.add(new THREE.BoxGeometry(dx ? 0.03 : 1.0, 0.1, dx ? 1.0 : 0.03), "#5f666b", { x: rx, y: LAND_TOP + 0.05, z: rz });
      }
      n++;
    }
    if (n) {
      const m = new THREE.Mesh(p.merge(), vcMat);
      m.castShadow = true; m.receiveShadow = true;
      roadBridgeGroup.add(m);
    }
    world.add(roadBridgeGroup);
  }
  // ---- inside the tunnels: an arched concrete tube along the track, with rails, lamps every half
  // tile and pools of light on the walls, and tiled walls with platforms at underground stations.
  // Only drawn from the cab (from above it's all inside the ground anyway).
  let tunnelGroup = null;
  const tunnelGlowMat = glowMat(0.18, "#ffd99a");
  tunnelGlowMat.opacity = 0.9;
  const tunnelRedMat = glowMat(0.12, "#ff4a3a");
  tunnelRedMat.opacity = 0.95;
  const TUBE_W = 0.37; // half-width inside
  function buildTunnels() {
    if (tunnelGroup) scene.remove(tunnelGroup);
    tunnelGroup = new THREE.Group();
    tunnelGroup.visible = !!follow?.cab;
    const EDGE = { N: [0, -0.5], E: [0.5, 0], S: [0, 0.5], W: [-0.5, 0] };
    const STEP = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
    const depthOf = (x, y) => { if (!inGrid(x, y)) return 0; const j = idx(x, y); return st.track[j] & TUNNEL ? 1 : ramps.has(j) ? MOUTH : 0; };
    const inGrid = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
    const railY = (d) => RAIL_Y - d * UNDER;
    // the paths: per tunnel tile, a quarter circle through a bend, else a half segment to each exit
    const paths = []; // { pts: [[gx, gy, depth]], station }
    const halls = []; // junction tiles: { tx, ty, dirs }
    const caps = []; // dead ends: { tx, ty, d }
    const lamps = new Map(); // tile -> [[wx, wy, wz]]
    for (let i = 0; i < W * H; i++) {
      const t = st.track[i];
      if (!(t & HAS) || !(t & TUNNEL)) continue;
      const tx = i % W, ty = (i / W) | 0;
      const dirs = ["N", "E", "S", "W"].filter((d) => t & BIT[d]);
      const edgeDepth = (d) => { const [dx, dy] = STEP[d]; return depthOf(tx + dx, ty + dy) === 1 ? 1 : depthOf(tx + dx, ty + dy); };
      const station = stationAt(st, tx, ty);
      const bend = dirs.length === 2 && !((dirs.includes("N") && dirs.includes("S")) || (dirs.includes("E") && dirs.includes("W")));
      if (dirs.length === 1) {
        // a dead end: the tunnel runs on to the far side of the tile and ends at a wall and buffers
        const opp = { N: "S", S: "N", E: "W", W: "E" }[dirs[0]];
        const [ox, oy] = EDGE[opp];
        paths.push({ pts: [[tx, ty, 1], [tx + ox * 0.44, ty + oy * 0.44, 1], [tx + ox * 0.88, ty + oy * 0.88, 1]], station });
        caps.push({ tx: tx + ox * 0.88, ty: ty + oy * 0.88, d: dirs[0] });
      }
      if (dirs.length >= 3) {
        // where the line splits: a hall over the whole tile, rails out to every branch
        halls.push({ tx, ty, dirs });
        for (const d of dirs) {
          const [ex, ey] = EDGE[d];
          const pts = [];
          for (let k = 0; k <= 2; k++) pts.push([tx + ex * (k / 2), ty + ey * (k / 2), 1 + (edgeDepth(d) - 1) * (k / 2)]);
          paths.push({ pts, station, railsOnly: true });
        }
      } else if (bend) {
        const [a, b] = dirs;
        const [ax, ay] = EDGE[a], [bx, by] = EDGE[b];
        const cx = ax + bx, cy = ay + by; // the tile corner the bend curves round
        const a0 = Math.atan2(ay - cy, ax - cx), a1 = Math.atan2(by - cy, bx - cx);
        let da = a1 - a0; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
        const pts = [];
        for (let k = 0; k <= 10; k++) {
          const f = k / 10, ang = a0 + da * f;
          // the same dip the trams make: from the entry edge down to full depth at the middle, then out
          const dep = f < 0.5 ? edgeDepth(a) + (1 - edgeDepth(a)) * f * 2 : 1 + (edgeDepth(b) - 1) * (f - 0.5) * 2;
          pts.push([tx + cx + Math.cos(ang) * 0.5, ty + cy + Math.sin(ang) * 0.5, dep]);
        }
        paths.push({ pts, station });
      } else {
        for (const d of dirs) {
          const [ex, ey] = EDGE[d];
          const pts = [];
          for (let k = 0; k <= 2; k++) pts.push([tx + ex * (k / 2), ty + ey * (k / 2), 1 + (edgeDepth(d) - 1) * (k / 2)]);
          paths.push({ pts, station });
        }
      }
      // two lamps per tile, on alternating walls
      const [wx, wz] = toWorld(tx, ty);
      const side = (tx + ty) % 2 ? 1 : -1;
      lamps.set(i, [[wx, railY(1) + 0.34, wz, side], [wx, railY(1) + 0.34, wz, -side]]);
    }
    if (!paths.length) { scene.add(tunnelGroup); return; }
    // lamp light, baked onto the walls: brighter close to a lamp, dim in between
    const lampList = [];
    for (const [i, ls] of lamps) for (const l of ls) lampList.push(l);
    const pos = [], col = [], cTmp = new THREE.Color();
    const glows = [], glowsRed = [];
    const lightAt = (x, y, z, station) => {
      let b = station ? 0.55 : 0.2;
      const gx = Math.round(x + W / 2 - 0.5), gy = Math.round(z + H / 2 - 0.5);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!inGrid(gx + dx, gy + dy)) continue;
        for (const l of lamps.get(idx(gx + dx, gy + dy)) ?? []) { const d2 = (x - l.lx) ** 2 + (y - l.ly) ** 2 + (z - l.lz) ** 2; b += 0.9 * Math.exp(-d2 / 0.05); }
      }
      return Math.min(1.25, b);
    };
    const tri = (a, b, c, ca, cb, cc) => { pos.push(...a, ...b, ...c); col.push(...ca, ...cb, ...cc); };
    const shade = (hex, x, y, z, station) => { cTmp.set(hex).multiplyScalar(lightAt(x, y, z, station)); return [cTmp.r, cTmp.g, cTmp.b]; };
    // a closed tube profile (x across, y up from the rail head), each edge with its colour
    const arch = [];
    for (let k = 0; k <= 8; k++) { const a = Math.PI - (k / 8) * Math.PI; arch.push([Math.cos(a) * TUBE_W, 0.3 + Math.sin(a) * 0.26]); }
    const profile = (station) => {
      const wall = station ? "#ebe7dc" : "#8d8a84", floor = "#4c4843", band = station?.lineColor;
      const P = [[-TUBE_W, -0.035], [-TUBE_W, 0.1], [-TUBE_W, 0.3], ...arch.slice(1, -1), [TUBE_W, 0.3], [TUBE_W, 0.1], [TUBE_W, -0.035]];
      const edges = [];
      for (let k = 0; k < P.length - 1; k++) edges.push([P[k], P[k + 1], k === 1 && band ? band : wall]);
      edges.push([P[P.length - 1], P[0], floor]);
      // rails: four thin bars on the floor
      return edges;
    };
    const sweep = (pts, edges, station, offs = 0) => {
      const W3 = pts.map(([gx, gy, d]) => { const [x, z] = toWorld(gx, gy); return [x, railY(d), z]; });
      // reach a hair past each end, so neighbouring pieces overlap instead of leaving a seam
      const nudge = (P, Q) => { const dx = P[0] - Q[0], dz = P[2] - Q[2], l = Math.hypot(dx, dz) || 1; P[0] += (dx / l) * 0.012; P[2] += (dz / l) * 0.012; };
      if (W3.length > 1) { nudge(W3[0], W3[1]); nudge(W3[W3.length - 1], W3[W3.length - 2]); }
      // one "across" direction per point (the average of the segments either side), so the
      // slices meet without gaps round a bend
      const across = W3.map((P, k) => {
        const A = W3[Math.max(0, k - 1)], B = W3[Math.min(W3.length - 1, k + 1)];
        const tx = B[0] - A[0], tz = B[2] - A[2], tl = Math.hypot(tx, tz) || 1;
        return [-tz / tl, tx / tl];
      });
      for (let k = 0; k < W3.length - 1; k++) {
        const A = W3[k], B = W3[k + 1], nA = across[k], nB = across[k + 1];
        const pt = (P, n, Q) => [P[0] + n[0] * (Q[0] + offs), P[1] + Q[1], P[2] + n[1] * (Q[0] + offs)];
        for (const [qa, qb, hex] of edges) {
          const a0 = pt(A, nA, qa), a1 = pt(A, nA, qb), b0 = pt(B, nB, qa), b1 = pt(B, nB, qb);
          const c = [a0, a1, b0, b1].map((v) => shade(hex, v[0], v[1], v[2], station));
          tri(a0, b0, a1, c[0], c[2], c[1]);
          tri(a1, b0, b1, c[1], c[2], c[3]);
        }
      }
    };
    // lamps first, so the walls can be lit by them
    for (const [i, ls] of lamps) for (const l of ls) {
      // put each lamp on its wall, along the tile's own path
      const p = paths.find((q) => { const [gx, gy] = q.pts[0]; return idx(Math.round(gx), Math.round(gy)) === i || idx(Math.round(q.pts[q.pts.length - 1][0]), Math.round(q.pts[q.pts.length - 1][1])) === i; });
      const tx = i % W, ty = (i / W) | 0;
      const dirs = ["N", "E", "S", "W"].filter((d) => st.track[i] & BIT[d]);
      const alongX = dirs.includes("E") || dirs.includes("W");
      const [wx, wz] = toWorld(tx, ty);
      const off = l[3] * (TUBE_W - 0.03);
      l.lx = wx + (alongX ? 0 : off); l.lz = wz + (alongX ? off : 0); l.ly = l[1];
      glows.push([l.lx, l.ly, l.lz]);
    }
    for (const q of paths) {
      const head = q.station ? st.stations.find((s) => s.id === (q.station.group ?? q.station.id)) ?? q.station : null;
      const line = head ? st.lines.find((l) => l.stations.some((id) => (st.stations.find((s) => s.id === id)?.group ?? id) === head.id)) : null;
      const station = q.station ? { lineColor: line?.color ?? "#2f7de1" } : null;
      if (!q.railsOnly) sweep(q.pts, profile(station), !!station);
      // rails, two per track
      const rail = [[[-0.006, -0.016], [-0.006, 0], "#a6acb2"], [[-0.006, 0], [0.006, 0], "#c9cfd4"], [[0.006, 0], [0.006, -0.016], "#a6acb2"]];
      for (const o of [-LANE - 0.045, -LANE + 0.045, LANE - 0.045, LANE + 0.045]) sweep(q.pts, rail, !!station, o);
      // platforms at underground stations
      if (station) {
        const plat = [[[-0.07, -0.03], [-0.07, 0.06], "#bdb7aa"], [[-0.07, 0.06], [0.07, 0.06], "#d8d2c4"], [[0.07, 0.06], [0.07, -0.03], "#f2c23a"]];
        sweep(q.pts, plat, true, TUBE_W - 0.07);
        sweep(q.pts, plat.map(([a, b, c]) => [[-a[0], a[1]], [-b[0], b[1]], c]), true, -(TUBE_W - 0.07));
      }
    }
    // junction halls: floor and a flat roof over the whole tile, a wall on each side with no
    // branch, and on each side with one, a frame filling in round the tunnel's arch
    for (const hl of halls) {
      const [cx, cz] = toWorld(hl.tx, hl.ty);
      const y0 = railY(1), FL = y0 - 0.035, CE = y0 + 0.57;
      const wall = "#8d8a84", floor = "#4c4843", roof = "#7f7c76";
      const P = (x, y, z) => [cx + x, y, cz + z];
      const quad = (a, b, c, d, hex) => { const cs = [a, b, c, d].map((v) => shade(hex, v[0], v[1], v[2], false)); tri(a, b, c, cs[0], cs[1], cs[2]); tri(a, c, d, cs[0], cs[2], cs[3]); };
      quad(P(-0.5, FL, -0.5), P(0.5, FL, -0.5), P(0.5, FL, 0.5), P(-0.5, FL, 0.5), floor);
      quad(P(-0.5, CE, -0.5), P(0.5, CE, -0.5), P(0.5, CE, 0.5), P(-0.5, CE, 0.5), roof);
      for (const d of ["N", "E", "S", "W"]) {
        const [ex, ey] = EDGE[d];
        // a point on this side's wall: u across it (-0.5..0.5), at height y
        const at = (u, y) => (ex ? P(ex, y, u) : P(u, y, ey));
        if (!hl.dirs.includes(d)) { quad(at(-0.5, FL), at(0.5, FL), at(0.5, CE), at(-0.5, CE), wall); continue; }
        // the frame: beside the tunnel's walls, and above its arch up to the flat roof
        quad(at(-0.5, FL), at(-TUBE_W, FL), at(-TUBE_W, CE), at(-0.5, CE), wall);
        quad(at(TUBE_W, FL), at(0.5, FL), at(0.5, CE), at(TUBE_W, CE), wall);
        const ring = [[-TUBE_W, 0.3], ...arch.slice(1, -1), [TUBE_W, 0.3]];
        for (let k = 0; k < ring.length - 1; k++) {
          const [u0, h0] = ring[k], [u1, h1] = ring[k + 1];
          quad(at(u0, y0 + h0), at(u1, y0 + h1), at(u1, CE), at(u0, CE), wall);
        }
      }
      // a lamp in the middle of the roof
      glows.push([cx, CE - 0.02, cz]);
    }
    // dead ends: an end wall the shape of the tunnel, and a red lamp on the buffer
    for (const cp of caps) {
      const [cx, cz] = toWorld(cp.tx, cp.ty);
      const [ex, ey] = EDGE[cp.d];
      const y0 = railY(1);
      const nx = -ey * 2, nz = ex * 2; // across the tunnel
      const ring = [[-TUBE_W, -0.035], [-TUBE_W, 0.3], ...arch.slice(1, -1), [TUBE_W, 0.3], [TUBE_W, -0.035], [-TUBE_W, -0.035]]; // closed round
      const mid = [cx - ex * 0.02, y0 + 0.2, cz - ey * 0.02];
      for (let k = 0; k < ring.length - 1; k++) {
        const a = [cx - ex * 0.02 + nx * ring[k][0], y0 + ring[k][1], cz - ey * 0.02 + nz * ring[k][0]];
        const b = [cx - ex * 0.02 + nx * ring[k + 1][0], y0 + ring[k + 1][1], cz - ey * 0.02 + nz * ring[k + 1][0]];
        const cs = [mid, a, b].map((v) => shade("#8d8a84", v[0], v[1], v[2], false));
        tri(mid, a, b, cs[0], cs[1], cs[2]);
      }
      const bx = cx + ex * 0.06, bz = cz + ey * 0.06;
      for (const s of [-1, 1]) glowsRed.push([bx + nx * LANE * s, y0 + 0.08, bz + nz * LANE * s]);
    }
    // little lamp fittings on the walls
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }));
    mesh.frustumCulled = false;
    tunnelGroup.add(mesh);
    if (glows.length) {
      const fit = parts();
      for (const [x, y, z] of glows) fit.add(new THREE.BoxGeometry(0.05, 0.02, 0.05), "#fff1c9", { x, y, z });
      tunnelGroup.add(new THREE.Mesh(fit.merge(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
      tunnelGroup.add(glowPoints(glows, tunnelGlowMat));
    }
    if (glowsRed.length) tunnelGroup.add(glowPoints(glowsRed, tunnelRedMat));
    scene.add(tunnelGroup);
  }
  // ---- traffic control on the streets: signal poles at lit junctions, an island in each
  // roundabout, round signs where a 30 zone or a "no through traffic" street begins, and 30 painted
  // on the road through a 30 zone
  let ctlGroup = null, signalLamps = null, signalList = [];
  const signNow = new Map(); // junction tile -> "h" | "v" | null, worked out each frame
  const signTex = (kind) => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    g.fillStyle = "#ffffff"; g.beginPath(); g.arc(32, 32, 30, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#d0021b"; g.lineWidth = 9; g.beginPath(); g.arc(32, 32, 25, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#15191c";
    if (kind === "30") { g.font = "bold 26px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("30", 32, 34); }
    else { // a little car: no through traffic
      g.beginPath(); g.roundRect(16, 30, 32, 9, 3); g.fill(); g.beginPath(); g.roundRect(22, 23, 18, 9, 3); g.fill();
      g.fillStyle = "#ffffff"; g.beginPath(); g.arc(22, 40, 3, 0, 7); g.arc(42, 40, 3, 0, 7); g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const SIGN_MATS = { 1: new THREE.MeshBasicMaterial({ map: signTex("30"), transparent: true, side: THREE.DoubleSide }), 2: new THREE.MeshBasicMaterial({ map: signTex("car"), transparent: true, side: THREE.DoubleSide }) };
  const paint30 = (() => {
    const c = document.createElement("canvas");
    c.width = 64; c.height = 64;
    const g = c.getContext("2d");
    g.fillStyle = "rgba(255,255,255,0.85)"; g.font = "bold 30px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("30", 32, 34);
    const t = new THREE.CanvasTexture(c);
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
  })();
  function buildTrafficControls() {
    if (ctlGroup) world.remove(ctlGroup);
    ctlGroup = new THREE.Group();
    signalList = [];
    const p = parts();
    const ctl = allCtl();
    buildZebras(p);
    for (const [key, kind] of Object.entries(ctl)) {
      const i = Number(key), x = i % W, y = (i / W) | 0;
      const [wx, wz] = toWorld(x, y);
      if (kind === "roundabout") {
        // a round grassy island with a white kerb, a little tree, and a dashed give-way ring
        p.add(new THREE.CylinderGeometry(0.2, 0.21, 0.035, 20), "#8fc977", { x: wx, y: LAND_TOP + 0.017, z: wz });
        p.add(new THREE.TorusGeometry(0.205, 0.012, 6, 24).rotateX(Math.PI / 2), "#f4f4f0", { x: wx, y: LAND_TOP + 0.03, z: wz });
        p.add(new THREE.CylinderGeometry(0.012, 0.016, 0.12, 6), "#7a5a3a", { x: wx, y: LAND_TOP + 0.09, z: wz });
        p.add(new THREE.IcosahedronGeometry(0.07, 0), "#5e9a4c", { x: wx, y: LAND_TOP + 0.18, z: wz });
        for (let k = 0; k < 16; k += 2) { const a = (k / 16) * Math.PI * 2; p.add(new THREE.BoxGeometry(0.06, 0.004, 0.015), "#f4f4f0", { x: wx + Math.cos(a) * 0.43, y: LAND_TOP + 0.003, z: wz + Math.sin(a) * 0.43, ry: -a + Math.PI / 2 }); }
        continue;
      }
      // zebra crossings over each arm
      for (let k = -3; k <= 3; k++) {
        for (const sz of [-1, 1]) p.add(new THREE.BoxGeometry(0.035, 0.004, 0.1), "#f4f4f0", { x: wx + k * 0.1, y: LAND_TOP + 0.003, z: wz + sz * 0.42 });
        for (const sx of [-1, 1]) p.add(new THREE.BoxGeometry(0.1, 0.004, 0.035), "#f4f4f0", { x: wx + sx * 0.42, y: LAND_TOP + 0.003, z: wz + k * 0.1 });
      }
      // four signal poles, one on each corner; the lamps are lit each frame
      for (const [cx, cz, axis] of [[-0.44, -0.44, "h"], [0.44, 0.44, "h"], [0.44, -0.44, "v"], [-0.44, 0.44, "v"]]) {
        p.add(new THREE.CylinderGeometry(0.012, 0.014, 0.42, 6), "#2b3035", { x: wx + cx, y: LAND_TOP + 0.21, z: wz + cz });
        p.add(new THREE.BoxGeometry(0.05, 0.13, 0.05), "#15191c", { x: wx + cx, y: LAND_TOP + 0.38, z: wz + cz });
        if (kind === "priority") p.add(new THREE.BoxGeometry(0.05, 0.03, 0.052), "#f4f4f0", { x: wx + cx, y: LAND_TOP + 0.3, z: wz + cz }); // the white "tram" signal
        signalList.push({ i, axis, x: wx + cx, z: wz + cz, priority: kind === "priority" });
      }
    }
    if (Object.keys(ctl).length || zebraAt.size || zebraJunctions.length) {
      const m = new THREE.Mesh(p.merge(), vcMat);
      m.castShadow = true;
      ctlGroup.add(m);
    }
    // the lamps: one red-amber-green blob per pole, recoloured every frame
    signalLamps = null;
    if (signalList.length) {
      signalLamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: "#ffffff" }), signalList.length * 2);
      const m4 = new THREE.Matrix4();
      signalList.forEach((q, k) => {
        // two faces, so drivers from both sides see it
        m4.makeTranslation(q.x + 0.026, LAND_TOP + 0.38, q.z); signalLamps.setMatrixAt(k * 2, m4);
        m4.makeTranslation(q.x - 0.026, LAND_TOP + 0.38, q.z); signalLamps.setMatrixAt(k * 2 + 1, m4);
      });
      ctlGroup.add(signalLamps);
    }
    // signs where a signed street begins, and 30s painted on the road
    if (st.streetSign) {
      const discs = { 1: [], 2: [] }, paints = [];
      for (let i = 0; i < W * H; i++) {
        const sg = st.streetSign[i];
        if (!sg) continue;
        const x = i % W, y = (i / W) | 0;
        const [wx, wz] = toWorld(x, y);
        const street = (nx, ny) => nx >= 0 && ny >= 0 && nx < W && ny < H && drivable(st, idx(nx, ny));
        const h = street(x - 1, y) || street(x + 1, y);
        if (sg === 1 && (x + y) % 2 === 0) paints.push([wx, wz, h]);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (!street(x + dx, y + dy) || st.streetSign[idx(x + dx, y + dy)] === sg) continue;
          // the entrance from (dx, dy): a sign on the kerb, facing the way in
          const side = dx ? [0, 0.47] : [0.47, 0];
          discs[sg].push([wx + dx * 0.42 + side[0] * (dy || 1), wz + dy * 0.42 + side[1] * (dx || 1), Math.atan2(dx, dy)]);
        }
      }
      for (const sg of [1, 2]) {
        if (!discs[sg].length) continue;
        const posts = parts();
        for (const [x, z] of discs[sg]) posts.add(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 5), "#9aa0a6", { x, y: LAND_TOP + 0.15, z });
        ctlGroup.add(new THREE.Mesh(posts.merge(), vcMat));
        const disc = new THREE.InstancedMesh(new THREE.CircleGeometry(0.07, 20), SIGN_MATS[sg], discs[sg].length);
        const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e = new THREE.Euler();
        discs[sg].forEach(([x, z, a], k) => { m4.compose(new THREE.Vector3(x, LAND_TOP + 0.33, z), q4.setFromEuler(e.set(0, a, 0)), new THREE.Vector3(1, 1, 1)); disc.setMatrixAt(k, m4); });
        ctlGroup.add(disc);
      }
      if (paints.length) {
        const pm = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.32, 0.32).rotateX(-Math.PI / 2), paint30, paints.length);
        const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e = new THREE.Euler();
        paints.forEach(([x, z, h], k) => { m4.compose(new THREE.Vector3(x, LAND_TOP + 0.004, z), q4.setFromEuler(e.set(0, h ? -Math.PI / 2 : 0, 0)), new THREE.Vector3(1, 1, 1)); pm.setMatrixAt(k, m4); });
        pm.renderOrder = 1;
        ctlGroup.add(pm);
      }
    }
    world.add(ctlGroup);
  }
  // ---- övergångsställen: zebra crossings where a town would paint them. From 1950: on every arm
  // of the junctions in town districts, and across the street by every tram stop and bus stop.
  // People cross at the ones by stops now and then, and cars give way to them.
  const zebraAt = new Map(); // street tile -> { h: is the street east-west }
  let zebraJunctions = [];
  /** Your junction controls and the city's lights together. */
  const allCtl = () => ({ ...(st?.autoCtl ?? {}), ...(st?.junctionCtl ?? {}) });
  const URBAN_KINDS = new Set(["city", "old", "modern"]);
  const ZEBRA_EVERY = 10, ZEBRA_WALK = 2.4;
  /** Is someone on the zebra at tile i right now? */
  const zebraBusy = (i) => ((st.t + (i % 11) * 0.9) % ZEBRA_EVERY) < ZEBRA_WALK;
  function buildZebras(p) {
    zebraAt.clear();
    zebraJunctions = [];
    const era = st.mode === "career" ? st.era ?? 1 : 4;
    if (era < 2) return;
    const street = (x, y) => x >= 0 && y >= 0 && x < W && y < H && drivable(st, idx(x, y));
    const ctl = allCtl();
    // painted on top of the street (and of the paving between tram rails, a hair higher)
    const stripes = (wx, wz, h, lift = 0.003) => { for (let k = -3; k <= 3; k++) p.add(new THREE.BoxGeometry(h ? 0.1 : 0.035, 0.004, h ? 0.035 : 0.1), "#f4f4f0", { x: wx, y: LAND_TOP + lift, z: wz, ...(h ? { z: wz + k * 0.1 } : { x: wx + k * 0.1 }) }); };
    // the junctions of town districts (lit ones get theirs with the lights)
    for (let i = 0; i < W * H; i++) {
      if (ctl[i] || !URBAN_KINDS.has(DISTRICTS[st.grid[i]]?.kind) || !isOpenDistrict(st, st.grid[i]) || !isStreetJunction(st, i)) continue;
      const x = i % W, y = (i / W) | 0;
      const [wx, wz] = toWorld(x, y);
      zebraJunctions.push(i);
      if (street(x, y - 1)) stripes(wx, wz - 0.42, false);
      if (street(x, y + 1)) stripes(wx, wz + 0.42, false);
      if (street(x - 1, y)) stripes(wx - 0.42, wz, true);
      if (street(x + 1, y)) stripes(wx + 0.42, wz, true);
    }
    // by every stop on a street: across the street on the tile just past it
    for (const q of st.stations) {
      if (q.ferry || q.under || st.zone[idx(q.x, q.y)] !== ZONE.STREET) continue;
      const h = street(q.x - 1, q.y) || street(q.x + 1, q.y);
      for (const [dx, dy] of h ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]]) {
        const x = q.x + dx, y = q.y + dy, i = idx(x, y);
        if (!street(x, y) || stationAt(st, x, y) || ctl[i] || isStreetJunction(st, i)) continue;
        const [wx, wz] = toWorld(x, y);
        stripes(wx, wz, h, st.track[i] & HAS ? 0.03 : 0.003);
        zebraAt.set(i, { h });
        break;
      }
    }
  }
  /** People on the zebras by the stops: one crosses now and then, and waits at the kerb between. */
  function zebraPeople(gt) {
    for (const [i, z] of zebraAt) {
      const m = strollMeshes[i % strollMeshes.length];
      if (m.count >= m.instanceMatrix.count) continue;
      const tt0 = st.t + (i % 11) * 0.9, c = Math.floor(tt0 / ZEBRA_EVERY), tt = tt0 - c * ZEBRA_EVERY;
      const from = (c + i) % 2 ? -0.46 : 0.46;
      const u = tt < ZEBRA_WALK ? from + (-2 * from) * (tt / ZEBRA_WALK) : -from;
      const [wx, wz] = toWorld(i % W, (i / W) | 0);
      // walking across the street: along z for an east-west street, along x for a north-south one
      pDummy.position.set(z.h ? wx + 0.06 : wx + u, LAND_TOP + (tt < ZEBRA_WALK ? Math.abs(Math.sin(gt * 9 + i)) * 0.008 : 0), z.h ? wz + u : wz + 0.06);
      pDummy.rotation.set(0, 0, 0);
      pDummy.scale.setScalar(1.5);
      pDummy.updateMatrix();
      m.setMatrixAt(m.count++, pDummy.matrix);
    }
  }
  /** Which way each lit junction is green right now; priority lights turn for a tram or bus. */
  const sigColor = new THREE.Color();
  function updateStreetSignals() {
    signNow.clear();
    if (!st) return;
    const ctl = allCtl();
    for (const [key, kind] of Object.entries(ctl)) {
      if (kind === "roundabout") continue;
      const i = Number(key);
      let ph = signalPhase(st, i);
      if (kind === "priority") {
        const [jx, jz] = toWorld(i % W, (i / W) | 0);
        for (const v of st.vehicles) {
          const k = (MODEL[v.type] ?? MODEL.tram).kind;
          if ((k !== "tram" && k !== "bus") || v.depot) continue;
          const sec = vehicleMeshes.get(v.id)?.userData.secs[0];
          if (!sec?.visible || Math.hypot(sec.position.x - jx, sec.position.z - jz) > 1.6) continue;
          ph = Math.abs(Math.cos(sec.rotation.y)) > 0.7 ? "h" : "v";
          break;
        }
      }
      signNow.set(i, ph);
    }
    if (!signalLamps) return;
    signalList.forEach((q, k) => {
      const ph = signNow.get(q.i);
      sigColor.set(ph === q.axis ? "#3ee06a" : ph == null ? "#ffb02e" : "#ff3b30");
      signalLamps.setColorAt(k * 2, sigColor);
      signalLamps.setColorAt(k * 2 + 1, sigColor);
    });
    if (signalLamps.instanceColor) signalLamps.instanceColor.needsUpdate = true;
  }
  function rebuildTrack() {
    computeRamps();
    buildLand();
    buildTrack();
    buildTunnels();
    buildTrafficControls();
    buildRoadBridges();
    buildJunctions();
  }

  return {
    renderer, scene, camera, controls, setState, rebuildTrack, rebuildStations: buildStations, rebuildBuildings: buildBuildings,
    update, pick: pickTile, project, setPreview, resize, focus, pop,
    setTime, setSeason, panBy, rotateBy, zoomBy, flyTo, footprint, heading, setInterp, get time() { return lastTime; },
    /** The current view as a PNG data URL (for the city portrait). */
    snapshot() { drawFrame(); return renderer.domElement.toDataURL("image/png"); },
    setTiltShift,
    /** How far tile (x, y) is from the middle of the view, in tiles, and how far the camera is. */
    viewDistance(x, y) { const [wx, wz] = toWorld(x, y); return { tiles: Math.hypot(wx - controls.target.x, wz - controls.target.z), cam: camera.position.distanceTo(controls.target) }; },
    scene, controls, trafficHum, soundscape, pickUnit, selectUnit, setNature, rebuildTrafficControls: () => buildTrafficControls(), get pickedUnit() { return picked; }, setTrafficView, showTrip, setStreetLife, setGraphics, setGuide, addPlace, setOverlay, openDistrict, popStation, pickVehicle, followVehicle, setCab, cabLook, get following() { return follow ? { id: follow.id, cab: follow.cab, deep: follow.deep ?? 0 } : null; },
    festVenues: () => fests.map((f) => ({ uid: f.e.uid, x: f.tile[0] + 0.5, y: f.tile[1] + 0.5 })),
  };
}
