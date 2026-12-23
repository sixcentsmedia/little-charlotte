// The front entrance, set to the photos (front-of-house-1, -2, -6; Mike's markups 12-21).
// Measured by laying the model over front-of-house-6 with a fitted camera:
//  - the posts, piers, tie beam and truss stand about 0.28 m nearer the house than they were built
//  - the tie beam is deeper and sits higher, right under the truss; the posts run up to it
//  - a chunky plate lies on each end of the tie beam and runs back to the house; its bevelled end pokes out in front
//  - the shingled front wall runs on to the left of the door as far as the house corner (the model had a notch there)
export const ENTRY = { back: .28, beam0: 2.78, beam1: 3.14, plate0: 2.94, plate1: 3.30, plateOut: .34, plateHalf: .17 };

function dropTris(THREE, o, inside) {      // take out the triangles that lie wholly inside a test
  const g = o.geometry, P = g.attributes.position, I = g.index, v = new THREE.Vector3(), keep = []; o.updateWorldMatrix(true, false); let n = 0;
  for (let t = 0; t < I.count; t += 3) { let all = true; for (let j = 0; j < 3 && all; j++) { const i = I.getX(t + j); v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); all = inside(v, i); } if (all) n++; else keep.push(I.getX(t), I.getX(t + 1), I.getX(t + 2)); }
  if (n) g.setIndex(new THREE.BufferAttribute(new I.array.constructor(keep), 1)); return n; }

export function fixEntry(THREE, o, roof, E = ENTRY) {
  // the main eave does not run on under the porch roof: the wall goes straight up behind the beam (front-of-house-6)
  const M0 = o.geometry.attributes.aMid, R0 = roof && roof.geometry.attributes.aMid;
  const cutA = dropTris(THREE, o, (v, i) => M0.getX(i) === 11 && v.x > -3.75 && v.x < -1.25 && v.y > 2.5 && v.y < 2.8 && v.z > 4.78 && v.z < 5.32);
  dropTris(THREE, o, (v, i) => (M0.getX(i) === 0 || M0.getX(i) === 2) && v.x > -5.0 && v.x < -3.4 && v.y > 2.3 && v.y < 2.95 && v.z > 2.8 && v.z < 5.75);      // the old notch's ceiling, which would stick out of the new wall
  dropTris(THREE, o, (v, i) => M0.getX(i) !== 10 && Math.abs(v.z - 4.76) < .03 && v.y > 2.45 && v.y < 2.76 && (Math.abs(v.x + 5.05) < .14 || Math.abs(v.x + 1.55) < .14));      // the wall patches where the old thin side beams met the house
  const cutB = roof ? dropTris(THREE, roof, (v, i) => v.x > -5.3 && v.x < -2.6 && v.y > 2.55 && v.y < 3.2 && v.z > 4.7 && v.z < 5.25) : 0;
  if (roof) { const g = roof.geometry, P = g.attributes.position, v = new THREE.Vector3(), inv = roof.matrixWorld.clone().invert(); roof.updateWorldMatrix(true, false); inv.copy(roof.matrixWorld).invert();      // what is left of that eave starts where the porch roof ends
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(roof.matrixWorld); if (Math.abs(v.x + 2.70) < .02 && v.y > 2.55 && v.y < 3.2 && v.z > 4.7 && v.z < 5.25) { v.x = -1.2; v.applyMatrix4(inv); P.setXYZ(i, v.x, v.y, v.z); } } P.needsUpdate = true; }
  if (roof) capEave(THREE, roof);
  if (roof) trimRake(THREE, roof);
  const g = o.geometry, P = g.attributes.position, M = g.attributes.aMid, U = g.attributes.uv, N = g.attributes.normal, I = g.index;
  if (!P || !U || !N || !I || !M) { console.warn("entry: unexpected shell geometry"); return; }
  o.updateWorldMatrix(true, false); const mw = o.matrixWorld, back = mw.clone().invert(), v = new THREE.Vector3(), nV = P.count, nT = I.count / 3;
  const W = new Float32Array(nV * 3); for (let i = 0; i < nV; i++) { v.fromBufferAttribute(P, i).applyMatrix4(mw); W[3 * i] = v.x; W[3 * i + 1] = v.y; W[3 * i + 2] = v.z; }
  const X = i => W[3 * i], Y = i => W[3 * i + 1], Z = i => W[3 * i + 2], mid = i => M.getX(i);
  const put = (i, x, y, z) => { W[3 * i] = x; W[3 * i + 1] = y; W[3 * i + 2] = z; v.set(x, y, z).applyMatrix4(back); P.setXYZ(i, v.x, v.y, v.z); };

  // ---- the timber frame, piece by piece (connected parts of the wood inside the porch) ----
  const inZone = i => X(i) > -5.9 && X(i) < -.7 && Y(i) > .45 && Y(i) < 4.6 && Z(i) > 4.74 && Z(i) < 6.45;
  const key = i => Math.round(X(i) * 500) + "," + Math.round(Y(i) * 500) + "," + Math.round(Z(i) * 500), ids = new Map(), par = [];
  const find = a => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  const tris = [];
  for (let t = 0; t < nT; t++) { const a = I.getX(3 * t), b = I.getX(3 * t + 1), c = I.getX(3 * t + 2), m = mid(a); if ((m !== 10 && m !== 12) || !inZone(a) || !inZone(b) || !inZone(c)) continue;
    const k = [a, b, c].map(i => { const s = key(i); if (!ids.has(s)) { ids.set(s, par.length); par.push(par.length); } return ids.get(s); });
    par[find(k[1])] = find(k[0]); par[find(k[2])] = find(k[0]); tris.push([t, k[0]]); }
  const comps = new Map();
  for (const [t, k] of tris) { const r = find(k); let c = comps.get(r); if (!c) comps.set(r, c = { v: new Set(), lo: [9, 9, 9], hi: [-9, -9, -9], t: [] }); c.t.push(t);
    for (let j = 0; j < 3; j++) { const i = I.getX(3 * t + j); c.v.add(i); const p = [X(i), Y(i), Z(i)]; for (let q = 0; q < 3; q++) { c.lo[q] = Math.min(c.lo[q], p[q]); c.hi[q] = Math.max(c.hi[q], p[q]); } } }
  let wood = null;      // lit wood to paint the new timber with: the front face of the tie beam
  const done = { post: 0, tie: 0, king: 0, strut: 0, rafter: 0, plate: 0 };
  for (const c of comps.values()) { const [x0, y0, z0] = c.lo, [x1, y1, z1] = c.hi, xs = x1 - x0, plane = z0 > 6.1 && z1 < 6.42;
    if (!plane) { if (xs < .3 && z0 < 4.9 && z1 > 6.1 && z1 < 6.3 && y0 > 2.4 && y1 < 2.8) { const cx = (x0 + x1) / 2; for (const i of c.v) put(i, cx, 2.6, 4.5); done.plate++; } continue; }      // the old thin side beams go; the plates below replace them
    let kind = "rafter";
    if (y1 < .6) kind = "post"; else if (y0 < .6 && y1 < 2.6) kind = "post"; else if (xs > 3.5 && y1 < 2.8) kind = "tie"; else if (xs < .25 && y0 > 2.7 && y1 > 4.3) kind = "king"; else if (xs > .6 && xs < 1.1 && y0 > 2.7 && y1 < 4.1) kind = "strut";
    done[kind]++;
    if (kind === "tie") { const b = [9, 9, -9, -9]; for (const t of c.t) { const id = [0, 1, 2].map(j => I.getX(3 * t + j)); if (id.every(i => Z(i) > z1 - .012 && N.getZ(i) > .9)) for (const i of id) { b[0] = Math.min(b[0], U.getX(i)); b[1] = Math.min(b[1], U.getY(i)); b[2] = Math.max(b[2], U.getX(i)); b[3] = Math.max(b[3], U.getY(i)); } } if (b[2] > b[0]) wood = b; }
    for (const i of c.v) { let y = Y(i);
      if (kind === "post" && y > 2.3) y = E.beam0;
      else if (kind === "tie") y = E.beam0 + Math.min(1, Math.max(0, (y - y0) / (y1 - y0))) * (E.beam1 - E.beam0);
      else if (kind === "king" || kind === "strut") y = y1 - (y1 - y) * (y1 - E.beam1) / (y1 - y0);      // they start on top of the raised beam
      put(i, X(i), y, Z(i) - E.back); } }
  // loose bits in the same plane, the piers with their caps, the floor's front edge and the downspouts go back with the posts
  const seen = new Set(); for (const c of comps.values()) for (const i of c.v) seen.add(i);
  for (let i = 0; i < nV; i++) { if (seen.has(i)) continue; const m = mid(i), x = X(i), y = Y(i), z = Z(i);
    const thin = m === 11 && z > 6.17 && z < 6.35 && x > -5.85 && x < -.75 && y > 2.7 && y < 4.6;
    const pier = (m === 4 || m === 7 || m === 12 || m === 11 || m === 18 || m === 14 || m === 10) && z > 5.9 && z < 6.6 && y > -.65 && y < .51 && ((x > -5.4 && x < -4.7) || (x > -1.9 && x < -1.2));
    const spout = m === 52 && z > 6.15 && z < 6.5 && x > -6.2 && x < -.3 && y > -.4 && y < 2.7;
    if (thin || pier || spout) put(i, x, y, z - E.back); }
  for (let i = 0; i < nV; i++) { const m = mid(i); if (m !== 10 && Z(i) > 4.77 && Z(i) < 5.3 && Y(i) > 2.6 && Y(i) < 3.3 && X(i) > -4.78 && X(i) < -4.54) put(i, X(i), Y(i) + (Z(i) - 4.75) * .825, 4.75); }      // the side wall's top strip stops at the front wall instead of poking out past it
  P.needsUpdate = true;

  // ---- new pieces, added to the same mesh so they open up, cut away and light like the rest of the shell ----
  const add = { p: [], n: [], u: [], m: [] };
  const tri = (a, b, c, n, m, uv) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], cr = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    const pts = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0 ? [a, c, b] : [a, b, c]; for (const q of pts) { add.p.push(q); add.n.push(n); add.u.push(uv(q)); add.m.push(m); } };
  const poly = (pts, n, m, uv) => { for (let k = 1; k + 1 < pts.length; k++) tri(pts[0], pts[k], pts[k + 1], n, m, uv); };
  const unit = n => { const l = Math.hypot(...n); return n.map(q => q / l); };
  if (wood) { const wu = (s, t) => [wood[0] + (wood[2] - wood[0]) * (.3 + .4 * s), wood[1] + (wood[3] - wood[1]) * (.15 + .7 * t)];
    const zb = 4.76, zf = 6.38 - E.back + E.plateOut, y0 = E.plate0, y1 = E.plate1, ch = .13, cz = .10;
    for (const cx of [-5.05, -1.55]) { const s = cx < -3.3 ? -1 : 1, xi = cx - s * E.plateHalf, xo = cx + s * E.plateHalf, yo = y1 - .14;      // the outer top corner is cut to the roof slope
      const uvY = q => wu((q[2] - zb) / (zf - zb), (q[1] - y0) / (y1 - y0)), uvX = q => wu(.5 + (q[0] - cx) / .6, (q[1] - y0) / (y1 - y0));
      poly([[xi, y0 + ch, zf], [xo, y0 + ch, zf], [xo, yo, zf], [xi, y1, zf]], [0, 0, 1], 10, uvX);      // the end face
      poly([[xi, y0, zf - cz], [xo, y0, zf - cz], [xo, y0 + ch, zf], [xi, y0 + ch, zf]], unit([0, -cz, ch]), 10, uvX);      // the bevel under it
      poly([[xi, y0, zb], [xo, y0, zb], [xo, y0, zf - cz], [xi, y0, zf - cz]], [0, -1, 0], 10, q => wu((q[2] - zb) / (zf - zb), .2));
      poly([[xi, y0, zb], [xi, y0, zf - cz], [xi, y0 + ch, zf], [xi, y1, zf], [xi, y1, zb]], [-s, 0, 0], 10, uvY);
      poly([[xo, y0, zb], [xo, y0, zf - cz], [xo, y0 + ch, zf], [xo, yo, zf], [xo, yo, zb]], [s, 0, 0], 10, uvY);
      poly([[xi, y1, zb], [xo, yo, zb], [xo, yo, zf], [xi, y1, zf]], unit([s * (y1 - yo), 2 * E.plateHalf, 0]), 10, q => wu((q[2] - zb) / (zf - zb), .8)); }
    // the corner board at the house corner
    const bw = q => wu(.5, q[1] / 2.75);
    poly([[-4.80, 0, 4.775], [-4.68, 0, 4.775], [-4.68, 2.75, 4.775], [-4.80, 2.75, 4.775]], [0, 0, 1], 10, bw);
    poly([[-4.80, 0, 4.66], [-4.80, 0, 4.775], [-4.80, 2.75, 4.775], [-4.80, 2.75, 4.66]], [-1, 0, 0], 10, bw); }
  // the shingled wall left of the door, out to the house corner; its light comes from the wall right of the door
  let wall = null;
  for (let t = 0; t < nT && !wall; t++) { const id = [0, 1, 2].map(j => I.getX(3 * t + j)); if (mid(id[0]) !== 2 || !id.every(i => Math.abs(Z(i) - 4.76) < .015)) continue;
    const [a, b, c] = id, d = (X(b) - X(a)) * (Y(c) - Y(a)) - (X(c) - X(a)) * (Y(b) - Y(a)); if (Math.abs(d) < 1e-4) continue;
    const px = -2.1, py = 1.2, l1 = ((px - X(a)) * (Y(c) - Y(a)) - (X(c) - X(a)) * (py - Y(a))) / d, l2 = ((X(b) - X(a)) * (py - Y(a)) - (px - X(a)) * (Y(b) - Y(a))) / d; if (l1 < 0 || l2 < 0 || l1 + l2 > 1) continue;
    wall = (x, y) => { const m1 = ((x - X(a)) * (Y(c) - Y(a)) - (X(c) - X(a)) * (y - Y(a))) / d, m2 = ((X(b) - X(a)) * (y - Y(a)) - (x - X(a)) * (Y(b) - Y(a))) / d, m0 = 1 - m1 - m2; return [m0 * U.getX(a) + m1 * U.getX(b) + m2 * U.getX(c), m0 * U.getY(a) + m1 * U.getY(b) + m2 * U.getY(c)]; }; }
  if (wall) { const xl = -4.74, xr = -3.65, top = x => Math.min(3.75, 3.3 + (x - xl) * .707), wy = y => 1.7 + Math.min(1, Math.max(0, y / 3.4)) * .8;      // the shaded upper part of that wall, so no sun patch comes along
    poly([[xl, -.07, 4.76], [xr, -.07, 4.76], [xr, top(xr), 4.76], [xl + .64, 3.75, 4.76], [xl, top(xl), 4.76]], [0, 0, 1], 2, q => wall(-2.42 + (q[0] - xl) / (xr - xl) * .6, wy(q[1])));
    poly([[xl, -.07, 2.83], [xl, -.07, 4.76], [xl, top(xl), 4.76], [xl, top(xl), 2.83]], [-1, 0, 0], 2, q => wall(-2.42 + (q[2] - 2.83) / 1.93 * .6, wy(q[1]))); }
  if (wall) poly([[-3.70, 2.64, 4.765], [-1.20, 2.64, 4.765], [-1.20, 3.26, 4.765], [-3.70, 3.26, 4.765]], [0, 0, 1], 2, q => wall(-2.42 + (q[0] + 3.65) / 2.35 * .6, 2.2 + (q[1] - 2.7) * .6));      // the wall behind where the eave strip was
  else console.warn("entry: no wall found to light the new wall from");

  const k = add.p.length; if (k) {
    const grow = (A, size) => { const arr = new A.array.constructor((nV + k) * size); arr.set(A.array.subarray(0, nV * size)); return new THREE.BufferAttribute(arr, size, A.normalized); };
    if (P.isInterleavedBufferAttribute || U.isInterleavedBufferAttribute || N.isInterleavedBufferAttribute || M.isInterleavedBufferAttribute) { console.warn("entry: interleaved shell, new pieces skipped"); }
    else { const P2 = grow(P, 3), N2 = grow(N, 3), U2 = grow(U, 2), M2 = grow(M, M.itemSize), nm = new THREE.Matrix3().getNormalMatrix(back), q = new THREE.Vector3();
      for (let j = 0; j < k; j++) { v.set(...add.p[j]).applyMatrix4(back); P2.setXYZ(nV + j, v.x, v.y, v.z); q.set(...add.n[j]).applyMatrix3(nm).normalize(); N2.setXYZ(nV + j, q.x, q.y, q.z); U2.setXY(nV + j, add.u[j][0], add.u[j][1]); M2.setX(nV + j, add.m[j]); }
      const idx = new Uint32Array(I.count + k); idx.set(I.array); for (let j = 0; j < k; j++) idx[I.count + j] = nV + j;
      g.setAttribute("position", P2); g.setAttribute("normal", N2); g.setAttribute("uv", U2); g.setAttribute("aMid", M2); g.setIndex(new THREE.BufferAttribute(idx, 1));
      if (g.groups.length) g.groups[g.groups.length - 1].count += k; } }
  g.computeBoundingSphere(); g.computeBoundingBox();
  console.log("entry", JSON.stringify(done), "wood", !!wood, "wall", !!wall, "added", k / 3, "cut", cutA, cutB);
}

function capEave(THREE, roof) {      // close the cut end of the main eave beside the porch, so nobody looks into it
  const g = roof.geometry, P = g.attributes.position, M = g.attributes.aMid, I = g.index, v = new THREE.Vector3(); if (!I || P.isInterleavedBufferAttribute) return;
  roof.updateWorldMatrix(true, false); const inv = roof.matrixWorld.clone().invert(); let src = -1;
  for (let i = 0; i < P.count && src < 0; i++) { v.fromBufferAttribute(P, i).applyMatrix4(roof.matrixWorld); if (M.getX(i) === 11 && Math.abs(v.x + 1.2) < .02 && Math.abs(v.y - 2.96) < .02 && Math.abs(v.z - 4.76) < .02) src = i; }
  if (src < 0) return; const n0 = P.count, q = [[2.60, 5.20], [2.77, 5.20], [3.13, 4.76], [2.96, 4.76]], pts = [0, 1, 2, 0, 2, 3].map(k => q[k]), nrm = new THREE.Vector3(-1, 0, 0).transformDirection(inv);
  for (const [k, a] of Object.entries(g.attributes)) { const s = a.itemSize, arr = new a.array.constructor((n0 + 6) * s); arr.set(a.array.subarray(0, n0 * s)); const b = new THREE.BufferAttribute(arr, s, a.normalized);
    for (let j = 0; j < 6; j++) { if (k === "position") { v.set(-1.2, pts[j][0], pts[j][1]).applyMatrix4(inv); b.setXYZ(n0 + j, v.x, v.y, v.z); } else if (k === "normal") b.setXYZ(n0 + j, nrm.x, nrm.y, nrm.z); else for (let c = 0; c < s; c++) b.setComponent(n0 + j, c, a.getComponent(src, c)); }
    g.setAttribute(k, b); }
  const idx = new Uint32Array(I.count + 6); idx.set(I.array); for (let j = 0; j < 6; j++) idx[I.count + j] = n0 + j; g.setIndex(new THREE.BufferAttribute(idx, 1)); if (g.groups.length) g.groups[g.groups.length - 1].count += 6;
}

export function tuckEntry(THREE, rooms) {      // an inside wall panel by the house corner ran on out through the front wall: stop it at the wall
  const P = rooms?.geometry?.attributes.position; if (!P || P.isInterleavedBufferAttribute) return; rooms.updateWorldMatrix(true, false); const inv = rooms.matrixWorld.clone().invert(), v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(rooms.matrixWorld); if (v.x > -4.72 && v.x < -4.52 && v.z > 4.8 && v.z < 5.1 && v.y > 2.7 && v.y < 2.9) { if (v.y > 2.8) v.y += (v.z - 4.72) * .825; v.z = 4.72; v.applyMatrix4(inv); P.setXYZ(i, v.x, v.y, v.z); } } P.needsUpdate = true;
}

export function shutEntry(m, d) {      // walking: the filled wall corner is solid, and the piers stand where they were moved to (map y is -z)
  const n = m.layers, at = (x, y) => (Math.floor((y - m.y0) / m.step) * m.nx + Math.floor((x - m.x0) / m.step)) * n;
  for (const [x0, x1, y0, y1] of [[-4.78, -3.62, -4.80, -2.95], [-5.36, -4.74, -6.28, -5.66], [-1.86, -1.24, -6.28, -5.66]])
    for (let y = y0; y < y1; y += m.step) for (let x = x0; x < x1; x += m.step) { const k = at(x, y); d.fill(-32768, k, k + n); }
}

// The porch roof's front edge (front-of-house-6): not one flat board but three layers that step forward going up:
// a fascia board, a narrower trim strip above it, and the dark edge of the shingles on top. Added to the roof, so they lift off with it.
export const RAKE = { apex: -3.30, top: 4.708, slope: .6838, end: 2.79, back: 6.63, layers: [      // t = depth below the roof's top line, measured square to the slope
  { t0: .015, t1: -.022, z: 6.80, kind: "shingle" }, { t0: -.022, t1: -.080, z: 6.775, kind: "wood" }, { t0: -.080, t1: -.235, z: 6.745, kind: "wood" }] };
function trimRake(THREE, roof, R = RAKE) {
  const g = roof.geometry, P = g.attributes.position, N = g.attributes.normal, M = g.attributes.aMid, U = g.attributes.uv, I = g.index; if (!I || !N || !M || !U || P.isInterleavedBufferAttribute) return;
  roof.updateWorldMatrix(true, false); const mw = roof.matrixWorld, inv = mw.clone().invert(), v = new THREE.Vector3(), q = new THREE.Vector3(), c = 1 / Math.hypot(1, R.slope), s = R.slope * c;
  const tOf = (x, y) => (y - (R.top - R.slope * Math.abs(x - R.apex))) * c;      // depth of a point below (-) or above (+) the top line
  const src = {};      // vertices to borrow light from: the lit front face and the dark underside of the old edge, and the shingles, per slope
  const best = (k, score, i) => { if (!src[k] || score < src[k][0]) src[k] = [score, i]; };
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(mw); if (v.x < -6.2 || v.x > -.4 || v.z < 6.0 || v.z > 6.76 || v.y < 2.5 || v.y > 4.8) continue;
    q.fromBufferAttribute(N, i).transformDirection(mw); const m = M.getX(i), side = v.x < R.apex ? "L" : "R", t = tOf(v.x, v.y), far = Math.abs(v.x - R.apex);
    if (m === 11 && Math.abs(v.z - 6.73) < .02 && q.z > .9) { best("f0" + side, Math.abs(far - R.end) + Math.abs(t), i); best("f1" + side, far + Math.abs(t), i); }
    if (m === 11 && q.y < -.5 && v.z > 6.62) best("u" + side, Math.abs(far - 1.4), i);
    if (m !== 11 && m !== 10 && q.y > .7 && Math.abs(t) < .05) best("s" + side, Math.abs(far - 1.4) + (6.76 - v.z), i); }
  const out = [];      // [x, y, z], normal, source vertex, optional [uv source a, uv source b, mix]
  const tri = (a, b, d, n, sv, uvOf) => { const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ad = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], cr = [ab[1] * ad[2] - ab[2] * ad[1], ab[2] * ad[0] - ab[0] * ad[2], ab[0] * ad[1] - ab[1] * ad[0]];
    for (const p of cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0 ? [a, d, b] : [a, b, d]) out.push([p, n, sv, uvOf ? uvOf(p) : null]); };
  const quad = (a, b, d, e, n, sv, uvOf) => { tri(a, b, d, n, sv, uvOf); tri(a, d, e, n, sv, uvOf); };
  let made = 0;
  for (const [side, sg] of [["L", -1], ["R", 1]]) { const f0 = src["f0" + side], f1 = src["f1" + side], un = src["u" + side], sh = src["s" + side]; if (!f0 || !f1 || !un) { console.warn("rake: nothing to light the", side, "edge from"); continue; }
    const pt = (k, t, z) => k ? [R.apex, R.top + t / c, z] : [R.apex + sg * (R.end + s * t), R.top - R.slope * R.end + c * t, z];      // k = 1 at the ridge, 0 at the eave end
    const along = p => Math.min(1, Math.max(0, 1 - Math.abs(p[0] - R.apex) / R.end)), fuv = p => [f0[1], f1[1], along(p)];
    const up = [sg * s, c, 0], down = [-sg * s, -c, 0], endN = [sg * c, -s, 0];
    for (const L of R.layers) { const wood = L.kind === "wood", lit = wood ? f0[1] : (sh ? sh[1] : un[1]), uvf = wood ? fuv : null;
      quad(pt(0, L.t0, L.z), pt(1, L.t0, L.z), pt(1, L.t1, L.z), pt(0, L.t1, L.z), [0, 0, 1], lit, uvf);      // the face you see from the drive
      quad(pt(0, L.t1, R.back), pt(1, L.t1, R.back), pt(1, L.t1, L.z), pt(0, L.t1, L.z), down, un[1]);      // its underside: the shadow line of each step
      quad(pt(0, L.t0, R.back), pt(1, L.t0, R.back), pt(1, L.t0, L.z), pt(0, L.t0, L.z), up, wood ? lit : (sh ? sh[1] : lit), null);      // its top
      quad(pt(0, L.t0, R.back), pt(0, L.t0, L.z), pt(0, L.t1, L.z), pt(0, L.t1, R.back), endN, lit, null);      // the cut end at the eave
      if (L.t1 < -.17) quad(pt(0, -.165, R.back), pt(1, -.165, R.back), pt(1, L.t1, R.back), pt(0, L.t1, R.back), [0, 0, -1], un[1]);      // the back of the part that hangs below the roof
      made++; } }
  const k = out.length; if (!k) return; const n0 = P.count;
  for (const [name, a] of Object.entries(g.attributes)) { const sz = a.itemSize, arr = new a.array.constructor((n0 + k) * sz); arr.set(a.array.subarray(0, n0 * sz)); const b = new THREE.BufferAttribute(arr, sz, a.normalized);
    for (let j = 0; j < k; j++) { const [p, n, sv, mix] = out[j];
      if (name === "position") { v.set(...p).applyMatrix4(inv); b.setXYZ(n0 + j, v.x, v.y, v.z); }
      else if (name === "normal") { v.set(...n).transformDirection(inv); b.setXYZ(n0 + j, v.x, v.y, v.z); }
      else if (name === "uv" && mix) b.setXY(n0 + j, a.getX(mix[0]) + (a.getX(mix[1]) - a.getX(mix[0])) * mix[2], a.getY(mix[0]) + (a.getY(mix[1]) - a.getY(mix[0])) * mix[2]);
      else for (let d = 0; d < sz; d++) b.setComponent(n0 + j, d, a.getComponent(sv, d)); }
    g.setAttribute(name, b); }
  const idx = new Uint32Array(I.count + k); idx.set(I.array); for (let j = 0; j < k; j++) idx[I.count + j] = n0 + j; g.setIndex(new THREE.BufferAttribute(idx, 1)); if (g.groups.length) g.groups[g.groups.length - 1].count += k;
  g.computeBoundingSphere(); g.computeBoundingBox(); console.log("rake", made, "layers", k / 3, "tris", Object.keys(src).join(" "));
}
