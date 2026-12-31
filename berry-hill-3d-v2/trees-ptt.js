// In the main viewer since 12-23 (Mike: "Move them in"). Same doors as trees.js, but the oaks come from ProcThreeTree
// (vendor/procthreetree, threejs-tree-gen 2.24.0, MIT): full detail by the house, a light version in the near woods, and flat
// stand-in cards for the far woods. Pines and small trees still come from trees.js.
import * as THREE from "three";
import { ThreeJSTreeGen, createMeshLOD, bakeImpostor, createImpostor, generateMaps } from "threejs-tree-gen";
import * as base from "./trees.js";
import { paintTree, paintU, PAINT_GLSL } from "./painted.js";
import { sprayMaps, widenBlades } from "./leaf-sprays.js";

export const { wind, look, SPECIES, toneMaterial, growForest } = base;
const Q = new URLSearchParams(location.search);
const SWAP = +(Q.get("near") ?? 40);            // metres from the CAMERA: inside this an oak is a real (light) tree, beyond it a stand-in card
const LIGHT = +(Q.get("light") ?? .12);         // how much of the full tree the light version keeps
const MID = +(Q.get("mid") ?? .02);             // the lighter real tree for the middle distance
const FAR = +(Q.get("far") ?? 140);             // metres (at the usual lens, for an 18 m tree): beyond this an oak is a stand-in card
const TILE = +(Q.get("tile") ?? 192);           // stand-in picture size per view
const TXG = Q.get("txg") ?? ".12";
const NATG = Q.get("natg") ?? ".55";            // Original look only: how bright the leaf picture counts (lower = less lime)
const PAD = +(Q.get("pad") ?? 7);             // extra step-aside room for the wide new crowns, metres              // leaf picture brightness the colour ramps expect

// Forest-grown shapes: a long clear trunk and a high crown, as in the lot photos.
const PTT = {
  oak:       { species:"White Oak",  blade:.66, height:21, start:.46, spread:.44, lift:.56, radius:+(Q.get("trunk") ?? .27) },
  willowOak: { species:"Willow Oak", blade:.22, height:18, start:.40, spread:.46, lift:.52, radius:+(Q.get("trunk") ?? .27) },
};
let renderer = null;
export function setRenderer(r) { renderer = r; }
export const stats = { near:0, light:0, standIn:0, tris:{}, bakeMs:0 };

const TONE = /* glsl */`
  uniform float uTone, uExpo, uGlow;
  vec3 treeTone(vec3 x){ x *= uExpo; return pow(clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.), vec3(1./2.2)); }`;

// The library keeps its own shapes, leaf cut-outs and wind; the viewer's tone curve and colour ramps go on top,
// so these trees take the same greens (and the painted look) as every other tree.
function dress(mat, treeH, leaves) {
  const prior = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = function (shader, r) {
    prior?.call(this, shader, r);
    Object.assign(shader.uniforms, { uTreeH:{ value:treeH }, uTone:look.tone, uExpo:look.expo, uGlow:look.glow });
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", TONE + "\nvoid main() {")
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\nif (uTone > .5) gl_FragColor.rgb = treeTone(gl_FragColor.rgb);");
    shader.vertexShader = shader.vertexShader.replace("void main() {", "uniform float uTreeH;\nvoid main() {");
    paintTree(shader, { map:mat.map }, treeH, leaves);      // a stand-in object: the painted look must not swap this tree's leaf picture
    shader.fragmentShader = shader.fragmentShader.replaceAll("max(.05, dot(diffuse, vec3(.33)))", `max(.05, dot(diffuse, vec3(.33)) * ${TXG})`)
      .replace("(clamp(tx, .40, 1.1) - .62) * .55", Q.has("bigleaves") ? `(clamp(tx * ${NATG}, .40, 1.1) - .62) * .55` : `(clamp(tx * ${NATG}, .12, 1.1) - .56) * 1.10 + .10`);      // small leaves need more light and dark between neighbours, or they blend
  };
  mat.customProgramCacheKey = () => key() + "-bh" + (leaves ? "L" : "B") + TXG + NATG;
}

const sources = [];      // every ProcThreeTree source tree, for the wind
// Load time (12-23): the bark and leaf pictures are made once per kind of tree and shared, and a tree of one
// kind and seed is grown once and reused for the near woods and the stand-ins (was 10 trees grown, now 6, and 4 pictures instead of 20).
const grown = new Map(), pictures = {};
function source(kind, seed) {
  const id = kind + "|" + seed; if (grown.has(id)) return grown.get(id);
  const t0 = performance.now();
  const s = PTT[kind], pics = pictures[kind] ??= { bark:generateMaps({ ...s, seed:700 }, "bark"), leaf:generateMaps({ ...s, seed:700 }, "leaf") };
  if (!pics.twigs && !Q.has("bigleaves")) { const one = pics.leaf; pics.leaf = sprayMaps(one, kind, s.blade); pics.twigs = true; for (const m of Object.values(one)) m.dispose(); }      // twigs of small leaves; ?bigleaves shows the old single big ones
  const t = new ThreeJSTreeGen({ ...s, seed }, pics); grown.set(id, t); if (pics.twigs) widenBlades(t.children[1].geometry, t.stats.leaves, kind, s.blade);
  stats.growMs = (stats.growMs || 0) + Math.round(performance.now() - t0);
  for (const m of t.children) { dress(m.material, s.height, m.name === "leaf"); m.castShadow = m.receiveShadow = false; }
  sources.push(t); stats.tris[kind] = Math.round(t.stats.triangles);
  return t;
}

export function growTree(kind, seed = 1, height) {
  if (!PTT[kind] || Q.has("oldnear")) return base.growTree(kind, seed, height);
  const t = source(kind, seed), g = new THREE.Group(); g.add(t); g.scale.setScalar((height ?? PTT[kind].height) / PTT[kind].height);
  g.userData = { kind, seed, tree:t }; stats.near++;
  return g;
}

// Stand-ins take the same colour ramps, worked out from where each point of the picture sits in the crown.
function dressCard(card) {
  const m = card.material;
  Object.assign(m.uniforms, paintU, { uTone:look.tone, uExpo:look.expo });
  m.fragmentShader = m.fragmentShader.replace("void main(){", TONE.replace(", uGlow", "") + PAINT_GLSL + "\nvoid main(){")
    .replace("#include <tonemapping_fragment>", `
    { vec3 pw = (inverse(viewMatrix) * vec4(hit, 1.)).xyz, wc = (inverse(viewMatrix) * vec4(eyeCenter, 1.)).xyz, pc3 = pw - wc;
      vec3 pn = normalize(pc3 * vec3(1., 1.25, 1.)); float dd = length(cameraPosition - pw), vPR = clamp(length(pc3 * vec3(1., .8, 1.)) / max(.1, extent * .62), 0., 1.3);
      bool leafy = base.g > base.r * 1.06; float tx = grey / ${TXG};
      if (uTone > .5) gl_FragColor.rgb = treeTone(gl_FragColor.rgb);
      if (uPaint < .999) { float nl = dot(pn, SUN_N); vec3 nc;
        if (leafy) { float t = .56 + nl * .24 + (pNoise3(pw * .8) - .5) * .80 + (pNoise3(pw * 3.4) - .5) * .50 + (clamp(tx * ${NATG}, .40, 1.1) - .62) * .55 - .16 * (1. - smoothstep(.35, .95, vPR)); nc = leafNat(clamp(t, 0., 1.)); }
        else { float t = clamp(.42 + nl * .34, 0., 1.); nc = mix(vec3(.15, .125, .10), vec3(.40, .355, .30), smoothstep(.1, .55, t)); nc = mix(nc, vec3(.66, .61, .53), smoothstep(.5, 1., t)); }
        nc = mix(nc, vec3(.46, .56, .46), smoothstep(45., 200., dd) * .42); gl_FragColor.rgb = nc * uPDim; }
      if (uPaint > .001) { float nl = dot(pn, uPSun); vec3 pc;
        if (leafy) { float clump = pNoise3(pw * .75) - .5, fine = pNoise3(pw * 2.6) - .5;
          float t = .50 + nl * .34 * uPSunAmt + clump * .85 + fine * .28 + (tx - .72) * 1.05 - .16 * (1. - smoothstep(.35, .95, vPR)) + pn.y * .07; pc = leafRamp(clamp(t, 0., 1.)); }
        else { float t = clamp(.36 + nl * .46 * uPSunAmt, 0., 1.); pc = mix(vec3(.085, .105, .135), vec3(.27, .19, .155), smoothstep(.1, .5, t)); pc = mix(pc, vec3(.74, .50, .33), smoothstep(.5, 1., t)); }
        pc = mix(pc, vec3(.27, .39, .42), smoothstep(45., 190., dd) * .55);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, pc * uPDim, uPaint); } }
    #include <tonemapping_fragment>`);
  m.needsUpdate = true;
}

// One kind + shape of oak for the whole site, drawn three ways: a light real tree up close, a lighter real tree
// in the middle distance, and a flat stand-in card far off. A card that fills much of the screen smears into
// blobs under the painted look (Mike 12-23), so cards are kept for trees that are small on screen.
function pttForest(kind, seed, places) {
  const s = PTT[kind], t = source(kind, seed), g = new THREE.Group(), n = places.length;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const real = new Float32Array(n * 16), flat = new Float32Array(n * 16);
  places.forEach(([x, y, z, h, turn], i) => { m4.compose(v.set(x, y, z), q.setFromAxisAngle(up, turn), sc.setScalar(h / s.height)).toArray(real, i * 16);
    m4.compose(v, q.identity(), sc).toArray(flat, i * 16); });
  const tiers = [LIGHT, MID].map(f => { const lod = createMeshLOD(t, f), meshes = [];
    for (const src of [...lod.children]) { if (!src.isMesh || !src.geometry.index?.count) continue;
      const im = new THREE.InstancedMesh(src.geometry, src.material, n); im.frustumCulled = false; g.add(im); meshes.push(im); }
    return meshes; });
  let card = null;
  if (renderer && !Q.has("nocards")) { const t0 = performance.now(), atlas = bakeImpostor(renderer, t, { grid:5, tile:TILE }); stats.bakeMs += Math.round(performance.now() - t0);
    card = createImpostor(atlas, { matrices:Array.from({ length:n }, () => new THREE.Matrix4()) }); dressCard(card); card.frustumCulled = false; g.add(card); }
  const st = { ptt:true, places, pad:PAD, hid:new Uint8Array(n), tier:new Uint8Array(n).fill(card ? 2 : 1), last:card ? 2 : 1, dirty:true };
  st.pack = () => {      // visible trees go to the front of their list; the rest are simply not drawn
    const c = [0, 0, 0], ca = card?.instanceMatrix.array;
    for (let i = 0; i < n; i++) { if (st.hid[i]) continue; const k = st.tier[i];
      if (k < 2) { for (const m of tiers[k]) m.instanceMatrix.array.set(real.subarray(i * 16, i * 16 + 16), c[k] * 16); c[k]++; }
      else { ca.set(flat.subarray(i * 16, i * 16 + 16), c[2] * 16); c[2]++; } }
    tiers.forEach((ms, k) => { for (const m of ms) { m.count = c[k]; m.visible = c[k] > 0; m.instanceMatrix.needsUpdate = true; } });
    if (card) { card.count = c[2]; card.visible = c[2] > 0; card.instanceMatrix.needsUpdate = true; }
    st.dirty = false; st.counts = c;
  };
  st.pack();
  return { group:g, st };
}

// Same binning and step-aside rule as trees.js growSiteForest. The oaks also swap between real and stand-in by camera distance.
const SITE_KIND = { tree:["oak", "oak", "willowOak", "pine"], drive:["oak", "pine"], island:["willowOak"], lakescreen:["oak", "willowOak"], understory:["understory"] };
export function growSiteForest(list, { swayNear = 30, leafy = .45 } = {}) {
  if (Q.has("oldwoods")) return base.growSiteForest(list, { swayNear, leafy });
  const g = new THREE.Group(); g.name = "site forest";
  const bins = {};
  list.forEach((t, i) => {
    const opts = SITE_KIND[t.kind] || SITE_KIND.tree, kind = opts[(i * 7 + Math.floor(Math.abs(t.x * 13 + t.y * 7))) % opts.length];
    const k2 = PTT[kind] && t.h < 5 ? "understory" : kind;      // saplings and shore brush stay the small current trees
    (bins[`${k2}|${i % 2}`] ??= []).push([t.x, t.z, -t.y, t.h, (i * 2.399) % 6.283]);
  });
  let seed = 700;
  const sets = [];
  for (const [key, places] of Object.entries(bins)) { const [kind, shape] = key.split("|");
    if (PTT[kind]) { const f = pttForest(kind, 700 + +shape, places); g.add(f.group); sets.push(f.st); continue; }
    const f = base.growForest(kind, seed++, places, leafy, true, true); g.add(f);
    sets.push({ places, pad:0, meshes:f.children, base:f.children.map(m => m.instanceMatrix.array.slice()), hid:new Uint8Array(places.length) }); }
  const W = new THREE.Vector3(), L = new THREE.Vector3(); let last = "", lastCam = "";
  g.userData.swap = camera => {      // which way each oak is drawn, by how big it is on screen: distance, and the lens (a long lens brings far trees close)
    g.worldToLocal(L.copy(camera.getWorldPosition(W)));
    const lens = 3.27 / camera.projectionMatrix.elements[5];      // 1 at the viewer's usual 34 degree view, smaller when zoomed in
    const key = L.x.toFixed(0) + "," + L.y.toFixed(0) + "," + L.z.toFixed(0) + "," + lens.toFixed(2); if (key === lastCam) return; lastCam = key;
    const tot = [0, 0, 0];
    for (const st of sets) { if (!st.ptt) continue;
      st.places.forEach(([x, y, z, h], i) => { const d = Math.hypot(x - L.x, y + h * .5 - L.y, z - L.z) * lens * (18 / Math.max(8, h)), was = st.tier[i];
        const now = d < SWAP + (was === 0 ? 4 : -4) ? 0 : d < FAR + (was <= 1 ? 6 : -6) || st.last < 2 ? 1 : 2;
        if (now !== was) { st.tier[i] = now; st.dirty = true; } });
      if (st.dirty) st.pack(); st.counts.forEach((c, k) => tot[k] += c); }
    stats.light = tot[0]; stats.mid = tot[1]; stats.standIn = tot[2];
  };
  g.userData.stepAside = (cx, cz, dx, dz, walk, tourOn, lane = 4.2) => {
    const key = [cx, cz, dx, dz].map(v => v.toFixed(2)).join() + (walk ? "w" : "") + (tourOn ? "t" : ""); if (key === last) return false; last = key;
    const len2 = dx * dx + dz * dz || 1; let changed = false;
    for (const st of sets) {
      let any = false;
      st.places.forEach(([x, , z], i) => {
        const k = ((x - cx) * dx + (z - cz) * dz) / len2, off = Math.hypot(x - (cx + dx * k), z - (cz + dz * k));
        const hide = (!walk && k > -0.1 && k < 0.92 && off < lane + st.pad) || (!walk && Math.hypot(x - cx, z - cz) < 8 + st.pad * 1.6) || (tourOn && Math.hypot(x - cx, z - cz) < 4.5 + st.pad) ? 1 : 0;
        if (hide === st.hid[i]) return; st.hid[i] = hide; any = true;
        if (!st.ptt) st.meshes.forEach((m, j) => { const a = m.instanceMatrix.array; if (hide) a.fill(0, i * 16, i * 16 + 16); else a.set(st.base[j].subarray(i * 16, i * 16 + 16), i * 16); });
      });
      if (any) { if (st.ptt) st.pack(); else for (const m of st.meshes) m.instanceMatrix.needsUpdate = true; changed = true; }
    }
    return changed;
  };
  return g;
}

export function tickWind(seconds) {
  base.tickWind(seconds);
  for (const t of sources) t.updateWind(wind.time.value, Math.min(1, wind.strength.value));
}
window.__ptt = { stats, sources };
