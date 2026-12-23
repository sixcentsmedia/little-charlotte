// Berry Hill trees: real 3D trunks, limbs and leaves grown by EZ-Tree, sized in metres, moving in the wind.
// The whole tree leans with the gusts (more at the top), and the leaves flutter on top of that.
import * as THREE from "three";
import { Tree } from "./vendor/ez-tree/tree.js";
import { paintTree, paintU } from "./painted.js";

// Shared by every tree: the clock and how hard the wind blows (0 calm .. 1 breezy).
export const wind = { time:{ value:0 }, cloud:{ value:0 }, strength:{ value:.45 } };
// A page that draws in linear colour and does its own tone curve (the 3D viewer) sets look.tone to 1,
// so the trees get the same curve and exposure as the baked house. The test page leaves it at 0.
export const look = { tone:{ value:0 }, expo:{ value:1 }, glow:{ value:1 } };      // glow: light through the leaves, 0 at night
const TONE = /* glsl */`
  uniform float uTone, uExpo, uGlow;
  vec3 treeTone(vec3 x){ x *= uExpo; return pow(clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.), vec3(1./2.2)); }`;

const lvl = (a, b, c, d) => ({ 0:a, 1:b, 2:c, 3:d });
// Species seen in the aerials and back-of-house photos: tall oaks with high open crowns, willow oaks,
// a few loblolly pines near the road, the red maple, and small understory trees.
export const SPECIES = {
  oak: { height:21, crown:[.46, .62, .24], bark:"oak", opts:{
    type:"deciduous",
    bark:{ type:"oak", tint:0xffffff, textureScale:{ x:1, y:8 } },
    branch:{ levels:3, angle:lvl(0, 56, 50, 36), children:lvl(8, 5, 3, 0), force:{ direction:{ x:0, y:1, z:0 }, strength:.012 },
      gnarliness:lvl(.03, .14, .12, .08), length:lvl(58, 22, 10, 4), radius:lvl(1.6, .62, .62, .8),
      sections:lvl(14, 8, 5, 2), segments:lvl(8, 5, 3, 3), start:lvl(0, .52, .2, .1), taper:lvl(.72, .55, .62, .7), twist:lvl(0, .2, 0, 0) },
    leaves:{ type:"oak", billboard:"double", angle:32, count:8, start:.25, size:3.6, sizeVariance:.55, tint:0xc9f06a, alphaTest:.5 } } },
  willowOak: { height:18, crown:[.52, .72, .3], opts:{
    type:"deciduous",
    bark:{ type:"oak", tint:0xfaf4ee, textureScale:{ x:1, y:8 } },
    branch:{ levels:3, angle:lvl(0, 42, 46, 34), children:lvl(10, 5, 3, 0), force:{ direction:{ x:0, y:1, z:0 }, strength:.006 },
      gnarliness:lvl(.05, .16, .14, .1), length:lvl(48, 18, 9, 4), radius:lvl(1.5, .6, .6, .8),
      sections:lvl(12, 8, 5, 2), segments:lvl(8, 5, 3, 3), start:lvl(0, .42, .18, .1), taper:lvl(.72, .55, .62, .7), twist:lvl(0, .15, 0, 0) },
    leaves:{ type:"ash", billboard:"double", angle:28, count:14, start:.15, size:3, sizeVariance:.5, tint:0xd2f27a, alphaTest:.5 } } },
  pine: { height:24, crown:[.36, .5, .18], opts:{
    type:"deciduous",
    bark:{ type:"pine", tint:0xf0e4d8, textureScale:{ x:1, y:6 } },
    branch:{ levels:2, angle:lvl(0, 62, 40, 0), children:lvl(14, 4, 0, 0), force:{ direction:{ x:0, y:1, z:0 }, strength:.02 },
      gnarliness:lvl(.02, .1, .1, 0), length:lvl(70, 8, 4, 1), radius:lvl(1.3, .35, .5, .5),
      sections:lvl(14, 6, 3, 1), segments:lvl(8, 4, 3, 3), start:lvl(0, .74, .2, 0), taper:lvl(.75, .6, .6, .7), twist:lvl(0, 0, 0, 0) },
    leaves:{ type:"pine", billboard:"double", angle:20, count:6, start:.1, size:2.8, sizeVariance:.3, tint:0x9fc46c, alphaTest:.4 } } },
  redMaple: { height:13, crown:[.4, .7, .35], opts:{
    type:"deciduous",
    bark:{ type:"oak", tint:0xbdb6b0, textureScale:{ x:1, y:8 } },
    branch:{ levels:3, angle:lvl(0, 40, 44, 34), children:lvl(7, 4, 3, 0), force:{ direction:{ x:0, y:1, z:0 }, strength:.015 },
      gnarliness:lvl(.04, .14, .12, .08), length:lvl(34, 14, 7, 3), radius:lvl(1.2, .6, .6, .8),
      sections:lvl(12, 7, 4, 2), segments:lvl(8, 5, 3, 3), start:lvl(0, .38, .2, .1), taper:lvl(.72, .55, .62, .7), twist:lvl(0, .1, 0, 0) },
    leaves:{ type:"oak", billboard:"double", angle:30, count:12, start:.2, size:2.8, sizeVariance:.5, tint:0xc8503a, alphaTest:.5 } } },
  understory: { height:6, crown:[.5, .8, .4], opts:{
    type:"deciduous",
    bark:{ type:"oak", tint:0xb8ada3, textureScale:{ x:1, y:6 } },
    branch:{ levels:3, angle:lvl(0, 44, 46, 36), children:lvl(6, 4, 3, 0), force:{ direction:{ x:0, y:1, z:0 }, strength:.004 },
      gnarliness:lvl(.1, .2, .16, .1), length:lvl(22, 11, 6, 3), radius:lvl(.9, .6, .6, .8),
      sections:lvl(10, 6, 4, 2), segments:lvl(6, 4, 3, 3), start:lvl(0, .3, .2, .1), taper:lvl(.72, .55, .62, .7), twist:lvl(0, .1, 0, 0) },
    leaves:{ type:"aspen", billboard:"double", angle:30, count:10, start:.2, size:2.6, sizeVariance:.5, tint:0xd8f58a, alphaTest:.5 } } },
};

// The lean every part of a tree shares, so leaves stay on their twigs.
// Phase comes from where the tree stands, so copies of one tree never move in step.
const SWAY = /* glsl */`
  uniform float uWindTime, uWindAmt, uTreeH;
  vec2 treeAt(){
    #ifdef USE_INSTANCING
    return (modelMatrix * instanceMatrix[3]).xz;      // a forest of copies: each copy keeps its own rhythm
    #else
    return modelMatrix[3].xz;
    #endif
  }
  vec3 treeSway(vec3 p){
    vec2 at = treeAt(); float ph = dot(at, vec2(.37, .23));
    float h = clamp(p.y / uTreeH, 0., 1.), bend = h * h;
    float gust = .55 + .45 * sin(uWindTime * .23 + at.x * .05);      // slow gusts roll across the lot
    float s = sin(uWindTime * .9 + ph) * .7 + sin(uWindTime * 1.7 + ph * 1.3) * .3;
    float c = sin(uWindTime * .7 + ph * .8);
    return vec3(s, 0., c * .45) * bend * uWindAmt * gust * uTreeH * .05;      // full wind: about a metre at the top of a 21 m oak
  }`;

function addSway(mat, treeH, still = false, leaves = !!mat.alphaTest) {
  const prior = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, r) => {
    prior?.call(mat, shader, r);
    Object.assign(shader.uniforms, { uWindTime:wind.time, uWindAmt:still ? { value:0 } : wind.strength, uTreeH:{ value:treeH }, uTone:look.tone, uExpo:look.expo, uGlow:look.glow });
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", TONE + "\nvoid main() {")
      .replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = emissive * uGlow;")
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\nif (uTone > .5) gl_FragColor.rgb = treeTone(gl_FragColor.rgb);");
    paintTree(shader, mat, treeH, leaves);
    shader.vertexShader = shader.vertexShader.replace("void main() {", SWAY + "\nvoid main() {")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed += treeSway(transformed);");
    if (shader.uniforms.uTime) {      // EZ-Tree's own leaf flutter: same clock, and the wind control sets how hard it shakes
      shader.uniforms.uTime = wind.time;
      shader.vertexShader = shader.vertexShader.replace("uv.y * uWindStrength *", "uv.y * uWindStrength * (2.4 * uWindAmt) *")
        .replace("mvPosition = modelViewMatrix * mvPosition;", "#ifdef USE_INSTANCING\nmvPosition = instanceMatrix * mvPosition;\n#endif\nmvPosition = modelViewMatrix * mvPosition;");      // EZ-Tree's own leaf placement skips copies
    }
  };
  mat.customProgramCacheKey = () => mat.name + (leaves ? "L" : "B");      // the height is a setting now, not written into the code, so every tree of a kind shares one shader (12-20: 116 builds were 5 s)
}

// Any lit material (ground, water) can take the same tone curve as the trees.
export function toneMaterial(mat) {
  mat.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uTone:look.tone, uExpo:look.expo, uPaint:paintU.uPaint, uPDim:paintU.uPDim });
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", TONE.replace(", uGlow", "") + "\nuniform float uPaint; uniform vec3 uPDim;\nvoid main() {")
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\nif (uTone > .5) gl_FragColor.rgb = treeTone(gl_FragColor.rgb); float pl = dot(gl_FragColor.rgb, vec3(.3, .59, .11)); if (uPaint < .999) gl_FragColor.rgb = mix(vec3(.17, .135, .095), vec3(.50, .41, .29), smoothstep(.02, .45, pl)) * uPDim; gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(vec3(.09, .15, .16), vec3(.60, .46, .31), smoothstep(.05, .62, pl)) * uPDim, uPaint);");
  };
  return mat;
}

// A stand of one tree, copied to many spots in one draw: places = [[x, y, z, height, turn], ...].
// leafy < 1 thins the leaves, for trees seen only from a distance.
export function growForest(kind, seed, places, leafy = 1, still = false, sway = !still) {      // still: simpler shapes for the far woods; sway: moves in the wind (done on the graphics card, no extra polygons)
  const sp = SPECIES[kind], t = new Tree(), o = structuredClone(sp.opts);
  o.leaves.count = Math.max(2, Math.round(o.leaves.count * leafy));
  if (still) for (const k of Object.keys(o.branch.sections)) {      // still trees stand far off: half the rings along each branch, thinner tubes
    o.branch.sections[k] = Math.max(1, Math.ceil(o.branch.sections[k] * .5)); o.branch.segments[k] = Math.min(o.branch.segments[k], +k ? 3 : 5);
    if (+k) o.branch.children[k] = Math.max(1, Math.round(o.branch.children[k] * .6)); }
  if (still) o.leaves.count = Math.max(2, Math.round(o.leaves.count * 1.3));      // fewer twigs, so a few more leaves per twig keeps the crowns full
  t.options.copy({ ...o, seed }); t.generate();
  const raw = new THREE.Box3().setFromObject(t).max.y || 1;
  for (const m of [t.branchesMesh.material, t.leavesMesh.material]) addSway(m, raw, !sway);
  const lm = t.leavesMesh.material; lm.emissive = lm.color.clone().multiplyScalar(.16); lm.shininess = 6; t.branchesMesh.material.shininess = 2;
  const g = new THREE.Group(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
  for (const src of [t.branchesMesh, t.leavesMesh]) {
    const im = new THREE.InstancedMesh(src.geometry, src.material, places.length);
    places.forEach(([x, y, z, h, turn], i) => im.setMatrixAt(i, m4.compose(v.set(x, y, z), q.setFromAxisAngle(up, turn), sc.setScalar(h / raw))));
    im.computeBoundingSphere(); g.add(im);
  }
  return g;
}

// Grows one tree of a species. Returns a group in metres, standing on y = 0.
export function growTree(kind, seed = 1, height) {
  const sp = SPECIES[kind], t = new Tree();
  t.options.copy({ ...structuredClone(sp.opts), seed });
  t.generate();
  const raw = new THREE.Box3().setFromObject(t).max.y || 1;      // native units, before scaling
  for (const m of [t.branchesMesh.material, t.leavesMesh.material]) addSway(m, raw);
  const lm = t.leavesMesh.material; lm.emissive = lm.color.clone().multiplyScalar(.16); lm.shininess = 6;      // light through the leaves: the shaded side is not black
  t.branchesMesh.material.shininess = 2;
  const g = new THREE.Group(); g.add(t); g.scale.setScalar((height ?? sp.height) / raw);
  g.userData = { kind, seed, tree:t };
  t.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// Call every frame with the page clock. Stronger wind also moves faster; the clock runs on from where it was, so nothing jumps.
let last = null;
export function tickWind(seconds) {
  const dt = last === null ? 0 : Math.min(.1, Math.max(0, seconds - last)); last = seconds;
  wind.time.value += dt * (.5 + 1.1 * wind.strength.value); wind.cloud.value += dt * wind.strength.value / .45;
}

// The whole-site forest (12-14): the bake lists trees beyond the house block in assets/site_trees.json,
// [{x, y, z, h, kind}] in Blender metres (z = trunk base, h = full height). Grown here as a few instanced
// forests (one draw per shape, not one per tree). Only trees within `swayNear` metres of the house sway.
const SITE_KIND = { tree:["oak", "oak", "willowOak", "pine"], drive:["oak", "pine"], island:["willowOak"], lakescreen:["oak", "willowOak"], understory:["understory"] };
export function growSiteForest(list, { swayNear = 30, leafy = .45 } = {}) {
  const g = new THREE.Group(); g.name = "site forest";
  const bins = {};
  list.forEach((t, i) => {
    const opts = SITE_KIND[t.kind] || SITE_KIND.tree, kind = opts[(i * 7 + Math.floor(Math.abs(t.x * 13 + t.y * 7))) % opts.length];
    const near = Math.hypot(t.x, t.y) < swayNear, shape = i % 2;                    // two shapes of each kind, so copies aren't obvious
    (bins[`${kind}|${near ? 1 : 0}|${shape}`] ??= []).push([t.x, t.z, -t.y, t.h, (i * 2.399) % 6.283]);
  });
  let seed = 700;
  const sets = [];
  for (const [key, places] of Object.entries(bins)) { const [kind, near] = key.split("|"); const f = growForest(kind, seed++, places, leafy, near !== "1", true); g.add(f);      // every tree in the woods sways (Mike 12-18)
    sets.push({ places, meshes:f.children, base:f.children.map(m => m.instanceMatrix.array.slice()), hid:new Uint8Array(places.length) }); }
  // Same rule as the yard trees (index.html frame): a tree between the camera and what it looks at steps aside,
  // and on the tour none stands within 4.5 m of the camera. Hidden copies are scaled to nothing; only changes are uploaded.
  let last = "";
  g.userData.stepAside = (cx, cz, dx, dz, walk, tourOn, lane = 4.2) => {      // lane: half-width of the gap that opens toward the target (wider while the guided tour plays)
    const key = [cx, cz, dx, dz].map(v => v.toFixed(2)).join() + (walk ? "w" : "") + (tourOn ? "t" : ""); if (key === last) return false; last = key;
    const len2 = dx * dx + dz * dz || 1; let changed = false;
    for (const st of sets) {
      let any = false;
      st.places.forEach(([x, , z], i) => {
        const k = ((x - cx) * dx + (z - cz) * dz) / len2, off = Math.hypot(x - (cx + dx * k), z - (cz + dz * k));
        const hide = (!walk && k > -0.1 && k < 0.92 && off < lane) || (!walk && Math.hypot(x - cx, z - cz) < 8) || (tourOn && Math.hypot(x - cx, z - cz) < 4.5) ? 1 : 0;      // 12-21 (Mike: no open shot to the house, but not barren): only a narrow gap opens, and no tree stands right in the lens
        if (hide === st.hid[i]) return; st.hid[i] = hide; any = true;
        st.meshes.forEach((m, j) => { const a = m.instanceMatrix.array; if (hide) a.fill(0, i * 16, i * 16 + 16); else a.set(st.base[j].subarray(i * 16, i * 16 + 16), i * 16); });
      });
      if (any) { for (const m of st.meshes) m.instanceMatrix.needsUpdate = true; changed = true; }
    }
    return changed;
  };
  return g;
}
