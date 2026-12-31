// The seasons (Mike 12-31: "add the season change to the Berry Hill site as well"), the same idea as the slider in his 3D office.
// 0 spring, 1 summer, 2 autumn, 3 winter, and anything between. Summer is the viewer exactly as it was: every season amount is 0 there.
// What falls from the sky is in weather.js; it shares the snow and the wet ground here.
import * as THREE from "three";
import { bakeImpostor } from "threejs-tree-gen";
import { SPECIES } from "./trees.js";
import { paintU } from "./painted.js";

const NAMES = ["Spring", "Summer", "Autumn", "Winter"];
const LOOK = [[1, 0, 0, 0], [0, 0, 0, 0], [0, 1, 0, 0], [0, .15, 1, 1]];      // spring green, autumn colour, snow, bare branches
const DATES = [[3, 20], [6, 10], [9, 30], [0, 15]];                           // the day each season borrows its sunrise and sunset from (month from 0)
const none = new THREE.DataTexture(new Float32Array([-99, 0, 0, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType); none.needsUpdate = true;
export const seaU = { sea:{ value:new THREE.Vector4(0, 0, 0, 0) }, seaW:{ value:new THREE.Vector4(0, 0, 0, 0) }, seaSky:{ value:new THREE.Color(.7, .73, .77) }, seaCover:{ value:none }, seaBox:{ value:new THREE.Vector4(-34, -62, 58, 90) } };      // seaBox: x, z, width, depth of the roof map

const BASE = /* glsl */`
  uniform vec4 sea;      // spring, autumn, snow, bare
  float seaL(vec3 c){ return dot(c, vec3(.3, .59, .11)); }
  float seaH(vec3 p){ p = fract(p * vec3(.1031, .1130, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  float seaN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(seaH(vec3(i, 1.)), seaH(vec3(i + vec2(1., 0.), 1.)), f.x), mix(seaH(vec3(i + vec2(0., 1.), 1.)), seaH(vec3(i + 1., 1.)), f.x), f.y); }`;

// The plants. K: how much of the spring, autumn, winter and snow each kind takes.
const PLANT = BASE + /* glsl */`
  vec3 seaPlant(vec3 c, vec4 K, float id, vec3 p, vec3 dim){
    float l = seaL(c), dl = max(.02, seaL(dim)), t = l / dl;
    c = mix(c, vec3(1.02, 1.16, .50) * l * 1.10, sea.x * K.x * .50);
    vec3 h = id < .30 ? vec3(.93, .62, .15) : id < .58 ? vec3(.88, .43, .11) : id < .82 ? vec3(.68, .27, .12) : vec3(.66, .56, .17);
    h = mix(h, h.rgb * vec3(1.05, 1.22, .95), smoothstep(.35, .75, t)); c = mix(c, h / seaL(h) * dim / dl * l * 1.04, sea.y * K.y);
    c = mix(c, vec3(1.16, .98, .66) * l * .92, sea.w * K.z);
    return mix(c, vec3(.90, .93, .98) * dim * (.55 + .6 * t), sea.z * K.w * smoothstep(.24, .60, t + (seaN(p.xz * 5.) - .5) * .25)); }`;

// Everything outside that has a top: ground, roofs, walls, walks, rocks. Snow keeps off whatever has a roof over it.
export const SEASON_SURF = PLANT + /* glsl */`
  uniform sampler2D seaCover; uniform vec4 seaBox, seaW; uniform vec3 seaSky;      // seaW: wet, cloud, rain, storm
  float seaOpen(vec3 p){ float s = 0.; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -.12 : .12, i == 0 || i == 2 ? -.12 : .12), u = (p.xz + o - seaBox.xy) / seaBox.zw;
    s += u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1. ? 1. : 1. - smoothstep(.18, .40, texture2D(seaCover, vec2(u.x, 1. - u.y)).r - p.y); } return s * .25; }
  vec3 seaSurf(vec3 c, vec3 p, vec3 n, float hard, float soil, vec3 dim, vec3 warm, float sun){
    if (seaW.x > .001 && n.y > .05) {      // rain darkens what it lands on, and the drive and walks shine a little
      float up = smoothstep(.1, .7, n.y) * seaOpen(p) * seaW.x; vec3 v = normalize(cameraPosition - p); c *= 1. - up * mix(.16, .34, hard);
      float pool = smoothstep(.42, .70, seaN(p.xz * .8) * .7 + seaN(p.xz * 3.1) * .3); c = mix(c, seaSky * .92, up * hard * (.10 + .30 * pool) * (.25 + .75 * pow(1. - clamp(v.y, 0., 1.), 2.))); }
    if (sea.x + sea.y + sea.z < .001) return c;
    float open = seaOpen(p), far = length(cameraPosition - p), l = seaL(c), dl = max(.02, seaL(dim));
    if (soil > .01 && n.y > .2) {      // fallen leaves: single leaves close by, their colour further off
      vec2 q = p.xz / .16, i = floor(q), f = fract(q) - .5; float h = seaH(vec3(i, 3.)), a = h * 6.283; f += (vec2(seaH(vec3(i, 5.)), seaH(vec3(i, 7.))) - .5) * .4; f = mat2(cos(a), sin(a), -sin(a), cos(a)) * f;
      float fall = clamp(sea.y, 0., 1.) * open * soil * (1. - hard * .88), drift = smoothstep(.25, .75, seaN(p.xz * .7)), leaf = (1. - smoothstep(.75, 1., length(f * vec2(2.6, 4.2)))) * step(h, .35 + .6 * drift);
      vec3 hue = h < .3 ? vec3(.86, .58, .17) : h < .55 ? vec3(.80, .42, .13) : vec3(.56, .29, .13), av = vec3(.74, .43, .16) * (.8 + .4 * seaN(p.xz * 3.1));
      c = mix(c, mix(hue * leaf * (.55 + .9 * l / dl) + c * (1. - leaf), mix(c, av * (.45 + 1.1 * l / dl), .55 * (.4 + .6 * drift)), smoothstep(9., 26., far)) , fall);
      c = mix(c, c * vec3(.90, 1.10, .82), sea.x * soil * (1. - hard) * .5 * smoothstep(.4, .7, seaN(p.xz * .45))); }
    if (sea.z > .001 && n.y > .05) {
      dim = mix(dim, vec3(dl * 1.25) * vec3(.88, .98, 1.22), .72 * clamp((1. - dim.r) * 1.25, 0., 1.));      // moonlit snow is pale grey-blue, not deep blue
      dim = mix(dim, vec3(seaL(dim)) * vec3(1.04, 1.06, 1.10), seaW.y * .85);      // and under cloud it is plain white-grey
      float w = seaN(p.xz * .55) * .6 + seaN(p.xz * 2.3) * .3 + seaN(p.xz * 9.) * .1, k = smoothstep(.10, .42, n.y + (w - .5) * .3) * open;
      k *= 1. - smoothstep(.72, 1.02, 1. - sea.z + (w - .5) * .55 + hard * .93);      // thin and patchy on the drive and the walks, which get cleared
      vec2 dq = p.xz + 1.6 * (vec2(seaN(p.xz * .37 + 11.), seaN(p.xz * .37 + 23.)) - .5); float dap = mix(1., smoothstep(.22, .74, seaN(dq * .9) * .45 + seaN(dq * 2.7) * .55), soil), lit = sun * dap * (.6 + .4 * n.y);
      vec3 s = mix(mix(vec3(.755, .805, .885), vec3(.875, .890, .915), seaW.y), vec3(.945, .955, .975) * mix(vec3(1.), warm, .13), clamp(lit, 0., 1.)) * dim * (.95 + .10 * seaN(p.xz * 14.) - .05 * seaN(p.xz * 1.7)); s *= mix(.80, 1., smoothstep(.02, .20, l / dl));
      c = mix(c, s, clamp(k, 0., 1.) * .96); }
    return c; }`;

const MAIN = /void\s+main\s*\(\s*(void)?\s*\)\s*\{/;
const wrapF = (src, head, before, after) => src.replace(MAIN, head + "\nvoid seaMain() {") + `\nvoid main() {\n${before}\nseaMain();\n${after}\n}\n`;
const wrapV = (src, world) => src.replace(MAIN, "varying vec3 vSea; varying float vSeaId;\nvoid seaMain() {") + `\nvoid main() {\nseaMain();
  #ifdef USE_INSTANCING
  mat4 seaM = modelMatrix * instanceMatrix;
  #else
  mat4 seaM = modelMatrix;
  #endif
  vSea = ${world ? "(seaM * vec4(position, 1.)).xyz" : "position"}; vSeaId = fract(sin(dot(floor(seaM[3].xz * 10. + .5), vec2(12.9898, 78.233)) * .1) * 4375.85); }\n`;
const V = "varying vec3 vSea; varying float vSeaId; uniform vec3 seaDim;", v4 = k => `vec4(${k.map(x => x.toFixed(3)).join(",")})`;
// spring, autumn, winter brown, snow; leaves: these drop; cell: how big a piece goes at a time, in the plant's own units
const KIND = { oak:{ k:[1, 1, 0, .2], drop:1, cell:5 }, ez:{ k:[1, 1, 0, .2], drop:1, cell:1.6 }, maple:{ k:[.2, .0, 0, .2], drop:1, cell:14, red:1 }, ever:{ k:[.35, 0, .12, .55] }, grass:{ k:[.7, 0, .95, .5], straw:.55 } };

const done = new Set();
function dressMat(m, kind) {
  if (done.has(m)) return; done.add(m);
  if (kind === "rock") {      // a plain shader with its own world place and face direction
    m.uniforms = { ...m.uniforms, ...seaU }; m.fragmentShader = wrapF(m.fragmentShader, SEASON_SURF, "", "vec3 sf = normalize(cross(dFdx(vW), dFdy(vW))); gl_FragColor.rgb = seaSurf(gl_FragColor.rgb, vW, sf, 0., .3, uPDim, vec3(1.08, 1., .88), uPSunAmt);"); m.needsUpdate = true; return; }
  if (kind === "card") {      // the flat far trees: leaves and trunk share one picture
    Object.assign(m.uniforms, seaU);
    m.fragmentShader = m.fragmentShader.replace(MAIN, PLANT + "\nvoid main(){").replace("#include <tonemapping_fragment>", `{ vec3 sp = (inverse(viewMatrix) * vec4(eyeCenter, 1.)).xyz, sh = (inverse(viewMatrix) * vec4(hit, 1.)).xyz; float id = fract(sin(dot(floor(sp.xz * 10. + .5), vec2(12.9898, 78.233)) * .1) * 4375.85);
      if (base.g > base.r * 1.06) { if (sea.w > .001 && seaH(floor(sh * 3.)) < sea.w * 1.02) discard; gl_FragColor.rgb = seaPlant(gl_FragColor.rgb, vec4(1., 1., 0., .2), id, sh, uPDim); } }\n#include <tonemapping_fragment>`); m.needsUpdate = true; return; }
  const K = KIND[kind], ground = kind === "ground", head = (ground ? SEASON_SURF : PLANT) + V;
  const before = K?.drop ? `if (sea.w > .001 && (sea.w > .995 || seaH(floor(vSea * ${K.cell.toFixed(1)})) < sea.w)) discard;` : "";
  const after = ground ? "gl_FragColor.rgb = seaSurf(gl_FragColor.rgb, vSea, vec3(0., 1., 0.), 0., 1., seaDim, vec3(1.08, 1., .88), clamp(seaDim.r * 1.6 - .5, 0., 1.));"
    : (K.red ? "gl_FragColor.rgb = mix(gl_FragColor.rgb, seaL(gl_FragColor.rgb) * vec3(2.1, .55, .30), sea.y * .75);" : "") + `gl_FragColor.rgb = seaPlant(gl_FragColor.rgb, ${v4(K.k)}, vSeaId, vSea, seaDim);` + (K.straw ? ` gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.22, .98, .58) * seaL(gl_FragColor.rgb), sea.y * ${K.straw});` : "");
  const own = { ...seaU, seaDim:paintU.uPDim }, edit = s => { Object.assign(s.uniforms, own); s.fragmentShader = wrapF(s.fragmentShader, head, before, after); s.vertexShader = wrapV(s.vertexShader, ground); };
  if (m.isShaderMaterial) { edit(m); m.needsUpdate = true; return; }
  const prior = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = function (s, r) { prior?.call(this, s, r); edit(s); }; m.customProgramCacheKey = () => key() + "|sea-" + kind; m.needsUpdate = true;
}

const cards = new Set(), pine = new THREE.Color(SPECIES.pine.opts.leaves.tint);
// Finds every plant and loose piece of ground in a group. Runs before its shaders are built, so nothing is built twice.
export function dressSeasons(root) {
  const oaks = new Set((window.__ptt?.sources || []).map(t => t.children.find(c => c.name === "leaf")?.material));
  const walk = (o, bed) => {
    const n = o.name, m = o.material; if (n === "front bed" || n === "side beds" || n === "laurels") bed = n; if (n === "weeping maple") bed = "maple";
    if (o.isMesh && m && !Array.isArray(m)) {
      if (n === "Tree impostor") { cards.add(o); dressMat(m, "card"); }
      else if (n === "boulders") dressMat(m, "rock");
      else if (oaks.has(m)) dressMat(m, "oak");
      else if (n === "grass mounds") dressMat(m, "grass");
      else if (bed === "maple") { if (m.alphaTest) dressMat(m, "maple"); }
      else if (bed) { if (!m.isMeshBasicMaterial) dressMat(m, "ever"); }
      else if (m.isMeshPhongMaterial && m.alphaTest) dressMat(m, m.color.getHex() === pine.getHex() ? "ever" : "ez");
      else if (m.isMeshLambertMaterial && !o.isInstancedMesh && o.geometry.type === "PlaneGeometry") dressMat(m, "ground"); }
    for (const c of o.children) walk(c, bed); };
  walk(root, null);
}

export function buildSeasons({ renderer, scene, node, need, setDate }) {
  let at = 1, day = -1, covered = false, bare = null, L = LOOK[1], laid = 0;
  // The roof map: the highest thing over each spot, drawn once from straight above the first time it is wanted.
  function cover() {
    if (covered) return; covered = true; const [x, z, w, d] = seaU.seaBox.value.toArray(), rt = new THREE.WebGLRenderTarget(1160, 1800, { type:THREE.HalfFloatType, format:THREE.RGBAFormat, minFilter:THREE.NearestFilter, magFilter:THREE.NearestFilter });
    const m = new THREE.ShaderMaterial({ side:THREE.DoubleSide, vertexShader:"varying float vY; void main(){ vec4 p = modelMatrix * vec4(position, 1.); vY = p.y; gl_Position = projectionMatrix * viewMatrix * p; }", fragmentShader:"varying float vY; void main(){ gl_FragColor = vec4(vY, 0., 0., 1.); }" });
    const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, w, 0, -d, .1, 200); cam.position.set(x, 60, z); cam.rotation.x = -Math.PI / 2; cam.updateMatrixWorld();
    for (const [n, o] of Object.entries(node)) { if (!o.geometry || /^(veg|grass|ground|glow)/.test(n)) continue; o.updateWorldMatrix(true, false); const c = new THREE.Mesh(o.geometry, m); c.matrixAutoUpdate = false; c.matrix.copy(o.matrixWorld); c.frustumCulled = false; s.add(c); }
    const was = renderer.getRenderTarget(), col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha();
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(s, cam); renderer.setRenderTarget(was); renderer.setClearColor(col, al); m.dispose(); seaU.seaCover.value = rt.texture;
  }
  // The far trees again without their leaves, made once when winter is first near.
  function bareCards() {
    bare = []; const T = +(new URLSearchParams(location.search).get("tile") ?? 192);
    for (const t of window.__ptt?.sources || []) {
      const leafOff = t.children.map(c => c.name !== "leaf" ? c : { name:"leaf", geometry:c.geometry, material:{ map:c.material.map, normalMap:c.material.normalMap, aoMap:c.material.aoMap, opacity:0 } });
      const r = Math.max(...[...cards].map(c => c.material.uniforms.radius.value)); if (!r) break;
      const a = bakeImpostor(renderer, { children:leafOff, bounds:t.bounds, recipe:t.recipe, paintSurface:t.paintSurface, maps:t.maps }, { grid:5, tile:T }); let used = false;
      for (const c of cards) { const u = c.material.uniforms; if (Math.abs(u.radius.value - a.radius) < 1e-4 && u.center.value.distanceTo(a.center) < 1e-3) { used = true; bare.push({ u, on:a.target.textures, off:[u.pigment.value, u.details.value] }); } }
      if (!used) a.dispose(); }
  }
  const put = () => seaU.sea.value.set(L[0], L[1], Math.max(L[2], laid), L[3]);      // snow that has just fallen, or the season's own
  function set(v) {
    at = Math.max(0, Math.min(3, +v || 0)); const i = Math.min(2, Math.floor(at)), f = at - i; L = LOOK[i].map((a, k) => a + (LOOK[i + 1][k] - a) * f); put();
    if ((L[1] || L[2]) && !covered) cover();
    if (L[3] > .3 && !bare) bareCards();
    for (const b of bare || []) { const k = L[3] > .6 ? b.on : b.off; b.u.pigment.value = k[0]; b.u.details.value = k[1]; }
    const d = Math.round(at); if (d !== day) { day = d; const [mo, dd] = DATES[d]; setDate(new Date(new Date().getFullYear(), mo, dd, 12)); }
    need(); return NAMES[d];
  }
  const far = new THREE.Color();
  return { set, cover, lay(k) { laid = k; put(); }, get value() { return at; }, names:NAMES, name:() => NAMES[Math.round(at)],
    // the wall of far woods seen out of the windows is one flat colour
    tintFar(c, night) { const s = seaU.sea.value, k = 1 - .8 * night; if (s.y) c.lerp(far.setRGB(.42 * k, .27 * k, .13 * k), s.y * .7); if (s.w) c.lerp(far.setRGB(.40 * k, .38 * k, .38 * k), s.w * .8); } };
}
