// landmarks
import { CITY, LANDMARKS } from "./map.js";
import * as THREE from "three";
import { toWorld, LAND_TOP } from "./geo.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createLandmarks(ctx) {
  // ---------------------------------------------------------------- landmarks
  let wheel = null;
  let landmarkGroup = null, landmarkCity = null;
  function buildLandmarks() {
    if (landmarkGroup) ctx.world.remove(landmarkGroup);
    wheel = null;
    landmarkCity = CITY.id;
    const g = new THREE.Group();
    landmarkGroup = g;
    LANDMARKS.forEach((l) => {
      const [x, z] = toWorld(l.x, l.y);
      if (l.type === "tower") {
        const grp = new THREE.Group();
        grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.7, 0.95).translate(0, 0.35, 0), ctx.plainMat("#b4513a")));
        const tower = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.3, 0.34).translate(0.28, 1.15, 0.2), ctx.plainMat("#b4513a"));
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.4, 4).translate(0.28, 2.5, 0.2), ctx.plainMat("#6fa58f"));
        const crown = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6).translate(0.28, 2.76, 0.2), ctx.plainMat("#f2c24a", { metalness: 0.6, roughness: 0.3 }));
        grp.add(tower, cap, crown);
        grp.position.set(x, LAND_TOP, z);
        g.add(grp);
      } else if (l.type === "globe") {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.95, 28, 18), ctx.plainMat("#fbfbf7", { flatShading: false, roughness: 0.5 }));
        ball.position.set(x, LAND_TOP + 0.62, z);
        g.add(ball);
      } else if (l.type === "palace") {
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.75, 1.0).translate(0, 0.375, 0), ctx.plainMat("#e9d3a1"));
        const roof = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.06, 1.04).translate(0, 0.78, 0), ctx.plainMat("#8a8f8a"));
        p.position.set(x, LAND_TOP, z);
        roof.position.set(x, LAND_TOP, z);
        g.add(p, roof);
      } else if (l.type === "lipstick") {
        // Göteborg's red-and-white "Lipstick" tower by the river
        const grp = new THREE.Group();
        for (let k = 0; k < 9; k++) grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 0.62).translate(0, 0.13 + k * 0.26, 0), ctx.plainMat(k % 2 ? "#f4f1ea" : "#c8352b")));
        grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.22, 0.66).translate(0, 2.45, 0), ctx.plainMat("#c8352b")));
        grp.position.set(x, LAND_TOP, z);
        g.add(grp);
      } else if (l.type === "torso") {
        // Malmö's Turning Torso: nine white cubes, each turned a little more
        const grp = new THREE.Group();
        for (let k = 0; k < 9; k++) {
          const cube = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.5), ctx.plainMat("#eef2f4"));
          cube.position.y = 0.2 + k * 0.36;
          cube.rotation.y = (k / 8) * (Math.PI / 2);
          grp.add(cube);
          const glass = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.06, 0.52), ctx.plainMat("#3b5266"));
          glass.position.y = 0.04 + k * 0.36 + 0.34;
          glass.rotation.y = cube.rotation.y;
          grp.add(glass);
        }
        const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.3, 8).translate(0, 1.65, 0), ctx.plainMat("#9aa4aa"));
        spine.position.set(-0.28, 0, -0.28);
        grp.add(spine);
        grp.position.set(x, LAND_TOP, z);
        g.add(grp);
      } else if (l.type === "wheel") {
        wheel = new THREE.Group();
        wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.04, 6, 28), ctx.plainMat("#e4403a")));
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.8, 0.02).translate(0, 0.4, 0), ctx.plainMat("#f4f1ea"));
          spoke.rotation.z = a;
          wheel.add(spoke);
          const cab = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.13), ctx.plainMat(["#f2a516", "#2f8ae0", "#3fb35a", "#e0559a", "#ffffff"][k % 5]));
          cab.position.set(Math.sin(-a) * 0.8, Math.cos(a) * 0.8, 0);
          cab.userData.gondola = true;
          wheel.add(cab);
        }
        wheel.position.set(x, LAND_TOP + 1.0, z);
        const legs = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.0, 4, 1, true).translate(0, 0.5, 0), ctx.plainMat("#f4f1ea", { side: THREE.DoubleSide }));
        legs.position.set(x, LAND_TOP, z);
        legs.scale.set(1, 1, 0.25);
        g.add(wheel, legs);
      }
    });
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    ctx.world.add(g);
  }

  return {
    buildLandmarks,
    get wheel() { return wheel; }, set wheel(v) { wheel = v; },
    get landmarkCity() { return landmarkCity; }, set landmarkCity(v) { landmarkCity = v; },
  };
}
