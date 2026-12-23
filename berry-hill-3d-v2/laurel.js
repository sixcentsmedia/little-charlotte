// The big dark laurels beside the pavilion, the round shrub up the drive and the small starts on the bank, from entertainment-1, bar-3 and the driveway photo (12-20).
// Every leaf is a real blade: shoots of long glossy leaves over a dark middle, three shapes copied to their spots.
import * as THREE from "three";
import { wind } from "./trees.js";
import { paintU } from "./painted.js";

const rnd = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// a bush one metre tall and about one metre wide, standing on 0: shoots = how many, leaf = blade length
function shape(seed, shoots, per, leaf, wide, lump) {
  const R = rnd(seed), P = [], N = [], C = [], A = [], v = (x, y, z) => new THREE.Vector3(x, y, z), bumps = [...Array(9)].map(() => [v(R() - .5, R() * .9 - .25, R() - .5).normalize(), .5 + R()]);
  const rad = d => { let k = 1; for (const [b, w] of bumps) k += lump * w * Math.max(0, d.dot(b) - .72) / .28; return k; };      // uneven, like a bush nobody has clipped
  const at = (d, k) => { const r = rad(d) * k; const lowr = d.y < 0 ? Math.min(1.7, .93 / Math.max(.3, Math.hypot(d.x, d.z))) : 1; return v(d.x * wide * .5 * r * lowr, .40 + d.y * (d.y > 0 ? .55 : .62) * r, d.z * wide * .5 * r * lowr); };
  const tri = (a, b, c, n, out, t) => { for (const p of [a, b, c]) { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); C.push(out.x, out.y, out.z); } A.push(...t); };
  const core = (a, b) => { const y = Math.cos(a), r = Math.sin(a); return v(r * Math.cos(b), y, r * Math.sin(b)); };
  for (let i = 0; i < 9; i++) for (let j = 0; j < 14; j++) {      // the dark middle
    const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => core(a / 9 * Math.PI, b / 14 * 6.2832)), p = q.map(d => at(d, .60)), n = q[0].clone().add(q[2]).normalize();
    tri(p[0], p[2], p[1], n, n, [0, 0, 0, 0, 0, 0]); tri(p[0], p[3], p[2], n, n, [0, 0, 0, 0, 0, 0]);
  }
  const up = v(0, 1, 0);
  for (let s = 0; s < shoots; s++) {
    const y = 1 - 1.93 * (s + .5) / shoots, r = Math.sqrt(Math.max(0, 1 - y * y)), ph = s * 2.39996 + R() * .5, d = v(r * Math.cos(ph), y, r * Math.sin(ph)), k = s % 4 ? .84 + .18 * R() : .64 + .14 * R(), tip = at(d, k); 
    const axis = d.clone().multiplyScalar(.75).add(v((R() - .5) * .5, .62 + R() * .3, (R() - .5) * .5)).normalize(), e1 = axis.clone().cross(Math.abs(axis.y) > .9 ? v(1, 0, 0) : up).normalize(), e2 = axis.clone().cross(e1), tone = R();
    for (let i = 0; i < per; i++) {      // leaves climb the shoot in a spiral: the low ones droop, the top ones stand up
      const f = i / per, a = i * 2.4 + tone * 6, L = leaf * (.72 + .5 * R()) * (1 - .25 * f), side = e1.clone().multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a)), dir = side.clone().multiplyScalar(1 - f * .55).addScaledVector(axis, .12 + f * .95).normalize(), base = tip.clone().addScaledVector(axis, (f - .8) * leaf * 1.15);
      const across = dir.clone().cross(axis).normalize(), n = across.clone().cross(dir).normalize(); if (n.dot(d) < -.2) n.negate();
      const W = L * .155, droop = L * (.10 + .16 * (1 - f)), end = base.clone().addScaledVector(dir, L).addScaledVector(up, -droop), t0 = tone * .6 + R() * .4, dp = .35 + .65 * Math.min(1, Math.max(0, (k - .70) / .28) * .6 + f * .5);
      const n1 = n.clone().addScaledVector(across, -.38).normalize(), n2 = n.clone().addScaledVector(across, .38).normalize(), rim = (f, sg, w) => base.clone().addScaledVector(dir, L * f).addScaledVector(up, -droop * f * f).addScaledVector(across, sg * W * w).addScaledVector(n, W * .35 * w), l1 = rim(.28, 1, .86), l2 = rim(.68, 1, 1), q1 = rim(.28, -1, .86), q2 = rim(.68, -1, 1), tl = [t0, dp * .7, t0, dp, t0, dp], tq = [t0, dp * .7, t0, dp, t0, dp];
      tri(base, l1, l2, n1, d, tl); tri(base, l2, end, n1, d, tl); tri(base, q2, q1, n2, d, tq); tri(base, end, q2, n2, d, tq);
    }
  }
  const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n); g.setAttribute("position", f(P, 3)); g.setAttribute("normal", f(N, 3)); g.setAttribute("aOut", f(C, 3)); g.setAttribute("aLeaf", f(A, 2)); return g;
}

const VERT = /* glsl */`
  attribute vec3 aOut; attribute vec2 aLeaf; attribute vec2 aKind; uniform float uWindTime, uWindAmt; varying vec3 vN, vO, vP; varying vec2 vL, vK;
  void main(){
    vec4 w = instanceMatrix * vec4(position, 1.); vec2 at = instanceMatrix[3].xz; float h = clamp(position.y, 0., 1.2), ph = dot(at, vec2(.37, .23));
    w.x += (sin(uWindTime * .9 + ph) * .7 + sin(uWindTime * 1.9 + ph + w.y * 2.) * .3) * h * h * uWindAmt * .05; w.xyz += aLeaf.y * uWindAmt * .010 * vec3(sin(uWindTime * 3.1 + w.x * 9. + aLeaf.x * 20.), cos(uWindTime * 2.7 + w.z * 9. + aLeaf.x * 30.), 0.);
    vec4 q = modelMatrix * w; vP = q.xyz; vN = mat3(modelMatrix) * mat3(instanceMatrix) * normal; vO = mat3(modelMatrix) * mat3(instanceMatrix) * aOut; vL = aLeaf; vK = aKind; gl_Position = projectionMatrix * viewMatrix * q;
  }`;
const FRAG = /* glsl */`
  precision highp float; uniform float uPaint; uniform vec3 uPDim, uPSun; varying vec3 vN, vO, vP; varying vec2 vL, vK;
  void main(){
    vec3 V = normalize(cameraPosition - vP), n = normalize(vN), o = normalize(vO), S = normalize(mix(vec3(.35, .80, .48), uPSun, uPaint)); if (dot(n, V) < 0.) n = -n;
    float fill = .5 + .5 * o.y, sun = clamp(dot(n, S), 0., 1.) * smoothstep(-.25, .55, dot(o, S)), ao = mix(.30, 1., vL.y) * mix(.62, 1., smoothstep(-.9, .5, o.y));
    vec3 dk = mix(vec3(.105, .160, .085), vec3(.125, .205, .060), vK.x), lt = mix(vec3(.37, .46, .27), vec3(.50, .60, .22), vK.x);
    vec3 c = mix(dk, lt, clamp(fill * .34 + sun * .62, 0., 1.)) * (.78 + .44 * vL.x); c = mix(c, lt * vec3(1.18, 1.12, .9), step(.86, vL.x) * .35 * vL.y);      // a few young leaves
    vec3 H = normalize(V + S); float wax = pow(clamp(dot(n, H), 0., 1.), 14.) * .42 + pow(clamp(1. - dot(n, V), 0., 1.), 3.) * clamp(n.y, 0., 1.) * .26;      // the waxy shine
    c += vec3(.86, .95, .92) * wax * smoothstep(-.1, .5, o.y + .3) * vL.y; c *= ao; if (vL.y < .01) c = vec3(.058, .086, .048) * (.6 + .5 * fill);
    if (uPaint > .001) { vec3 pc = mix(vec3(.060, .115, .105), vec3(.42, .46, .17), smoothstep(.06, .46, dot(c, vec3(.3, .59, .11)))); pc = mix(pc, vec3(.78, .72, .38), smoothstep(.45, .85, dot(c, vec3(.3, .59, .11)))); c = mix(c, pc * mix(.55, 1., step(.01, vL.y)), uPaint); }
    gl_FragColor = vec4(c * uPDim, 1.);
  }`;

// list = [[x, y, ground, height, width, colour 0 dark .. 1 fresh green, shape 0-2], ...] in house metres
export function buildLaurels(list) {
  const G = [shape(11, 700, 8, .078, .98, .14), shape(29, 700, 8, .078, 1.04, .18), shape(47, 46, 7, .30, 1.15, .22)], g = new THREE.Group(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const mat = new THREE.ShaderMaterial({ vertexShader:VERT, fragmentShader:FRAG, side:THREE.DoubleSide, uniforms:{ uWindTime:wind.time, uWindAmt:wind.strength, uPaint:paintU.uPaint, uPDim:paintU.uPDim, uPSun:paintU.uPSun } });
  G.forEach((geo, k) => {
    const L = list.filter(b => b[6] === k); if (!L.length) return; const im = new THREE.InstancedMesh(geo, mat, L.length), K = new Float32Array(L.length * 2);
    L.forEach(([x, y, z, h, w, c], i) => { im.setMatrixAt(i, m4.compose(new THREE.Vector3(x, z - h * .10, -y), q.setFromAxisAngle(up, (x * 7.3 + y * 3.1) % 6.283), new THREE.Vector3(w, h, w))); K[i * 2] = c; });
    geo.setAttribute("aKind", new THREE.InstancedBufferAttribute(K, 2)); im.computeBoundingSphere(); g.add(im);
  });
  g.name = "laurels"; return g;
}
