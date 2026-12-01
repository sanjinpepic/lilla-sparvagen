// Northern lights: on some clear winter nights green curtains ripple low in the northern sky.
// A few tall ribbons far off, drawn additively over the sky dome and following the camera.
import * as THREE from "three";
import { hash } from "./geo.js";
import { timeOf, monthOf } from "./world.js";

const WINTER = new Set([9, 10, 11, 0, 1, 2]); // October to March

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createAurora(ctx) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uAmt: { value: 0 } },
    vertexShader: `varying vec2 vUv; uniform float uT;
      void main() { vUv = uv; vec3 p = position; p.z += sin(p.x * 0.03 + uT * 0.25) * 14.0 + sin(p.x * 0.011 - uT * 0.1) * 22.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform float uT; uniform float uAmt;
      void main() {
        float rays = 0.55 + 0.45 * sin(vUv.x * 90.0 + uT * 0.8 + sin(vUv.x * 13.0 - uT * 0.3) * 3.0);
        float fold = 0.6 + 0.4 * sin(vUv.x * 9.0 - uT * 0.2);
        float foot = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.25, 1.0, vUv.y));
        float edge = smoothstep(0.0, 0.15, vUv.x) * (1.0 - smoothstep(0.85, 1.0, vUv.x));
        vec3 col = mix(vec3(0.2, 1.0, 0.55), vec3(0.65, 0.35, 0.95), smoothstep(0.45, 1.0, vUv.y));
        gl_FragColor = vec4(col * rays * fold * foot * edge * uAmt, 1.0);
      }`,
    // drawn first, right after the sky dome and without a depth test: the city and the water then paint
    // over it, so it shows wherever the sky does (it's far beyond the edge of the water)
    transparent: false, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
  const group = new THREE.Group();
  for (const [x, z, w, h, y] of [[-40, -200, 340, 80, -26], [60, -220, 280, 100, -24], [-20, -185, 220, 60, -28]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 64, 1), mat);
    m.position.set(x, y + h / 2, z);
    m.frustumCulled = false;
    m.renderOrder = -9; // after the sky dome (-10), before everything else
    group.add(m);
  }
  group.visible = false;
  ctx.scene.add(group);
  let amt = 0;
  /** Each frame: is tonight an aurora night, and how dark is it? */
  function update(t, night, dt) {
    const st = ctx.st;
    let want = 0;
    if (st && !st.backdrop && night > 0.6 && WINTER.has(monthOf(st))) {
      const { day, hour } = timeOf(st);
      const nightOf = hour < 12 ? day - 1 : day; // the night that started this evening
      if (hash(nightOf, 977) < 0.35) want = (night - 0.6) / 0.4 * (1 - (ctx.rainAmt ?? 0)) * (1 - Math.max(0, (ctx.snowAmt ?? 0) - 0.62) / 0.38); // winter snow on the ground is fine, a snowstorm hides them
    }
    amt += (want - amt) * Math.min(1, dt * 0.6);
    group.visible = amt > 0.01;
    if (!group.visible) return;
    mat.uniforms.uT.value = t;
    mat.uniforms.uAmt.value = amt;
    group.position.copy(ctx.camera.position); // always at the far edge of the view, round the height of the eye
  }
  return { update, get amount() { return amt; } };
}
