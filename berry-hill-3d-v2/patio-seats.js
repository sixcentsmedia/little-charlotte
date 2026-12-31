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

// The wicker set on the deck (Mike 12-31: "all of these pillows tilt forward too"): the two chairs and the sofa's three back cushions tipped
// about 14 degrees toward the table. Each is turned to follow the wicker right behind it and set back against it. The swing and the lower patio were right.
// The boat dock's cushions had the same fault (dock-17): the same turn, against their metal lattice.
export function leanDeck(mesh, low = .6, high = .75) {
  const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index, n = P.count; mesh.updateWorldMatrix(true, false);
  const M = mesh.matrixWorld, back = M.clone().invert(), nm = new THREE.Matrix3().getNormalMatrix(M), nb = nm.clone().invert(), W = Array.from({ length:n }, (_, i) => new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(M));
  const up = new Int32Array(n).map((_, i) => i), root = a => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, at = new Map();
  W.forEach((w, i) => { const k = `${Math.round(w.x * 2000)},${Math.round(w.y * 2000)},${Math.round(w.z * 2000)}`; if (at.has(k)) up[root(i)] = root(at.get(k)); else at.set(k, i); });
  for (let i = 0; i < I.count; i += 3) { const a = root(I.getX(i)); up[root(I.getX(i + 1))] = a; up[root(I.getX(i + 2))] = root(a); }
  const parts = {}, pads = []; for (let i = 0; i < n; i++) (parts[root(i)] ||= []).push(i);
  for (const v of Object.values(parts)) { if (v.length < 600) continue; const b = new THREE.Box3(); for (const i of v) b.expandByPoint(W[i]); const c = b.getCenter(new THREE.Vector3()), h = b.max.y - b.min.y;
    if (h < .44 || h > .56 || c.y < low || c.y > high) continue; const p = pads.find(q => Math.hypot(q.c.x - c.x, q.c.z - c.z) < .12); if (p) p.v.push(...v); else pads.push({ c, v:[...v] }); }      // a cushion and its piping
  const ray = new THREE.Raycaster(); let done = 0; ray.far = .6;
  for (const p of pads) {
    const mean = (a, k) => a.reduce((t, i) => t + W[i][k], 0) / a.length, top = p.v.filter(i => W[i].y > p.c.y + .1), foot0 = p.v.filter(i => W[i].y < p.c.y - .1), tip = new THREE.Vector3(mean(top, "x") - mean(foot0, "x"), 0, mean(top, "z") - mean(foot0, "z"));
    let xx = 0, zz = 0, xz = 0; for (const i of p.v) { const x = W[i].x - p.c.x, z = W[i].z - p.c.z; xx += x * x; zz += z * z; xz += x * z; } const wide = .5 * Math.atan2(2 * xz, xx - zz), out = new THREE.Vector3(-Math.sin(wide), 0, Math.cos(wide));      // out: across its thin side, away from the sitter
    if (out.dot(tip) > 0) out.negate(); const was = Math.atan2(tip.dot(out), mean(top, "y") - mean(foot0, "y")), own = new Set(p.v), wicker = [-.15, -.05, .05, .1].map(y => { for (const s of [0, .035, -.035, .07]) { ray.set(p.c.clone().addScaledVector(new THREE.Vector3(out.z, 0, -out.x), s).setY(p.c.y + y), out); const q = ray.intersectObject(mesh, false).find(q => !own.has(q.face.a)); if (q) return q.point; } }).filter(Boolean);
    if (wicker.length < 2) continue; const a = wicker[0], z = wicker.at(-1), lean = Math.max(.08, Math.min(.24, Math.atan2(z.clone().sub(a).dot(out), z.y - a.y)));
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0).cross(out).normalize(), lean - was), face = out.clone().multiplyScalar(Math.cos(lean)).add(new THREE.Vector3(0, -Math.sin(lean), 0)), foot = Math.min(...p.v.map(i => W[i].y));
    for (const i of p.v) W[i].sub(p.c).applyQuaternion(q).add(p.c);
    const slide = (Math.min(...wicker.map(w => w.dot(face))) - Math.max(...p.v.map(i => W[i].dot(face))) + .015) / Math.cos(lean), rise = foot - .03 - Math.min(...p.v.map(i => W[i].y)), t = new THREE.Vector3();
    for (const i of p.v) { W[i].addScaledVector(out, slide + rise * Math.tan(lean)).setY(W[i].y + rise); t.copy(W[i]).applyMatrix4(back); P.setXYZ(i, t.x, t.y, t.z); t.fromBufferAttribute(N, i).applyMatrix3(nm).applyQuaternion(q).applyMatrix3(nb).normalize(); N.setXYZ(i, t.x, t.y, t.z); }
    done++;
  }
  P.needsUpdate = N.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); return done;
}

// The big sofa on the lower level (Mike 12-31: "pillows don't look right"). In basement-living-1/2/3 the back cushions stand nearly upright in an
// even row and the three white pillows sit up in the corners; ours lay back at odd angles. Each piece is turned as a whole (cushion, piping and the
// throw over it together) and set down against the sofa's back.
const D2R = Math.PI / 180;
const SOFA = [      // near: where a piece sits now; front: the way it faces (degrees, 0 = +x, 90 = +z); to: where its middle goes; lean: degrees back; roll: degrees
  { near:[1.00, -2.73], front:0, along:-2.71, lean:13, roll:0 }, { near:[.97, -3.30], front:0, along:-3.29, lean:12, roll:-1, takes:[.96, -3.21] }, { near:[.96, -3.99], front:0, along:-3.93, lean:13, roll:1 },
  { near:[1.38, -4.30], front:90, along:1.40, lean:12, roll:-1 }, { near:[2.00, -4.23], front:90, along:2.00, lean:13, roll:1 }, { near:[2.68, -4.25], front:90, along:2.67, lean:12, roll:0 },
  { near:[1.36, -2.73], pillow:true, front:-14, to:[1.23, -2.68], lean:19, roll:4 }, { near:[1.34, -3.92], pillow:true, front:45, to:[1.36, -3.97], lean:18, roll:-4 }, { near:[2.70, -3.90], pillow:true, front:106, to:[2.72, -4.01], lean:19, roll:0 },
];
const RACK = { x:.895, z:-4.35, top:-2.235, seat:-2.375 };      // the inner faces of the sofa's back, its top edge, and the top of the seats

export function setSofa(mesh) {
  const g = mesh.geometry, P = g.attributes.position, N0 = g.attributes.normal, I = g.index, n = P.count, V = (x, y, z) => new THREE.Vector3(x, y, z); mesh.updateWorldMatrix(true, false);
  const M = mesh.matrixWorld, back = M.clone().invert(), nm = new THREE.Matrix3().getNormalMatrix(M), nb = nm.clone().invert(), W = Array.from({ length:n }, (_, i) => V(0, 0, 0).fromBufferAttribute(P, i).applyMatrix4(M));
  const up = new Int32Array(n).map((_, i) => i), root = a => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, at = new Map();
  W.forEach((w, i) => { const k = `${Math.round(w.x * 2000)},${Math.round(w.y * 2000)},${Math.round(w.z * 2000)}`; if (at.has(k)) up[root(i)] = root(at.get(k)); else at.set(k, i); });
  for (let i = 0; i < I.count; i += 3) { const a = root(I.getX(i)); up[root(I.getX(i + 1))] = a; up[root(I.getX(i + 2))] = root(a); }
  const parts = {}; for (let i = 0; i < n; i++) (parts[root(i)] ||= []).push(i);
  const loose = Object.values(parts).map(v => { const b = new THREE.Box3(); for (const i of v) b.expandByPoint(W[i]); return { v, c:b.getCenter(V(0, 0, 0)), low:b.min.y }; }).filter(p => p.c.y > -2.30 && p.low > -2.46);
  const near = (p, q) => Math.hypot(p.c.x - q[0], p.c.z - q[1]), N = new Float32Array(n * 3), t = V(0, 0, 0); for (let i = 0; i < n; i++) { t.fromBufferAttribute(N0, i); N.set([t.x, t.y, t.z], i * 3); }
  const kind = p => p.v.length === 1150 ? "pillow" : p.v.length > 3000 ? "throw" : "cushion", taken = new Set(), jobs = SOFA.map(s => {
    const main = loose.filter(p => kind(p) === (s.pillow ? "pillow" : "cushion")).sort((a, b) => near(a, s.near) - near(b, s.near))[0]; if (!main || near(main, s.near) > .06) return null;
    return { s, main, list:[main] }; }).filter(Boolean);
  if (jobs.length !== SOFA.length) { console.warn("the sofa changed: its pillows stay"); return 0; }
  for (const j of jobs) taken.add(j.main);
  for (const p of loose) { if (taken.has(p)) continue; const k = kind(p); if (k === "throw") { jobs.find(j => j.s.takes)?.list.push(p); continue; }      // piping goes with the cushion it runs around
    const j = jobs.filter(j => !j.s.pillow).sort((a, b) => a.main.c.distanceTo(p.c) - b.main.c.distanceTo(p.c))[0]; if (j.main.c.distanceTo(p.c) < .2) j.list.push(p); }
  for (const { s, main, list } of jobs) {
    // how it lies now: its thin way, and its own up along the flat side
    const c = main.v.reduce((a, i) => a.add(W[i]), V(0, 0, 0)).divideScalar(main.v.length), C = [0, 0, 0, 0, 0, 0]; for (const i of main.v) { const d = t.copy(W[i]).sub(c); C[0] += d.x * d.x; C[1] += d.x * d.y; C[2] += d.x * d.z; C[3] += d.y * d.y; C[4] += d.y * d.z; C[5] += d.z * d.z; }
    const tr = C[0] + C[3] + C[5], thin = V(.5, .6, .4); for (let k = 0; k < 400; k++) thin.set(tr * thin.x - C[0] * thin.x - C[1] * thin.y - C[2] * thin.z, tr * thin.y - C[1] * thin.x - C[3] * thin.y - C[4] * thin.z, tr * thin.z - C[2] * thin.x - C[4] * thin.y - C[5] * thin.z).normalize();
    const a = s.front * D2R, F = V(Math.cos(a), 0, Math.sin(a)); if (thin.dot(F) < 0) thin.negate();
    const e = V(0, 1, 0).addScaledVector(thin, -thin.y).normalize(), f = e.clone().cross(thin), flat = main.v.map(i => { const d = t.copy(W[i]).sub(c); return [d.dot(e), d.dot(f)]; });
    let best = Infinity, turn = 0; for (let q = -45; q < 45; q += 1) { const cs = Math.cos(q * D2R), sn = Math.sin(q * D2R); let u0 = 9, u1 = -9, w0 = 9, w1 = -9; for (const [x, y] of flat) { const u = x * cs + y * sn, w = y * cs - x * sn; u0 = Math.min(u0, u); u1 = Math.max(u1, u); w0 = Math.min(w0, w); w1 = Math.max(w1, w); } const A = (u1 - u0) * (w1 - w0); if (A < best) { best = A; turn = q; } }      // the snuggest box around it: which edge is its top
    const top = e.clone().multiplyScalar(Math.cos(turn * D2R)).addScaledVector(f, Math.sin(turn * D2R)), L = s.lean * D2R, face = F.clone().multiplyScalar(Math.cos(L)).add(V(0, Math.sin(L), 0)), rise = V(0, Math.cos(L), 0).addScaledVector(F, -Math.sin(L));      // leaning back, the front looks up a little
    rise.applyAxisAngle(face, s.roll * D2R);
    const was = new THREE.Matrix4().makeBasis(top.clone().cross(thin), top, thin), now = new THREE.Matrix4().makeBasis(rise.clone().cross(face), rise, face), q = new THREE.Quaternion().setFromRotationMatrix(now.multiply(was.invert())), all = list.flatMap(p => p.v);
    for (const i of all) W[i].sub(c).applyQuaternion(q).add(c);
    const own = main.v, move = V(0, RACK.seat - (s.pillow ? .02 : .05) - Math.min(...own.map(i => W[i].y)), 0);
    if (s.pillow) { move.x = s.to[0] - c.x; move.z = s.to[1] - c.z; }
    else { const k = s.front ? "z" : "x", low = own.filter(i => W[i].y + move.y < RACK.top); move[k] = RACK[k] - .01 - Math.min(...low.map(i => W[i][k])); const o = s.front ? "x" : "z"; move[o] = s.along - c[o]; }
    for (const i of all) { t.copy(W[i].add(move)).applyMatrix4(back); P.setXYZ(i, t.x, t.y, t.z); t.fromArray(N, i * 3).applyMatrix3(nm).applyQuaternion(q).applyMatrix3(nb).normalize(); N.set([t.x, t.y, t.z], i * 3); }
  }
  g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); P.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); return jobs.length;
}
