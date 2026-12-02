// Lilla Spårvägen: the 3D toy diorama (three.js).
import { createSeasonal } from "./seasonal.js";
import { createWaterLife } from "./waterlife.js";
import { createFurniture } from "./furniture.js";
import * as THREE from "three";
import { MapControls } from "three/addons/controls/MapControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { W, H, DISTRICTS, LANDMARKS, ZONE, CITY, CITIES } from "./map.js";
import { signalPhase, SIGNAL_CYCLE, isStreetJunction, ctlAt, idx, HAS, TUNNEL, N, E, S, WEST, PATIENCE, VEHICLES, lineById, isWater, stationAt, rampDir, EVENT_TYPES, GAME_HOUR, isOpenDistrict, junctionTiles, trafficLevels, drivesRight, drivable, rampUpDir, monthOf, megaList, vehiclePosition } from "./world.js";
const G_CITY_SOUTH = () => CITY?.name === "Malmö"; // further south: the summer nights get a little darker
import { MODEL, noseProfile, noseReach, colorOf } from "./fleet.js";
import { hash, choose, colored, parts, LAND_TOP, RAIL_Y, WATER_Y, LANE, UNDER, MOUTH, DROP, PITCH, toWorld, FACADES, ROOFS, GLASS, LIT } from "./geo.js";
export { toWorld };
import { sectionGeo, boatGeo, jointGeo } from "./vehicleGeo.js";
import { createConstruction } from "./construction.js";
import { createStreetLife } from "./streetlife.js";
import { createTownLife } from "./townlife.js";
import { createAurora } from "./aurora.js";
import { createLandUse } from "./landuse.js";
import { createTrackView } from "./trackview.js";
import { createEvents } from "./events.js";
import { createGrowth } from "./growth.js";
import { createOverlays } from "./overlays.js";
import { createAmbient } from "./ambient.js";
import { createGround } from "./ground.js";
import { createCityscape } from "./cityscape.js";
import { createLandmarks } from "./landmarks.js";
import { createTracks } from "./tracks.js";
import { createStations } from "./stations.js";
import { createTraffic } from "./traffic.js";
import { createFollow } from "./follow.js";
import { createPassengers } from "./passengers.js";
import { createStreetControl } from "./streetControl.js";
import { createTunnels } from "./tunnels.js";
import { createRoadView } from "./roadview.js";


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
  const headGlowMat = glowMat(0.62, "#fff3c8");
  const tailGlowMat = glowMat(0.42, "#ff3b30");
  // cars get their own, smaller lights; and every tram, train and bus throws a pool of light on the
  // road ahead after dark
  const carHeadMat = glowMat(0.26, "#fff3c8");
  const carTailMat = glowMat(0.19, "#ff2a1f");
  const poolTex = (() => {
    const cv = document.createElement("canvas"); cv.width = cv.height = 64;
    const g = cv.getContext("2d"), grd = g.createRadialGradient(10, 32, 2, 18, 32, 50);
    grd.addColorStop(0, "rgba(255,240,200,0.9)"); grd.addColorStop(0.5, "rgba(255,230,180,0.35)"); grd.addColorStop(1, "rgba(255,230,180,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(cv);
  })();
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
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
    // red: land; green: streets (where the snow is ploughed to slush)
    for (let i = 0; i < W * H; i++) { maskData[i * 4] = st.grid[i] === "~" ? 0 : 255; maskData[i * 4 + 1] = st.zone[i] === ZONE.STREET && st.grid[i] !== "~" ? 255 : 0; }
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
  // street tiles where track climbs up onto a viaduct (tile -> direction bit towards it)
  let rampsUp = new Map();
  function computeRamps() {
    ramps = new Map();
    rampsUp = new Map();
    for (let i = 0; i < W * H; i++) {
      const b = rampDir(st, i);
      if (b && !isWater(st, i)) ramps.set(i, b);
      const u = rampUpDir(st, i);
      if (u) rampsUp.set(i, u);
    }
  }

  // street surfaces through the eras: see ground.js
  const groundKit = createGround({
    get buildGrass() { return buildGrass; }, get lampGlowMat() { return lampGlowMat; },
    get plainMat() { return plainMat; }, get ramps() { return ramps; }, get rampsUp() { return rampsUp; }, get st() { return st; },
    get vcMat() { return vcMat; }, get world() { return world; }
  });
  const { buildLand, buildLamps } = groundKit;
  // buildings: see cityscape.js
  const cityscapeKit = createCityscape({
    get camera() { return camera; }, get controls() { return controls; },
    get entranceTiles() { return entranceTiles; }, get eventsKit() { return eventsKit; },
    get festTiles() { return festTiles; }, get glowTex() { return glowTex; }, get isLot() { return isLot; },
    get lastTime() { return lastTime; }, get plainMat() { return plainMat; }, get scene() { return scene; },
    get st() { return st; }, get surface() { return surface; }, get windowMat() { return windowMat; },
    get world() { return world; }, get afterBuildings() { return () => { furnitureKit.build(); seasonalKit.build(); }; }
  });
  // street furniture (bikes, benches, kiosks, signs): see furniture.js
  const furnitureKit = createFurniture({
    get st() { return st; }, get vcMat() { return vcMat; }, get world() { return world; }, get facadeAt() { return cityscapeKit.facadeAt; }, get roofSignsAt() { return cityscapeKit.roofSignsAt; }, get squares() { return cityscapeKit.squares; }, get glowTex() { return glowTex; }
  });
  // December lights and midsummer maypoles: see seasonal.js
  const seasonalKit = createSeasonal({
    get st() { return st; }, get world() { return world; }, get vcMat() { return vcMat; }, get glowTex() { return glowTex; },
    get facadeAt() { return cityscapeKit.facadeAt; }, get squares() { return cityscapeKit.squares; },
    get rebuildBuildings() { return buildBuildings; }, get festTiles() { return festTiles; }
  });
  // the city at work: construction sites and bulldozers: see construction.js
  const worksKit = createConstruction({
    get scene() { return scene; }, get st() { return st; }, get buildingIndex() { return buildingIndex; }, get pops() { return pops; },
    get vcMat() { return vcMat; }, get plainMat() { return plainMat; }, get camera() { return camera; }, get controls() { return controls; },
  });
  // streets full of life: people walking to the stop, café tables, delivery vans: see streetlife.js
  const lifeKit = createStreetLife({
    get scene() { return scene; }, get st() { return st; }, get camera() { return camera; }, get controls() { return controls; },
    get vcMat() { return vcMat; }, get eventsKit() { return eventsKit; }, get cityscapeKit() { return cityscapeKit; },
  });
  // buskers, dog walkers, school children and joggers: see townlife.js
  const townKit = createTownLife({
    get scene() { return scene; }, get st() { return st; }, get vcMat() { return vcMat; },
    get rainAmt() { return eventsKit.rainAmt; }, get season() { return cityscapeKit.season; },
  });
  // northern lights on clear winter nights: see aurora.js
  const auroraKit = createAurora({
    get scene() { return scene; }, get st() { return st; }, get camera() { return camera; },
    get rainAmt() { return eventsKit.rainAmt; }, get snowAmt() { return eventsKit.snowAmt; },
  });
  // the track view while building: see trackview.js
  const trackViewKit = createTrackView({ get scene() { return scene; }, get st() { return st; }, get vehicleMeshes() { return vehicleMeshes; } });
  // the land-use view: see landuse.js
  const landKit = createLandUse({ get scene() { return scene; }, get st() { return st; }, get buildingIndex() { return buildingIndex; } });
  const { buildingIndex, pops, DAYLIGHT, daylightNow, setSeason, buildGrass, setNature, skyU, SKY_TOP, SKY_HZ, hzTmp, updateAir, buildBuildings } = cityscapeKit;
  // landmarks: see landmarks.js
  const landmarksKit = createLandmarks({
    get plainMat() { return plainMat; }, get world() { return world; }, get st() { return st; }, get glowTex() { return glowTex; },
    megaList: () => (st ? megaList(st) : []),
  });
  const { buildLandmarks } = landmarksKit;
  // track geometry (double track): see tracks.js
  let boomAt = null;
  const boomDt = (now) => { const d = boomAt == null ? 0 : Math.min(0.1, (now - boomAt) / 1000); boomAt = now; return d; };
  const { BIT, buildTrack, updateBooms, boomsDown, setWires } = createTracks({
    get ramps() { return ramps; }, get rampsUp() { return rampsUp; }, get st() { return st; }, get surface() { return surface; },
    get vcMat() { return vcMat; }, get world() { return world; }, get facadeAt() { return cityscapeKit.facadeAt; }
  });
  // stations: see stations.js
  const stationsKit = createStations({
    get glowPoints() { return glowPoints; }, get scene() { return scene; }, get st() { return st; },
    get stationGlowMat() { return stationGlowMat; }, get vcMat() { return vcMat; }
  });
  const { grandHall, kioskGeo, portalGeo, crossingPlatformGeo, OUTER, curvePlatformGeo, STATION_STYLE, glassMat, straightTier, kioskTier, curveTier, buildDepots, pierModel, busStopModel, busRoutes, airportModel, updatePlanes } = stationsKit;
  // private traffic: see traffic.js
  const trafficKit = createTraffic({
    get carHeadMat() { return carHeadMat; }, get carTailMat() { return carTailMat; }, get poolMat() { return poolMat; },
    get eventsKit() { return eventsKit; },
    get STATION_STYLE() { return STATION_STYLE; }, get URBAN_KINDS() { return URBAN_KINDS; },
    get airportModel() { return airportModel; }, get allCtl() { return allCtl; },
    get buildBuildings() { return buildBuildings; }, get buildDepots() { return buildDepots; },
    get buildTrafficControls() { return buildTrafficControls; }, get busRoutes() { return busRoutes; },
    get busStopModel() { return busStopModel; }, get cabinMat() { return cabinMat; },
    get camera() { return camera; }, get canvas() { return canvas; }, get cityscapeKit() { return cityscapeKit; },
    get controls() { return controls; },
    get curvePlatformGeo() { return curvePlatformGeo; }, get curveTier() { return curveTier; },
    get entranceAt() { return entranceAt; }, get entranceTiles() { return entranceTiles; },
    get festTiles() { return festTiles; }, get follow() { return followKit.follow; }, get glassMat() { return glassMat; },
    get glowPoints() { return glowPoints; }, get glowTex() { return glowTex; },
    get headGlowMat() { return headGlowMat; }, get kioskGeo() { return kioskGeo; },
    get kioskTier() { return kioskTier; }, get lastTime() { return lastTime; }, get people() { return people; },
    get pierModel() { return pierModel; }, get plainMat() { return plainMat; },
    get boomsDown() { return boomsDown; }, get grandHall() { return grandHall; }, get platformGeo() { return stationsKit.platformGeo; }, get crossingPlatformGeo() { return crossingPlatformGeo; }, get portalGeo() { return portalGeo; }, get ramps() { return ramps; }, get rampsUp() { return rampsUp; },
    get riderAt() { return riderAt; }, get scene() { return scene; }, get signNow() { return signNow; },
    get st() { return st; }, get stationGlowMat() { return stationGlowMat; },
    get stationsKit() { return stationsKit; }, get straightTier() { return straightTier; },
    get surface() { return surface; }, get tailGlowMat() { return tailGlowMat; },
    get updateStreetSignals() { return updateStreetSignals; }, get v3() { return v3; },
    get vcMat() { return vcMat; }, get vcSmooth() { return vcSmooth; }, get world() { return world; },
    get zebraAt() { return zebraAt; }, get zebraBusy() { return zebraBusy; },
    get zebraPeople() { return zebraPeople; }
  });
  const { setStreetLife, crossing, updateCars, trafficHum, strollMeshes, pDummy, pickUnit, selectUnit, updatePickMarker, updateBikesAndPeople, popStation, buildStations, animateStationPops, vehicleMeshes, setInterp, soundscape, updateWindowPeople, updateVehicles } = trafficKit;
  // following a vehicle, and the view from the cab: see follow.js
  const followKit = createFollow({
    get vcMat() { return vcMat; },
    get camera() { return camera; }, get canvas() { return canvas; }, get controls() { return controls; },
    get ray() { return ray; }, get st() { return st; }, get tunnelGroup() { return tunnelsKit.tunnelGroup; },
    get v2() { return v2; }, get v3() { return v3; }, get vehicleMeshes() { return vehicleMeshes; }
  });
  const { pickVehicle, followVehicle, setCab, cabLook, updateFollow } = followKit;
  // passengers: see passengers.js
  const { people, riderAt, updatePeople } = createPassengers({
    get eventsKit() { return eventsKit; },
    get OUTER() { return OUTER; }, get entranceAt() { return entranceAt; },
    get plainMat() { return plainMat; }, get scene() { return scene; }, get st() { return st; }
  });
  // city events: decorations, crowds and snow: see events.js
  const eventsKit = createEvents({
    get camera() { return camera; },
    get buildBuildings() { return buildBuildings; }, get controls() { return controls; },
    get festTiles() { return festTiles; }, get glowMat() { return glowMat; },
    get glowPoints() { return glowPoints; }, get landMask() { return landMask; },
    get lastTime() { return lastTime; }, get people() { return people; }, get plainMat() { return plainMat; },
    get scene() { return scene; }, get season() { return cityscapeKit.season; }, get st() { return st; },
    get vcMat() { return vcMat; }
  });
  const { festGroup, updateFests, updateSnow, updateRain } = eventsKit;
  // the city grows: clouds over closed districts: see growth.js
  const growthKit = createGrowth({
    get buildBuildings() { return buildBuildings; }, get buildLamps() { return buildLamps; },
    get buildLand() { return buildLand; }, get buildingIndex() { return buildingIndex; },
    get computeRamps() { return computeRamps; }, get scene() { return scene; }, get st() { return st; },
    get vcMat() { return vcMat; }, get world() { return world; }
  });
  const { computeBounds, buildClouds, updateClouds, rises, openDistrict, updateRises, buildPlaces, addPlace } = growthKit;
  // junctions: yellow boxes and signals: see overlays.js
  const overlaysKit = createOverlays({
    get glowTex() { return glowTex; }, get scene() { return scene; }, get st() { return st; },
    get vcMat() { return vcMat; }, get vehicleMeshes() { return vehicleMeshes; }, get world() { return world; }
  });
  const { buildJunctions, updateSignals, setGuide, updateGuide, updateSmoke, setTrafficView, updateTrafficView, showTrip, setOverlay, updateOverlay } = overlaysKit;
  // ambient life: see ambient.js
  const ambientKit = createAmbient({
    get plainMat() { return plainMat; }, get scene() { return scene; }
  });
  const { gulls, boats, buildBoats } = ambientKit;
  // sailboats, quay ferries, bollards and moored boats: see waterlife.js
  const waterKit = createWaterLife({
    get st() { return st; }, get scene() { return scene; }, get world() { return world; }, get vcMat() { return vcMat; }, get cabinMat() { return cabinMat; }
  });
  // ---------------------------------------------------------------- cursor + preview
  const ghostMat = new THREE.MeshBasicMaterial({ color: "#3fb35a", transparent: true, opacity: 0.45, depthWrite: false });
  const ghost = new THREE.InstancedMesh(new THREE.BoxGeometry(0.92, 0.1, 0.92), ghostMat, 300);
  ghost.count = 0;
  // the highlighter has to show wherever you draw: never culled (three.js works out an instanced
  // mesh's bounds once, from the first preview, and would hide later ones elsewhere on the map) and
  // with a faint copy drawn over everything, so it shows through houses and under viaduct decks too
  ghost.frustumCulled = false;
  scene.add(ghost);
  const ghostOverMat = new THREE.MeshBasicMaterial({ color: "#3fb35a", transparent: true, opacity: 0.22, depthTest: false, depthWrite: false });
  const ghostOver = new THREE.InstancedMesh(ghost.geometry, ghostOverMat, 300);
  ghostOver.count = 0;
  ghostOver.frustumCulled = false;
  ghostOver.renderOrder = 10;
  ghostOver.instanceMatrix = ghost.instanceMatrix; // the same tiles
  scene.add(ghostOver);
  const catchMat = new THREE.MeshBasicMaterial({ color: "#2f8ae0", transparent: true, opacity: 0.12, depthWrite: false });
  const catchArea = new THREE.Mesh(new THREE.BoxGeometry(7, 0.04, 7), catchMat);
  catchArea.visible = false;
  scene.add(catchArea);

  function setPreview(tiles, ok, showCatchment = false, tint = null) {
    const m = new THREE.Matrix4();
    ghost.count = ghostOver.count = Math.min(300, tiles.length);
    ghostMat.color.set(!ok ? "#e5484d" : tint ?? "#3fb35a");
    ghostOverMat.color.copy(ghostMat.color);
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
    pixelScale = scale;
    renderer.setPixelRatio(pixelRatioFor(scale));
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
    perf.calls = renderer.info.render.calls; perf.tris = renderer.info.render.triangles;
  }
  const perf = { calls: 0, tris: 0 }; // what the last frame drew (for the performance readout)
  // never draw more pixels than about a 4K screen's: a high-density 4K monitor would otherwise
  // draw two or three times that, for detail nobody sees
  const MAX_PIXELS = 3840 * 2160 * 1.05;
  let pixelScale = 1;
  function pixelRatioFor(scale) {
    const pr = Math.min(2, window.devicePixelRatio || 1) * scale, area = Math.max(1, canvas.clientWidth * canvas.clientHeight);
    return Math.min(pr, Math.sqrt(MAX_PIXELS / area));
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const pr = pixelRatioFor(pixelScale);
    if (Math.abs(renderer.getPixelRatio() - pr) > 1e-3) renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    if (tilt) { tilt.composer.setPixelRatio(renderer.getPixelRatio()); tilt.composer.setSize(w, h); }
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  function setState(newSt) {
    st = newSt;
    worksKit.resetWorks();
    lifeKit.resetStreetLife();
    landKit.setLandUse(false);
    trackViewKit.setTrackView(false);
    trackViewKit.setLineView(false);
    trafficKit.carKey = "";
    trafficKit.peopleKey = "";
    trafficKit.cars = []; trafficKit.bikes = []; crossing.clear(); trafficKit.lastCarT = trafficKit.lastBikeT = null; // a new city starts its traffic afresh
    if (overlaysKit.trafficView) { scene.remove(overlaysKit.trafficView.mesh); overlaysKit.trafficView = null; }
    for (const f of eventsKit.fests) festGroup.remove(f.group);
    eventsKit.fests = [];
    eventsKit.festKey = "";
    festTiles.clear();
    for (const [, g] of vehicleMeshes) scene.remove(g);
    vehicleMeshes.clear();
    updateLandMask();
    computeRamps();
    buildLand();
    buildLamps();
    buildBuildings();
    townKit.build();
    buildTrack();
    buildStations();
    waterKit.build();
    if (landmarksKit.landmarkKey !== landmarksKit.keyOf()) buildLandmarks();
    // (the old circling boats are retired: waterlife.js sails the water now, and keeps off land)
    buildClouds();
    computeBounds();
    rises.clear();
    buildRoadBridges();
    buildPlaces();
    buildJunctions();
    buildTunnels(); // inside the tunnels
    roadView.build(); // roads up on viaducts and down in tunnels
    buildTrafficControls(); // lights, roundabouts and signs
  }

  // ---------------------------------------------------------------- day and night
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const C = (hex) => new THREE.Color(hex);
  const SKY = { day: C("#cde9f6"), dusk: C("#f3a77a"), night: C("#0d1730") };
  const WATER = { day: C("#6cc3e6"), night: C("#16305a") };
  const tmpC = new THREE.Color();
  const RAIN_GREY = C("#9aa5b0"), RAIN_TOP = C("#7f8a96"), RAIN_SKY = new THREE.Color();
  /** Share of homes with the lights on, by hour. */
  function litShare(h) {
    if (h >= 17 && h < 23) return 0.62;
    if (h >= 23 || h < 1) return 0.42;
    if (h < 5) return 0.14;
    if (h < 8) return 0.38;
    return 0.3;
  }
  let lastTime = { night: -1 };
  const SNOW_GREY = new THREE.Color("#dfe6ee"), SNOW_TOP = new THREE.Color("#c9d2dc"), SNOW_SKY = new THREE.Color();
  const WHITE_NIGHT = new THREE.Color("#4a6a9e"), WHITE_HZ = new THREE.Color("#d9a6a0"); // the blue of a June night, the pink glow where the sun hides
  function setTime(hour) {
    const [rise, set] = daylightNow();
    const span = set - rise;
    const el = Math.sin((Math.PI * (hour - rise)) / span); // sun height: up between sunrise and sunset
    // white nights: round midsummer the sun hardly goes down, and the night stays a light blue dusk
    const deepest = st ? [1, 1, 1, 0.75, 0.38, 0.14, 0.2, 0.55, 1, 1, 1, 1][monthOf(st)] * (G_CITY_SOUTH() ? 1.25 : 1) : 1;
    const up = hour >= rise && hour <= set ? el : -Math.abs(Math.sin((Math.PI * (((hour - set) + 24) % 24)) / (24 - span))) * 0.6 * Math.min(1, deepest);
    const day = smooth(-0.1, 0.28, up);
    const night = 1 - smooth(-0.22, 0.06, up);
    // a white night: the sky never gets darker than a deep summer blue, the city in soft light
    const white = Math.max(0, 1 - deepest) * (1 - day);
    const glow = 1 - smooth(-0.04, 0.22, up); // lights come on a little before dark
    const dusk = Math.max(0, 1 - Math.abs(up) / 0.32) * (1 - night * 0.5);
    const az = (Math.PI * (hour - rise)) / span;
    const tg = controls.target;
    sun.position.set(tg.x + Math.cos(az) * 48, Math.max(5, up * 50), tg.z + 22 + Math.sin(az) * 6);
    sun.target.position.set(tg.x, 0, tg.z);
    const rain = eventsKit.rainAmt;
    sun.intensity = 1.95 * day * (1 - rain * 0.55); // grey and overcast in the rain
    sun.color.copy(C("#ff9358")).lerp(C("#fff1d8"), smooth(0.02, 0.45, up));
    hemi.intensity = (0.3 + 0.82 * day + 0.4 * white) * (1 - rain * 0.28);
    hemi.color.copy(C("#5d70a8")).lerp(C("#ffffff"), day);
    hemi.groundColor.copy(C("#1d2438")).lerp(C("#7fa36a"), day);
    moon.intensity = 0.6 * night * (1 - white * 0.5);
    tmpC.copy(SKY.night).lerp(SKY.day, day).lerp(SKY.dusk, dusk * 0.55).lerp(WHITE_NIGHT, white * 0.75);
    scene.background.copy(tmpC);
    // a grey-white snowy sky by day, a dull grey one at night; clear on a night of northern lights
    const snowSky = eventsKit.snowAmt * (1 - auroraKit.amount * 0.85), snowLit = 0.22 + 0.78 * day;
    if (snowSky > 0.01) tmpC.lerp(SNOW_SKY.copy(SNOW_GREY).multiplyScalar(snowLit), snowSky * 0.55);
    if (rain > 0) tmpC.lerp(RAIN_SKY.copy(RAIN_GREY).multiplyScalar(0.35 + 0.65 * day), rain * 0.7); // low rain clouds
    scene.background.copy(tmpC);
    // the dome: overhead and at the horizon, warmer round sunrise and sunset; haze matches the horizon
    skyU.top.value.copy(SKY_TOP.night).lerp(SKY_TOP.day, day).lerp(SKY_TOP.dusk, dusk * 0.6);
    hzTmp.copy(SKY_HZ.night).lerp(SKY_HZ.day, day).lerp(SKY_HZ.dusk, dusk * 0.75);
    if (snowSky > 0.01) { hzTmp.lerp(SNOW_SKY.copy(SNOW_GREY).multiplyScalar(snowLit), snowSky * 0.6); skyU.top.value.lerp(SNOW_SKY.copy(SNOW_TOP).multiplyScalar(snowLit), snowSky * 0.6); }
    if (rain > 0) { hzTmp.lerp(RAIN_SKY.copy(RAIN_GREY).multiplyScalar(0.35 + 0.65 * day), rain * 0.7); skyU.top.value.lerp(RAIN_SKY.copy(RAIN_TOP).multiplyScalar(0.3 + 0.7 * day), rain * 0.75); }
    if (white > 0.01) { hzTmp.lerp(WHITE_HZ, white * 0.7); skyU.top.value.lerp(WHITE_NIGHT, white * 0.6); }
    skyU.horizon.value.copy(hzTmp);
    skyU.sunDir.value.copy(sun.position).sub(sun.target.position).normalize();
    skyU.sunCol.value.copy(sun.color);
    skyU.sunAmt.value = Math.max(day, dusk) * (1 - eventsKit.snowAmt * 0.8) * (1 - rain * 0.85);
    scene.fog.color.copy(hzTmp);
    waterMat.color.copy(WATER.night).lerp(WATER.day, day);
    stars.material.opacity = night * 0.9 * (1 - white);
    windowMat.uniforms.uNight.value = glow;
    windowMat.uniforms.uLit.value = litShare(hour);
    lampGlowMat.opacity = glow;
    furnitureKit.setGlow(glow);
    seasonalKit.setGlow(glow);
    landmarksKit.setGlow(glow);
    stationGlowMat.opacity = glow * 0.9;
    headGlowMat.opacity = 0.15 + glow * 0.85;
    tailGlowMat.opacity = 0.12 + glow * 0.88;
    carHeadMat.opacity = glow * 0.95;
    carTailMat.opacity = glow * 0.9;
    poolMat.opacity = Math.max(glow, followKit?.follow?.deep ?? 0) * 0.55; // and always in the tunnels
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
    const b = growthKit.openBounds;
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
  /**
   * Glide the view to tile (x, y). aim: where on screen the tile should end up, in -1..1 from the
   * middle ([-0.3, 0.1] = a little left of and above centre), to keep it clear of the panels.
   */
  function flyTo(x, y, dist = null, ms = 650, aim = null) {
    const [wx, wz] = toWorld(x, y);
    const off = new THREE.Vector3().subVectors(camera.position, controls.target);
    const d1 = dist ?? off.length();
    const to = new THREE.Vector3(wx, 0, wz);
    if (aim) {
      const fwd = off.clone().normalize().negate(); // where the camera looks
      const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
      const ahead = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
      const halfH = d1 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), halfW = halfH * camera.aspect;
      const dip = Math.max(0.3, -fwd.y); // the steeper the view, the less ground per screen height
      to.addScaledVector(right, -aim[0] * halfW).addScaledVector(ahead, -(aim[1] * halfH) / dip);
    }
    fly = {
      t0: performance.now(), ms,
      from: controls.target.clone(), to,
      d0: off.length(), d1, dir: off.clone().normalize(),
    };
  }
  function stepFly(now) {
    if (!fly) return;
    const k = Math.min(1, (now - fly.t0) / fly.ms);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    controls.target.lerpVectors(fly.from, fly.to, e);
    const off = fly.dirTo ? fly.dir.clone().lerp(fly.dirTo, e).normalize() : new THREE.Vector3().subVectors(camera.position, controls.target).normalize();
    camera.position.copy(controls.target).add(off.multiplyScalar(fly.d0 + (fly.d1 - fly.d0) * e));
    if (k >= 1) fly = null;
  }
  /** Fly to a postcard view: looking at tile (x, y) from `dist` away, from compass bearing `yaw` and `pitch` up. */
  function postcard(x, y, dist, yaw, pitch, ms = 1400) {
    flyTo(x, y, dist, ms);
    fly.dirTo = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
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

  // the Underground view: the houses, street furniture and everyone in the streets put away, so
  // the tunnels (drawn by the track view) are what you see
  let underOn = false;
  const aboveGround = () => [cityscapeKit.bldGroup, furnitureKit.group, landmarksKit.group, townKit.group, lifeKit.group, trafficKit.carGroup, groundKit.lampGroup, seasonalKit.group];
  // the ground goes dim (the glowing network stays bright on top), and every metro in a tunnel
  // shows as a dot in its line's colour
  const dimMat = new THREE.MeshBasicMaterial({ color: "#0b1020", transparent: true, opacity: 0.45, depthWrite: false });
  const dim = new THREE.Mesh(new THREE.PlaneGeometry(W + 40, H + 40).rotateX(-Math.PI / 2), dimMat);
  dim.position.y = LAND_TOP + 0.03;
  dim.renderOrder = 19;
  const dotMat = new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false });
  const dots = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 14), dotMat, 400);
  dots.renderOrder = 21;
  dots.frustumCulled = false;
  dots.count = 0;
  const dotM = new THREE.Matrix4(), dotC = new THREE.Color();
  function updateDots() {
    let n = 0;
    for (const v of st.vehicles) {
      if (n >= 400) break;
      if (v.depot && !v.trip) continue;
      const l = lineById(st, v.line), P = v.trip ? v.trip.path : l?.path;
      if (!P) continue;
      const k = Math.max(0, Math.min(P.length - 1, Math.round(v.trip ? v.trip.pos : v.pos)));
      if (P[k]?.[2] !== -1) continue; // only those down in the tunnels
      const p = vehiclePosition(st, v);
      if (!p) continue;
      const [wx, wz] = toWorld(p.x, p.y);
      dots.setMatrixAt(n, dotM.makeTranslation(wx, LAND_TOP + 0.09, wz));
      dots.setColorAt(n, dotC.set(l?.color ?? "#ffffff"));
      n++;
    }
    dots.count = n;
    dots.instanceMatrix.needsUpdate = true;
    if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
  }
  function setUnderground(on) {
    underOn = on;
    if (on) { scene.add(dim); scene.add(dots); } else { scene.remove(dim); scene.remove(dots); }
    if (!on) for (const g of aboveGround()) if (g) g.visible = true;
  }
  function update(dt, now) {
    const t = now / 1000;
    waveTime.value = t; // the waves move on the graphics card

    if (landmarksKit.wheel) {
      landmarksKit.wheel.rotation.z = t * 0.22;
      landmarksKit.wheel.children.forEach((c) => { if (c.userData.gondola) c.rotation.z = -landmarksKit.wheel.rotation.z; });
    }
    landmarksKit.updateSkyline(t); // trains and cars on the skyline's bridges
    if (lastTime.hour != null) { waterKit.update(t, dt, lastTime.hour, cityscapeKit.season); seasonalKit.update(t, lastTime.hour); }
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
    auroraKit.update(t, lastTime?.night ?? 0, dt);
    furnitureKit.setDetail(camera.position.distanceTo(controls.target));
    if (st) { worksKit.updateWorks(t, now); lifeKit.updateStreetLife(); townKit.update(t, !st.backdrop && camera.position.distanceTo(controls.target) < 40); landKit.updateLandUse(); trackViewKit.updateTrackView(t); trackViewKit.updateLineView(); updateVehicles(t); updateBooms(now / 1000, boomDt(now)); updateWindowPeople(); updatePeople(t); updatePickMarker(t); updateFests(t); updateSnow(t); updateRain(t); animateStationPops(now); updateClouds(t, now); updateRises(now); updateOverlay(t); updateSmoke(t); updateSignals(); updateGuide(t); updatePlanes(t); updateCars(); updateBikesAndPeople(); updateTrafficView(t); roadView.update(t); }
    if (underOn) { for (const g of aboveGround()) if (g) g.visible = false; if (st) updateDots(); }
    stepFly(now);
    if (followKit.follow) updateFollow(dt);
    if (!followKit.follow?.cab) {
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
  // road bridges and the insides of tunnels: see tunnels.js
  const tunnelsKit = createTunnels({
    get BIT() { return BIT; }, get followKit() { return followKit; }, get glowMat() { return glowMat; },
    get glowPoints() { return glowPoints; }, get ramps() { return ramps; }, get rampsUp() { return rampsUp; }, get scene() { return scene; },
    get st() { return st; }, get vcMat() { return vcMat; }, get world() { return world; }
  });
  const { buildRoadBridges, buildTunnels } = tunnelsKit;
  // roads up on viaducts and down in tunnels: see roadview.js
  const roadView = createRoadView({ get st() { return st; }, get world() { return world; }, get vcMat() { return vcMat; } });
  // traffic control, zebra crossings and the city's signals: see streetControl.js
  const { signNow, buildTrafficControls, zebraAt, allCtl, URBAN_KINDS, zebraBusy, zebraPeople, updateStreetSignals } = createStreetControl({
    get pDummy() { return pDummy; }, get st() { return st; }, get strollMeshes() { return strollMeshes; },
    get vcMat() { return vcMat; }, get vehicleMeshes() { return vehicleMeshes; }, get world() { return world; }
  });
  function rebuildTrack() {
    updateLandMask(); // new streets: the snow on them is ploughed
    computeRamps();
    buildLand();
    buildTrack();
    buildTunnels();
    buildTrafficControls();
    buildRoadBridges();
    roadView.build();
    buildJunctions();
  }

  return {
    waterInfo: () => ({ sailing: waterKit.sailing, ferries: waterKit.ferryCount, ferry: waterKit.where(0), sail: waterKit.sailAt(0) }),
    furnitureCounts: () => furnitureKit.counts(), furnitureAt: (kind, n) => furnitureKit.where(kind, n),
    renderer, scene, camera, controls, setState, rebuildTrack, rebuildStations: buildStations, get perf() { return { ...perf, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, pixelRatio: renderer.getPixelRatio(), shadows: renderer.shadowMap.enabled }; }, rebuildBuildings: buildBuildings, rebuildLandmarks: () => { if (landmarksKit.landmarkKey !== landmarksKit.keyOf()) buildLandmarks(); },
    update, pick: pickTile, project, setPreview, resize, focus, pop,
    setTime, setSeason, panBy, rotateBy, zoomBy, flyTo, postcard, daylightNow: () => daylightNow(), get auroraAmount() { return auroraKit.amount; }, footprint, heading, setInterp, get time() { return lastTime; },
    /** The current view as a PNG data URL (for the city portrait). */
    snapshot() { drawFrame(); return renderer.domElement.toDataURL("image/png"); },
    setTiltShift,
    /** How far tile (x, y) is from the middle of the view, in tiles, and how far the camera is. */
    viewDistance(x, y) { const [wx, wz] = toWorld(x, y); return { tiles: Math.hypot(wx - controls.target.x, wz - controls.target.z), cam: camera.position.distanceTo(controls.target) }; },
    /** A building on tile i goes up (scaffolding, a crane, workers). */
    construct: (i, level) => worksKit.construct(i, level),
    /** Tiles were cleared, in the order dragged: a bulldozer comes along. */
    bulldoze: (tiles) => worksKit.bulldoze(tiles),
    setWorksSound: (fn) => { worksKit.setSound(fn); lifeKit.setSound(fn); },
    /** A breakdown: the repair truck comes; and goes when it's fixed. */
    sendRepair: (id) => lifeKit.sendRepair(id),
    repairDone: (id) => lifeKit.repairDone(id),
    /** The land-use view: homes, shops and parks tinted. */
    setLandUse: (on) => landKit.setLandUse(on), playGrowth: (fn) => landKit.playGrowth(fn), get growthReplaying() { return landKit.replaying; },
    /** The whole track network drawn over the map (tunnels too), while building. */
    setTrackView: (on) => trackViewKit.setTrackView(on),
    /** The Underground view: the city above put away, the tunnels in view. */
    setUnderground, get underground() { return underOn; },
    /** Every line's route in its colour over the map, while drawing or editing lines. */
    setLineView: (on) => trackViewKit.setLineView(on),
    /** Arrows along the line being edited (null: none). */
    setLineFocus: (id) => trackViewKit.setLineFocus(id),
    get landUseOn() { return landKit.landUseOn; },
    get works() { return { sites: worksKit.siteCount, dozers: worksKit.dozerCount, walkers: lifeKit.walkerCount, vans: lifeKit.vanCount, cafes: lifeKit.cafeCount, repairs: lifeKit.repairCount }; },
    scene, controls, trafficHum, soundscape, pickUnit, selectUnit, setNature, rebuildTrafficControls: () => buildTrafficControls(), get pickedUnit() { return trafficKit.picked; }, setTrafficView, showTrip, setStreetLife: (v) => { setStreetLife(v); seasonalKit.setLife(v); lifeKit.setLevel(v); townKit.setLevel(v); }, setGraphics, setWires, setGuide, addPlace, setOverlay, openDistrict, popStation, pickVehicle, followVehicle, setCab, cabLook, get following() { return followKit.follow ? { id: followKit.follow.id, cab: followKit.follow.cab, mode: followKit.follow.mode ?? null, deep: followKit.follow.deep ?? 0 } : null; },
    festVenues: () => eventsKit.fests.map((f) => ({ uid: f.e.uid, x: f.tile[0] + 0.5, y: f.tile[1] + 0.5 })),
  };
}
