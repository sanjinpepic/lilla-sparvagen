// following a vehicle, and the view from the cab
import * as THREE from "three";
import { interiorGeo } from "./vehicleGeo.js";
import { hash } from "./geo.js";
import { VEHICLES } from "./world.js";

/** Built once by the renderer; `ctx` reads the renderer's live state. */
export function createFollow(ctx) {
  // ---------------------------------------------------------------- following a vehicle, and the view from the cab
  let follow = null; // { id, cab, yaw, pitch, look, deep }
  const BASE_FOV = ctx.camera.fov;
  /** The vehicle nearest the pointer on screen (vehicles are small, so be generous). */
  function pickVehicle(clientX, clientY, radius = 28) {
    const r = ctx.canvas.getBoundingClientRect();
    // first a real hit on a carriage (close up, vehicles are big)
    ctx.v2.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ctx.ray.setFromCamera(ctx.v2, ctx.camera);
    const bodies = [];
    for (const [, g] of ctx.vehicleMeshes) for (const sec of g.userData.secs) if (sec.visible) bodies.push(sec);
    const hit = ctx.ray.intersectObjects(bodies, false)[0];
    if (hit) for (const [id, g] of ctx.vehicleMeshes) if (g.userData.secs.includes(hit.object)) return id;
    // then the nearest one on screen (far away, they're tiny)
    let best = null, bd = radius;
    for (const [id, g] of ctx.vehicleMeshes) {
      for (const sec of g.userData.secs) {
        if (!sec.visible) continue;
        ctx.v3.copy(sec.position).setY(sec.position.y + 0.15).project(ctx.camera);
        if (ctx.v3.z > 1 || ctx.v3.z < -1) continue;
        const d = Math.hypot(((ctx.v3.x + 1) / 2) * r.width + r.left - clientX, ((1 - ctx.v3.y) / 2) * r.height + r.top - clientY);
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
      const off = new THREE.Vector3().subVectors(ctx.camera.position, ctx.controls.target);
      if (off.length() > 16) { off.setLength(16); ctx.camera.position.copy(ctx.controls.target).add(off); }
    }
  }
  // ---- the passenger seat: the carriage you sit in swaps its shell for its inside, and you get a
  // window seat, looking out a little ahead
  const hiddenMat = new THREE.MeshBasicMaterial({ visible: false });
  const riderMat = new THREE.MeshLambertMaterial({ color: "#ffffff" });
  const riderGeo = new THREE.CapsuleGeometry(0.016, 0.05, 2, 6).translate(0, 0.04, 0);
  const RIDER_WEAR = ["#2f5d8a", "#c8352b", "#f2c23a", "#2f7d5b", "#e8e2d6", "#7a3d8c", "#1d2329", "#d9784a"];
  function seatSection(g) {
    const secs = g.userData.secs.filter((q) => q.userData.inside?.panes.length);
    return secs[Math.floor(secs.length / 2)] ?? null;
  }
  function sitIn(g) {
    const sec = seatSection(g);
    if (!sec) return false;
    const inside = sec.userData.inside;
    sec.userData.bodyMat = sec.material;
    sec.material = hiddenMat;
    sec.userData.hidden = sec.children.filter((ch) => ch.visible);
    for (const ch of sec.userData.hidden) ch.visible = false;
    const room = new THREE.Mesh(interiorGeo(g.userData.def, sec.userData.sec, inside), ctx.vcMat);
    const riders = new THREE.InstancedMesh(riderGeo, riderMat, inside.panes.length * 2);
    riders.count = 0;
    room.add(riders);
    sec.add(room);
    sec.userData.seated = { room, riders, filled: -1 };
    // our seat: the window seat nearest the middle, on the right-hand side
    const pane = [...inside.panes].sort((a, b) => Math.abs(a[0]) - Math.abs(b[0]))[0];
    follow.seat = { sec, x: pane[0], inside };
    return true;
  }
  function standUp() {
    const sec = follow?.seat?.sec;
    if (!sec?.userData.seated) return;
    sec.remove(sec.userData.seated.room);
    sec.material = sec.userData.bodyMat;
    for (const ch of sec.userData.hidden ?? []) ch.visible = true;
    sec.userData.seated = null;
    follow.seat = null;
  }
  /** The others riding in our carriage, in the seats, as many as are aboard. */
  function fillSeats(v) {
    const st = follow.seat.sec.userData.seated, { inside, x: myX } = follow.seat;
    const share = Math.min(1, (v.load?.length ?? 0) / Math.max(1, VEHICLES[v.type]?.cap ?? 40));
    const want = Math.round(share * 100);
    if (want === st.filled) return;
    st.filled = want;
    const m = new THREE.Matrix4(), c = new THREE.Color();
    let n = 0;
    inside.panes.forEach(([x], k) => {
      for (const sg of [-1, 1]) {
        if (x === myX && sg === 1) continue; // that's us
        if (hash(k * 2 + (sg > 0 ? 1 : 0), v.id * 7 + 3) > share * 1.05) continue;
        m.makeTranslation(x + 0.004, inside.f + 0.066, sg * inside.wd * 0.94 * 0.27);
        st.riders.setMatrixAt(n, m);
        st.riders.setColorAt(n, c.set(RIDER_WEAR[Math.floor(hash(k + 11, v.id + sg) * RIDER_WEAR.length)]));
        n++;
      }
    });
    st.riders.count = n;
    st.riders.instanceMatrix.needsUpdate = true;
    if (st.riders.instanceColor) st.riders.instanceColor.needsUpdate = true;
  }

  /** mode: "cab" (the driver's seat) or "seat" (a passenger's window seat). */
  function setCab(on, mode = "cab") {
    if (!follow) return;
    if (follow.seat) standUp();
    if (on && mode === "seat") {
      const g = ctx.vehicleMeshes.get(follow.id);
      if (!g || !sitIn(g)) mode = "cab";
    }
    follow.mode = on ? mode : null;
    follow.cab = on;
    if (ctx.tunnelGroup) ctx.tunnelGroup.visible = on;
    ctx.controls.enabled = !on;
    ctx.camera.near = on ? 0.02 : 0.3;
    ctx.camera.fov = on ? (mode === "seat" ? 70 : 62) : BASE_FOV;
    ctx.camera.updateProjectionMatrix();
    const g = ctx.vehicleMeshes.get(follow.id);
    if (on) { follow.yaw = 0; follow.pitch = 0; follow.look = null; follow.headYaw = null; follow.lastEye = null; follow.saved = { pos: ctx.camera.position.clone(), target: ctx.controls.target.clone() }; }
    else {
      for (const [, gg] of ctx.vehicleMeshes) gg.userData.secs[0].visible = true;
      // back out behind the vehicle
      const c = g?.userData.cab;
      if (c) {
        const back = new THREE.Vector3(c.mid.x - c.far.x, 0, c.mid.z - c.far.z).normalize();
        ctx.controls.target.set(c.mid.x, 0, c.mid.z);
        ctx.camera.position.set(c.mid.x + back.x * 5, 5, c.mid.z + back.z * 5);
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
  const lookTmp = new THREE.Vector3(), eyeTmp = new THREE.Vector3(), seatQ = new THREE.Quaternion();
  function updateFollow(dt) {
    const g = ctx.vehicleMeshes.get(follow.id);
    if (!g?.userData.cab) {
      if (!ctx.st.vehicles.some((v) => v.id === follow.id)) { if (follow.cab) setCab(false); follow = null; if (ctx.tunnelGroup) ctx.tunnelGroup.visible = false; }
      return;
    }
    const c = g.userData.cab;
    if (follow.mode === "seat") {
      // the vehicle got rebuilt (a new colour, say): sit down again in the new one
      if (!follow.seat || !g.userData.secs.includes(follow.seat.sec)) { if (follow.seat) follow.seat = null; if (!sitIn(g)) { setCab(true, "cab"); return; } }
      const v = ctx.st.vehicles.find((q) => q.id === follow.id);
      if (v) fillSeats(v);
      const { sec, x, inside } = follow.seat;
      follow.deep = Math.max(0, Math.min(1, (c.eye.d - 0.35) / 0.4));
      if (performance.now() - (follow.held ?? 0) > 1800) { follow.yaw *= 1 - Math.min(1, dt * 1.5); follow.pitch *= 1 - Math.min(1, dt * 1.5); }
      // which way along the carriage is forward right now
      sec.updateWorldMatrix(true, false);
      lookTmp.set(c.nose.x - c.eye.x, 0, c.nose.z - c.eye.z);
      const fx = Math.sign(lookTmp.dot(new THREE.Vector3(1, 0, 0).applyQuaternion(sec.getWorldQuaternion(seatQ)))) || 1;
      const iw = inside.wd * 0.94;
      // eyes at the lower part of the window (the toy's windows sit high)
      const lo = Math.min(...inside.panes.map(([, y, , hh]) => y - hh / 2)), hi = Math.max(...inside.panes.map(([, y, , hh]) => y + hh / 2));
      eyeTmp.set(x - fx * 0.012, lo + (hi - lo) * 0.35, iw * 0.2);
      const a = Math.atan2(1, fx * 0.55) + follow.yaw * -fx, p = -0.05 + follow.pitch;
      lookTmp.set(eyeTmp.x + Math.cos(a) * Math.cos(p), eyeTmp.y + Math.sin(p), eyeTmp.z + Math.sin(a) * Math.cos(p));
      sec.localToWorld(eyeTmp);
      sec.localToWorld(lookTmp);
      ctx.camera.position.copy(eyeTmp);
      ctx.camera.lookAt(lookTmp);
      return;
    }
    if (!follow.cab) {
      const k = 1 - Math.exp(-dt * 6);
      const dx = (c.mid.x - ctx.controls.target.x) * k, dz = (c.mid.z - ctx.controls.target.z) * k;
      ctx.controls.target.x += dx; ctx.controls.target.z += dz;
      ctx.camera.position.x += dx; ctx.camera.position.z += dz;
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
    ctx.camera.position.copy(eyeTmp);
    ctx.camera.lookAt(lookTmp);
    g.userData.secs[0].visible = false; // we're sitting in it
  }

  return {
    pickVehicle,
    followVehicle,
    setCab,
    cabLook,
    updateFollow,
    get follow() { return follow; }, set follow(v) { follow = v; },
  };
}
