// The planting beside the porch and along the drive (Mike 12-26: "Put them in"), matched to front-of-house-1, -3 and aerial-12, -13: the soft grass mounds in two curved rows with the path between them, the light
// holly at the left porch post, the two big round shrubs before the side steps, and the green clump and dark evergreens on the island.
import * as THREE from "three";
import { ThreeJSTreeGen, createMeshLOD, generateMaps } from "threejs-tree-gen";
import { wind, look } from "./trees-ptt.js";
import { buildLaurels } from "./laurel.js?v=1";
import { paintU } from "./painted.js";
import { dress, shadowMaterial } from "./front-bed.js?v=3";

const KINDS = {
  holly: { species:"Japanese Holly", height:1.2, seed:23, variant:"vase", spread:.6, start:.08, organ:"none", leafSize:.12, leaf:"#5a7040", tips:"#aab072", density:1.35, gain:1.4, keep:.3 },
  round: { species:"Japanese Holly", height:2, seed:71, spread:1.05, start:.02, organ:"none", leafSize:.17, leaf:"#4c5f1c", tips:"#b8b93c", density:2.6, gain:1.5, keep:.3, color:{ tint:[1.42, 1.42, .66], paint:[.88, 1.15, .7], deep:.24, edge:1.35 } },
  clump: { species:"Japanese Holly", height:3, seed:88, variant:"vase", spread:.95, start:.06, organ:"none", leafSize:.26, leaf:"#507626", tips:"#97b845", density:1.5, gain:1.35, keep:.2, color:{ tint:[1.17, 1.0, .20], paint:[1.17, 1.0, .20], deep:.2, edge:1.34 } },
};
// [x, z, height, turn], in viewer metres
const PLACES = {
  holly: [[-5.5, 6.45, 1.0, 0], [-6.6, 4.4, .7, 2]],
  round: [[-9.5, 3.2, 2.35, 0], [-12.6, 3.3, 2.05, 2.1]],
  clump: [[-14.9, 19.2, 2.5, 0], [-13.5, 20.7, 3.1, 1.3], [-14.7, 22.0, 2.6, 2.6], [-12.4, 22.7, 2.6, 4]],
};
// [x, z, width, height]
const MOUNDS = [[-4.55, 8.4, 1.2, .6], [-5.6, 8.55, 1.0, .5], [-6.35, 8.2, 1.05, .54], [-6.95, 7.6, 1.0, .5], [-7.35, 6.9, 1.05, .52], [-7.6, 6.15, 1.0, .48], [-7.7, 5.4, .95, .46],
  [-4.4, 7.4, 1.15, .56], [-5.4, 7.15, 1.0, .52], [-6.05, 6.65, 1.0, .5], [-6.4, 5.95, .95, .48], [-6.5, 5.25, .9, .44]];
const EVERGREENS = [[-8.0, -19.9, .75, 2.4, 2.1, .4, 0], [-7.0, -22.3, 1.1, 2.6, 2.3, .9, 1], [-10.4, -23.7, 1.3, 2.7, 2.4, .2, 0]];

const TONE = `uniform float uTone, uExpo; vec3 sideTone(vec3 x){ x *= uExpo; return pow(clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.), vec3(1./2.2)); }`;
const OUT = g => `#include <dithering_fragment>\nif (uTone > .5) gl_FragColor.rgb = sideTone(gl_FragColor.rgb * ${g.toFixed(2)});`;
// Colour matched to aerial-12 and front-of-house-3: warm yellow-green on the outside, dark in the gaps and toward the middle. tint is by day in the Original look, paint in the Painted look.
function warm(mat, box, { tint, paint, deep, edge }) {
  const c = box.getCenter(new THREE.Vector3()), h = box.getSize(new THREE.Vector3()).multiplyScalar(.5), v3 = a => `vec3(${[...a].map(n => n.toFixed(4)).join(",")})`, prior = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat), id = JSON.stringify([tint, paint, deep, edge]);
  mat.onBeforeCompile = function (sh, r) {
    prior?.call(this, sh, r); sh.uniforms.uPaintK = paintU.uPaint;
    sh.vertexShader = sh.vertexShader.replace("void main() {", "varying vec3 vBed;\nvoid main() {\nvBed = position;");
    sh.fragmentShader = sh.fragmentShader.replace("void main() {", "varying vec3 vBed; uniform float uPaintK;\nvoid main() {").replace("#include <dithering_fragment>", `#include <dithering_fragment>
      { vec3 b = (vBed - ${v3(c)}) / ${v3(h)}; float tuft = sin(b.x * 9. + b.y * 5.) * sin(b.y * 11. - b.z * 6.) * sin(b.z * 10. + b.x * 4.), lit = smoothstep(.35, .95, length(b) + tuft * .38 + b.y * .12);
        gl_FragColor.rgb *= mix(${deep.toFixed(3)}, ${edge.toFixed(3)}, lit) * mix(${v3(tint)}, ${v3(paint)}, uPaintK); }`);
  };
  mat.customProgramCacheKey = () => key() + id;
}
// one mound a metre wide and a metre tall: fine blades rising from the middle and falling over all the way round
function moundShape(seed) {
  let s = seed; const R = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const P = [], N = [], C = [], W = [], I = [], SEG = 3, COUNT = 1150, swirl = R() * 6.28, tuft = [...Array(16)].map(() => [R() * 6.28, R(), .5 + R() * .5]);
  for (let i = 0; i < COUNT; i++) {      // short strands rooted all over a soft dome, each falling outward, in loose tufts
    const f = ((i + .5) / COUNT) ** .42, a = i * 2.39996 + R() * .4, near = tuft.reduce((m, [ta, tf, k]) => Math.max(m, k * Math.exp(-((Math.cos(a) * f - Math.cos(ta) * tf) ** 2 + (Math.sin(a) * f - Math.sin(ta) * tf) ** 2) * 14)), 0);
    const r0 = .40 * f * (.9 + R() * .2), y0 = (.80 + .16 * near) * Math.sqrt(Math.max(0, 1 - (f * .97) ** 2.4)) + .03, head = a + Math.sin(a - swirl) * .5 + (R() - .5) * 1.1, len = .24 + R() * .14, w = .0055 + R() * .0035, k0 = P.length / 3, tint = (.55 + .55 * near) * (.72 + R() * .5), gold = R() < .3 ? 1 : R() * .35;
    let x = Math.cos(a) * r0, y = y0, z = Math.sin(a) * r0, pitch = .95 - 1.1 * f + (R() - .5) * .3;
    for (let j = 0; j <= SEG; j++) { const t = j / SEG, hw = w * (1 - t * .7);
      for (const e of [-1, 1]) { P.push(x - Math.sin(head) * hw * e, Math.max(.01, y), z + Math.cos(head) * hw * e); N.push(Math.cos(a) * .7 * f, 1, Math.sin(a) * .7 * f); const l = tint * (.16 + .84 * t) * (1 - .45 * f * f); C.push(l * (.23 + .22 * gold * t), l * (.27 + .08 * gold * t), l * (.055 + .035 * t)); W.push(.2 + t); }
      if (j < SEG) { const b = k0 + j * 2; I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      x += Math.cos(head) * Math.cos(pitch) * len / SEG; z += Math.sin(head) * Math.cos(pitch) * len / SEG; y += Math.sin(pitch) * len / SEG * 1.6; pitch -= .85; }
  }
  for (let i = 0; i < 10; i++) for (let j = 0; j < 3; j++) { const k = P.length / 3; for (const [ii, jj] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]) { const a = ii / 10 * 6.2832, f = jj / 3, r = .31 * f, y = .62 * Math.sqrt(Math.max(0, 1 - f ** 2.4)); P.push(Math.cos(a) * r, y, Math.sin(a) * r); N.push(Math.cos(a) * f, 1, Math.sin(a) * f); C.push(.018, .026, .008); W.push(0); } I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }      // dark middle
  const g = new THREE.BufferGeometry(), A = (v, n) => new THREE.BufferAttribute(new Float32Array(v), n); g.setAttribute("position", A(P, 3)); g.setAttribute("normal", A(N, 3)); g.setAttribute("color", A(C, 3)); g.setAttribute("aSway", A(W, 1)); g.setIndex(I); return g;
}
function moundMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors:true, side:THREE.DoubleSide });
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uTone:look.tone, uExpo:look.expo, uWT:wind.time, uWS:wind.strength });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aSway; uniform float uWT, uWS;").replace("#include <begin_vertex>", "vec3 transformed = position; { float ph = instanceMatrix[3].x * 2.1 + instanceMatrix[3].z * 1.3 + position.x * 3.; transformed.x += sin(uWT * 1.7 + ph) * aSway * uWS * .03; transformed.z += sin(uWT * 2.3 + ph * 1.4) * aSway * uWS * .035; }");
    sh.fragmentShader = sh.fragmentShader.replace("void main() {", TONE + "\nvoid main() {").replace("#include <normal_fragment_begin>", "float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;").replace("#include <dithering_fragment>", OUT(1.5)); };
  m.customProgramCacheKey = () => "side-mound"; return m;
}

// The earlier plants in these spots: [x from, x to, z from, z to]
const OLD = [[-19.5, -5.8, .3, 6.4], [-6, -3.9, 5.6, 7.6], [-16.5, -7.6, 7.6, 10.4], [-18.5, -11.5, 15.5, 25]];
function clearOld(node) {
  const v = new THREE.Vector3();
  for (const n of ["veg_low", "veg_low_cards"]) { const o = node[n]; if (!o) continue; const g = o.geometry, I = g.index.array, P = g.attributes.position, keep = []; o.updateWorldMatrix(true, false);
    for (let t = 0; t < I.length; t += 3) { v.fromBufferAttribute(P, I[t]).applyMatrix4(o.matrixWorld); if (v.y < 5 && OLD.some(b => v.x > b[0] && v.x < b[1] && v.z > b[2] && v.z < b[3])) continue; keep.push(I[t], I[t + 1], I[t + 2]); }
    g.setIndex(new THREE.BufferAttribute(new I.constructor(keep), 1)); }
  node.grass?.geometry.setDrawRange(0, 0);
}

export function buildSideBeds(node) {
  const g = new THREE.Group(); g.name = "side beds"; g.userData.tick = () => {};
  if (!node.site || new URLSearchParams(location.search).has("oldbed")) return g;
  const t0 = performance.now(), ray = new THREE.Raycaster(), at = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), size = new THREE.Vector3(), plants = [], shades = [], count = {}; let tris = 0;
  node.site.updateWorldMatrix(true, false);
  const groundAt = (x, z) => { ray.set(at.set(x, 14, z), down); return ray.intersectObject(node.site, false)[0]?.point.y ?? -.4; };
  let twig = null;
  for (const [kind, { gain, keep, color, ...rest }] of Object.entries(KINDS)) {
    const recipe = { ...rest, resolution:256 }, full = new ThreeJSTreeGen(recipe, { bark:twig ??= generateMaps(recipe, "bark"), leaf:generateMaps(recipe, "leaf") }), light = createMeshLOD(full, keep), list = PLACES[kind];
    full.children.forEach(m => dress(m.material, gain)); if (color) { const leaves = light.children.at(-1); leaves.geometry.computeBoundingBox(); warm(leaves.material, leaves.geometry.boundingBox, color); } plants.push(full);
    const meshes = light.children.map(m => { const im = new THREE.InstancedMesh(m.geometry, m.material, list.length); im.name = kind; g.add(im); tris += m.geometry.index.count / 3 * list.length; return im; }); count[kind] = meshes.map(m => m.geometry.index.count / 3 * list.length);
    list.forEach(([x, z, h, turn], i) => { const y = groundAt(x, z); m4.compose(at.set(x, y - .04, z), q.setFromAxisAngle(up, turn), size.setScalar(h / recipe.height)); for (const m of meshes) m.setMatrixAt(i, m4); shades.push([x, y, z, h * (kind === "holly" ? .6 : .85)]); });
    for (const m of meshes) m.computeBoundingSphere(); for (const m of full.children) m.geometry.dispose();
  }
  const mat = moundMaterial(); for (let k = 0; k < 3; k++) { const list = MOUNDS.filter((_, i) => i % 3 === k), geo = moundShape(11 + k * 7), im = new THREE.InstancedMesh(geo, mat, list.length); im.name = "grass mounds";
    list.forEach(([x, z, w, h], i) => { const y = groundAt(x, z); im.setMatrixAt(i, m4.compose(at.set(x, y - .02, z), q.setFromAxisAngle(up, i * 1.9 + k), size.set(w * 1.08, h, w * 1.08))); shades.push([x, y, z, w * .62]); }); im.computeBoundingSphere(); g.add(im); tris += geo.index.count / 3 * list.length; }
  const ever = buildLaurels(EVERGREENS.map(([x, y, h, ...rest]) => [x, y, groundAt(x, -y) - .05, ...rest])); g.add(ever);
  { const m = ever.children[0].material; m.fragmentShader = m.fragmentShader.replace("gl_FragColor = vec4(c * uPDim, 1.);", "float l = dot(c, vec3(.3, .59, .11)); c = mix(c * vec3(.90, 1.02, .30) * mix(.42, 1.30, smoothstep(.10, .42, l)), c, uPaint); gl_FragColor = vec4(c * uPDim, 1.);"); m.needsUpdate = true; }
  const sh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), shadowMaterial(), shades.length); shades.forEach(([x, y, z, r], i) => sh.setMatrixAt(i, m4.compose(at.set(x + .04, y + .03, z + .04), q.identity(), size.setScalar(r)))); sh.computeBoundingSphere(); g.add(sh);
  clearOld(node); g.userData.tick = () => { for (const p of plants) p.updateWind(wind.time.value, Math.min(1, wind.strength.value)); };
  window.__sideBeds = { group:g, total:Math.round(performance.now() - t0), tris, count }; return g;
}
