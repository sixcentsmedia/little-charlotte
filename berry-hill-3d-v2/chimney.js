// The great-room chimney above the hearth (12-27, seen while building the cross section). The outside chimney's faces showed inside
// the room, grey above the new stone and black beside it, and the new stone stopped at 5.3 m, short of the ceiling. The listing photos
// (living-room-1, -2, -3) show one stone chimney running up into the ceiling. So: the outside chimney now begins at the ceiling, and the
// stone's own top courses are carried up to it. Heights are the model's ceiling, measured above the hearth (viewer metres).
import * as THREE from "three";
const X0 = 3.85, X1 = 5.36, Z0 = -3.56, Z1 = -1.38, FOLD = 4.02, DARK = -3.2, MID = -2.525, low = z => 5.22 + (z + 2.9) * .833, high = z => 6.24 + (z + 2.9) * .306;      // two ceilings meet at x = FOLD
function rebuild(mesh, tris) {      // tris: polygons as arrays of [index, index, k] mixes, already in triangles
  const g = mesh.geometry, N = g.attributes.position.count, add = [], idx = [];
  for (const t of tris) for (const v of t) if (typeof v === "number") idx.push(v); else { idx.push(N + add.length); add.push(v); }
  for (const [n, A] of Object.entries(g.attributes)) {
    const s = A.itemSize, out = new Float32Array((N + add.length) * s), get = (v, c) => typeof v === "number" ? A.getComponent(v, c) : v.y !== undefined && n === "position" ? v.p[c] : get(v.a, c) + (get(v.b, c) - get(v.a, c)) * v.k;
    for (let i = 0; i < N; i++) for (let c = 0; c < s; c++) out[i * s + c] = A.getComponent(i, c);
    add.forEach((v, i) => { for (let c = 0; c < s; c++) out[(N + i) * s + c] = get(v, c); });
    g.setAttribute(n, new THREE.BufferAttribute(out, s));
  }
  g.setIndex(idx);
}
// Inside walls and trim that ran on past the front dormer's right-hand side and stood out over the shingles as orange slivers (Mike 12-31).
// Outside there means beyond the dormer's wall and above the main roof; that part is cut off, the rest stays.
export function tuckUnderRoof(o) {
  o.updateWorldMatrix(true, false); const P = o.geometry.attributes.position, I = o.geometry.index?.array, EDGE = 3.39, over = q => q.y - (4.61 + (2.98 - q.z) * .823 - .02), keep = []; if (!I) return; let cut = 0;
  const w = i => ({ i, p:new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld) });
  const half = (poly, f) => { const out = []; poly.forEach((a, n) => { const b = poly[(n + 1) % poly.length], da = f(a.p), db = f(b.p); if (da >= 0) out.push(a); if (da >= 0 !== db >= 0) { const k = da / (da - db); out.push({ i:{ a:a.i, b:b.i, k }, p:a.p.clone().lerp(b.p, k) }); } }); return out; };
  const fan = p => { for (let n = 2; n < p.length; n++) keep.push([p[0].i, p[n - 1].i, p[n].i]); };
  for (let t = 0; t < I.length; t += 3) { const id = [I[t], I[t + 1], I[t + 2]], v = id.map(w);
    if (!v.every(q => q.p.x > 2 && q.p.x < 4.9 && q.p.z > .55 && q.p.z < 4.7 && q.p.y > 2.8) || !v.some(q => q.p.x > EDGE)) { keep.push(id); continue; }
    const out = half(half(v, q => q.x - EDGE), over); if (out.length < 3) { keep.push(id); continue; } cut++;
    fan(half(v, q => EDGE - q.x)); fan(half(half(v, q => q.x - EDGE), q => -over(q))); }
  if (cut) rebuild(o, keep);
  if (o.name === "rooms_roof") { const A = o.geometry.attributes.position, back = o.matrixWorld.clone().invert(), v = new THREE.Vector3(); for (let i = 0; i < A.count; i++) { v.fromBufferAttribute(A, i).applyMatrix4(o.matrixWorld); if (v.x > 5.08 && v.x < 5.14 && v.y > 3) { v.setX(5.08).applyMatrix4(back); A.setXYZ(i, v.x, v.y, v.z); } } A.needsUpdate = true; }      // the wood ceiling's edge stays behind the shingles
}
export function trimChimney(shell, stone, below) {
  if (!shell?.geometry.index || !stone?.geometry.index) return;
  { shell.updateWorldMatrix(true, false); const g = shell.geometry, P = g.attributes.position, I = g.index.array, W = [], w = i => W[i] ||= new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(shell.matrixWorld), at = v => typeof v === "number" ? w(v) : v.w;
    const clip = (poly, f) => { const out = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], da = f(at(a)), db = f(at(b)); if (da >= 0) out.push(a); if (da >= 0 !== db >= 0) { const k = da / (da - db); out.push({ a, b, k, w:at(a).clone().lerp(at(b), k) }); } } return out; };
    const keep = [], fan = p => { for (let i = 2; i < p.length; i++) keep.push([p[0], p[i - 1], p[i]]); };
    for (let t = 0; t < I.length; t += 3) { const tri = [I[t], I[t + 1], I[t + 2]], v = tri.map(w);
      if (v.every(q => q.x > 5 && q.x < 5.13) || !v.every(q => q.x > X0 && q.x < 5.4 && q.z > Z0 && q.z < Z1) || Math.max(...v.map(q => q.y)) < 2.78 || Math.min(...v.map(q => q.y)) > 6.8) { keep.push(tri); continue; }
      fan(clip(tri, q => q.x - X1));
      fan(clip(clip(clip(tri, q => X1 - q.x), q => q.x - FOLD), q => q.y - low(q.z)));
      fan(clip(clip(tri, q => FOLD - q.x), q => q.y - high(q.z)));
      const under = clip(tri, q => 2.78 - q.y); if (under.length) fan(clip(under, q => X1 - q.x)); }
    rebuild(shell, keep); }
  { stone.updateWorldMatrix(true, false); const g = stone.geometry, P = g.attributes.position, I = g.index.array, W = [], w = i => W[i] ||= new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(stone.matrixWorld), inv = stone.matrixWorld.clone().invert(), keep = [], up = [], UP = 1.06, made = new Map();
    for (let t = 0; t < I.length; t += 3) { const tri = [I[t], I[t + 1], I[t + 2]], v = tri.map(w); if (below && v.every(q => q.z < DARK)) continue; keep.push(tri); const lo = Math.min(...v.map(q => q.y)), c = v[0].clone().add(v[1]).add(v[2]).divideScalar(3);
      if (lo < 5.28 - UP || c.y + UP > low(c.z) + .1) continue;
      up.push(tri.map(i => { if (!made.has(i)) { const q = w(i).clone(); q.y += UP; q.applyMatrix4(inv); made.set(i, { a:i, b:i, k:0, y:1, p:q.toArray() }); } return made.get(i); })); }
    rebuild(stone, keep.concat(up)); }
  if (below) { const g = stone.geometry, I = g.index.array, names = Object.keys(g.attributes), out = names.map(() => []), v = new THREE.Vector3(), mw = stone.matrixWorld, inv = mw.clone().invert();
    for (let t = 0; t < I.length; t += 3) { const id = [I[t], I[t + 2], I[t + 1]], p = id.map(i => new THREE.Vector3().fromBufferAttribute(g.attributes.position, i).applyMatrix4(mw)); if (!p.every(q => q.z > MID * 2 - DARK)) continue;
      for (const q of p) q.z = MID * 2 - q.z; if ((p[0].y + p[1].y + p[2].y) / 3 > low((p[0].z + p[1].z + p[2].z) / 3) + .1) continue;
      id.forEach((i, k) => names.forEach((a, j) => { const A = g.attributes[a]; if (a === "position") { v.copy(p[k]).applyMatrix4(inv); out[j].push(v.x, v.y, v.z); } else if (a === "normal") { v.fromBufferAttribute(A, i).transformDirection(mw); v.z *= -1; v.transformDirection(inv); out[j].push(v.x, v.y, v.z); } else for (let c = 0; c < A.itemSize; c++) out[j].push(A.getComponent(i, c)); })); }
    const geo = new THREE.BufferGeometry(); names.forEach((a, j) => geo.setAttribute(a, new THREE.BufferAttribute(new Float32Array(out[j]), g.attributes[a].itemSize))); geo.setIndex([...Array(geo.attributes.position.count).keys()]);
    const m = new THREE.Mesh(geo, stone.material); m.castShadow = stone.castShadow; m.receiveShadow = stone.receiveShadow; stone.add(m); }
  // the back and the lake side of the chimney: the upper stone had no back, and its lake side was lit while it stood inside the outside chimney,
  // so it is black. The back now comes from the hearth storey's own back courses, carried
  // up the same way; the lake side is the upper stone's other side, turned over, so the same dark stone runs around the corner
  if (below?.geometry.index) { below.updateWorldMatrix(true, false); const g = below.geometry, P = g.attributes.position, I = g.index.array, w = i => new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(below.matrixWorld), inv = stone.matrixWorld.clone().invert(), names = Object.keys(g.attributes), out = names.map(() => []), back = [];
    for (let t = 0; t < I.length; t += 3) { const id = [I[t], I[t + 1], I[t + 2]], v = id.map(w); if (v.every(q => q.y > .02 && q.y < 2.62) && v.every(q => q.x > 4.9)) back.push([id, v]); }
    if (back.length) { let y0 = 9, y1 = -9; for (const [, v] of back) for (const q of v) { y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); } const step = y1 - y0 - .01;
      for (let n = 0; n < 3; n++) for (const [id, v] of back) { const q = v.map(p => p.clone().setY(p.y + n * step)), c = q[0].clone().add(q[1]).add(q[2]).divideScalar(3); if (c.y < 2.5 || c.y > low(c.z) + .1) continue; id.forEach((i, k) => names.forEach((a, j) => { if (a === "position") { const l = q[k].clone().applyMatrix4(inv); out[j].push(l.x, l.y, l.z); } else for (let s = 0; s < g.attributes[a].itemSize; s++) out[j].push(g.attributes[a].getComponent(i, s)); })); }
      const geo = new THREE.BufferGeometry(); names.forEach((a, j) => geo.setAttribute(a, new THREE.BufferAttribute(new Float32Array(out[j]), g.attributes[a].itemSize))); geo.setIndex([...Array(geo.attributes.position.count).keys()]);
      const m = new THREE.Mesh(geo, below.material); m.castShadow = below.castShadow; m.receiveShadow = below.receiveShadow; stone.add(m); } }
}
