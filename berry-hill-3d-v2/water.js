// Lake water for the Berry Hill viewer (12-14, Mike: "give it proper lake water").
// One surface laid just over the baked lake: moving ripples, the sky and the wooded shore reflected,
// a sun glint, darker where it's deep. No mirror pass (that would draw the scene twice),
// so it stays cheap on a laptop card. Config in property.json: "water": { "level": -14, "from": 100, "reach": 900 }
//   level: water height (viewer y); from: the shore-side edge (viewer z, the lake runs toward -z); reach: how far out it goes.
import * as THREE from "three";
import { paintU, PANO_GLSL, WATER_PAINT, pano } from "./painted.js";

const VS = `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

// the painted lake in the same olive green as the Original one (Mike 12-19)
const GREEN_PAINT = WATER_PAINT.replace("vec3(.020, .080, .125)", "vec3(.070, .100, .038)").replace("vec3(.055, .190, .225)", "vec3(.215, .260, .100)").replace("vec3(.055, .125, .13)", "vec3(.080, .125, .058)");
const FS = `
uniform float uTime, uWind, uSun, uNight, uFar;
uniform vec3 uSunDir, uSunCol, uSky, uHorizon, uDeep, uShore;
varying vec3 vW;
uniform vec4 seaW; uniform vec3 seaSky;
uniform sampler2D tPano; uniform float uPaint, uPSunAmt; uniform vec3 uPDim, uPSun;
${PANO_GLSL}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// height of the ripples; its slope gives the surface normal
float wave(vec2 p, float t) {
  float h = 0.;
  h += .50 * sin(dot(p, vec2(.62, .28)) * 1.1 + t * 1.3);
  h += .32 * sin(dot(p, vec2(-.35, .71)) * 1.7 + t * 1.7);
  h += .22 * sin(dot(p, vec2(.83, -.45)) * 2.9 + t * 2.3);
  h += .45 * noise(p * 1.6 + vec2(t * .35, t * .2)) + .25 * noise(p * 3.7 - vec2(t * .5, -t * .3)) + .12 * noise(p * 8.3 + t * .8);
  return h;
}
void main() {
  vec3 toEye = cameraPosition - vW; float dist = length(toEye); vec3 V = toEye / dist;
  float fade = 1. - smoothstep(25., 160., dist);                           // far ripples blur out instead of shimmering
  float t = uTime * (.4 + .9 * uWind), e = .06;
  vec2 p = vW.xz * .9;
  float h0 = wave(p, t), hx = wave(p + vec2(e, 0), t), hz = wave(p + vec2(0, e), t);
  float amp = (.035 + .09 * uWind) * fade;
  vec3 N = normalize(vec3(-(hx - h0) / e * amp, 1., -(hz - h0) / e * amp));
  vec3 R = reflect(-V, N);
  // what the water mirrors: the wooded shore low down, then the sky
  float land = smoothstep(-.25, .35, R.z), up = clamp(max(abs(R.y), mix(.035, 0., land)), 0., 1.);      // toward the house the woods stand tall in the water; out on the lake the far shore is only a thin line (12-19)
  vec3 refl = mix(uShore, uHorizon, smoothstep(mix(0., .10, land), mix(.03, .42, land), up));
  refl = mix(refl, uSky, smoothstep(.2, .7, up));
  float fres = .02 + .98 * pow(1. - max(dot(N, V), 0.), 5.);
  vec3 body = uDeep * (.55 + .45 * smoothstep(-1., 1., h0 * .5)) * (1. - .30 * smoothstep(8., 60., dist));           // a little lighter on the crests
  vec3 c = mix(body, refl, clamp(fres * 1.15, 0., 1.));
  float s = pow(max(dot(R, uSunDir), 0.), 220.) * 6. + pow(max(dot(R, uSunDir), 0.), 18.) * .12;
  c += uSunCol * s * uSun * (.35 + .65 * fade);                                 // sun glint on the ripples
  c = mix(c, mix(uHorizon, uSky, smoothstep(uFar * .5, uFar, dist)), smoothstep(uFar * .2, uFar, dist));      // into the haze, then the sky itself: no hard edge
  gl_FragColor = vec4(c, 1.);
${GREEN_PAINT}
  if (seaW.y > .001) {      // under cloud the lake turns grey, and rain pricks it with small rings
    float l = dot(gl_FragColor.rgb, vec3(.3, .59, .11)), gz = pow(1. - clamp(V.y, 0., 1.), 2.); gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(mix(gl_FragColor.rgb, vec3(l), .55), seaSky * (.86 + .10 * h0), .12 + .62 * gz), seaW.y);
    if (seaW.z > .001) { float s = 0.; for (int i = 0; i < 2; i++) { vec2 q = vW.xz / (.55 + .5 * float(i)) + float(i) * 7.3, c2 = floor(q); float h = hash(c2), n = uTime * 1.5 + h * 9., k = fract(n); vec2 o = vec2(hash(c2 + floor(n)), hash(c2 + floor(n) + 31.)) * .5 - .25; float r = length(fract(q) - .5 - o); s += smoothstep(.05, .0, abs(r - k * .24)) * (1. - k) * step(hash(c2 + floor(n) + 5.), .35 + .5 * seaW.z); }
      gl_FragColor.rgb += seaSky * .30 * s * smoothstep(60., 12., dist); } }
}`;

export function buildWater(cfg, seaU) {
  const level = cfg.level ?? -14, from = cfg.from ?? 100, reach = cfg.reach ?? 900;
  const geo = new THREE.PlaneGeometry(reach * 2, reach + from, 1, 1).rotateX(-Math.PI / 2);
  geo.translate(0, 0, from - (reach + from) / 2);
  const u = { seaW:seaU.seaW, seaSky:seaU.seaSky, tPano:{ value:pano }, uPaint:paintU.uPaint, uPDim:paintU.uPDim, uPSun:paintU.uPSun, uPSunAmt:paintU.uPSunAmt, uCloud:paintU.uCloud,
    uTime:{ value:0 }, uWind:{ value:.45 }, uSun:{ value:1 }, uNight:{ value:0 }, uFar:{ value:Math.min(reach, cfg.haze ?? 330) },      // the viewer stops drawing at 400 m: be gone into the sky colour before then
    uSunDir:{ value:new THREE.Vector3(-.45, .6, -.65).normalize() }, uSunCol:{ value:new THREE.Color(1, .95, .85) },
    uSky:{ value:new THREE.Color() }, uHorizon:{ value:new THREE.Color() }, uDeep:{ value:new THREE.Color() }, uShore:{ value:new THREE.Color() },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader:VS, fragmentShader:FS, uniforms:u, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-4 });
  const mesh = new THREE.Mesh(geo, mat); mesh.position.y = level + .03; mesh.name = "water"; mesh.frustumCulled = false;
  const box = new THREE.Box3(new THREE.Vector3(-reach, level - 1, -reach), new THREE.Vector3(reach, level + 1, from));
  const dayDeep = new THREE.Color(.43, .465, .24), nightDeep = new THREE.Color(.012, .018, .03);       // the olive green of Mike's dock photos (12-19)
  const dayShore = new THREE.Color(.1, .14, .08), nightShore = new THREE.Color(.008, .01, .014);
  return {
    root:mesh, box,
    // sky: the background colour; sunDir: toward the sun; sun 0..1; night 0..1; wind 0..1
    light(sky, sunDir, sunCol, sun, night, wind) {
      u.uSky.value.copy(sky); u.uHorizon.value.copy(sky).lerp(new THREE.Color(.85, .87, .86), .25 * (1 - night)).multiplyScalar(1 - .35 * night);
      u.uHorizon.value.lerp(new THREE.Color(.075, .095, .14), .85 * night);      // at night the open water still holds a little sky glow, so the lake reads past the dark shore
      u.uDeep.value.copy(dayDeep).lerp(nightDeep, night).multiplyScalar(.6 + .4 * sun);
      u.uShore.value.copy(dayShore).lerp(nightShore, night);
      if (sunDir) u.uSunDir.value.copy(sunDir).normalize();
      u.uSunCol.value.copy(sunCol); u.uSun.value = sun * (1 - night); u.uNight.value = night; u.uWind.value = wind;
    },
    tick(seconds) { u.uTime.value = seconds; },
  };
}
