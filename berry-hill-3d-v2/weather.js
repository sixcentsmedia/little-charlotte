// The weather (Mike 12-31: "add the weather too"), the five kinds he named on 12-24. Sunny is the viewer exactly as it was: every amount is 0 there.
// Rain and snow fall round the camera and stop at whatever is above a spot (the roof map in season.js), so the rooms and porches stay dry.
import * as THREE from "three";

import { buildWeatherSound } from "./weather-sound.js?v=5";

export const WEATHER = ["Sunny", "Overcast", "Light rain", "Thunderstorm", "Snow"];
const KIND = [      // cloud, rain, snow falling, storm
  [0, 0, 0, 0], [1, 0, 0, 0], [1, .45, 0, 0], [1, 1, 0, 1], [1, 0, 1, 0]];

// Clouds over the painted sky. The hills stay, softened by the mist.
export const CLOUD_VARS = "uniform vec4 seaW; uniform vec3 seaSky; uniform vec4 uBolt; float wxH(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float wxN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wxH(i), wxH(i + vec2(1., 0.)), f.x), mix(wxH(i + vec2(0., 1.)), wxH(i + 1.), f.x), f.y); } float wxJ(float x, float s){ float i = floor(x), f = x - i; return mix(wxH(vec2(i, s)), wxH(vec2(i + 1., s)), f) - .5; }\n";      // wxJ: straight runs between sharp corners
export const CLOUD_PAINT = /* glsl */`
  if (seaW.y > .001) {
    float a = atan(d.x, d.z), e = asin(clamp(d.y, -1., 1.)) * 57.2958, r = 4.6 + 1.5 * sin(a * 5. + 1.) + .8 * sin(a * 13.) + .25 * sin(a * 41.);
    vec2 p = d.xz / (max(d.y, 0.) + .22) * 1.5 + uCloud * vec2(.012, .007); float f = 0., k = .5; for (int i = 0; i < 5; i++) { f += k * wxN(p); p = p * 2.03 + 7.1; k *= .5; }
    vec3 c = seaSky * mix(.74 - .16 * uBolt.w, 1.10, smoothstep(.28, .68, f)); c = mix(seaSky, c, smoothstep(0., .28, d.y));
    float sky = smoothstep(-.12, .12, e - r);
    if (uBolt.y > .001) {      // the flash lights the cloud round it, and a thin crooked line runs down to the hills
      float x = a - uBolt.x; x -= 6.28318 * floor(x / 6.28318 + .5);
      c += vec3(.42, .46, .58) * uBolt.y * exp(-x * x * 5.) * (.45 + .9 * f);
      float w = wxJ(e * .19, floor(uBolt.z)) * .16 + wxJ(e * .62, floor(uBolt.z) + 9.) * .055 + wxJ(e * 1.9, floor(uBolt.z) + 17.) * .016, g = abs(x - w) * cos(e / 57.2958), n = smoothstep(34., 26., e);
      c += (vec3(1.) * smoothstep(.0032, .0010, g) + vec3(.55, .62, .85) * .5 * exp(-g * 70.)) * n * uBolt.y; }
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(mix(gl_FragColor.rgb, seaSky, .62), c, sky), seaW.y); }`;

const VERT = /* glsl */`
  attribute vec4 seed; uniform float uT, uAmt, uLake; uniform vec3 uC; uniform vec4 seaBox; uniform sampler2D seaCover; varying float vA; varying vec2 vU;
  float top(vec2 p){ vec2 u = (p - seaBox.xy) / seaBox.zw; if (any(greaterThan(abs(u - .5), vec2(.499)))) return -99.; vec4 t = texture2D(seaCover, vec2(u.x, 1. - u.y)); return t.a < .5 ? -99. : t.r; }`;
const AWAY = " { gl_Position = vec4(2., 2., 2., 1.); return; }";
const RAIN = /* glsl */`void main(){ vU = position.xy; vec3 S = vec3(44., 26., 44.), v = vec3(1.3, -(11. + 4. * seed.w), .7), p = seed.xyz * S + v * uT, k = uC - S * .5; p = mod(p - k, S) + k;
  vec3 d = normalize(v), e = p - cameraPosition; float r = length(e); vec3 side = normalize(cross(d, e)); float w = max(.0036, r * .00085);
  vA = smoothstep(1.4, 4., r) * (1. - smoothstep(15., 22., r)) * (.35 + .65 * seed.w); if (fract(seed.w * 7.31) > uAmt || p.y < top(p.xz) + .05 || p.y < uLake)${AWAY}
  p += side * position.x * w + d * (position.y - 1.) * (.42 + .4 * seed.w); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const SNOW = /* glsl */`void main(){ vU = position.xy; vec3 S = vec3(40., 22., 40.); float f = .8 + .7 * seed.w; vec3 p = seed.xyz * S + vec3(.45, -f, .25) * uT; p.xz += vec2(sin(uT * (.5 + seed.w) + seed.x * 40.), cos(uT * (.4 + seed.y * .6) + seed.z * 40.)) * .35; vec3 k = uC - S * .5; p = mod(p - k, S) + k;
  float r = distance(p, cameraPosition), w = max(.014 + .016 * fract(seed.w * 7.), r * .0015); vA = smoothstep(1.6, 4., r) * (1. - smoothstep(14., 20., r)); if (fract(seed.w * 7.31) > uAmt || p.y < top(p.xz) + .03 || p.y < uLake)${AWAY}
  vec4 q = viewMatrix * vec4(p, 1.); q.xy += vec2(position.x, position.y * 2. - 1.) * w; gl_Position = projectionMatrix * q; }`;
const RINGS = /* glsl */`void main(){ float life = .45 + .35 * seed.w, n = uT / life + seed.z * 9., i = floor(n), f = fract(n); vec2 h = fract(sin(vec2(i * 12.99 + seed.x * 311.7, i * 78.23 + seed.y * 183.3)) * 43758.5), p = mod(h * 26. - (uC.xz - 13.), 26.) + uC.xz - 13.; float y = top(p); vU = vec2(position.x, position.y * 2. - 1.);
  float r = distance(vec3(p.x, y, p.y), cameraPosition); vA = (1. - f) * (1. - smoothstep(8., 13., r)); if (y < -90. || fract(seed.w * 7.31) > uAmt)${AWAY}
  vec2 o = vU * (.015 + .075 * f); gl_Position = projectionMatrix * viewMatrix * vec4(p.x + o.x, y + .02, p.y + o.y, 1.); }`;

export function buildWeather({ scene, camera, seaU, seasons, wind, sky, lake, calm, need, applyLight, audio, hear, inside }) {
  const U = { uT:{ value:0 }, uC:{ value:new THREE.Vector3() }, uCol:{ value:new THREE.Color(1, 1, 1) }, uLake:{ value:lake }, seaBox:seaU.seaBox, seaCover:seaU.seaCover };
  const mesh = (count, name, vert, frag) => {
    const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(count * 4); let q = 71; for (let i = 0; i < a.length; i++) a[i] = (q = q * 16807 % 2147483647) / 2147483647;
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute("seed", new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = count;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent:true, depthWrite:false, side:THREE.DoubleSide, uniforms:{ ...U, uAmt:{ value:0 } }, vertexShader:VERT + vert, fragmentShader:"uniform vec3 uCol; varying float vA; varying vec2 vU; void main(){ float a; " + frag + " gl_FragColor = vec4(uCol, a * vA); }" }));
    m.name = name; m.frustumCulled = false; m.visible = false; m.renderOrder = 6; m.raycast = () => {}; scene.add(m); return m; };
  const rain = mesh(15000, "rain", RAIN, "a = (1. - vU.x * vU.x) * smoothstep(0., .35, vU.y) * smoothstep(1., .8, vU.y) * .55;");
  const snow = mesh(22000, "snowfall", SNOW, "a = smoothstep(1., .25, length(vec2(vU.x, vU.y * 2. - 1.))) * .92;");
  const rings = mesh(1500, "rain rings", RINGS, "float d = length(vU); a = smoothstep(.55, .8, d) * smoothstep(1., .85, d) * .6;");
  const now = [0, 0, 0, 0], bolt = sky.uBolt.value; let kind = 0, laid = 0, wet = 0, next = 0, hit = -1, breeze = 0;
  const flash = () => { if (hit < 0) return 0; const p = (c, w) => Math.exp(-((hit - c) ** 2) / w); return Math.min(1, .7 * p(.06, .002) + p(.30, .012)); };      // two soft pulses, never a strobe
  const sound = buildWeatherSound({ audio, hear, inside }); let quiet = 6;
  setInterval(() => { sound.level(now[1], now[3]); if (calm && kind === 3 && (quiet -= .25) < 0) { quiet = 8 + Math.random() * 9; sound.strike(); } }, 250);      // with reduced motion there is no flash, but the thunder still rolls
  function show() { const [cloud, r, s, storm] = now; seaU.seaW.value.set(wet, cloud, r, storm); rain.visible = rings.visible = r > .001; snow.visible = s > .001; rain.material.uniforms.uAmt.value = rings.material.uniforms.uAmt.value = r; snow.material.uniforms.uAmt.value = s; }
  return { sound,
    set(k) { kind = Math.max(0, Math.min(4, +k || 0)); if (kind > 1) seasons.cover(); next = 2.5; need(); return WEATHER[kind]; },
    get value() { return kind; }, names:WEATHER, get amounts() { return { now:[...now], laid, wet, flash:flash() }; },
    key:() => kind || now[0] > .01 ? "|w" + kind + Math.round(now[0] * 2) : "",      // the room reflections are taken again under a different sky
    awake:() => !calm && (kind > 1 || now[1] + now[2] > .001), get cloud() { return now[0]; },
    tint(scene, surround) { if (now[0] > .001) { scene.background.lerp(seaU.seaSky.value, now[0]); surround.fog.color.copy(scene.background); } },      // the sky seen from inside the rooms
    // called by the light: what the clouds do to the sun, the sky and the colours of the day
    shade({ light, paintU, night, el, scene }) {
      const [c, , , storm] = now, f = flash(); bolt.y = f; bolt.w = storm; if (c < .001) return;
      const day = 1 - night, dim = 1 - storm * (.06 + .12 * day), S = seaU.seaSky.value;
      const low = Math.min(1, Math.max(0, (el + 6) / 14)), g = .30 + .70 * low; S.setRGB(.045, .055, .085).lerp(new THREE.Color(.70 * g, .735 * g, .775 * g), day).multiplyScalar(1 - storm * .28);
      light.sunAmt.value *= 1 - .94 * c; paintU.uPSunAmt.value *= 1 - .70 * c;
      light.skyCol.value.lerp(new THREE.Vector3(.93, .98, 1.05).multiplyScalar(1 - .6 * night), c * .75);
      light.skyAmt.value *= (1 + c * (.24 * day - .04 * night)) * dim; light.skyAmt.value += f * (.35 + .9 * night);
      paintU.uPDim.value.multiply(new THREE.Vector3(1 - .20 * c * (.3 + .7 * day), 1 - .15 * c * (.3 + .7 * day), 1 - .07 * c)).multiplyScalar(dim).addScalar(f * (.18 + .30 * night));
      scene.background.lerp(S, c);
      U.uCol.value.setRGB(.86, .92, 1).lerp(new THREE.Color(.97, .98, 1), now[2]).multiplyScalar(.30 + .70 * day * (.4 + .6 * low));
    },
    tick(dt) {
      const to = KIND[kind]; let moved = false;
      for (let i = 0; i < 4; i++) if (now[i] !== to[i]) { const st = calm ? 1 : dt / (i === 0 ? 2 : 2.6); now[i] = now[i] < to[i] ? Math.min(to[i], now[i] + st) : Math.max(to[i], now[i] - st); moved = true; }
      const L = calm ? +(kind === 4) : kind === 4 ? Math.min(1, laid + dt / 14) : Math.max(0, laid - dt / (now[1] > 0 ? 4 : 7)); if (L !== laid) { laid = L; seasons.lay(laid * laid * (3 - 2 * laid)); need(); }      // it settles slowly, and melts when it stops
      const W = kind === 2 ? .7 : kind === 3 ? 1 : 0, w = calm ? W : wet < W ? Math.min(W, wet + dt / 5) : Math.max(W, wet - dt / 9); if (w !== wet) { wet = w; moved = true; }
      const b = kind === 3 ? 1 : 0; if (b !== breeze && wind.strength.value >= .449) { breeze = b; wind.strength.value = b ? .95 : .45; } else if (!wind.strength.value) breeze = 0;      // the trees toss in the storm, unless he switched the sway off
      if (hit >= 0) { hit += dt; if (hit > .9) hit = -1; moved = true; }
      else if (now[3] > .8 && !calm && (next -= dt) < 0) { hit = 0; sound.strike(); next = 7 + Math.random() * 9; const v = camera.getWorldDirection(new THREE.Vector3()); bolt.x = Math.atan2(v.x, v.z) + (Math.random() - .5) * .9; bolt.z = Math.random() * 90; moved = true; }
      if (moved) { show(); applyLight(); need(); }
      if (now[1] + now[2] > .001) { if (!calm) U.uT.value += dt; camera.getWorldDirection(U.uC.value).multiplyScalar(9).add(camera.position); }
    } };
}
