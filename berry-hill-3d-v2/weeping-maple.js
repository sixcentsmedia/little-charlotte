// The weeping threadleaf Japanese maple at the corner of the house, built by hand to front-of-house-2:
// an umbrella of fine hanging leaves, pink on top and deep red below, a gap where the dark limbs show, and a lower skirt.
export function buildMaple(THREE, look, wind) {
  let sd = 77; const R = () => { sd |= 0; sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), mix = (a, b, t) => a + (b - a) * t, noise = [...Array(12)].map(() => [R() * 6.3, 1 + R() * 3, R() * 6.3]);

  // --- leaf picture: four hanging sprays of threadleaf maple leaves, stem at the top of each tile
  const N = 1024, H = N / 2, cv = document.createElement("canvas"); cv.width = cv.height = N; const c = cv.getContext("2d"); c.lineCap = "round"; c.lineJoin = "round";
  const lobe = (x, y, a, len, w, col) => {      // one thread: long, tapered, curling down, with fine teeth
    const n = 12, bend = (R() - .5) * .5, pts = []; let px = x, py = y, ang = a;
    for (let i = 0; i <= n; i++) { pts.push([px, py, ang]); ang += (bend - Math.sin(ang) * 1.35) / n; px += Math.sin(ang) * len / n; py += Math.cos(ang) * len / n; }
    c.fillStyle = c.strokeStyle = col; const L = [], Q = [];
    pts.forEach(([qx, qy, qa], i) => { const t = i / n, hw = w * Math.sin(Math.PI * Math.min(1, .16 + t * .84)) ** .7 * (1 - t * .35); L.push([qx + Math.cos(qa) * hw, qy - Math.sin(qa) * hw]); Q.push([qx - Math.cos(qa) * hw, qy + Math.sin(qa) * hw]); });
    c.beginPath(); [...L, ...Q.reverse()].forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.fill();
    c.lineWidth = w * .62; for (let i = 3; i < n - 1; i++) for (const s of [-1, 1]) { const [qx, qy, qa] = pts[i], l = len * .055 * (1 - i / n * .6), b = qa + s * .42; c.beginPath(); c.moveTo(qx, qy); c.lineTo(qx + Math.sin(b) * l, qy + Math.cos(b) * l); c.stroke(); }
  };
  const shade = k => { const a = [74, 14, 26], b = [246, 158, 166]; return `rgb(${a.map((v, i) => Math.round(mix(v, b[i], k))).join()})`; };
  for (let tile = 0; tile < 4; tile++) {
    const ox = tile % 2 * H, oy = (tile >> 1) * H; c.save(); c.beginPath(); c.rect(ox + 3, oy + 3, H - 6, H - 6); c.clip();
    const leaves = []; const stem = (x, y, a, len, w, n) => { c.strokeStyle = "rgb(92,38,38)"; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); for (let i = 1; i <= n; i++) { a += (R() - .5) * .3 - Math.sin(a) * .12; x += Math.sin(a) * len / n; y += Math.cos(a) * len / n; c.lineTo(x, y); if (i > 0) for (const s of [-1, 1]) leaves.push([x, y, a + s * (.35 + R() * .5)]); } c.stroke(); leaves.push([x, y, a]); };
    stem(ox + H / 2, oy + 4, (R() - .5) * .2, H * .44, 5, 4); stem(ox + H / 2, oy + H * .10, .75, H * .32, 3.5, 2); stem(ox + H / 2, oy + H * .08, -.75, H * .32, 3.5, 2);
    leaves.sort((p, q) => p[1] - q[1]).forEach(([x, y, a], li, all) => { if (R() < .46) return; const base = .10 + .52 * (li / all.length) + (R() - .3) * .28, size = H * (.40 + R() * .14);
      [-1.0, 1.0, -.62, .62, -.28, .28, 0].forEach(d => R() < .12 || lobe(x, y, a + d + (R() - .5) * .34, size * (1 - Math.abs(d) * .34) * (.72 + R() * .42), H * .0070, shade(Math.min(1, Math.max(0, base + (R() - .5) * .34))))); });
    c.restore();
  }
  // keep a red edge colour under the clear parts, so no dark or white rim shows
  const im = c.getImageData(0, 0, N, N), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = 170; d[i + 1] = 62; d[i + 2] = 76; }
  const tex = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), N, N); tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 8; tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true;

  // --- foliage: cards hung on the outside of soft mounds
  const P = [], NR = [], U = [], C = [], W = [], I = [];
  const card = (at, dir, out, len, wide, tone, sway) => {      // hangs from `at` along `dir`, bending toward the ground
    const side = dir.clone().cross(out).normalize().applyAxisAngle(dir, (R() - .5) * 1.5), t = Math.floor(R() * 4), u0 = t % 2 * .5, v0 = (t >> 1) * .5, flip = R() < .5, k0 = P.length / 3, p = at.clone(), a = dir.clone(), S = 3;
    for (let i = 0; i <= S; i++) { const f = i / S; for (const s of [-1, 1]) { const q = p.clone().addScaledVector(side, s * wide / 2); P.push(q.x, q.y, q.z); const n = out.clone().addScaledVector(side, s * .35).normalize(); NR.push(n.x, n.y, n.z); U.push(u0 + (((s < 0) !== flip) ? .004 : .496), v0 + .004 + f * .492); { const h = Math.min(1, Math.max(0, (tone - .46) / .48)), l = tone * mix(1.12, 1, h); C.push(l * mix(1.04, 1.10, h), l * mix(.58, 1.95, h), l * mix(.50, 1.50, h)); } W.push(sway * (.3 + f)); }
      a.y -= .26; a.normalize(); p.addScaledVector(a, len / S); if (i < S) { const b = k0 + i * 2; I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
  };
  const lump = (a, y) => { let v = 0; for (const [p, f, q] of noise) v += Math.sin(a * Math.round(f) + p + y * 2.2) * Math.cos(y * f * 1.7 + q); return v / 6; };
  // the umbrella: a shallow, uneven dome, longer to one side; its leaves sit on overlapping layers, each a soft cap with a hanging edge
  const dome = (a, t) => { const r = 1.42 * (1 + .17 * Math.cos(a - .2)) * (1 + .09 * lump(a, 1)) * t; return V(Math.cos(a) * r, 1.86 - .30 * t - .52 * t ** 2.6 + .05 * lump(a + 2, t * 3), Math.sin(a) * r * .86); };
  const layer = (x, y, z, rad, n, hi, lo, low) => { const away = Math.atan2(z, x), far = Math.min(1, Math.hypot(x, z) / 1.2);
    for (let i = 0; i < n; i++) { const f = Math.sqrt((i + .5) / n), a = i * 2.39996 + R() * .6, ex = Math.cos(a), ez = Math.sin(a), rr = rad * f * (.72 + R() * .52), over = 1 + .30 * far * Math.cos(a - away);      // each layer reaches outward
      const p = V(x + ex * rr * over, y + rad * .30 * (1 - f * f) - rad * .24 * f ** 3 + (R() - .5) * .11, z + ez * rr * over * .92); if (low && p.y < .24) p.y = .24 + R() * .06;
      const o = V(ex * f + Math.cos(away) * far * .55, 0, ez * f + Math.sin(away) * far * .55).add(V((R() - .5) * .7, 0, (R() - .5) * .7)).normalize(), dir = o.clone().multiplyScalar(mix(1, .72, f)).add(V(0, mix(.10, -.62, f) + (R() - .5) * .35, 0)).normalize();
      const out = V(o.x * .55, 1, o.z * .55).normalize(), deep = R() < .24, k = mix(hi, lo, Math.min(1, f ** 1.5 * .85 + R() * .25)) * (deep ? .52 : 1); if (deep) p.y -= .06;
      card(p, dir, out, .17 + R() * .11, .15 + R() * .07, k, .5 + f); } };
  const open = a => { const w = ((a % 6.283) + 6.283) % 6.283; return w > 1.12 && w < 3.05; };      // the airy side, where the dark limbs and the stone show through
  const NL = 40; for (let i = 0; i < NL; i++) { const t = Math.sqrt((i + .35) / NL) * .90, a = i * 2.39996 + .7, airy = open(a), p = dome(a, t); if (i > 6 && R() < (airy ? .36 : .16)) continue; if (airy) p.y += .11 * t;      // the open spot where the limbs show
    layer(p.x, p.y - R() * .07, p.z, mix(.30, .40, R()) * (airy ? .86 : .94), airy ? 27 : 42, mix(1.12, 1.02, t) + (R() - .5) * .30, mix(.70, .52, t) + (R() - .5) * .16, false); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + R() * .3; if (R() < .35 || open(a)) continue; const p = dome(a, .74 + R() * .16); layer(p.x, p.y - .15 - R() * .10, p.z, .20 + R() * .12, 20, .60, .36, false); }      // deeper red under the edge
  for (let i = 0; i < 210; i++) { const t = Math.sqrt(R()) * .86, a = R() * 6.283; if (open(a) && t > .3) continue; const p = dome(a, t); p.y -= .17 + R() * .10; card(p, V(Math.cos(a), -.5 + R() * .5, Math.sin(a)).normalize(), V(Math.cos(a) * .7, .4, Math.sin(a) * .7).normalize(), .28, .26, .20 + R() * .10, .5); }
  // the lower skirt: loose sprays on their own low limbs, reaching the ground in front
  const SK = [[.72, .94, .58, .22], [.92, .76, .48, .24], [.66, .74, .78, .22], [.98, .72, .22, .22], [.50, .56, .76, .25], [.48, .60, .82, .30], [-.04, .30, 1.02, .24], [.30, .40, 1.05, .30], [-.42, .26, 1.02, .25], [.80, .50, .72, .27], [1.08, .38, .62, .24], [-.95, .26, .62, .24], [.68, .28, 1.05, .24], [-.18, .28, 1.20, .24], [.1, .5, -.85, .32], [-.7, .34, -.65, .26], [.75, .48, -.6, .3]];
  for (const [x, y, z, rad] of SK) layer(x, y, z, rad, 27, .86, .42, true);
  // limbs that cross the opening, each ending in a few small tufts
  const TIPS = [...Array(9)].map((_, i) => { const a = 1.16 + i * .215 + (R() - .5) * .12, up = i % 3 !== 2; return { a, up, q:up ? dome(a, .80 + R() * .14).add(V(0, -.07, 0)) : V(Math.cos(a) * 1.02, .42 + R() * .16, Math.sin(a) * .95) }; });
  for (const { a, up, q } of TIPS) for (let j = 0; j < (up ? 4 : 9); j++) { const o = V(Math.cos(a) + (R() - .5) * 1.1, 0, Math.sin(a) + (R() - .5) * 1.1).normalize(), p = q.clone().multiplyScalar(1 - R() * .16).add(V((R() - .5) * .16, up ? -.05 - R() * .10 : (R() - .4) * .07, (R() - .5) * .16)); card(p, o.clone().add(V(0, -.35 - R() * .3, 0)).normalize(), V(o.x * .5, 1, o.z * .5).normalize(), .15 + R() * .09, .14 + R() * .06, .50 + R() * .30, 1); }
  const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n); g.setAttribute("position", F(P, 3)); g.setAttribute("normal", F(NR, 3)); g.setAttribute("uv", F(U, 2)); g.setAttribute("color", F(C, 3)); g.setAttribute("aSway", F(W, 1)); g.setIndex(I);

  // --- trunk and limbs: short, dark, twisting
  const BP = [], BN = [], BI = []; const tube = (pts, r0, r1) => { const cu = new THREE.CatmullRomCurve3(pts), n = pts.length * 4, fr = cu.computeFrenetFrames(n, false), S = 6, k0 = BP.length / 3; for (let i = 0; i <= n; i++) { const p = cu.getPointAt(i / n), r = mix(r0, r1, (i / n) ** .8); for (let s = 0; s < S; s++) { const a = s / S * 6.2832, v = fr.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a)); BP.push(p.x + v.x * r, p.y + v.y * r, p.z + v.z * r); BN.push(v.x, v.y, v.z); if (i < n) { const b = k0 + i * S + s, b2 = k0 + i * S + (s + 1) % S; BI.push(b, b2, b + S, b2, b2 + S, b + S); } } } return cu; };
  const trunk = tube([V(0, -.12, 0), V(.03, .18, .02), V(-.06, .42, .05), V(.02, .66, 0), V(-.03, .92, .03)], .085, .05);
  const LOW = SK.filter((_, i) => i % 2 === 0); for (let i = 0; i < 13 + LOW.length; i++) { const lw = LOW[i - 13], low = !!lw, a = low ? Math.atan2(lw[2], lw[0]) : i * 2.39996 + .4, s = trunk.getPointAt(low ? .35 + R() * .2 : .62 + .36 * (i / 13)), e = low ? V(lw[0] * .84, lw[1] - .02, lw[2] * .84) : dome(a, .55 + R() * .33).add(V(0, -.10, 0)), m = (f, w) => s.clone().lerp(e, f).add(V((R() - .5) * w, .04 * Math.sin(f * 3.14) + (R() - .5) * w * .6, (R() - .5) * w));
    const cu = tube([s, m(.22, .12), m(.45, .20), m(.7, .20), e], .036, .009); for (let j = 0; j < 5; j++) { const b = cu.getPointAt(.3 + j * .15), a2 = a + (j % 2 ? 1 : -1) * (.5 + R() * .7), l = .28 + R() * .3; tube([b, b.clone().add(V(Math.cos(a2) * l * .5, .07 + R() * .05, Math.sin(a2) * l * .5)), b.clone().add(V(Math.cos(a2) * l, .02 - R() * .12, Math.sin(a2) * l))], .011, .003); } }
  for (const { a, up, q } of TIPS) { const s = trunk.getPointAt(.42 + R() * .45), w = .16;
    const cu = tube([s, s.clone().lerp(q, .3).add(V((R() - .5) * w, up ? -.05 : .10, (R() - .5) * w)), s.clone().lerp(q, .62).add(V((R() - .5) * w, up ? -.09 : .10, (R() - .5) * w)), q], .025, .006);
    for (let j = 0; j < 3; j++) { const b = cu.getPointAt(.45 + j * .18), a2 = a + (j % 2 ? 1 : -1) * (.3 + R() * .4), l = .16 + R() * .16; tube([b, b.clone().add(V(Math.cos(a2) * l * .5, .04 + R() * .05, Math.sin(a2) * l * .5)), b.clone().add(V(Math.cos(a2) * l, (R() - .55) * .16, Math.sin(a2) * l))], .008, .0025); } }
  for (let i = 0; i < 46; i++) { const a = R() * 6.283, t = .45 + R() * .42, q = dome(a, t), k = .16 + R() * .10, b = V(q.x * .62, q.y - k, q.z * .62), e = V(q.x, q.y - k - .02 - R() * .10, q.z); tube([b, b.clone().lerp(e, .5).add(V((R() - .5) * .12, (R() - .5) * .08, (R() - .5) * .12)), e], .009, .003); }      // fine twigs under the canopy
  const bg = new THREE.BufferGeometry(); bg.setAttribute("position", F(BP, 3)); bg.setAttribute("normal", F(BN, 3)); bg.setIndex(BI);

  // --- materials: lit by the viewer's own sun and sky, with its tone curve on top
  const T = { t:wind.time, s:wind.strength }, gain = { value:1.22 };
  const dress = (mat, leaf) => { mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uTone:look.tone, uExpo:look.expo, uWT:T.t, uWS:T.s, uGain:gain });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uWT, uWS;" + (leaf ? "attribute float aSway;" : "")).replace("#include <begin_vertex>", leaf ? `vec3 transformed = position; { float ph = dot(position.xz, vec2(2.1, 1.7)); transformed.x += (sin(uWT * 1.5 + ph) * .7 + sin(uWT * 3.3 + ph * 2.3) * .3) * aSway * uWS * .035; transformed.z += sin(uWT * 1.9 + ph * 1.6) * aSway * uWS * .022; }` : "#include <begin_vertex>");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nuniform float uTone, uExpo, uGain; vec3 mTone(vec3 x){ x *= uExpo; return pow(clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.), vec3(1./2.2)); }`)
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\nif (uTone > .5) gl_FragColor.rgb = mTone(gl_FragColor.rgb * uGain);");
    if (leaf) sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", `vec4 lf = texture2D(map, vMapUv); { vec2 px = fwidth(vMapUv) * 1024.; float lod = max(0., log2(max(px.x, px.y))); lf.a *= 1. + lod * .20; } diffuseColor *= lf;`)      // the threads stay full from far away
      .replace("#include <normal_fragment_begin>", "float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;"); }; mat.customProgramCacheKey = () => "maple" + leaf; return mat; };
  const leafMat = dress(new THREE.MeshLambertMaterial({ map:tex, vertexColors:true, side:THREE.DoubleSide, alphaTest:.42 }), true), wood = dress(new THREE.MeshLambertMaterial({ color:0x4a3a34 }), false);
  const G = new THREE.Group(); G.name = "weeping maple"; G.add(new THREE.Mesh(bg, wood), new THREE.Mesh(g, leafMat)); G.userData = { gain, tris:(I.length + BI.length) / 3 }; return G;
}
