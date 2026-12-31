// The painted look: the same house, lit and coloured like an oil painting of an evening at the lake (Mike 12-18).
// Everything here is switched by one number, uPaint: 0 is the original viewer, 1 is the painting.
// It eases to 0 when the camera goes into a room, so the rooms keep their own look for now.
import * as THREE from "three";

// A picture the server drops under load is asked for again, so no tree loses its bark or leaves
{ const was = THREE.ImageLoader.prototype.load; THREE.ImageLoader.prototype.load = function (url, ok, prog, bad, n = 0) { return was.call(this, url, ok, prog, e => { if (n < 4) setTimeout(() => this.load(url, ok, prog, bad, n + 1), 250 * (n + 1)); else bad?.(e); }); }; }
{ const was = window.fetch.bind(window); window.fetch = async (url, o) => { for (let n = 0; ; n++) try { return await was(url, o); } catch (e) { if (n > 3 || o?.signal?.aborted) throw e; await new Promise(r => setTimeout(r, 250 * (n + 1))); } }; }      // data files too: a dropped materials file turns the walls back to blobs
const waits = [];
const load = (name, repeat) => { let ok; waits.push(new Promise(r => { ok = r; })); const t = new THREE.TextureLoader().load(`assets/${name}`, () => { ok(); onLoad(); }, undefined, () => { console.warn("did not load", name); ok(); }); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
let onLoad = () => {};
export const whenLoaded = f => { onLoad = f; };

export const paintU = {
  uPaint:{ value:1 }, uPDim:{ value:new THREE.Vector3(1, 1, 1) }, uPSun:{ value:new THREE.Vector3(-.62, .42, -.66).normalize() }, uPSunAmt:{ value:1 }, uOpen:{ value:0 },
  tStroke:{ value:load("painted/strokes.png", true) }, tStone:{ value:load("detail/stone-wall.jpg", true) }, tRooms:{ value:load("painted/rooms.jpg", true) }, tKinds:{ value:null },
};
export const pano = load("painted/sky_pano.jpg"); pano.wrapS = THREE.RepeatWrapping;
export const dabs = load("painted/leaves.png", true); paintU.tDabs = { value:dabs };

export const paintReady = Promise.all(waits);

// Brush strokes that stay put on a surface but keep about the same size on screen at any distance.
export const PAINT_GLSL = /* glsl */`
  uniform float uPaint, uPSunAmt, uOpen; uniform vec3 uPDim, uPSun; uniform sampler2D tStroke;
  vec2 strokeAt(vec3 p, vec3 n, float big){
    vec3 a = abs(n); vec2 q = a.y > max(a.x, a.z) ? p.xz : a.x > a.z ? p.zy : p.xy;
    float l = log2(max(.02, length(cameraPosition - p) * .16 * big) * (1. + 1.6 * (1. - smoothstep(2., 16., length(cameraPosition - p))))), f = floor(l), s = exp2(f);
    return mix(texture2D(tStroke, q / s).rg, texture2D(tStroke, q / (s * 2.) + .37).rg, smoothstep(.25, .75, l - f)) - .5; }
  float pHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float pNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(pHash(i), pHash(i + vec2(1, 0)), f.x), mix(pHash(i + vec2(0, 1)), pHash(i + vec2(1, 1)), f.x), f.y); }
  float pNoise3(vec3 p){ return (pNoise(p.xy + p.z * .7) + pNoise(p.yz * 1.1 + 7.3 + p.x * .6) + pNoise(p.zx * .9 + 3.1)) / 3.; }
  // blue-green shade, olive, then warm evening gold
  vec3 leafRamp(float t){
    vec3 c = mix(vec3(.050, .128, .140), vec3(.095, .225, .170), smoothstep(0., .3, t));
    c = mix(c, vec3(.245, .350, .130), smoothstep(.28, .52, t)); c = mix(c, vec3(.53, .50, .18), smoothstep(.5, .74, t));
    return mix(c, vec3(.88, .75, .40), smoothstep(.74, 1., t)); }
  // The Original look: spring greens and grey bark from the listing photos
  const vec3 SUN_N = vec3(-.35, .76, -.55);
  vec3 leafNat(float t){ vec3 c = mix(vec3(.085, .145, .050), vec3(.200, .310, .085), smoothstep(0., .36, t)); c = mix(c, vec3(.400, .520, .150), smoothstep(.32, .66, t)); return mix(c, vec3(.700, .760, .330), smoothstep(.64, 1., t)); }
  float gStroke = 1.;
  vec3 paintOver(vec3 c, vec3 p, vec3 n, float big){
    vec2 st = strokeAt(p, n, big) * gStroke; float L = dot(c, vec3(.3, .55, .15));
    c = mix(vec3(L), c, 1.08);
    float sh = clamp(1. - L * 2.7, 0., 1.);
    c += sh * vec3(.030, .062, .088) * uPDim;                    // shade goes blue-green, never black
    float near = smoothstep(2., 16., length(cameraPosition - p)); c *= 1. + st.x * mix(.14, .60, near); c += st.x * .05 * vec3(1., .6, .2) * smoothstep(.2, .6, L);
    return clamp(c * (1. + st.y * mix(.03, .13, near)), 0., 1.); }`;

const leafMats = [];
// Trees: light falls on the crown as one big mass, the way a painter blocks it in, not leaf by leaf.
// No leaf or twig is drawn inside the house: under the roof and within the outer walls (Mike 12-31). Uses the point's
// real place, wind included, so a branch can still brush the roof from outside.
const KEEP_OUT = /* glsl */`
  bool inHouse(vec3 p){
    if (abs(p.x) > 4.95 || p.z < -5.5 || p.z > 4.6 || p.y < -2.9) return false;
    float front = 4.61 + (2.98 - p.z) * .823, back = abs(p.x) < 3.82 ? 7.23 + (p.z + .4) * .306 : 7.6 + p.z * .82;
    return p.y < min(front, back) - .06; }`;
export function paintTree(shader, mat, treeH, leaves) {
  Object.assign(shader.uniforms, paintU);
  if (leaves) { const was = shader.uniforms.map; leafMats.push({ mat, real:mat.map }); if (was && paintU.uPaint.value > .5) mat.map = dabs; }
  shader.vertexShader = shader.vertexShader.replace("void main() {", "varying vec3 vPN, vPW; varying float vPR;\nvoid main() {")
    .replace("#include <begin_vertex>", `#include <begin_vertex>
      { vec3 pc = position - vec3(0., (uTreeH * .64), 0.); vPR = length(pc * vec3(1., .8, 1.)) / (uTreeH * .36);
        ${leaves ? "vec3 pn = pc * vec3(1., 1.25, 1.);" : "vec3 pn = normal;"}
        vec4 pw = vec4(position, 1.);
        #ifdef USE_INSTANCING
        pw = instanceMatrix * pw; pn = mat3(instanceMatrix) * pn;
        #endif
        vPW = (modelMatrix * pw).xyz; vPN = normalize(mat3(modelMatrix) * pn); }`);
  shader.fragmentShader = shader.fragmentShader.replace("void main() {", PAINT_GLSL + KEEP_OUT + "\nvarying vec3 vPN, vPW; varying float vPR;\nvoid main() {\nif (inHouse(cameraPosition - vViewPosition * mat3(viewMatrix))) discard;")
    .replace("if (uTone > .5) gl_FragColor.rgb = treeTone(gl_FragColor.rgb);", `if (uTone > .5) gl_FragColor.rgb = treeTone(gl_FragColor.rgb);
      if (uPaint < .999) { vec3 pn = normalize(vPN), nc; float nl = dot(pn, SUN_N), dd = length(cameraPosition - vPW);
        ${leaves ? `float tx = dot(diffuseColor.rgb, vec3(.33)) / max(.05, dot(diffuse, vec3(.33))), t = .56 + nl * .24 + (pNoise3(vPW * .8) - .5) * .80 + (pNoise3(vPW * 3.4) - .5) * .50 + (clamp(tx, .40, 1.1) - .62) * .55 - .16 * (1. - smoothstep(.35, .95, vPR));
        nc = leafNat(clamp(t, 0., 1.)); float warm = smoothstep(1.1, 2., diffuse.r / max(diffuse.g, .01)); nc = mix(nc, nc.grb * vec3(1.1, .5, .62), warm * .85);` : `
        float ba = atan(pn.z, pn.x), rg = pNoise(vec2(ba * 5.5, vPW.y * 1.7)) * .5 + pNoise(vec2(ba * 15., vPW.y * 5.2)) * .5, t = clamp(.42 + nl * .34 + (rg - .5) * 1.1 * (1. - smoothstep(14., 60., dd)), 0., 1.);
        nc = mix(vec3(.15, .125, .10), vec3(.40, .355, .30), smoothstep(.1, .55, t)); nc = mix(nc, vec3(.66, .61, .53), smoothstep(.5, 1., t));`}
        nc = mix(nc, vec3(.46, .56, .46), smoothstep(45., 200., dd) * .42); gl_FragColor.rgb = nc * uPDim; }
      if (uPaint > .001) { vec3 pn = normalize(vPN), pc; float nl = dot(pn, uPSun);
        ${leaves ? `
        float tx = dot(diffuseColor.rgb, vec3(.33)) / max(.05, dot(diffuse, vec3(.33)));
        float clump = pNoise3(vPW * .75) - .5, fine = pNoise3(vPW * 2.6) - .5;
        float t = .50 + nl * .34 * uPSunAmt + clump * .85 + fine * .28 + (tx - .72) * 1.05 - .16 * (1. - smoothstep(.35, .95, vPR)) + pn.y * .07;
        vec3 toC = normalize(cameraPosition - vPW); float back = pow(clamp(dot(-toC, uPSun), 0., 1.), 3.) * smoothstep(.6, 1., vPR) * uPSunAmt;
        pc = leafRamp(clamp(t + back * .16, 0., 1.)); pc = mix(pc, vec3(.80, .78, .24) * (.55 + tx * .55), back * .5);      // low sun coming through the leaves
        float warm = smoothstep(1.1, 2., diffuse.r / max(diffuse.g, .01)); pc = mix(pc, pc.grb * vec3(1.35, .62, .6), warm * .8);      // the red maple
        ` : `
        vec2 st = strokeAt(vPW, pn, .8); float ba = atan(pn.z, pn.x), dd = length(cameraPosition - vPW), rg = pNoise(vec2(ba * 5.5, vPW.y * 1.7)) * .6 + pNoise(vec2(ba * 13., vPW.y * 4.2)) * .4; float t = clamp(.36 + nl * .46 * uPSunAmt + st.x * .30 + (rg - .5) * .95 * (1. - smoothstep(14., 60., dd)), 0., 1.);
        pc = mix(vec3(.085, .105, .135), vec3(.27, .19, .155), smoothstep(.1, .5, t)); pc = mix(pc, vec3(.74, .50, .33), smoothstep(.5, 1., t));`}
        float hz = smoothstep(45., 190., length(cameraPosition - vPW)); pc = mix(pc, vec3(.27, .39, .42), hz * .55);      // far trees go soft and blue
        gl_FragColor.rgb = mix(gl_FragColor.rgb, pc * uPDim, uPaint); }`);
}
export function swapLeaves(on) { for (const l of leafMats) l.mat.map = on ? dabs : l.real; }

// Sky: the painted panorama, with soft blue hills on the horizon. Dims through dusk into the page's own night.
export const SKY_VARS = "uniform sampler2D tPano; uniform float uSkyPaint, uNightP; uniform vec3 uPDim;";
// uCloud is the wind's clock: the clouds creep across and slowly change shape, starting exactly where the loading picture has them (Mike 12-18)
export const PANO_GLSL = /* glsl */`
  uniform float uCloud;
  vec3 panoAt(vec3 d){
    float e = asin(clamp(d.y, -1., 1.)) * 57.2958, u = .54 - atan(d.x, d.z) / 6.28318; float ca = atan(d.x, d.z), p1 = ca * 9. + e * .21, p2 = ca * 14. - e * .33 + 2.; vec2 cw = vec2(sin(p1 + uCloud * .060) - sin(p1) + .6 * (sin(p2 - uCloud * .085) - sin(p2)), .9 * (sin(p2 + uCloud * .050 + 1.) - sin(p2 + 1.)));
    u += uCloud * .00036 + cw.x * .0016; vec2 uv = vec2(u, clamp((e + 1.5) / 66. + cw.y * .0075, 0., .97));
    vec2 gx = vec2(dFdx(d.x), dFdy(d.x)), gz = vec2(dFdx(d.z), dFdy(d.z)); float r = max(.02, length(d.xz)); float g = (length(gx) + length(gz)) / r / 6.28318;
    vec3 c = textureGrad(tPano, uv, vec2(g * .6, 0.), vec2(0., g * 2.5)).rgb;
    c = mix(c, pow(c, vec3(.62)) * vec3(1.02, .98, .93), smoothstep(.24, .5, c.r));      // the lit cloud, a little brighter
    return mix(c, vec3(.055, .30, .37), smoothstep(48., 66., e)); }`;
export const SKY_PAINT = /* glsl */`
  if (uSkyPaint > .001) {
    vec3 pc = panoAt(d); float a = atan(d.x, d.z), e = asin(clamp(d.y, -1., 1.)) * 57.2958;
    float r1 = 4.6 + 1.5 * sin(a * 5. + 1.) + .8 * sin(a * 13.) + .25 * sin(a * 41.), r2 = 2.6 + .9 * sin(a * 7. + 4.) + .5 * sin(a * 19. + 2.) + .22 * sin(a * 67.) + .12 * sin(a * 171.);
    pc = mix(vec3(.33, .43, .50), pc, smoothstep(-.12, .12, e - r1)); pc = mix(vec3(.125, .215, .225), pc, smoothstep(-.08, .08, e - r2));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(pc * uPDim, gl_FragColor.rgb, uNightP * .72), uSkyPaint); }`;

// Water: deep evening blue with the painted sky broken up in the ripples.
export const WATER_PAINT = /* glsl */`
  if (uPaint > .001) {
    vec2 wp = vW.xz; float wt = uTime * (.35 + .8 * uWind), far2 = 1. - smoothstep(20., 170., dist), wx = 0., wz = 0.;
    for (int i = 0; i < 5; i++) { float fi = float(i), an = .55 + fi * 1.9 * .37, fr = 2.6 * pow(1.66, fi); vec2 dr = vec2(sin(an) * .45, cos(an * .7)); float ph = dot(wp, dr) * fr + wt * (1.1 + fi * .5) + noise(wp * .55 * (1. + fi * .5) + fi * 7.) * 4.5; float sl = cos(ph) * (.060 - .007 * fi); wx += sl * dr.x; wz += sl * dr.y; }
    vec3 N2 = normalize(vec3(wx * mix(.25, 1., far2), 1., wz * mix(.25, 1., far2))), R2 = reflect(-V, N2); R2.y = abs(R2.y) + .02; R2 = normalize(R2);
    vec3 rp = panoAt(R2); float hill = 1. - smoothstep(.10, .24, R2.y); rp = mix(rp, vec3(.055, .125, .13), hill * .85);
    float F = clamp(.07 + .9 * pow(1. - max(dot(N2, V), 0.), 3.2), 0., .78);
    vec3 pc = mix(mix(vec3(.020, .080, .125), vec3(.055, .190, .225), smoothstep(-.14, .16, wz + wx * .5)), rp, F);
    pc += vec3(1., .80, .50) * smoothstep(.965, .995, dot(R2, uPSun)) * uPSunAmt * .7;
    gl_FragColor.rgb = mix(c, pc * uPDim, uPaint); }`;

// Finishing pass: gathers the picture into flat dabs that follow its edges, then a little paint relief on top.
const FIN = /* glsl */`
  precision highp float; uniform sampler2D tPic, tStroke; uniform vec2 px; uniform float amt, rad; varying vec2 vUv;
  float lm(vec2 o){ return dot(texture2D(tPic, vUv + o * px).rgb, vec3(.3, .59, .11)); }
  void main(){
    vec3 src = texture2D(tPic, vUv).rgb; if (amt < .002) { gl_FragColor = vec4(src, 1.); return; }
    float a = lm(vec2(-2, -2)), b = lm(vec2(0, -2)), c = lm(vec2(2, -2)), d = lm(vec2(-2, 0)), e = lm(vec2(2, 0)), f = lm(vec2(-2, 2)), g = lm(vec2(0, 2)), h = lm(vec2(2, 2));
    vec2 gr = vec2(c + 2. * e + h - a - 2. * d - f, f + 2. * g + h - a - 2. * b - c); float gl = length(gr);
    vec2 t = gl > .02 ? vec2(-gr.y, gr.x) / gl : vec2(.94, .34), n = vec2(-t.y, t.x);      // along the edge, or the hand's own slant where there is none
    vec3 best = src; float bv = 1e9; vec3 sum = vec3(0.); float ws = 0.;
    for (int q = 0; q < 4; q++) {
      vec2 s = vec2(q == 0 || q == 3 ? 1. : -1., q < 2 ? 1. : -1.); vec3 m = vec3(0.), v = vec3(0.);
      for (int i = 0; i < 4; i++) for (int j = 0; j < 3; j++) { vec2 o = (t * s.x * float(i) * 1.55 + n * s.y * float(j) * .95) * rad; vec3 k = texture2D(tPic, vUv + o * px).rgb; m += k; v += k * k; }
      m /= 12.; v = abs(v / 12. - m * m); float w = 1. / (1. + pow((v.r + v.g + v.b) * 900., 3.)); sum += m * w; ws += w; }
    vec3 o = sum / max(ws, 1e-5);
    o = mix(o, src, .48);      // keep half the real detail under the paint (Mike 12-21: Painted was too soft)
    { vec3 nb = (texture2D(tPic, vUv + vec2(px.x, 0.)).rgb + texture2D(tPic, vUv - vec2(px.x, 0.)).rgb + texture2D(tPic, vUv + vec2(0., px.y)).rgb + texture2D(tPic, vUv - vec2(0., px.y)).rgb) * .25; o += clamp(src - nb, -.12, .12) * 1.1; }      // light sharpen, like the camera's Sharpness
    vec3 far = (texture2D(tPic, vUv + n * 5. * px).rgb + texture2D(tPic, vUv - n * 5. * px).rgb) * .5; o += (o - far) * .10;
    float L = dot(o, vec3(.3, .59, .11)); o = mix(o, o * o * (3. - 2. * o), .16); o = mix(vec3(L), o, 1.05);
    vec2 w = texture2D(tStroke, gl_FragCoord.xy / 900.).rg - .5; o *= 1. + w.y * .028;
    vec2 q = vUv - .5; o *= 1. - dot(q, q) * .22;
    gl_FragColor = vec4(mix(src, clamp(o, 0., 1.), amt), 1.); }`;
export function makeFinish(renderer) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { samples:4, colorSpace:THREE.NoColorSpace }), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), size = new THREE.Vector2();
  const mat = new THREE.ShaderMaterial({ depthTest:false, depthWrite:false, uniforms:{ tPic:{ value:rt.texture }, tStroke:paintU.tStroke, px:{ value:new THREE.Vector2() }, amt:{ value:1 }, rad:{ value:1 } },
    vertexShader:"varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader:FIN });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; const sc = new THREE.Scene(); sc.add(quad);
  return {
    mat,
    draw(amt, paintScene) {
      if (amt < .002) { paintScene(); return; }
      renderer.getDrawingBufferSize(size); if (rt.width !== size.x || rt.height !== size.y) rt.setSize(size.x, size.y);
      renderer.setRenderTarget(rt); renderer.clear(); paintScene(); renderer.setRenderTarget(null);
      mat.uniforms.px.value.set(1 / size.x, 1 / size.y); mat.uniforms.amt.value = amt; mat.uniforms.rad.value = Math.min(1, Math.max(.8, size.y / 1000));      // the smear stays small on big screens
      renderer.render(sc, cam);
    },
  };
}

// The boulders on the bank below the patio: a broad lit face, a shaded face, cool light in the dark side.
export async function buildRocks() {
  const b = await (await fetch("assets/painted/boulders.bin")).arrayBuffer(), [nv, ni] = new Uint32Array(b, 0, 2), g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(b, 8, nv * 3), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(b, 8 + nv * 12, ni), 1)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms:paintU, vertexShader:"varying vec3 vW, vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader:"precision highp float; varying vec3 vW, vN;" + PAINT_GLSL + `void main(){
      vec3 f = normalize(cross(dFdx(vW), dFdy(vW))), n = normalize(mix(normalize(vN), f * sign(dot(f, vN)), .28) + (vec3(pNoise3(vW * 2.2), pNoise3(vW * 2.2 + 4.), pNoise3(vW * 2.2 + 8.)) - .5) * .7); vec2 st = strokeAt(vW, n, .9);
      float t = dot(n, uPSun) * uPSunAmt + st.x * .55, tone = pNoise3(vW * .55);
      vec3 base = mix(vec3(.40, .375, .33), vec3(.33, .345, .34), smoothstep(.35, .65, tone)); base *= .86 + .28 * pNoise3(vW * 3.1); base = mix(base, vec3(.50, .51, .45), smoothstep(.60, .70, pNoise3(vW * 4.7 + 2.)) * .55);      // lichen
      vec3 cn = base * mix(vec3(.50, .52, .54), vec3(1.42, 1.34, 1.18), smoothstep(-.15, .75, dot(n, SUN_N))) * (.74 + .52 * pNoise3(vW * 15.)) * (.86 + .28 * pNoise3(vW * 41.)); cn = mix(cn, vec3(.24, .30, .15), smoothstep(.56, .70, pNoise3(vW * 1.3 + 5.)) * smoothstep(.1, .7, n.y) * .45) * (.5 + .5 * smoothstep(-.6, .5, n.y));
      vec3 c = base * mix(vec3(.30, .40, .50), vec3(.62, .62, .62), smoothstep(-.35, .2, t)); c = mix(c, base * vec3(1.50, 1.30, 1.02), smoothstep(.2, .55, t));
      c = mix(c, vec3(.16, .25, .15), smoothstep(.56, .68, pNoise3(vW * 1.3 + 5.)) * smoothstep(.1, .7, n.y) * .6);      // moss on top
      c *= (1. + st.y * .16) * (.55 + .45 * smoothstep(-.6, .5, n.y)); float nd = clamp((1. - uPDim.x) * 1.25, 0., 1.); c = mix(c, vec3(dot(c, vec3(.3, .59, .11))) * vec3(.98, 1., .96), nd * .8); gl_FragColor = vec4(mix(cn, c, uPaint) * mix(uPDim, vec3(.40, .42, .42), nd), 1.); }` }));      // after dark they keep pace with the ground
  m.name = "boulders"; m.raycast = () => {}; return m;
}

// What each outside surface is really made of, read from the Blender project: one number per triangle, in the model's own order.
export const tags = Promise.all([fetch("assets/painted/materials.json?v=6").then(r => r.json()), fetch("assets/painted/materials.bin?v=7").then(r => r.arrayBuffer())]).catch(() => null);
// The rooms: every inside triangle, plus a small table of what each material looks like in the listing photos (Mike 12-19)
const roomTags = Promise.all([fetch("assets/painted/rooms.json?v=5").then(r => r.json()), fetch("assets/painted/rooms.bin?v=5").then(r => r.arrayBuffer())]).catch(() => null);
export async function tagRooms(node) {
  const t = await roomTags; if (!t) return; const K = t[0].kinds, d = new Float32Array(64 * 2 * 4); K.forEach((k, i) => { d.set(k.slice(0, 4), i * 4); d.set(k.slice(4, 8), (64 + i) * 4); });
  const x = new THREE.DataTexture(d, 64, 2, THREE.RGBAFormat, THREE.FloatType); x.needsUpdate = true; paintU.tKinds.value = x; await tagMaterials(node, [t[0].parts, t[1]]);
}
export async function tagMaterials(node, given) {
  const t = given || await tags; if (!t) return; const [J, B] = t, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (const [name, e] of Object.entries(J)) {
    const o = node[name], g = o?.geometry; if (!g?.index || g.index.count !== e.n * 3) { console.warn("no material tags for", name); continue; }
    const ids = e.w === 2 ? new Uint16Array(B, e.at, e.n) : new Uint8Array(B, e.at, e.n), I = g.index.array.slice(), n = g.attributes.position.count, mid = new Float32Array(n).fill(-1), extra = [], twin = new Map();
    o.updateWorldMatrix(true, false); c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(g.attributes.position, I[k]).applyMatrix4(o.matrixWorld)); c.multiplyScalar(1 / 3);
    if (c.distanceTo(v.fromArray(e.chk[0])) > .05) { console.warn("material order differs in", name); continue; }
    for (let i = 0; i < I.length; i++) { const a = I[i], id = ids[(i / 3) | 0]; if (mid[a] === -1) mid[a] = id; else if (mid[a] !== id) { const key = a * 1024 + id; let b = twin.get(key); if (b === undefined) { b = n + extra.length; extra.push([a, id]); twin.set(key, b); } I[i] = b; } }      // a corner shared by two materials is split
    const ng = new THREE.BufferGeometry();
    for (const [k, at] of Object.entries(g.attributes)) { const s = at.itemSize, A = new at.array.constructor((n + extra.length) * s); for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) A[i * s + j] = at.array[at.isInterleavedBufferAttribute ? i * at.data.stride + at.offset + j : i * s + j]; extra.forEach(([a], q) => { for (let j = 0; j < s; j++) A[(n + q) * s + j] = A[a * s + j]; }); ng.setAttribute(k, new THREE.BufferAttribute(A, s, at.normalized)); }
    const M = new Float32Array(n + extra.length); M.set(mid); extra.forEach(([, id], q) => { M[n + q] = id; }); ng.setAttribute("aMid", new THREE.BufferAttribute(M, 1)); ng.setIndex(new THREE.BufferAttribute(n + extra.length > 65535 ? Uint32Array.from(I) : I, 1)); o.geometry = ng;
  }
}

// Boards, shingles, stone and planks at their real sizes. Lines soften and fade once they are finer than the screen can draw.
export const MAT_GLSL = /* glsl */`
  varying float vMid; float gAmp = 1.;
  uniform sampler2D tDabs;
  // Fallen leaves and ivy: two layers of leaf shapes, each turned its own way
  vec2 leafAt(vec2 p, float s){ vec2 a = p / s, b = mat2(.62, .78, -.78, .62) * p / s * 1.13 + .41; vec4 A = texture2D(tDabs, a), B = texture2D(tDabs, b); float ka = smoothstep(.3, .6, A.a), kb = smoothstep(.3, .6, B.a); return vec2(mix(mix(.42, B.r, kb), A.r, ka), max(ka, kb)); }
  vec3 groundPaint(vec3 p, vec3 n, float ivy, float dist){
    if (abs(n.y) < .6) p = abs(n.x) > abs(n.z) ? vec3(p.z, 0., p.y * 1.2) : vec3(p.x, 0., p.y * 1.2);      // steep bank: draw on the face, not down through it
    float near = 1. - smoothstep(10., 38., dist), nl = 1. - smoothstep(4., 20., dist); vec2 l1 = leafAt(p.xz, 1.05), l2 = leafAt(p.xz + 3.7, .40); float h = pNoise(p.xz * 5.3), big = pNoise(p.xz * .9 + 4.);
    vec3 litter = mix(vec3(.335, .250, .180), vec3(.455, .360, .262), big) * (.55 + .60 * pNoise(p.xz * 2.3));
    litter *= mix(1., mix(.62, .58 + l2.x * .85, l2.y), nl); litter = mix(litter, litter * mix(vec3(1.14, .88, .68), vec3(1.08, 1.06, .94), h), .45 * nl);
    vec3 green = vec3(.12, .225, .12) * (.45 + .9 * pNoise(p.xz * 3.1)); green = mix(green, mix(vec3(.030, .075, .062), mix(vec3(.075, .175, .085), vec3(.255, .34, .12), smoothstep(.55, .95, l1.x + (h - .5) * .3)), l1.y), near * .92);
    return mix(litter, green, ivy); }
  float mLum(vec3 v){ return dot(v, vec3(.3, .59, .11)); }
  vec3 toHue(vec3 c, vec3 t, float k){ return mix(c, mLum(c) * t / mLum(t), k); }
  float mLine(float f, float w, float px){ return (1. - smoothstep(w, w + px * 1.3, f)) * clamp(w * 2.4 / px, 0., 1.); }
  const vec3 STONE_PAINT = vec3(1.12, .90, .62), FLAG_PAINT = vec3(.80, .66, .52);      // painted look: fieldstone, and the front porch's flagstone (tan and rust in front-of-house-1, -5, -6) (Mike 12-20)
  vec3 flag(vec3 c, vec2 p, float px){
    vec2 q = p * vec2(1.25, 1.45) + (vec2(pNoise(p * 2.1), pNoise(p * 2.1 + 5.)) - .5) * .35, g = floor(q), id = g; float d1 = 9., d2 = 9.; vec2 r1 = vec2(0.), r2 = vec2(0.);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = g + vec2(i, j), r = o + .5 + (vec2(pHash(o), pHash(o + 17.3)) - .5) * .85 - q; float d = dot(r, r); if (d < d1) { d2 = d1; r2 = r1; d1 = d; r1 = r; id = o; } else if (d < d2) { d2 = d; r2 = r; } }
    float e = dot(.5 * (r1 + r2), normalize(r2 - r1)), h = pHash(id + 3.7), L = mLum(c);
    vec3 t = h < .36 ? vec3(.90, .80, .64) : h < .56 ? vec3(.74, .71, .63) : h < .70 ? vec3(.86, .53, .30) : h < .9 ? vec3(.84, .69, .50) : vec3(.50, .48, .47); { float vn = pNoise(p * 2.6 + h * 40.) * .6 + pNoise(p * 7.3 + h * 17.) * .4; t = mix(t, vec3(.80, .50, .29), smoothstep(.56, .74, vn) * .55); t = mix(t, vec3(.93, .87, .74), smoothstep(.52, .30, vn) * .45); }
    float k = 1. - smoothstep(.12, .45, px); c = mix(c, L * t * (.80 + .36 * pHash(id + 9.1)) * (.92 + .16 * pNoise(p * 7.)), .85);
    c = mix(c, L * vec3(1.02, .90, .70), mLine(e, .020, px * 1.3) * k * .85); return c * (uPaint < .001 ? vec3(.64, .565, .47) : p.y > 4.5 && p.x > -6. && p.x < .7 ? FLAG_PAINT : vec3(.60)) * (1. - (uPaint < .001 ? .0 : .38) * mLine(abs(e - .042), .014, px * 1.3) * k); }
  // With uPaint at 0 (the Original look) stone, wood, frames and flagstone keep this sharp detail in natural colours, matched to the listing photos (Mike 12-18)
  vec3 matDetail(vec3 c, vec3 n){
    float m = floor(vMid + .5), up = abs(n.y); if (m < .5) { if (uPaint < .001 && vW.x > 8.6 && vW.x < 17.8 && vW.z > 9. && vW.z < 17.2 && vW.y > -.4 && vW.y < 1.1 && c.r > c.b * 3.2) c = toHue(c, vec3(.62, .46, .30), .75) * .92; return c; } if (uPaint < .001 && m == 13.) return c; vec3 c0 = c;
    float a = abs(n.x) > abs(n.z) ? vW.z : vW.x, y = vW.y, px = max(length(vec2(dFdx(a), dFdy(a))), length(vec2(dFdx(y), dFdy(y)))), w = (pNoise(vec2(a * 2.3, y * 3.1)) - .5) * .010;      // w: the line is drawn by hand
    if (m == 1.) {      // lap siding
      const float H = .140; float t = (y + w) / H, r = floor(t), f = fract(t) * H, k = 1. - smoothstep(.30, .75, px / H), b = a / 3.7 + pHash(vec2(r, 3.)) * 5., j = fract(b) * 3.7;
      c = toHue(c, vec3(.60, .365, .25), .72); c *= 1. + (pHash(vec2(r, floor(b))) - .5) * .34 * k; c *= 1. - .56 * mLine(H - f, .012, px) * k; c *= 1. + .26 * mLine(f, .013, px) * k; c *= 1. - .4 * mLine(min(j, 3.7 - j), .003, px) * k;
      c *= 1. + (pNoise(vec2(a * 1.7, y * 46.)) - .5) * .26 * (1. - smoothstep(.004, .016, px)); gAmp = .55; if (uPaint < .001) c = toHue(c, vec3(.52, .33, .235), .6) * .92; }
    else if (m == 2.) {      // cedar shingles
      const float H = .190; float r0 = floor(y / H), k = 1. - smoothstep(.30, .75, px / H), cell = floor(a / .155 + pHash(vec2(r0, 1.)) * 9.), drop = (pHash(vec2(cell, r0)) - .5) * .030, t = (y + drop) / H, r = floor(t), f = fract(t) * H;
      float s = a / .155 + pHash(vec2(r, 1.)) * 9.; cell = floor(s); float j = fract(s) * .155;
      c = toHue(c, vec3(.52, .295, .24), .74); c *= 1. + (pHash(vec2(cell, r) + 4.) - .5) * .52 * k; c *= 1. - .62 * mLine(H - f, .015, px) * k; c *= 1. + .2 * mLine(f, .012, px) * k; c *= 1. - .6 * mLine(min(j, .155 - j), .005, px) * k;
      c *= 1. + (pNoise(vec2(a * 60., y * 3.)) - .5) * .22 * (1. - smoothstep(.004, .014, px)); gAmp = .5; }
    else if (m == 3. || m == 19.) {      // board and batten
      const float W = .290; float f = fract((a + w * .5) / W) * W, k = 1. - smoothstep(.35, .9, px / W), b = floor(a / W);
      c = m == 3. ? toHue(c, vec3(.56, .32, .25), .74) : toHue(c, vec3(.70, .76, .68), .6); c *= 1. + (pHash(vec2(b, 7.)) - .5) * .24 * k;
      c *= 1. + .20 * smoothstep(.0, .006 + px, f) * (1. - smoothstep(.052, .052 + px, f)) * k; c *= 1. - .55 * mLine(abs(f - .060), .009, px) * k; c *= 1. - .25 * mLine(f, .004, px) * k; c *= 1. + (pNoise(vec2(a * 70., y * 1.6)) - .5) * .22 * (1. - smoothstep(.004, .014, px)); gAmp = .5; }
    else if (m == 4.) {      // mortared fieldstone, colours from the listing photo
      if (up > .72) { c = toHue(c, vec3(.62, .54, .42), .7); } else { vec2 uv = vec2(a / 5.0, y / 1.95); vec3 s = texture2D(tStone, uv).rgb, av = max(vec3(.05), textureLod(tStone, vec2(.5), 10.).rgb); float L = mLum(c), sl = mLum(s), h = mLum(texture2D(tStone, uv + vec2(-.0022, .0045)).rgb);
        c = uPaint < .001 ? L * vec3(1.30, .90, .56) * pow(s / av, vec3(1.45, 1.5, 1.6)) * .86 : L * STONE_PAINT * pow(s / av, vec3(1.35)) * 1.02; c *= 1. + clamp((sl - h) * (uPaint < .001 ? .45 : 1.3), -.35, .45) * (1. - smoothstep(.01, .05, px)); }      // each stone lit on its top edge
      if (vW.z < -7.7 && vW.y < -1.9) c = mix(vec3(mLum(c)), c, .5) * vec3(.64, .53, .40); gAmp = .5; }      // (the front porch piers keep the same tan fieldstone as the wall below the siding: front-of-house-1, -6) (Mike 12-20)
    else if (m == 5.) {      // weathered architectural shingles
      const float H = .145; float s0 = y / max(.25, sqrt(max(0., 1. - n.y * n.y))), t = (s0 + w) / H, r = floor(t), f = fract(t) * H, k = 1. - smoothstep(.35, .95, px / H), s = a / .30 + pHash(vec2(r, 2.)) * 7., cell = floor(s), j = fract(s) * .30;
      c = toHue(c, uPaint < .001 ? vec3(.56, .43, .355) : vec3(.50, .435, .385), .80); float q = pHash(vec2(cell, r) + 8.); c *= 1. + (q - .5) * .50 * k; c *= mix(vec3(1.), mix(vec3(1.08, .96, .84), vec3(.92, .98, 1.08), pHash(vec2(cell, r) + 21.)), .7 * k);
      c *= 1. - .50 * mLine(H - f, .012, px) * k; c *= 1. - .40 * mLine(min(j, .30 - j), .006, px) * step(.35, q) * k; gAmp = .6; }
    else if (m == 6.) { c = toHue(c, vec3(.47, .43, .40), .75) * .88; gAmp = .32; }      // standing-seam metal
    else if (m == 7. && up < .5 && vW.z > 5.8 && vW.z < 7.) { float L = clamp(mLum(c), .0, .20); c = L * vec3(.98, .78, .54) * (.75 + .5 * pNoise(vec2(a * 5., y * 24.))) * (vW.y < -.135 ? .5 : 1.); gAmp = .3; }      // the broken edge of the flagstone
    else if (m == 7. && up > .5) { if (vW.z > 2.5 && vW.y > -.3) c *= 1.75; c = flag(c, vW.xz, max(length(vec2(dFdx(vW.x), dFdy(vW.x))), length(vec2(dFdx(vW.z), dFdy(vW.z))))); gAmp = .45; }
    else if (m == 8. && vW.y > -.4 && vW.y < .3) {      // the upper porch: smooth boards painted dark green-grey, running out from the house (porch-3, porch-5) (Mike 12-20)
      const float W = .140; float z = up > .5 ? vW.x : y, pz = length(vec2(dFdx(z), dFdy(z))), f = fract(z / W) * W, b = floor(z / W), k = 1. - smoothstep(.25, .7, pz / W), L = mLum(c); c = vec3(.47, .555, .45) * L * .98;
      c *= 1. + (pHash(vec2(b, 5.)) - .5) * .07 * k; c *= 1. - .50 * mLine(min(f, W - f), .0022, pz) * k; c *= 1. + (pNoise(vec2(z * 40., vW.z * 2.)) - .5) * .06 * (1. - smoothstep(.004, .014, pz)); gAmp = .12; }
    else if (m == 8. || m == 9. || m == 21.) {      // decking, dock boards, ceiling boards
      float W = m == 21. ? .095 : .142, z = up > .5 ? vW.z : y, pz = length(vec2(dFdx(z), dFdy(z))), f = fract((z + w * .4) / W) * W, b = floor(z / W), k = 1. - smoothstep(.30, .8, pz / W), run = vW.x / 4.2 + pHash(vec2(b, 5.)) * 3., j = fract(run) * 4.2;
      c = m == 8. ? toHue(c, vec3(.64, .61, .54), .8) : m == 9. ? toHue(c, vec3(.60, .43, .29), .7) : c; c *= 1. + (pHash(vec2(b, floor(run))) - .5) * (m == 9. ? .42 : .20) * k; c *= 1. - .62 * mLine(min(f, W - f), .004, pz) * k; c *= 1. - .4 * mLine(min(j, 4.2 - j), .004, pz) * k * step(.5, up);
      c *= 1. + (pNoise(vec2(vW.x * 2.2, z * 70.)) - .5) * .28 * (1. - smoothstep(.004, .014, pz)); gAmp = .42; }
    else if (m == 51. || m == 54. && vW.x > -5.74) { c = m == 51. ? vec3(.30, .285, .27) * mLum(c) * .42 : vec3(.36, .27, .21) * mLum(c) * .72; gAmp = .1; }      // black metal posts, dark top rail
    else if (m == 52.) { c = vec3(.47, .35, .30) * mLum(c) * 1.45; gAmp = .08; }      // brown painted downspouts
    else if (m == 53.) { c = toHue(c, vec3(.50, .285, .20), .75) * .74; c *= 1. + (pNoise(vec2(vW.z * 1.6, y * 40.)) - .5) * .26 * (1. - smoothstep(.008, .03, px)); gAmp = .4; }      // rafters
    else if (m == 55. || m == 23. && vW.y < -.6 && vW.z < -5.3 && vW.z > -6.) { c = vec3(.40, .455, .42) * mLum(c) * .95; gAmp = .12; }      // the doors downstairs are dark green-grey
    else if (m == 10. || m == 54.) { c = toHue(c, vec3(.56, .335, .215), .66); c *= 1. + (pNoise(vec2(a * 34., y * 1.3)) - .5) * .34 * step(up, .5) * (1. - smoothstep(.008, .03, px)); gAmp = .5; }      // cedar posts and beams: long grain
    else if (m == 11. || m == 22.) { c = toHue(c, vec3(.40, .245, .19), .7) * .92; gAmp = .4; }
    else if (m == 12.) { float s = a / .62 + .3, j = fract(s) * .62; if (up > .5) { vec2 q = vW.xz; j = min(abs(fract(q.x / .62) - .0), 1.) * .62; } c = toHue(c, vec3(.64, .50, .33), .85) * .74; c *= 1. + (pHash(vec2(floor(s), 2.)) - .5) * .3; c *= .8 + .4 * pNoise(vW.xz * 9. + y * 20.); c *= 1. - .42 * mLine(min(j, .62 - j), .007, px); gAmp = .6; }
    else if (m == 13. && up > .5) { vec2 q = vW.xz; float px2 = length(vec2(dFdx(q.x), dFdy(q.x))), j = min(abs(fract(q.x / 3.05) - .5), abs(fract(q.y / 3.05) - .5)); c = toHue(c, vec3(.50, .53, .56), .7) * .56; c *= 1. + (pNoise(q * .9) - .5) * .22; c *= 1. - .45 * mLine(min(j, 1.) * 3.05, .012, px2); gAmp = .45; }
    else if (m == 25.) { float z = vW.z, pz = length(vec2(dFdx(z), dFdy(z))), f = fract(z / .135) * .135, b = floor(z / .135); c = toHue(c, vec3(.60, .54, .46), .8) * (1. + (pHash(vec2(b, 3.)) - .5) * .22); c *= 1. - .5 * mLine(min(f, .135 - f), .004, pz); c *= 1. + (pNoise(vec2(vW.x * 2.4, z * 60.)) - .5) * .24 * (1. - smoothstep(.004, .016, pz)); gAmp = .4; }      // boards under the porch
    else if (m == 16.) { c = toHue(c, vec3(.80, .74, .62), .55); gAmp = .22; }
    else if (m == 15.) { c = toHue(c, vec3(.30, .28, .26), .6) * .8; gAmp = .3; }
    else if (m == 18.) { c = toHue(c, vec3(.64, .45, .29), .6); gAmp = .4; }
    else if (m == 20.) gAmp = .18;
    else if (m == 23.) { c = toHue(c, vec3(.34, .33, .29), .72) * .62; gAmp = .25; }      // dark bronze window and door frames
    if (uPaint < .001 && (m == 1. || m == 2. || m == 3. || m == 10. || m == 11. || m == 22.)) c *= vec3(1.42, 1.28, 1.12); return mix(c0, c, uPaint < .001 ? 1. : uPaint); }`;

// Rooms: the light stays the baked one, the surfaces are cut from the listing photos: real pine boards, oak planks, cabinet oak and slate (rooms.jpg).
export const ROOM_GLSL = /* glsl */`
  varying float vMid; uniform sampler2D tRooms, tKinds;
  float mLum(vec3 v){ return dot(v, vec3(.3, .59, .11)); }
  float mLine(float f, float w, float px){ return (1. - smoothstep(w, w + px * 1.3, f)) * clamp(w * 2.4 / px, 0., 1.); }
  vec4 kindA(){ return texelFetch(tKinds, ivec2(int(floor(vMid + .5)) / 4, 0), 0); }
  // one strip of the photo, never reading into its neighbour; run: metres along the board, f: 0..1 across it
  vec3 strip(float row, float run, float f, float len){ vec2 g = vec2(run / len, f * 90. / 2048.); return textureGrad(tRooms, vec2(g.x, 1. - (row * 96. + 3. + f * 90.) / 2048.), vec2(dFdx(run), 0.) / len, vec2(0., fwidth(f) * 90. / 2048.)).rgb * 2.; }
  vec3 boards(vec3 c, float t, float run, float W, float first, float count, float len, float gap, float vary){
    float pt = fwidth(t), b = floor(t / W), f = fract(t / W), k = 1. - smoothstep(.35, .95, pt / W), joint = run / (len * 1.4) + pHash(vec2(b, 5.)) * 7., piece = floor(joint), h = pHash(vec2(b, piece)), row = first + floor(h * count * .999);
    float go = run + pHash(vec2(b + 3., piece)) * len; if (pHash(vec2(b + 9., piece)) > .5) f = 1. - f;
    vec3 s = strip(row, go, f, len); c *= mix(vec3(1.), pow(s, vec3(1.8)), k); c *= 1. + (pHash(vec2(b, piece + 11.)) - .5) * vary * k; c *= mix(vec3(1.), mix(vec3(1.07, .95, .80), vec3(.95, 1.04, 1.16), pHash(vec2(b, piece + 23.))), k);
    float e = fract(t / W) * W, j = fract(joint) * len * 1.4; c *= 1. - .62 * mLine(min(e, W - e), gap, pt) * k; c *= 1. - .5 * mLine(min(j, len * 1.4 - j), gap * .7, fwidth(run)) * k; return c; }
  vec3 roomDetail(vec3 c, vec3 n, float amb){
    float id = floor(vMid + .5); if (id < 4.) return c; int m = int(id) / 4; float ax = id - float(m) * 4.; vec4 A = texelFetch(tKinds, ivec2(m, 0), 0), B = texelFetch(tKinds, ivec2(m, 1), 0); float kind = A.w, W = B.x;
    vec3 an = abs(n); bool flat_ = an.y > .7; float a = an.x > an.z ? vW.z : vW.x, L; if (B.y > .01) c = max(c, A.rgb * amb * B.w); L = mLum(c); c = mix(c, L * A.rgb / max(mLum(A.rgb), .001), B.y) * B.w;
    vec2 p = flat_ ? vW.xz : vec2(a, vW.y); float px = max(fwidth(p.x), fwidth(p.y));
    if (kind < 1.5) { float up = smoothstep(.2, .25, an.y), t = an.y > .2 ? vW.z / max(.35, an.y) : vW.y; float run = an.y > .2 ? vW.x : a; c = B.z > 7. ? boards(c, t, run, W, B.z, 4., 2.2, .0014, .30) : boards(c, t, run, W, 0., 8., an.y > .2 ? 2.6 : 3.1, .0024, .28); }      // pine walls and ceilings, oak floor
    else if (kind < 2.5) c = flat_ ? c : boards(c, a, vW.y, W, 0., 8., 3.4, .0026, .26);      // upright pine downstairs
    else if (kind < 3.5) {      // furniture, cabinets, beams: grain along the piece
      float run = ax < .5 ? vW.x : ax < 1.5 ? vW.y : vW.z, t = ax < .5 ? (an.y > an.z ? vW.z : vW.y) : ax < 1.5 ? (an.x > an.z ? vW.z : vW.x) : (an.y > an.x ? vW.x : vW.y); float b = floor(t / W + .37), f = fract(t / W + .37), k = 1. - smoothstep(.2, .7, fwidth(t) / W);
      vec3 s = strip(B.z + floor(pHash(vec2(b, 2.)) * 3.999), run + pHash(vec2(b, 4.)) * 3., f, B.z > 11. ? 1.3 : 2.); c *= mix(vec3(1.), pow(s, vec3(.9)), k); c *= .94 + .12 * pNoise(vec2(run * 1.1, t * 5.)); }
    else if (kind < 4.5) {      // slate tile, half-step rows
      vec2 q = vW.xz / W; float r = floor(q.y); q.x += .5 * mod(r, 2.); vec2 id2 = vec2(floor(q.x), r), f = fract(q), o = vec2(pHash(id2), pHash(id2 + 7.)); float pt = max(fwidth(vW.x), fwidth(vW.z)); vec2 g = vec2(fwidth(vW.x), fwidth(vW.z)) / 1.5;
      vec2 uv = o.x > .5 ? f : 1. - f; uv = vec2(mod(uv.x * .5 + o.x, 1.), .008 + uv.y * .115 + o.y * .115); vec3 s = textureGrad(tRooms, uv, vec2(g.x, 0.), vec2(0., g.y * .25)).rgb * 2.; c *= pow(s, vec3(1.6)) * (.86 + .28 * o.y); vec2 e = min(f, 1. - f) * W; c = mix(c, L * B.w * vec3(1.45, 1.20, .92), .9 * mLine(min(e.x, e.y), .0028, pt)); }
    else if (kind < 5.5) {      // corrugated tin
      float rib = vW.x / .068, pr = fwidth(rib), sh = floor(vW.x / W), k = 1. - smoothstep(.3, .9, pr), st = pNoise(vec2(vW.x * 26., vW.z * .9)), cl = pNoise(vec2(vW.x * 1.9 + sh * 3., vW.z * .75)), ru = smoothstep(.60, .80, pNoise(vec2(vW.x * 2.3 + sh * 5., vW.z * 1.3 + 4.)) * .7 + pNoise(vW.xz * 9.) * .3);
      c *= (.80 + .34 * st) * (.82 + .34 * cl) * (.94 + .12 * pHash(vec2(sh, 2.))) * (1. + .20 * sin(rib * 6.2832) * k); c = mix(c, mLum(c) * vec3(1.30, .84, .52), ru * .65); float e = fract(vW.x / W) * W; c *= 1. - .45 * mLine(e, .004, fwidth(vW.x)); }
    else if (kind < 6.5) { vec2 q = p / W; float k = 1. - smoothstep(.25, .8, px / W); c *= 1. + (sin(q.x * 6.2832) * sin(q.y * 6.2832)) * .13 * k; c *= .90 + .20 * pNoise(p / (W * 3.)) * (1. - smoothstep(.5, 2., px / W)) + .05; }      // woven cloth
    else if (kind < 7.5) c *= (.84 + .32 * pNoise3(vW * 7.)) * (.94 + .12 * pNoise3(vW * 60.));      // leather, worn unevenly
    else if (kind < 8.5) { float k = 1. - smoothstep(.4, 1.5, px / W); c *= 1. + ((pNoise3(vW / W) - .5) * 1.9 * k + (pNoise3(vW / (W * 4.)) - .5) * .8); }      // speckled stone
    else if (kind < 9.5) { if (!flat_) { vec2 uv = vec2(a / 3.2, vW.y / 1.25); vec3 s = texture2D(tStone, uv).rgb, av = max(vec3(.05), textureLod(tStone, vec2(.5), 10.).rgb); c *= pow(s / av, vec3(1.5)); } }
    else if (kind < 10.5) { if (!flat_) { float H = W * .62, r = floor(vW.y / H), s = a / (W * 2.) + .5 * mod(r, 2.); vec2 f = vec2(fract(s) * W * 2., fract(vW.y / H) * H); c *= .82 + .36 * pHash(vec2(floor(s), r)); c *= .9 + .2 * pNoise(p * 40.); c *= 1. - .4 * mLine(min(min(f.x, W * 2. - f.x), min(f.y, H - f.y)), .003, px); } }
    else if (kind < 11.5) { vec2 q = p / W, i = floor(q), f = fract(q); float o = mod(i.x + i.y, 2.), k = 1. - smoothstep(.25, .8, px / W), h = o > .5 ? abs(f.x - .5) : abs(f.y - .5); c *= 1. + (.30 - h * 1.3) * k; }      // wicker
    else if (kind > 12.5 && kind < 13.5) { float k = 1. - smoothstep(.25, .8, px / W); c *= 1. + sin(p.x / W * 6.2832) * .10 * k + sin(p.y / W * 6.2832) * .10 * k; }
    else if (kind > 13.5) c *= .94 + .12 * pNoise(vec2(p.y * 300., p.x * 3.)) * (1. - smoothstep(.002, .006, px));
    return c; }`;
