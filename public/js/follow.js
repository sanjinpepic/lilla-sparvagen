// following a vehicle, and the view from the cab
import * as THREE from "three";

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
  function setCab(on) {
    if (!follow) return;
    follow.cab = on;
    if (ctx.tunnelGroup) ctx.tunnelGroup.visible = on;
    ctx.controls.enabled = !on;
    ctx.camera.near = on ? 0.02 : 0.3;
    ctx.camera.fov = on ? 62 : BASE_FOV;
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
  const lookTmp = new THREE.Vector3(), eyeTmp = new THREE.Vector3();
  function updateFollow(dt) {
    const g = ctx.vehicleMeshes.get(follow.id);
    if (!g?.userData.cab) {
      if (!ctx.st.vehicles.some((v) => v.id === follow.id)) { if (follow.cab) setCab(false); follow = null; if (ctx.tunnelGroup) ctx.tunnelGroup.visible = false; }
      return;
    }
    const c = g.userData.cab;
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
