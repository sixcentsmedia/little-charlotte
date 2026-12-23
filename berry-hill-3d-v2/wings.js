// Woods past the left and right edges of the lot, seen from outside, thinning and dithering away to nothing
// so the model doesn't stop at a hard cut (Mike 12-16: "build out the sides ... just have it like dither out").
import * as THREE from "three";
import { growForest, toneMaterial } from "./trees.js";

const W = 34;      // how far each side runs before it is gone, metres
function rng(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 >>> 0) / 4294967296); }

// A 4x4 ordered dither on screen pixels: a fragment drops out when its cell's threshold is under the fade.
const BAYER = `float bayer4(vec2 p) { vec2 q = mod(floor(p), 4.); int i = int(q.x + q.y * 4.);
  float m[16]; m[0]=0.;m[1]=8.;m[2]=2.;m[3]=10.;m[4]=12.;m[5]=4.;m[6]=14.;m[7]=6.;m[8]=3.;m[9]=11.;m[10]=1.;m[11]=9.;m[12]=15.;m[13]=7.;m[14]=13.;m[15]=5.;
  for (int k = 0; k < 16; k++) if (k == i) return (m[k] + .5) / 16.; return .5; }`;

function dither(mat, bx, fromInstance) {
  const prior = mat.onBeforeCompile, key = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (shader, r) => {
    prior?.call(mat, shader, r);
    shader.uniforms.uBx = { value:bx };
    const fade = `float sideFade(vec3 w) { float d = max(max(uBx.x - w.x, w.x - uBx.y), 0.); return smoothstep(2., ${W.toFixed(1)}, d + 3. * sin(w.z * .21) + 2. * sin(w.z * .57 + 1.)); }`;
    const pos = fromInstance ? "#ifdef USE_INSTANCING\nvSideFade = sideFade((modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz);\n#else\nvSideFade = 0.;\n#endif"
                             : "vSideFade = sideFade((modelMatrix * vec4(position, 1.)).xyz);";
    shader.vertexShader = shader.vertexShader.replace("void main() {", `uniform vec2 uBx; varying float vSideFade; ${fade}\nvoid main() {\n${pos}`);
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", `varying float vSideFade; ${BAYER}\nvoid main() {\nif (bayer4(gl_FragCoord.xy) < vSideFade) discard;`);
  };
  mat.customProgramCacheKey = () => (key ? key() : "") + "|sidefade";
}

// block: the land block's box; strip: the block's edge triangles (to read the ground height along its left and right edges).
export function buildWings(block, strip) {
  const root = new THREE.Group(); root.name = "side woods";
  const { min, max } = block, ray = new THREE.Raycaster(), dn = new THREE.Vector3(0, -1, 0), bx = new THREE.Vector2(min.x, max.x);
  const edgeAt = (x, z) => { ray.set(new THREE.Vector3(x, 60, z), dn); const h = ray.intersectObject(strip, false)[0]; return h ? h.point.y : null; };
  const L = max.z - min.z, n = Math.ceil(L / 2), rows = [];
  for (const side of [-1, 1]) {      // ground height down each edge, every 2 m, gaps filled from the neighbours
    const x = side < 0 ? min.x + .5 : max.x - .5, ys = [];
    for (let i = 0; i <= n; i++) ys.push(edgeAt(x, min.z + L * i / n));
    let last = ys.find(y => y !== null) ?? 0; for (let i = 0; i <= n; i++) { if (ys[i] === null) ys[i] = last; last = ys[i]; }
    rows.push(ys);
  }
  const floorTex = new THREE.TextureLoader().load("assets/detail/mulch.jpg"); floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(14, 14 * L / W); floorTex.colorSpace = THREE.SRGBColorSpace; floorTex.anisotropy = 8;
  const floorMat = toneMaterial(new THREE.MeshLambertMaterial({ color:0x8c7a66, map:floorTex })); dither(floorMat, bx, false);
  const rand = rng(2026), places = { oak:[], willowOak:[], pine:[], understory:[] };
  rows.forEach((ys, s) => {
    const side = s ? 1 : -1, x0 = side < 0 ? min.x : max.x, nx = Math.ceil(W / 2);
    const yAt = (dx, t) => { const i = Math.min(n, Math.max(0, t * n)), a = Math.floor(i), b = Math.min(n, a + 1); return THREE.MathUtils.lerp(ys[a], ys[b], i - a) - dx * .02 + Math.sin(dx * .4 + t * 9) * .25 * Math.min(1, dx / 6); };
    const geo = new THREE.PlaneGeometry(W + .6, L, nx, n).rotateX(-Math.PI / 2), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const dx = p.getX(i) + (W + .6) / 2, t = (p.getZ(i) + L / 2) / L;      // dx: metres out from the lot's edge (starting .6 m inside it)
      p.setX(i, x0 + side * (dx - .6)); p.setZ(i, min.z + t * L); p.setY(i, yAt(Math.max(0, dx - .6), t) - .03);
    }
    geo.computeVertexNormals(); if (side < 0) geo.index.array.reverse();      // mirrored side: keep the faces pointing up
    geo.computeVertexNormals(); root.add(new THREE.Mesh(geo, floorMat));
    for (let k = 0; k < 900; k++) {      // trees about 5 m apart, fewer the further out they stand
      const dx = 1.5 + rand() * W, t = .03 + rand() * .94;
      if (rand() < dx / W * .55) continue;
      const x = x0 + side * dx, z = min.z + t * L;
      if (Object.values(places).some(a => a.some(([tx, , tz]) => (tx - x) ** 2 + (tz - z) ** 2 < 26))) continue;
      const r = rand(), s2 = .8 + rand() * .45, turn = rand() * 6.28, y = yAt(dx, t);
      (r < .45 ? places.oak : r < .65 ? places.willowOak : r < .8 ? places.pine : places.understory).push([x, y, z, (r < .45 ? 21 : r < .65 ? 18 : r < .8 ? 24 : 6) * s2, turn]);
    }
  });
  let seed = 700, count = 0;
  for (const [kind, pl] of Object.entries(places)) if (pl.length) {
    const g = growForest(kind, seed++, pl, .45, true, true); count += pl.length;
    g.traverse(o => { if (o.isMesh) dither(o.material, bx, true); });
    root.add(g);
  }
  return { root, count };
}
