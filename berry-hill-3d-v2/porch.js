// The porches matched to Mike's photos (12-20): closer rafters, slim black rail posts on the lake side, real downspouts, dark green-grey door casings downstairs, and the front walk rising to a thin flagstone step.
// assets/bed/pch/porch.bin is made by berry-painted/porch/build.py: new pieces for "back" and "shell", the old triangles that go, and the ones that change material.
import * as THREE from "three";
const V = "?v=1", clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// How much the ground in front of the porch comes up, in house metres: 20 cm at the step, nothing 3 m out or at the sides
export function porchLift(x, y) { if (x < -8 || x > .6 || y > -4.9 || y < -10) return 0; return .205 * clamp((y + 10) / 3, 0, 1) * clamp((x + 8) / 1.6, 0, 1) * clamp((.6 - x) / 1.4, 0, 1) * (y > -5.9 ? clamp((-4.9 - y), 0, 1) : 1); }
export async function buildPorch(node) {
  const [J, B] = await Promise.all([fetch("assets/bed/pch/porch.json" + V).then(r => r.json()), fetch("assets/bed/pch/porch.bin" + V).then(r => r.arrayBuffer())]), v = new THREE.Vector3(), inv = new THREE.Matrix4(), nm = new THREE.Matrix3();
  for (const [name, e] of Object.entries(J)) {
    const o = node[name], g = o?.geometry; if (!g?.index || g.index.count !== e.codes * 3 || !g.attributes.aMid) { console.warn("the house model changed: the old porch stays", name); continue; }
    let at = e.at; const take = (T, n) => { const a = new T(B, at, n); at += n * 4; return a; }, P = take(Float32Array, e.n * 3), N = take(Float32Array, e.n * 3), U = take(Float32Array, e.n * 2), M = take(Float32Array, e.n), drop = new Set(take(Uint32Array, e.drop)), tag = take(Uint32Array, e.tag * 2);
    o.updateWorldMatrix(true, false); inv.copy(o.matrixWorld).invert(); nm.getNormalMatrix(inv); const I = g.index.array, n0 = g.attributes.position.count, ng = new THREE.BufferGeometry(), keep = [];
    for (let i = 0; i < tag.length; i += 2) for (let k = 0; k < 3; k++) g.attributes.aMid.setX(I[tag[i] * 3 + k], tag[i + 1]);
    for (let t = 0; t < e.codes; t++) if (!drop.has(t)) keep.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]); for (let i = 0; i < e.n; i++) keep.push(n0 + i);
    for (const [k, a] of Object.entries(g.attributes)) {
      const s = a.itemSize, b = new THREE.BufferAttribute(new a.array.constructor((n0 + e.n) * s), s, a.normalized); for (let i = 0; i < n0; i++) for (let c = 0; c < s; c++) b.setComponent(i, c, a.getComponent(i, c));
      for (let i = 0; i < e.n; i++) { const q = n0 + i; if (k === "position") { v.set(P[i * 3], P[i * 3 + 2], -P[i * 3 + 1]).applyMatrix4(inv); b.setXYZ(q, v.x, v.y, v.z); } else if (k === "normal") { v.set(N[i * 3], N[i * 3 + 2], -N[i * 3 + 1]).applyMatrix3(nm).normalize(); b.setXYZ(q, v.x, v.y, v.z); } else if (k === "uv") b.setXY(q, U[i * 2], U[i * 2 + 1]); else if (k === "aMid") b.setX(q, M[i]); }
      ng.setAttribute(k, b);
    }
    ng.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1)); ng.computeBoundingBox(); ng.computeBoundingSphere(); o.geometry = ng; g.dispose();
  }
  const move = []; for (const n of ["site", "grass", "veg_low", "veg_low_cards"]) if (node[n]) move.push(node[n]); node.site?.traverse(m => { if (m.isMesh && m.name === "site_steps") move.push(m); });      // stepping stones, beds and plants come up with the walk
  for (const o of move) {
    const a = o.geometry.attributes.position; o.updateWorldMatrix(true, false); inv.copy(o.matrixWorld).invert(); const A = new Float32Array(a.count * 3); let any = 0;
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); if (v.y > -1.2 && v.y < 2) { const u = porchLift(v.x, -v.z); if (u) { v.y += u; any++; } } v.applyMatrix4(inv).toArray(A, i * 3); }
    if (any) { o.geometry = o.geometry.clone(); o.geometry.setAttribute("position", new THREE.BufferAttribute(A, 3)); }
  }
}
export function walkPorch(m, d) {      // feet follow the raised walk, and go around the new chair
  const n = m.layers, S = m.step; for (let j = 0; j < m.ny; j++) { const y = m.y0 + (j + .5) * S; if (y > -4.6 || y < -10) continue; for (let i = 0; i < m.nx; i++) { const x = m.x0 + (i + .5) * S, up = Math.round(porchLift(x, y) * 1000), ch = Math.hypot(x + 2.02, y + 5.36) < .42, k = (j * m.nx + i) * n; if (!up && !ch) continue; for (let l = 0; l < n; l++) { const q = d[k + l]; if (q <= -32768) continue; if (up && q > -600 && q < -150) d[k + l] = q + up; else if (ch && q > -150 && q < 20) d[k + l] = 900; } } }
}
