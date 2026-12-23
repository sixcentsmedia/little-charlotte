// Fires that burn: a wood fire in the fireplace (sooty firebox, logs, coals, flames behind the black mesh screen),
// smoke curling out of the chimney, and the patio fire pit with its own fire and smoke.
// Everything is drawn lit-from-within, so it reads the same by day and glows at night.
import * as THREE from "three";

const time = { value:0 };
let night = 0;

// ---------- pictures painted once on a canvas ----------
function canvasTex(w, h, paint) { const c = document.createElement("canvas"); c.width = w; c.height = h; paint(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const puffTex = canvasTex(128, 128, (g, w) => {      // one soft smoke puff, a little lumpy
  for (let i = 0; i < 9; i++) { const x = 64 + Math.cos(i * 2.4) * 18 * (i % 3) / 2, y = 64 + Math.sin(i * 2.4) * 18 * (i % 3) / 2, r = g.createRadialGradient(x, y, 0, x, y, 40);
    r.addColorStop(0, "rgba(255,255,255,.6)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, w, w); }
});
const glowTex = canvasTex(128, 128, (g, w) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,170,80,.9)"); r.addColorStop(.3, "rgba(255,130,50,.3)"); r.addColorStop(1, "rgba(255,110,40,0)"); g.fillStyle = r; g.fillRect(0, 0, w, w); });
const sootTex = canvasTex(256, 256, (g, w, h) => {      // dark firebrick, blacker toward the top where the smoke goes
  g.fillStyle = "#2a2522"; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? -24 : 0; x < w; x += 48) { const k = 30 + Math.random() * 22 | 0; g.fillStyle = `rgb(${k + 12},${k + 6},${k})`; g.fillRect(x + 1, y + 1, 46, 14); }
  const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, "rgba(0,0,0,.9)"); s.addColorStop(.6, "rgba(0,0,0,.35)"); s.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = s; g.fillRect(0, 0, w, h);
});

// ---------- flames: crossed cards with a moving fire picture, added on as light ----------
const FLAME_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }";
const FLAME_FS = `uniform float uTime, uSeed, uGain; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * n(p); p *= 2.03; a *= .5; } return s; }
  void main(){
    vec2 uv = vUv; float x = (uv.x - .5) * 2.;
    float tongues = fbm(vec2(uv.x * 4. + uSeed, uv.y * 2.4 - uTime * 1.7));
    float body = (1. - uv.y) * (1. - smoothstep(0., 1., abs(x) * (.85 + uv.y * 1.6)));
    float f = smoothstep(0., .5, body * 1.7 - tongues * .95 - uv.y * .3);
    vec3 c = mix(vec3(.9, .18, .02), vec3(1., .62, .2), smoothstep(.15, .7, f));
    c = mix(c, vec3(1., .92, .7), smoothstep(.75, 1., f));
    gl_FragColor = vec4(c * f * uGain, 1.);
  }`;
const COAL_FS = `uniform float uTime, uGain; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  void main(){
    float r = length(vUv - .5) * 2., heat = n(vUv * 14. + uTime * .15) * .7 + n(vUv * 37. - uTime * .3) * .3;
    float glow = smoothstep(.45, .9, heat) * (1. - smoothstep(.55, 1., r)) * (.75 + .25 * sin(uTime * 3. + heat * 9.));
    vec3 c = mix(vec3(.05, .035, .03), vec3(1., .35, .06), glow);
    gl_FragColor = vec4(c * mix(1., uGain, glow), 1. - smoothstep(.85, 1., r));
  }`;
function flameCards(w, hgt, n, seed) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const m = new THREE.ShaderMaterial({ vertexShader:FLAME_VS, fragmentShader:FLAME_FS, uniforms:{ uTime:time, uSeed:{ value:seed + i * 3.7 }, uGain:{ value:1.5 } },
      transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide });
    const card = new THREE.Mesh(new THREE.PlaneGeometry(w * (.7 + .3 * ((i * 7) % 3) / 2), hgt * (.75 + .25 * (i % 2))).translate(0, hgt / 2, 0), m);
    card.rotation.y = i * Math.PI / n; card.position.x = (i % 3 - 1) * w * .12; g.add(card);
  }
  return g;
}
function coalBed(w, d) {
  const m = new THREE.ShaderMaterial({ vertexShader:FLAME_VS, fragmentShader:COAL_FS, uniforms:{ uTime:time, uGain:{ value:1.3 } }, transparent:true, depthWrite:false });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m);
}
const logMat = new THREE.MeshBasicMaterial({ color:0x2b1c13 });
function logs(len, r, count) {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, len, 9), logMat);
    l.rotation.z = Math.PI / 2; l.rotation.y = (i - (count - 1) / 2) * .55; l.position.y = r + (i === count - 1 && count > 2 ? r * 1.4 : 0); g.add(l);
  }
  return g;
}

// ---------- smoke: puffs that rise, spread and fade, leaning with the wind ----------
function smokeColumn({ count, rise, spread, life, size, opacity }) {
  const g = new THREE.Group(), puffs = [];
  for (let i = 0; i < count; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map:puffTex, transparent:true, depthWrite:false, opacity:0 }));
    s.userData = { t0:i / count * life, spin:(i * 1.7) % 6.28, dx:Math.sin(i * 12.9) * .5, dz:Math.cos(i * 7.1) * .5 }; g.add(s); puffs.push(s);
  }
  g.userData.tick = (t, windAmt) => {
    const grey = THREE.MathUtils.lerp(.42, .3, night);      // mid grey: darker than the day sky, lighter than the night sky
    for (const s of puffs) {
      const u = ((t + s.userData.t0) % life) / life, k = u * u;
      s.position.set(s.userData.dx * spread * u + windAmt * 6 * k, rise * u, s.userData.dz * spread * u + windAmt * 2 * k);
      s.scale.setScalar(size * (.5 + 2.2 * u));
      s.material.opacity = opacity * Math.min(1, u * 6) * (1 - u) ** 1.4;
      s.material.color.setScalar(grey); s.material.rotation = s.userData.spin + u * .8;
    }
  };
  return g;
}

function glow(size) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map:glowTex, blending:THREE.AdditiveBlending, depthWrite:false, transparent:true })); s.scale.setScalar(size); s.userData.size = size; return s; }

// ---------- the scenes ----------
// spec.fires from property.json:
//   { kind:"fireplace", opening:[[x0,y0,z0],[x1,y1,z1]], facing:"-x", depth, chimney:[x,y,z] }
//   { kind:"pit", at:[x,y,z], radius }
export function buildFires(fires) {
  const root = new THREE.Group(); root.name = "fires";
  const parts = [], smokes = [], glows = [], walls = [];
  for (const f of fires || []) {
    if (f.kind === "fireplace") {
      const [a, b] = f.opening, w = b[2] - a[2], hgt = b[1] - a[1], d = f.depth ?? .5, sx = f.facing === "+x" ? -1 : 1;      // the room is on the -x side by default
      const g = new THREE.Group(); g.position.set(sx > 0 ? a[0] : b[0], a[1], (a[2] + b[2]) / 2); g.scale.x = sx; root.add(g);
      const box = new THREE.Mesh(new THREE.BoxGeometry(d, hgt, w).translate(d / 2, hgt / 2, 0), new THREE.MeshBasicMaterial({ map:sootTex, side:THREE.BackSide }));
      const lit = f.lit !== false;      // "lit": false = a cold fireplace: no flames, coals or glow, and an evenly lit firebox you can see into (Mike 12-16)
      g.add(box); if (lit) walls.push(box.material); else box.material.color.setRGB(5, 4.6, 4.2);      // the brick catches the firelight (tick)
      if (lit) { const bed = coalBed(d * .8, w * .7); bed.rotation.y = Math.PI / 2; bed.position.set(d * .5, .02, 0); g.add(bed); }
      const lg = logs(w * .62, .045, 3); lg.rotation.y = Math.PI / 2; lg.position.set(d * .5, .02, 0); g.add(lg);
      if (lit) { const fl = flameCards(w * .72, hgt * .78, 7, f.seed ?? 1); fl.position.set(d * .5, .06, 0); g.add(fl); }
      // black frame and two mesh screen doors with handles, like living-room-1
      const iron = new THREE.MeshBasicMaterial({ color:0x111213 }), mesh = new THREE.MeshBasicMaterial({ color:0x050505, transparent:true, opacity:lit ? .42 : .22, depthWrite:false });
      const bar = (y0, y1, z0, z1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(.02, y1 - y0, z1 - z0), iron); m.position.set(-.015, (y0 + y1) / 2, (z0 + z1) / 2); g.add(m); };
      bar(0, .05, -w / 2, w / 2); bar(hgt - .05, hgt, -w / 2, w / 2); bar(0, hgt, -w / 2, -w / 2 + .05); bar(0, hgt, w / 2 - .05, w / 2); bar(.05, hgt - .05, -.012, .012);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(w - .1, hgt - .1), mesh); scr.rotation.y = -Math.PI / 2; scr.position.set(-.012, hgt / 2, 0); scr.renderOrder = 5; g.add(scr);
      for (const z of [-.05, .05]) { const k = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .12, 6), iron); k.position.set(-.035, hgt * .5, z); g.add(k); }
      if (lit) { const gl = glow(1.6); gl.position.set(-.25, hgt * .35, 0); g.add(gl); glows.push(gl); }
      parts.push({ g, top:a[1] + hgt, low:a[1] });
      if (false && f.chimney) { const sm = smokeColumn({ count:34, rise:10, spread:2.4, life:10, size:1.3, opacity:.9 }); sm.position.set(...f.chimney); root.add(sm); smokes.push(sm); }
    } else if (f.kind === "pit") {
      const r = f.radius ?? .5, g = new THREE.Group(); g.position.set(...f.at); root.add(g);
      const bed = coalBed(r * 1.9, r * 1.9); bed.position.y = .01; g.add(bed);
      const lg = logs(r * 1.1, .05, 4); g.add(lg);
      const fl = flameCards(r * 1.2, r * 1.6, 6, f.seed ?? 7); fl.position.y = .05; g.add(fl);
      const gl = glow(r * 6); gl.position.y = r * .7; g.add(gl); glows.push(gl);
      parts.push({ g, top:99, low:-99 });
    }
  }
  return {
    root, count:parts.length,
    // nightness 0..1 makes the glow bigger after dark; cutTop/cutLow hide a fireplace on a floor that is cut away.
    tick(seconds, windAmt, nightness, cutTop = 99, cutLow = -99) {
      time.value = seconds; night = nightness;
      for (const p of parts) p.g.visible = p.top < cutTop + .01 && p.low > cutLow - .01 || p.top === 99;
      const flick = .8 + .12 * Math.sin(seconds * 9.1) + .08 * Math.sin(seconds * 23.7);
      for (const gl of glows) { gl.material.opacity = flick * THREE.MathUtils.lerp(.35, 1, nightness); gl.scale.setScalar(gl.userData.size * THREE.MathUtils.lerp(.7, 1.3, nightness)); }
      for (const s of smokes) s.userData.tick(seconds, windAmt);
      for (const m of walls) m.color.setRGB(2.6 * flick, 1.45 * flick, .8 * flick);
    },
  };
}
