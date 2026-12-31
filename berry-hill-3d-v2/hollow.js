// The slope below the house on the lake side (Mike's markup 12-21: "not a pit behind the house").
// The strip straight below the house (x -14..8) lay about 3 m lower than the ground on both sides of it, with a step
// on each side, so it read as a dug-out basin. It is filled to one even slope between its two sides, and everything
// standing on it (rocks, plants, steps, trees, the walking map) comes up by the same amount.
import * as THREE from "three";
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// how far the middle of the strip comes up, by distance down the slope (viewer z, 2 m apart from -12 to -48)
const UP = [0, .4, .9, 1.4, 1.9, 2.3, 2.6, 2.8, 2.9, 3.0, 2.8, 2.1, 1.75, 1.5, 1.5, 1.1, .9, .3, 0];
// x, y in house metres (y = -z of the viewer)
export function hollowLift(x, y) { const z = -y; if (z > -12 || z < -48 || x < -27 || x > 9.7) return 0;
  const i = (-12 - z) / 2, a = Math.floor(i), up = UP[a] + (UP[Math.min(18, a + 1)] - UP[a]) * (i - a), left = -17.5 - 7 * ss(-32, -36, z);      // lower down the left side is as low as the strip, so the fill tapers off over a longer run there
  return up * ss(left, -14, x) * (1 - ss(8.2, 9.6, x)); }
// The dock is not ground: the fill used to lift its shore end 5 in, and those boards sloped up over the rug and hid it in black (Mike 12-31).
const onDock = (x, z) => x > -28 && x < -15.6 && z < -45;
export function fillHollow(scene) {
  const names = /^(site|grass|veg_low|veg_low_cards|boulders|site_steps|ya_stuff_shr)$/, v = new THREE.Vector3(), inv = new THREE.Matrix4(), list = [];
  scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && names.test(o.name) && o.geometry?.attributes.position && !o.geometry.attributes.position.isInterleavedBufferAttribute) list.push(o); });
  for (const o of list) { const a = o.geometry.attributes.position, M = o.name === "site" ? o.geometry.attributes.aMid : null; o.updateWorldMatrix(true, false); inv.copy(o.matrixWorld).invert(); const A = new Float32Array(a.count * 3); let any = 0;
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); if (v.y < -4.5 && !(M && M.getX(i) !== 0 && onDock(v.x, v.z))) { const u = hollowLift(v.x, -v.z); if (u) { v.y += u; any++; } } v.applyMatrix4(inv).toArray(A, i * 3); }
    if (any) { o.geometry = o.geometry.clone(); o.geometry.setAttribute("position", new THREE.BufferAttribute(A, 3)); o.geometry.computeBoundingBox(); o.geometry.computeBoundingSphere(); } }
}
export function walkHollow(m, d) {      // feet follow the filled slope
  const n = m.layers, S = m.step; for (let j = 0; j < m.ny; j++) { const y = m.y0 + (j + .5) * S; if (y < 12 || y > 48) continue; for (let i = 0; i < m.nx; i++) { const x = m.x0 + (i + .5) * S; if (x < -27 || x > 9.7) continue; const up = Math.round(hollowLift(x, y) * 1000); if (!up) continue; const k = (j * m.nx + i) * n; for (let l = 0; l < n; l++) if (d[k + l] > -32768 && d[k + l] < -4500 && !(d[k + l] > -13500 && onDock(x, -y))) d[k + l] += up; } }
}
