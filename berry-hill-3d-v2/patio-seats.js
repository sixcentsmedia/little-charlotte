// The fire pit seats (Mike 12-31: the back cushions were leaning toward the fire). Their wood backs were built leaning away from the pit but
// the cushions were tipped the other way, so each one is turned about its own middle to match the slats and set down against them, sunk a little into the seat (that hides the old shadow baked along the bottom edge).
// The lounger (its back is long and low, on the left) was right and stays as it is.
import * as THREE from "three";
const PIT = [12.45, 5.85], LEAN = Math.atan2(.131, .41);      // the slats' own lean, measured from the model

export function leanCushions(mesh) {
  const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index, n = P.count; mesh.updateWorldMatrix(true, false);
  const M = mesh.matrixWorld, back = M.clone().invert(), nm = new THREE.Matrix3().getNormalMatrix(M), nb = nm.clone().invert(), W = Array.from({ length:n }, (_, i) => new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(M));
  // the loose pieces: points that share a place or a triangle
  const up = new Int32Array(n).map((_, i) => i), root = a => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, at = new Map();
  W.forEach((w, i) => { const k = `${Math.round(w.x * 2000)},${Math.round(w.y * 2000)},${Math.round(w.z * 2000)}`; if (at.has(k)) up[root(i)] = root(at.get(k)); else at.set(k, i); });
  for (let i = 0; i < I.count; i += 3) { const a = root(I.getX(i)); up[root(I.getX(i + 1))] = a; up[root(I.getX(i + 2))] = root(a); }
  const parts = {}; for (let i = 0; i < n; i++) (parts[root(i)] ||= []).push(i);
  const pads = [], slats = [];
  for (const v of Object.values(parts)) {
    const b = new THREE.Box3(); for (const i of v) b.expandByPoint(W[i]); const c = b.getCenter(new THREE.Vector3()); if (Math.hypot(c.x - PIT[0], c.z - PIT[1]) > 4) continue;
    if (v.length > 600 && b.min.y > -.42 && b.max.y > .09 && b.max.y < .14) { const p = pads.find(q => Math.hypot(q.c.x - c.x, q.c.z - c.z) < .12); if (p) p.v.push(...v); else pads.push({ c, v:[...v] }); }      // a cushion and its piping
    else if (v.length < 80 && b.min.y > -.50 && b.min.y < -.46 && b.max.y > -.06 && b.max.y < -.02) slats.push({ c, v });
  }
  const seats = pads.map(p => {      // which way each seat's back leans, from the slats right behind it
    const near = slats.filter(s => Math.hypot(s.c.x - p.c.x, s.c.z - p.c.z) < .45), out = new THREE.Vector3();
    for (const s of near) { const hi = s.v.filter(i => W[i].y > s.c.y), lo = s.v.filter(i => W[i].y <= s.c.y), mid = (q, k) => q.reduce((t, i) => t + W[i][k], 0) / q.length; out.x += mid(hi, "x") - mid(lo, "x"); out.z += mid(hi, "z") - mid(lo, "z"); }
    return { ...p, near, out:out.normalize() };
  }).filter(p => p.near.length);
  for (const p of seats) {
    const mean = (a, k) => a.reduce((t, i) => t + W[i][k], 0) / a.length, top = p.v.filter(i => W[i].y > p.c.y + .1), low = p.v.filter(i => W[i].y < p.c.y - .1);
    const was = Math.atan2((mean(top, "x") - mean(low, "x")) * p.out.x + (mean(top, "z") - mean(low, "z")) * p.out.z, mean(top, "y") - mean(low, "y"));      // below zero: leaning at the fire
    if (was > 0) continue;
    const axis = new THREE.Vector3(0, 1, 0).cross(p.out).normalize(), q = new THREE.Quaternion().setFromAxisAngle(axis, LEAN - was), face = p.out.clone().multiplyScalar(Math.cos(LEAN)).add(new THREE.Vector3(0, -Math.sin(LEAN), 0));      // face: square to the slats, pointing away from the sitter
    const foot = Math.min(...p.v.map(i => W[i].y)); for (const i of p.v) W[i].sub(p.c).applyQuaternion(q).add(p.c);
    const wood = Math.min(...p.near.flatMap(s => s.v.map(i => W[i].dot(face)))), rear = Math.max(...p.v.map(i => W[i].dot(face))), slide = (wood - rear + .012) / Math.cos(LEAN), rise = foot - .045 - Math.min(...p.v.map(i => W[i].y)), t = new THREE.Vector3();
    for (const i of p.v) { W[i].addScaledVector(p.out, slide + rise * Math.tan(LEAN)).setY(W[i].y + rise); t.copy(W[i]).applyMatrix4(back); P.setXYZ(i, t.x, t.y, t.z); t.fromBufferAttribute(N, i).applyMatrix3(nm).applyQuaternion(q).applyMatrix3(nb).normalize(); N.setXYZ(i, t.x, t.y, t.z); }
  }
  P.needsUpdate = N.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); return seats.length;
}
