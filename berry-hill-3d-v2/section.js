// The cross section (Mike 12-27, "build all of it"): a sheet you slide through the house. Behind it the house stays as it is, in front of it only
// thin lines are left, and the cut itself is hatched the way architects draw it. "Straight on" turns it into a flat sheet with heights read off the cut.
// Everything about this one house (floors, rooms, walls, views, part names) is in property.json under "section"; without that block there is no button.
// While it is open the viewer's own drawing stands still (frame() in index.html hands over), and closing it puts everything back.
(() => {
  const PAPER = 0xf3f1ec, $ = s => document.querySelector(s), calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ROUGH = 36, SHARP = 150;
  const AXES = ["x", "z", "y"], IX = { x:0, y:1, z:2 }, NAME = { x:"Front to back", z:"Side to side", y:"Level" };
  const ft = m => { const i = Math.round(Math.abs(m) / .0254 + 1e-6); return `${Math.floor(i / 12)}′ ${i % 12}″`; }, say = m => { const i = Math.round(Math.abs(m) / .0254); return `${Math.floor(i / 12)} feet ${i % 12} inches`; };
  let H, T, R, D, root, kit = null, ui = null, on = false, raf = 0, saved = null, opener = null;
  let axis = "x", flat = false, spot = {}, want = 0, shown = null, orbit = {}, sign = 1, turning = false, seq = 0, sharpId = 0, fine = 0, moving = false, anim = null, items = [], land = [], cut = new Map(), W = 0, HH = 0, worker = null, ready = false;
  const api = window.__section = { get on() { return on; }, open, close, need, state:() => ({ axis, at:shown?.at, want, sign, flat, ready, K:shown?.K, sheet:shown?.sheet, orbit:orbit[axis] && { ...orbit[axis] } }), stats:{ caps:[], frames:[], sharp:0 } };

  // ---- the house's triangles, once, in the places they are drawn (the bar and grill are slid over while drawing: aSide, aLift)
  function world(m) {
    const g = m.geometry, P = g.attributes.position, I = g.index, n = I ? I.count : P.count, e = m.matrixWorld.elements, S = g.attributes.aSide, L = g.attributes.aLift, V = new Float32Array(P.count * 3), out = new Float32Array(n * 3);
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); V[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12] + (S ? S.getX(i) : 0); V[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13] + (L ? L.getX(i) : 0); V[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14] - (S ? S.getY(i) : 0); }
    for (let i = 0; i < n; i++) { const v = (I ? I.getX(i) : i) * 3; out[i * 3] = V[v]; out[i * 3 + 1] = V[v + 1]; out[i * 3 + 2] = V[v + 2]; } return out;
  }
  // The land around the house is trimmed to a block. The trimmed copies are only worn while the section is open.
  function trim(m) {
    const [x0, x1, z0, z1] = D.block, tris = world(m), g = m.geometry, I = g.index, n = tris.length / 9, names = Object.keys(g.attributes), got = names.map(() => []), A = names.map(k => g.attributes[k]);
    const planes = [p => p[0] - x0, p => x1 - p[0], p => p[2] - z0, p => z1 - p[2], p => p[1] - D.bottom - .3], drop = D.drop || [];
    for (let t = 0; t < n; t++) { let poly = [0, 1, 2].map(k => { const o = t * 9 + k * 3; return { p:[tris[o], tris[o + 1], tris[o + 2]], w:[k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0] }; });
      if (drop.some(([a, b, c, d, e, f]) => poly.every(({ p }) => p[0] > a && p[0] < b && p[1] > c && p[1] < d && p[2] > e && p[2] < f))) continue;
      for (const f of planes) { if (poly.every(q => f(q.p) >= 0)) continue; const o = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], da = f(a.p), db = f(b.p); if (da >= 0) o.push(a); if (da >= 0 !== db >= 0) { const k = da / (da - db); o.push({ p:a.p.map((v, j) => v + (b.p[j] - v) * k), w:a.w.map((v, j) => v + (b.w[j] - v) * k) }); } } poly = o; if (!poly.length) break; }
      for (let i = 2; i < poly.length; i++) for (const q of [poly[0], poly[i - 1], poly[i]]) A.forEach((at, j) => { for (let c = 0; c < at.itemSize; c++) { let v = 0; for (let k = 0; k < 3; k++) if (q.w[k]) v += q.w[k] * at.getComponent(I ? I.getX(t * 3 + k) : t * 3 + k, c); got[j].push(v); } }); }
    const out = new T.BufferGeometry(); names.forEach((k, j) => out.setAttribute(k, new T.BufferAttribute(new Float32Array(got[j]), A[j].itemSize))); return out;
  }
  const topOf = m => { let q = m; while (q.parent && q.parent !== root) q = q.parent; return q; };
  function dress() {      // which parts are drawn, and where each one lies
    root = H.node.shell.parent; H.scene.updateMatrixWorld(true); items = []; land = [];
    const hide = new RegExp(D.hide), landRx = new RegExp(D.landParts), [x0, x1, z0, z1] = D.block, shell = new Set(D.skin);
    H.scene.traverse(m => { if (!(m.isMesh || m.isSprite || m.isPoints || m.isLine)) return; const it = { m, mask:m.layers.mask, cull:m.frustumCulled, off:true }; items.push(it); m.frustumCulled = false; let q = m, inRoot = false; while (q) { if (q === root) inRoot = true; q = q.parent; }
      if (!inRoot || !m.isMesh) return; const top = topOf(m); if (hide.test(top.name) || !top.name && top.isGroup || hide.test(m.name)) return;
      const box = new T.Box3().setFromObject(m); if (m.geometry.attributes.aSide || m.geometry.attributes.aLift) { const w = world(m), b = new T.Box3().setFromArray(w); box.copy(b); }
      if (box.isEmpty() || box.max.x < x0 || box.min.x > x1 || box.max.z < z0 || box.min.z > z1 || box.max.y < -9) return; const mt = m.material; if (Array.isArray(mt)) return;
      Object.assign(it, { off:false, box, ground:landRx.test(top.name), skin:shell.has(top.name), clear:mt.transparent || mt.depthWrite === false });
      if (it.ground && (box.min.x < x0 || box.max.x > x1 || box.min.z < z0 || box.max.z > z1) && !m.isInstancedMesh) { land.push([m, m.geometry]); m.geometry = trim(m); if (!m.geometry.attributes.position.count) it.off = true; } else if (it.ground && m.isInstancedMesh) it.off = true; });
  }
  function undress() { for (const { m, mask, cull } of items) { m.layers.mask = mask; m.frustumCulled = cull; } for (const [m, g] of land) { m.geometry.dispose(); m.geometry = g; } items = []; land = []; }

  function gather() {
    const groups = [], move = [], add = (name, cat) => H.scene.traverse(m => { if (!m.isMesh || m.isInstancedMesh || m.name !== name && !(m.parent?.name === name && !m.name) || groups.some(g => g.mesh === m.id)) return; const tris = world(m); let q = m, piece = false; const rx = new RegExp(D.pieces); while (q && q !== root) { if (rx.test(q.name)) { piece = q.name; break; } q = q.parent; }
      groups.push({ cat, name, mesh:m.id, tris, piece:!!piece && !/_run$/.test(piece), whole:D.whole.includes(m.name), deep:new RegExp(D.deep).test(m.name) }); move.push(tris.buffer); });
    for (const n of D.struct) add(n, "s"); for (const n of D.glass) add(n, "g"); for (const n of [D.land, ...D.landCut]) add(n, "l");
    const rx = new RegExp(D.furniture), have = new Set([...D.struct, ...D.glass, D.land, ...D.landCut]); H.scene.traverse(m => { if (m.isMesh && m.name && rx.test(m.name) && !have.has(m.name)) { have.add(m.name); add(m.name, "f"); } });
    H.scene.traverse(m => { if (m.isMesh && !m.isInstancedMesh && new RegExp(D.pieces).test(m.name) && !have.has(m.name)) { have.add(m.name); add(m.name, "x"); } });      // drawn, never cut on their own, but still left out whole
    return [groups, move];
  }

  // ---- drawing tools
  const VS = `attribute float aLift; attribute vec2 aSide; varying vec3 vW; varying float vD; void main(){ vec4 q = vec4(position, 1.);
#ifdef USE_INSTANCING
q = instanceMatrix * q;
#endif
vec4 w = modelMatrix * q; w.xyz += vec3(aSide.x, aLift, -aSide.y); vW = w.xyz; vec4 v = viewMatrix * w; vD = -v.z; gl_Position = projectionMatrix * v; }`;
  function build() {
    const full = fs => ({ depthWrite:false, transparent:true, depthFunc:T.LessEqualDepth, vertexShader:"varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }", fragmentShader:fs });      // drawn at the very back: it only shows where nothing else was drawn
    const k = kit = { cam:new T.PerspectiveCamera(28.5, 1, .5, 140), sheet:new T.OrthographicCamera(-1, 1, 1, -1, 1, 90), qc:new T.OrthographicCamera(-1, 1, 1, -1, 0, 1),
      geo:new T.ShaderMaterial({ side:T.DoubleSide, vertexShader:VS, uniforms:{ n:{ value:new T.Vector3() }, k:{ value:0 } }, fragmentShader:"varying vec3 vW; varying float vD; uniform vec3 n; uniform float k; void main(){ if (dot(vW, n) > k) discard; vec3 f = normalize(cross(dFdx(vW), dFdy(vW))); gl_FragColor = vec4(f, vD); }" }),
      where:new T.ShaderMaterial({ side:T.DoubleSide, vertexShader:VS, fragmentShader:"varying vec3 vW; void main(){ gl_FragColor = vec4(vW, 1.); }" }),
      pen:new T.ShaderMaterial({ ...full(`uniform sampler2D t; uniform vec2 px, fade, size; uniform float a; varying vec2 vUv;
float line(vec2 u){ vec4 c = texture2D(t, u); float d = c.a < .01 ? 999. : c.a, e = 0.; vec2 o[4]; o[0] = vec2(1., 0.); o[1] = vec2(0., 1.); o[2] = vec2(-1., 0.); o[3] = vec2(0., -1.);
  for (int i = 0; i < 4; i++) { vec4 s = texture2D(t, u + o[i] * px * .75); float q = s.a < .01 ? 999. : s.a; e = max(e, step(.02 * min(d, q) + .04, abs(q - d))); if (d < 900. && q < 900.) e = max(e, step(.35, 1. - dot(c.rgb, s.rgb))); } return e; }
void main(){ vec2 h = px * .25; float e = (line(vUv + h) + line(vUv - h) + line(vUv + vec2(h.x, -h.y)) + line(vUv + vec2(-h.x, h.y))) * .25;
  vec2 p = vUv * size; e *= min(min(1., vUv.x / .05), min((1. - vUv.x) / .05, (1. - vUv.y) / .03)) * smoothstep(fade.x, fade.y, p.y); gl_FragColor = vec4(vec3(.078), e * a); }`), uniforms:{ t:{ value:null }, px:{ value:new T.Vector2() }, a:{ value:.42 }, fade:{ value:new T.Vector2() }, size:{ value:new T.Vector2() } } }),
      tint:new T.ShaderMaterial({ depthWrite:false, transparent:true, side:T.DoubleSide, vertexShader:"void main(){ gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w; }", fragmentShader:"void main(){ gl_FragColor = vec4(.184, .498, .816, .07); }" }),
      rt:new T.WebGLRenderTarget(4, 4, { type:T.HalfFloatType, minFilter:T.NearestFilter, magFilter:T.NearestFilter }), pick:new T.WebGLRenderTarget(1, 1, { type:T.FloatType }), edges:new T.Scene(), over:new T.Scene(), qs:new T.Scene(), tints:new T.Scene(), paper:new T.Color().setHex(PAPER, T.LinearSRGBColorSpace) };
    const q = new T.Mesh(new T.PlaneGeometry(2, 2), k.pen); q.frustumCulled = false; k.qs.add(q); k.tintM = new T.Mesh(new T.BufferGeometry(), k.tint); k.tintM.frustumCulled = false; k.tints.add(k.tintM);
  }
  function quad(r, axisOf, at, solid) {      // a drawn cut, hung in its place in the house
    const t = new T.Texture(r.bmp); t.flipY = false; t.colorSpace = T.NoColorSpace; t.generateMipmaps = r.K > ROUGH; t.minFilter = r.K > ROUGH ? T.LinearMipmapLinearFilter : T.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
    const p = (u, v) => axisOf === "x" ? [at, v, u] : axisOf === "z" ? [u, v, at] : [u, at, v], g = new T.BufferGeometry(), up = r.level ? [r.v0, r.v1] : [r.v1, r.v0];      // the first row of the picture
    g.setAttribute("position", new T.BufferAttribute(new Float32Array([...p(r.u0, up[0]), ...p(r.u1, up[0]), ...p(r.u1, up[1]), ...p(r.u0, up[1])]), 3)); g.setAttribute("uv", new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ map:t, side:T.DoubleSide, transparent:!solid, alphaTest:solid ? .5 : 0, depthTest:!!solid, depthWrite:!!solid })); m.frustumCulled = false; return m;
  }
  function extras() {      // two things only the cut shows badly: a mat that is plain black, and a door whose far side was never lit
    const m = D.mat; if (m) { const [x0, x1, z0, z1] = m.box, c = document.createElement("canvas"), W = c.width = 456, H = c.height = Math.round(456 * (z1 - z0) / (x1 - x0)), g = c.getContext("2d"); g.fillStyle = m.edge; g.fillRect(0, 0, W, H); g.fillStyle = m.color; g.fillRect(16, 16, W - 32, H - 32);
      g.fillStyle = m.rib; for (let y = 22; y < H - 20; y += 11) g.fillRect(22, y, W - 44, 5); const q = quad({ bmp:c, K:SHARP, level:true, u0:x0, u1:x1, v0:z0, v1:z1 }, "y", m.y, true); kit.edges.add(q); }
    for (const b of D.backs || []) { const src = H.node[b.part] || H.scene.getObjectByName(b.part); if (!src) continue; const tris = world(src), g = src.geometry, I = g.index, keep = [], [x0, x1, y0, y1, z0, z1] = b.box;
      for (let t = 0; t < tris.length / 9; t++) { let ok = true; for (let k = 0; k < 3; k++) { const o = t * 9 + k * 3; if (tris[o] < x0 || tris[o] > x1 || tris[o + 1] < y0 || tris[o + 1] > y1 || tris[o + 2] < z0 || tris[o + 2] > z1) ok = false; } if (ok) for (let k = 0; k < 3; k++) keep.push(I ? I.getX(t * 3 + k) : t * 3 + k); }
      const own = new T.BufferGeometry(); for (const n in g.attributes) own.setAttribute(n, g.attributes[n]); own.setIndex(keep); const q = new T.Mesh(own, src.material); q.frustumCulled = false; q.matrixAutoUpdate = false; q.matrix.makeScale(1, 1, -1).setPosition(0, 0, 2 * b.mirror).multiply(src.matrixWorld); q.shared = true; kit.edges.add(q); }
  }
  const scrap = m => { if (m.shared) { m.geometry = null; m.removeFromParent(); return; } scrapOwn(m); }, scrapOwn = m => { m.material.map.dispose(); m.material.map.image?.close?.(); m.material.dispose(); m.geometry.dispose(); m.removeFromParent(); };
  function oblique(cam, n, at) {      // the near plane laid onto the cut, so every material is cut without being touched
    const c = kit.near ||= new T.PerspectiveCamera(); c.matrixWorld.copy(cam.matrixWorld); c.matrixWorldInverse.copy(cam.matrixWorldInverse); c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false; c.projectionMatrix.copy(cam.projectionMatrix);
    const pl = new T.Plane().setFromNormalAndCoplanarPoint(n, new T.Vector3().setComponent(IX[shown.axis], at)).applyMatrix4(c.matrixWorldInverse), C = new T.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), P = c.projectionMatrix.elements, q = new T.Vector4((Math.sign(C.x) + P[8]) / P[0], (Math.sign(C.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    C.multiplyScalar(2 / C.dot(q)); P[2] = C.x; P[6] = C.y; P[10] = C.z + 1; P[14] = C.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); return c;
  }

  // ---- where you stand
  // the half that stays is the same one from wall to wall (Mike 12-31): only Flip changes it. So the camera always keeps to the open side of the cut:
  // where a slide would carry the cut past it, it swings round just far enough to go on seeing the cut face.
  const ASIDE = 5;
  function stand(o, k, s, at) {
    const r = { az:o.az, el:o.el, d:o.d }; if (k === "y") return r; const i = IX[k], need = ASIDE - s * (at - o.t[i]);      // how far out on the open side it has to be
    if (need > 0) { r.d = Math.max(r.d, need / .9); r.el = Math.min(r.el, Math.acos(clamp(need / .92 / r.d, 0, 1))); }
    const q = -need / (Math.cos(r.el) * r.d), g = s * (k === "x" ? Math.sin(r.az) : Math.cos(r.az)), h = Math.max(.25 - Math.abs(g - q), 0) / .25, v = clamp(Math.min(g, q) - h * h * .0625, -1, 1); if (v >= g - 1e-6) return r;      // eased in, no jolt
    if (k === "x") { const a = Math.asin(s * v); r.az = Math.cos(o.az) < 0 ? Math.PI - a : a; } else { const a = Math.acos(s * v); r.az = Math.sin(o.az) < 0 ? -a : a; } return r;
  }
  const place = () => { const base = orbit[axis], c = kit.cam, at0 = shown?.axis === axis ? shown.at : want; base.el = clamp(base.el, .07, 1.5); const o = turning ? base : { ...base, ...stand(base, axis, sign, at0) }; if (axis === "y") { const least = (shown?.axis === "y" ? shown.at : want) + 3 - o.t[1]; if (Math.sin(o.el) * o.d < least) o.el = base.el = Math.asin(clamp(least / o.d, 0, .998)); }
    c.fov = o.fov; c.aspect = W / HH; c.position.set(o.t[0] + Math.cos(o.el) * Math.sin(o.az) * o.d, o.t[1] + Math.sin(o.el) * o.d, o.t[2] + Math.cos(o.el) * Math.cos(o.az) * o.d); c.lookAt(...o.t); c.updateMatrixWorld(true); c.updateProjectionMatrix(); c.projectionMatrix.elements[8] -= .04; c.projectionMatrix.elements[9] -= .13; fit(o, c); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); };
  // the bar stays clear of the picture at every cut: where the kept half would run under it, the picture moves up, and is made smaller if it must be.
  // Worked out at the starting distance, so the wheel still brings you as close as you like.
  function fit(o, c) {
    const a = shown?.axis || axis, at = shown?.axis === axis ? shown.at : want, i = IX[a], [x0, x1, z0, z1] = D.block, s = a === "y" ? -1 : sign, pts = [], P = c.projectionMatrix.elements;
    const lo = [x0, D.bottom, z0], hi = [x1, D.bottom, z1], keep = p => { const q = p.slice(); if (s > 0 ? q[i] < at : q[i] > at) q[i] = at; return q; };
    for (const x of [lo[0], hi[0]]) for (const z of [lo[2], hi[2]]) pts.push([keep([x, D.bottom, z]), 0]);
    for (const p of D.tall || []) if (a === "y" ? true : s > 0 ? p[i] >= at : p[i] <= at) pts.push([keep(p), 1]);
    if (a === "y") for (const x of [x0 - .5, x1 + .5]) for (const z of [z0 - .5, z1 + .5]) pts.push([[x, at, z], 1]);
    const eye = new T.PerspectiveCamera(c.fov, c.aspect), v = new T.Vector3(); eye.position.set(o.t[0] + Math.cos(o.el) * Math.sin(o.az) * o.d0, o.t[1] + Math.sin(o.el) * o.d0, o.t[2] + Math.cos(o.el) * Math.cos(o.az) * o.d0); eye.lookAt(...o.t); eye.updateMatrixWorld(true);
    let low = 9, top = -9; for (const [p] of pts) { const y = v.set(...p).project(eye).y; top = Math.max(top, y); low = Math.min(low, y); }
    const B = 1 - 2 * (HH - 84) / HH, U = 1 - 2 * 20 / HH, k = Math.min(1, (U - B) / (top - low)), mv = clamp(.13, B - k * low, Math.max(B - k * low, U - k * top)); P[0] *= k; P[5] *= k; P[9] = -mv;
  }
  const normal = () => shown.axis === "y" ? new T.Vector3(0, -1, 0) : new T.Vector3().setComponent(IX[shown.axis], sign);
  const past = () => kit.cam.position.getComponent(IX[axis]) - (shown?.axis === axis ? shown.at : want);      // which side of the cut the camera is on, and how far
  function flatFrame() {      // straight on: the house as large as the window allows between the title and the bar
    const s = shown.sheet, lv = shown.level, [x0, x1, z0, z1] = D.block, c = kit.sheet, n = normal(), mir = shown.axis === "x" ? n.x < 0 : shown.axis === "z" ? n.z > 0 : false; let sc, midU, midV;
    if (lv) { sc = Math.min((HH - 150) / (z1 - z0), (W - 120) / (x1 - x0)); midU = (x0 + x1) / 2; midV = (z0 + z1) / 2 + 28 / sc; }
    else { const l = s ? s.left : -8, r = s ? s.right : 7, a = mir ? -r : l, b = mir ? -l : r, be = mir ? -(shown.axis === "x" ? z0 : x0) : shown.axis === "x" ? z1 : x1; const bl = mir ? -(shown.axis === "x" ? z1 : x1) : shown.axis === "x" ? z0 : x0, wide = Math.max(0, ...(s?.rooms || []).filter(r => (r.side === 0) === mir).map(r => r.name.length + (r.slope ? r.flat ? 16 : 13 : 0))) * .155;      // room for the longest name on the right
      const L = Math.min(a - 1.1, bl - .5), R1 = b + .45, R2 = Math.max(be, R1 + 1.7, R1 + wide - 1.4) + 2.2; sc = Math.min((HH - 122) / 14.1, (W - 290) / (R2 + 3.6 - L)); midU = (L - 170 / sc + R2 + 3.6) / 2; midV = D.bottom - .7 - 92 / sc + HH / 2 / sc; kit.cols = { L, R1, R2 }; }
    kit.view = { sc, midU, midV, mir }; const hw = W / 2 / sc, hh = HH / 2 / sc; c.left = -hw; c.right = hw; c.top = hh; c.bottom = -hh;
    const at = shown.at, u = mir ? -midU : midU; if (lv) { c.position.set(midU, at + 30, midV); c.up.set(0, 0, -1); c.lookAt(midU, at, midV); } else { c.up.set(0, 1, 0); shown.axis === "x" ? c.position.set(at, midV, u) : c.position.set(u, midV, at); c.position.addScaledVector(n, -30); c.lookAt(c.position.clone().add(n)); }
    c.updateMatrixWorld(true);
  }
  const px = (x, y, z, c = flat ? kit.sheet : kit.cam) => { const v = new T.Vector3(x, y, z).project(c); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * HH]; };

  function need() { if (on && !raf) raf = requestAnimationFrame(frame); }
  function frame(now) { raf = 0; if (!on) return; if (anim) { const k = Math.min(1, (now - anim.t0) / anim.ms); anim.step(k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2, k); if (k === 1) { const f = anim.end; anim = null; f?.(); } else need(); } if (shown) draw(); }
  function only(test) { for (const it of items) it.m.layers.mask = !it.off && test(it) ? 1 : 0; }
  function draw() {
    const t0 = performance.now(), quick = moving || !!anim, dpr = Math.min(devicePixelRatio, 2), pr = !quick && fine ? Math.min(2, dpr * 1.6) : dpr;
    W = innerWidth; HH = innerHeight; if (R.getPixelRatio() !== pr) R.setPixelRatio(pr); const cv = R.domElement; if (cv.width !== Math.floor(W * pr) || cv.height !== Math.floor(HH * pr)) R.setSize(W, HH, false);
    place(); if (turning) { const p = past(); if (Math.abs(p) < .5) return; const now = p < 0 ? 1 : -1; if (now !== sign) { sign = now; whole(); place(); } }      // halfway through a Flip: edge on there is nothing to draw, so the last picture stays
    const n = normal(), i = IX[shown.axis], at = shown.at, keep = it => n.getComponent(i) > 0 ? it.box.max.getComponent(i) > at : it.box.min.getComponent(i) < at, gone = it => n.getComponent(i) > 0 ? it.box.min.getComponent(i) < at : it.box.max.getComponent(i) > at;
    if (flat) flatFrame(); const cam = flat ? kit.sheet : kit.cam, s = H.scene, bg = s.background, fog = s.fog, ac = R.autoClear, cc = R.getClearColor(new T.Color()), ca = R.getClearAlpha(); s.fog = null;
    const ghosts = !flat; let bands = [];
    try {
      const paint = () => { R.setRenderTarget(null); s.overrideMaterial = null; s.background = kit.paper; R.autoClear = true; only(keep); let kc; if (flat) { kit.sheet.near = 30; kit.sheet.updateProjectionMatrix(); kc = kit.sheet; } else kc = oblique(kit.cam, n, at); R.render(s, kc); R.autoClear = false; R.render(kit.edges, kc); };
      paint();
      if (ghosts) { const u = kit.geo.uniforms, p = kit.pen.uniforms, q = quick ? 1 : 1.5, w = Math.round(cv.width * q), h = Math.round(cv.height * q); if (kit.rt.width !== w || kit.rt.height !== h) kit.rt.setSize(w, h); u.n.value.copy(n); u.k.value = n.getComponent(i) * at; p.t.value = kit.rt.texture; p.px.value.set(1 / cv.width, 1 / cv.height); p.size.value.set(W, HH); p.fade.value.set(92, 128);
        for (const [a, test] of [[.42, it => !it.ground && !it.clear && gone(it)], [.12, it => !it.ground && !it.clear && !it.skin && gone(it)]]) { only(test); s.background = null; s.overrideMaterial = kit.geo; R.setClearColor(0, 0); R.autoClear = true; R.setRenderTarget(kit.rt); R.render(s, cam); s.overrideMaterial = null; R.setRenderTarget(null); R.autoClear = false; p.a.value = a; R.render(kit.qs, kit.qc); }
        R.render(kit.tints, cam); }
      if (flat) { kit.sheet.near = 1; kit.sheet.updateProjectionMatrix(); } R.render(kit.over, cam);
    } finally { s.overrideMaterial = null; s.background = bg; s.fog = fog; R.setRenderTarget(null); R.setClearColor(cc, ca); R.autoClear = ac; }
    words(); api.stats.frames.push(performance.now() - t0); if (api.stats.frames.length > 400) api.stats.frames.shift();
  }

  // ---- asking for a cut, and putting it up
  function ask(K) { worker.postMessage({ id:++seq, axis, at:want, sign, K, whole:K > ROUGH }); if (K > ROUGH) { sharpId = seq; api.stats.t0 = performance.now(); } }
  let rest = 0; function later(ms = 120) { clearTimeout(rest); fine = 0; rest = setTimeout(() => { if (on && !moving && !anim) ask(SHARP); }, ms); }
  function whole() { for (const [m, c] of cut) { if (c.on && m.geometry.index === c.own) { m.geometry.setIndex(c.index); m.geometry.setDrawRange(c.range.start, c.range.count); } c.on = false; } }      // only our own index is ever taken off: a part that has been given a new one meanwhile (a door, a drawer) keeps it
  function put(r) {
    if (!on || r.axis !== axis) { r.bmp.close(); return; } if (r.K > ROUGH && r.id !== sharpId || r.K <= ROUGH && shown?.K > ROUGH && shown.axis === axis && r.id < sharpId) { r.bmp.close(); return; }
    if (r.axis !== "y" && r.K > ROUGH && r.sign !== sign) { r.bmp.close(); return; }      // worked out for the other half, before a Flip
    whole(); if (r.keep) for (const { mesh, list } of r.keep) { const it = items.find(i => i.m.id === mesh); if (!it) continue; const m = it.m; const now = m.geometry.index; if (!now || list.some(t => t * 3 + 2 >= now.count)) continue; let c = cut.get(m); if (!c || c.own.count !== now.count) cut.set(m, c = { own:new T.BufferAttribute(new Uint32Array(now.count), 1), on:false }); c.index = now; c.range = { ...m.geometry.drawRange }; const a = c.own.array, I = c.index.array; for (let j = 0; j < list.length; j++) { const t = list[j] * 3; a[j * 3] = I[t]; a[j * 3 + 1] = I[t + 1]; a[j * 3 + 2] = I[t + 2]; } c.own.needsUpdate = true; m.geometry.setIndex(c.own); m.geometry.setDrawRange(0, list.length * 3); c.on = true; }
    for (const m of [...kit.over.children]) scrap(m); kit.over.add(quad(r, r.axis, r.at)); const had = shown; shown = { ...r, bmp:null, keep:null, sheet:r.sheet || (had?.axis === r.axis ? had.sheet : null) };
    const [a, b, y0, y1] = plane(), p = (u, v) => r.axis === "x" ? [r.at, v, u] : r.axis === "z" ? [u, v, r.at] : [u, r.at, v]; kit.corners = [p(a, y0), p(b, y0), p(b, y1), p(a, y1)]; kit.tintM.geometry.dispose(); const g = kit.tintM.geometry = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(kit.corners.flat()), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    if (r.K > ROUGH) { fine = 1; api.stats.sharp = performance.now() - api.stats.t0; } else { api.stats.caps.push([performance.now(), r.ms]); if (api.stats.caps.length > 400) api.stats.caps.shift(); } if (!ready) { ready = true; ui.root.classList.add("ready"); } need();
  }
  const plane = () => { const [x0, x1, z0, z1] = D.block; return axis === "y" ? [x0 - .5, x1 + .5, z0 - .5, z1 + .5] : [(axis === "x" ? z0 : x0) - .5, (axis === "x" ? z1 : x1) + .5, D.bottom - .2, D.top]; };
  const settle = () => { if (turning) { const f = anim?.end; anim = null; turning = false; f?.(); } };
  function setAt(v, live) { want = clamp(v, ...D.range[axis]); spot[axis] = want; tag(); if (live) ask(ROUGH); else later(0); }
  function glide(v) { const a = want, b = clamp(v, ...D.range[axis]); if (calm() || Math.abs(a - b) < .05) return setAt(b); fine = 0; anim = { t0:performance.now(), ms:clamp(Math.abs(a - b) * 160, 260, 700), step:e => setAt(a + (b - a) * e, true), end:() => setAt(b) }; need(); }
  const halves = {}, faces = k => { if (halves[k]) return halves[k]; const o = orbit[k], c = o.t[IX[k]] + Math.cos(o.el) * (k === "x" ? Math.sin(o.az) : Math.cos(o.az)) * o.d; return halves[k] = c < spot[k] ? 1 : -1; };      // the half that stays, for each direction
  function turn(k) { if (axis === k) return; settle(); anim = null; whole(); axis = k; want = spot[k]; ui.hold = null; turning = false; fine = 0; sign = k === "y" ? -1 : faces(k); ask(ROUGH); later(60); buttons(); tag(); }
  function flip() {
    if (axis === "y" || turning) return; anim = null; const o = orbit[axis], k = axis, S = -sign, a = stand(o, k, sign, want), b = stand({ ...o, az:k === "x" ? -a.az : Math.PI - a.az }, k, S, want); let d = b.az - a.az; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const end = () => { turning = false; Object.assign(o, { az:b.az, el:b.el, d:b.d }); sign = halves[k] = S; whole(); ask(ROUGH); later(0); need(); }; if (calm() || flat) { end(); return; }
    fine = 0; turning = true; anim = { t0:performance.now(), ms:900, step:e => { o.az = a.az + d * e; o.el = a.el + (b.el - a.el) * e; o.d = a.d + (b.d - a.d) * e; }, end }; need();
  }
  function straight(v) { settle(); flat = v; anim = null; ui.root.classList.toggle("flat", flat); buttons(); tag(); need(); }

  // ---- words, handle and bar
  function tag() {
    if (!ui) return; const w = D.walls[axis], d = want - w.at, t = axis === "y" ? (Math.abs(d) < .02 ? "at " + w.name : `${d < 0 ? "below" : "above"} ${w.name}`) : d < 0 ? `outside ${w.name}` : `from ${w.name}`;
    ui.num.textContent = ft(d); ui.note.textContent = t; const [a, b] = D.range[axis]; for (const [k, v] of [["valuemin", a], ["valuemax", b], ["valuenow", want]]) ui.grip.setAttribute("aria-" + k, (v - w.at).toFixed(2)); ui.grip.setAttribute("aria-valuetext", `${say(d)} ${t}`); ui.sub.textContent = flat ? `Cross section, ${axis === "y" ? `level\n${ft(d)} ${t}` : NAME[axis].toLowerCase()}` : "Cross section";
  }
  function buttons() { for (const b of ui.dirs) b.setAttribute("aria-pressed", b.dataset.axis === axis); ui.flip.disabled = axis === "y"; ui.flat.setAttribute("aria-pressed", flat); }
  const gy = () => D.grip?.[shown.axis] ?? 3.4;
  function gripAt() {      // on the edge of the sheet where the house has been cut away, if there is room beside it
    const c = kit.corners.map(p => px(...p)), [a, b] = plane(), at = shown.at, best = []; const w = ui.pill.offsetWidth || 230;
    if (shown.axis === "y") { for (const p of kit.corners) best.push(p); } else for (const u of [a + .5, b - .5]) for (const y of [gy(), 5.6]) best.push(shown.axis === "x" ? [at, y, u] : [u, y, at]);
    const xs = c.map(p => p[0]), lo = Math.min(...xs), hi = Math.max(...xs); let win = null; for (const p of best) { const q = px(...p), right = q[0] > (lo + hi) / 2, room = right ? W - q[0] : q[0]; const y = q[1], bad = (y < 80 || y > HH - 150 ? 400 : 0) + (!right && y < 150 ? 300 : 0) + (Math.abs(p[1] - gy()) > .1 && shown.axis !== "y" ? 60 : 0), off = px(...p.map((v, i) => v - normal().getComponent(i)))[0] - q[0], score = Math.min(room, w + 90) + (shown.axis === "y" ? -.5 * Math.abs(y - HH * .4) : off > 0 === right ? 220 : 0) + (ui.hold && p.every((v, i) => i === IX[shown.axis] || Math.abs(v - ui.hold[i]) < .01) ? 120 : 0) - bad; if (!win || score > win.score + 1) win = { p, q, right, score }; } return win;
  }
  function words() {
    const S = []; if (!flat) {
      const c = kit.corners.map(p => px(...p)); S.push(`<path d="M${c.map(p => p.map(v => v.toFixed(1)).join(" ")).join("L")}Z" fill="none" stroke="#2f7fd0" stroke-width="1.4"/>`);
      const g = ui.slide && ui.hold ? { p:ui.hold.map((v, i) => i === IX[shown.axis] ? shown.at : v), right:ui.right } : gripAt(); g.q = px(...g.p); ui.hold = g.p; ui.right = g.right; const n = normal(), e = g.p.map((v, i) => v - n.getComponent(i)), q = px(...e), len = Math.hypot(q[0] - g.q[0], q[1] - g.q[1]) || 1; ui.dir = [(q[0] - g.q[0]) * -n.getComponent(IX[shown.axis]), (q[1] - g.q[1]) * -n.getComponent(IX[shown.axis])];
      const ux = (q[0] - g.q[0]) / len, uy = (q[1] - g.q[1]) / len, [x, y] = g.q, a = x + ux * 50, b = y + uy * 50; S.push(`<g stroke="#2f7fd0"><path d="M${x} ${y}L${a - ux * 8} ${b - uy * 8}" stroke-width="4" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="5" fill="#fff" stroke-width="2.5"/></g><path d="M${a + ux * 6} ${b + uy * 6}L${a - ux * 12 - uy * 8} ${b - uy * 12 + ux * 8}L${a - ux * 12 + uy * 8} ${b - uy * 12 - ux * 8}Z" fill="#2f7fd0"/>`);
      const w = ui.pill.offsetWidth, h = ui.pill.offsetHeight, right = g.right, L = clamp(right ? Math.max(x, a + 8) + 12 : Math.min(x, a - 8) - 12 - w, 16, W - w - 16), over = right ? L < Math.max(x, a + 8) + 11 : L + w > Math.min(x, a - 8) - 11, top = clamp(over ? Math.max(y, b) + 16 : (y + b) / 2 - h / 2, L < 340 ? 132 : 16, HH - 150);      // no room beside the arrow: below it. Never over the title
      Object.assign(ui.pill.style, { left:L + "px", top:top + "px" }); Object.assign(ui.arrow.style, { left:Math.min(x, a) - 16 + "px", top:Math.min(y, b) - 16 + "px", width:Math.abs(a - x) + 32 + "px", height:Math.abs(b - y) + 32 + "px" });
    } else S.push(sheet());
    ui.svg.setAttribute("viewBox", `0 0 ${W} ${HH}`); ui.svg.innerHTML = S.join("");
  }
  function sheet() {
    const { sc, midU, midV, mir } = kit.view, m5 = .3048 * 5 * sc, sx = 48, sy = HH - 40, INK = "#15181d", G = "#6d5418"; let g = `<path d="M${sx} ${sy - 6}V${sy}H${sx + m5 * 2}V${sy - 6}M${sx + m5} ${sy - 6}V${sy}" fill="none" stroke="${INK}" stroke-width="1.4"/>` + [["0", 0], ["5", 1], ["10 ft", 2]].map(([t, i]) => `<text x="${sx + m5 * i}" y="${sy - 12}" text-anchor="middle">${t}</text>`).join("");
    const X = u => W / 2 + (u - midU) * sc, names = D.sides[shown.axis === "x" ? "z" : "x"], [x0, x1, z0, z1] = D.block, bold = (x, y, t, a) => `<text x="${x}" y="${y}" text-anchor="${a}" class="b">${t}</text>`;
    if (shown.level) { const Y = v => HH / 2 + (v - midV) * sc; return g + `<text transform="translate(${X(x0) - 16} ${Y((z0 + z1) / 2)}) rotate(-90)" text-anchor="middle" class="b">${D.sides.x[0]}</text><text transform="translate(${X(x1) + 16} ${Y((z0 + z1) / 2)}) rotate(90)" text-anchor="middle" class="b">${D.sides.x[1]}</text>` + bold(X((x0 + x1) / 2), Y(z0) - 12, D.sides.z[0], "middle") + bold(X((x0 + x1) / 2), Y(z1) + 24, D.sides.z[1], "middle"); }
    const Y = v => HH / 2 - (v - midV) * sc, b0 = shown.axis === "x" ? z0 : x0, b1 = shown.axis === "x" ? z1 : x1, F = u => mir ? -u : u; g += bold(X(Math.min(F(b0), F(b1))), Y(D.bottom) + 24, names[mir ? 1 : 0], "start") + bold(X(Math.max(F(b0), F(b1))), Y(D.bottom) + 24, names[mir ? 0 : 1], "end");
    const s = shown.sheet; if (!s) return g; const { L, R1, R2 } = kit.cols, ext = (a, b, y, d) => `<path d="M${X(a)} ${Y(y)}H${X(b)}" stroke="${G}" opacity=".7"${d ? ' stroke-dasharray="10 4 2 4"' : ""}/>`, br = (u, a, b) => { const x = X(u); return `<g stroke="${INK}" stroke-width="1.2"><path d="M${x} ${Y(a)}V${Y(b)}"/>${[a, b].map(y => `<path d="M${x - 5} ${Y(y) + 5}L${x + 5} ${Y(y) - 5}"/>`).join("")}</g>`; };
    for (const r of s.rooms) { const left = (r.side === 0) !== mir, c = left ? L : R1, out = left ? kit.cols.L + 1.05 : R1 - .4, my = (Y(r.floor) + Y(r.ceil)) / 2, tx = X(c) + (left ? -13 : 13), an = left ? "end" : "start"; g += ext(c, out, r.ceil) + ext(c, out, r.floor) + br(c, r.ceil, r.floor) + `<text x="${tx}" y="${my - 3}" text-anchor="${an}">${r.name}${r.slope ? r.flat ? ", at its highest" : ", at the peak" : ""}</text><text x="${tx}" y="${my + 15}" text-anchor="${an}" class="n">${ft(r.ceil - r.floor)}</text>`; }
    const lv = [...s.floors.map(f => [f.name, f.y])]; if (s.roof !== null) lv.push([D.roofLabel || "Top of roof", s.roof]); lv.sort((a, b) => a[1] - b[1]);
    lv.forEach(([t, y], i) => { const end = R2 + 3.6 - 12 / sc; g += ext(R2 - 1.7, end, y, 1) + `<circle cx="${X(end) + 6}" cy="${Y(y)}" r="6" fill="#f3f1ec" stroke="${G}" stroke-width="1.5"/>` + bold(X(R2) + 22, Y(y) - 8, t, "start"); if (i) { const p = lv[i - 1][1]; g += br(R2, y, p) + `<text x="${X(R2) + 22}" y="${(Y(y) + Y(p)) / 2 + 5}" class="n">${ft(y - p)}</text>`; } });
    return g;
  }
  function face() {
    const r = document.createElement("div"); r.id = "section"; r.setAttribute("role", "region"); r.setAttribute("aria-label", "Cross section");
    r.innerHTML = `<div class="sxhit"></div><h1></h1><p class="sxs">Cross section</p><p class="sxw" role="status">Getting the cut ready</p><svg aria-hidden="true"></svg>
      <div class="sxg" role="slider" tabindex="0" aria-label="Where the house is cut" aria-orientation="horizontal"><div class="sxa"></div><div class="sxt"><b></b><span></span></div></div>
      <div class="sxb" role="group" aria-label="Cross section controls"><span>Click where to cut</span>${AXES.map(a => `<button type="button" data-axis="${a}">${NAME[a]}</button>`).join("")}<i></i><button type="button" class="sxf">Flip</button><button type="button" class="sxo">Straight on</button><button type="button" class="done">Done</button></div>`;
    document.body.append(r); r.addEventListener("keydown", e => e.stopPropagation()); const q = s => r.querySelector(s); ui = { root:r, svg:q("svg"), hit:q(".sxhit"), grip:q(".sxg"), pill:q(".sxt"), arrow:q(".sxa"), num:q(".sxt b"), note:q(".sxt span"), sub:q(".sxs"), dirs:[...r.querySelectorAll("[data-axis]")], flip:q(".sxf"), flat:q(".sxo"), dir:[1, 0] }; q("h1").textContent = H.P.clean?.title || H.P.name;
    q(".sxb").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.axis) turn(b.dataset.axis); else if (b === ui.flip) flip(); else if (b === ui.flat) straight(!flat); else close(); });
    let g = null; ui.grip.addEventListener("pointerdown", e => { if (e.button || !shown) return; e.preventDefault(); ui.grip.focus({ focusVisible:false }); ui.grip.setPointerCapture(e.pointerId); settle(); anim = null; whole(); g = { x:e.clientX, y:e.clientY, at:want, d:ui.dir.slice() }; moving = ui.slide = true; fine = 0; clearTimeout(rest); r.classList.add("drag"); });
    ui.grip.addEventListener("pointermove", e => { if (!g) return; const [a, b] = g.d, l = Math.max(a * a + b * b, 144); setAt(g.at + ((e.clientX - g.x) * a + (e.clientY - g.y) * b) / l, true); });
    const drop = () => { if (!g) return; g = null; moving = ui.slide = false; r.classList.remove("drag"); later(0); }; ui.grip.addEventListener("pointerup", drop); ui.grip.addEventListener("pointercancel", drop); ui.grip.addEventListener("lostpointercapture", drop);
    ui.grip.addEventListener("keydown", e => { const st = e.shiftKey ? .5 : .1, [a, b] = D.range[axis], v = { ArrowRight:want + st, ArrowUp:want + st, ArrowLeft:want - st, ArrowDown:want - st, PageUp:want + 1, PageDown:want - 1, Home:a, End:b }[e.key]; if (v === undefined) return; e.preventDefault(); e.stopPropagation(); settle(); anim = null; setAt(v, true); later(350); });
    let h = null; ui.hit.addEventListener("pointerdown", e => { if (e.button || !shown || turning) return; h = { x:e.clientX, y:e.clientY, px:e.clientX, py:e.clientY, far:0 }; ui.hit.setPointerCapture(e.pointerId); });
    ui.hit.addEventListener("pointermove", e => { if (!h) return; const dx = e.clientX - h.x, dy = e.clientY - h.y; h.far = Math.max(h.far, Math.hypot(dx, dy)); if (h.far < 5 || flat) return; if (!moving) { moving = true; anim = null; clearTimeout(rest); r.classList.add("drag"); } const o = orbit[axis], b = stand(o, axis, sign, shown.at); o.az = b.az - clamp((e.clientX - h.px) * .006, -.3, .3); o.el = clamp(b.el + (e.clientY - h.py) * .005, .07, 1.5); h.px = e.clientX; h.py = e.clientY; o.az = stand(o, axis, sign, shown.at).az; need(); });
    const up = e => { if (!h) return; const click = h.far < 5 && e.type === "pointerup"; h = null; if (moving) { moving = false; r.classList.remove("drag"); need(); later(80); } else if (click && !flat) pick(e.clientX, e.clientY); }; ui.hit.addEventListener("pointerup", up); ui.hit.addEventListener("pointercancel", up);
    ui.hit.addEventListener("wheel", e => { e.preventDefault(); if (flat || !shown) return; const o = orbit[axis]; o.d = clamp(o.d * Math.exp(e.deltaY * .0011), 12, 62); need(); }, { passive:false });
    addEventListener("keydown", key, true); addEventListener("resize", need); document.addEventListener("pointerlockchange", free);
  }
  function key(e) { if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(); } else if (!ui.root.contains(e.target)) e.stopImmediatePropagation(); }      // the walking keys rest while this is open
  function pick(x, y) {      // what is under the click: the house behind the cut first, else what was cut away
    const n = normal(), M = new T.Matrix4().set(W, 0, 0, -(x / W * 2 - 1) * W, 0, HH, 0, -(1 - y / HH * 2) * HH, 0, 0, 1, 0, 0, 0, 0, 1), s = H.scene, bg = s.background, cc = R.getClearColor(new T.Color()), ca = R.getClearAlpha(), out = new Float32Array(4); let hit = null;
    for (const src of [oblique(kit.cam, n, shown.at), kit.cam]) { if (hit) break; const c = new T.PerspectiveCamera(); c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false; c.matrixWorld.copy(src.matrixWorld); c.matrixWorldInverse.copy(src.matrixWorldInverse); c.projectionMatrix.copy(src.projectionMatrix).premultiply(M); c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      only(it => !it.clear && !it.ground); s.background = null; s.overrideMaterial = kit.where; R.setClearColor(0, 0); R.setRenderTarget(kit.pick); R.clear(); R.render(s, c); R.readRenderTargetPixels(kit.pick, 0, 0, 1, 1, out); if (out[3] > .5) hit = [...out]; }
    s.overrideMaterial = null; s.background = bg; R.setRenderTarget(null); R.setClearColor(cc, ca); if (!hit) { need(); return; } const i = IX[axis]; glide(hit[i] + (axis === "y" ? .02 : n.getComponent(i) * .06));
  }

  // ---- in and out
  const free = () => { if (document.pointerLockElement) document.exitPointerLock(); };      // walking holds the mouse, sometimes a moment late
  let apart = false, waiting = 0;
  function open(e) {
    H = window.__house3d; D = H?.P.section; if (!D || on || waiting && e !== waiting) return; T = H.THREE; R = H.renderer; if (!waiting) { opener = document.activeElement; apart = $("#explodeBtn")?.getAttribute("aria-pressed") === "true"; } const plan = H.planOpen(); H.showTab("model");
    if (apart && !waiting) { H.setExplode(false); waiting = setTimeout(() => open(waiting), 1700); return; }       // pulled apart: let the house come together first
    waiting = 0; if (H.tour?.on) H.stopTour(); free();
    const s = H.state, z = H.light.zoneOn.value; saved = { plan, state:structuredClone(Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== "function"))), zone:z.clone(), k:H.painted.k, up:H.paintU.uPaint.value, uo:H.paintU.uOpen.value, ctl:H.controls.enabled, pr:R.getPixelRatio(), slider:$("#time")?.value };
    on = true; ready = false; shown = null; flat = false; moving = false; anim = null; axis = D.start.dir; spot = { ...D.start.at }; want = spot[axis]; turning = false; for (const k in halves) delete halves[k]; fine = 0; W = innerWidth; HH = innerHeight; cut = new Map(); api.stats.caps = []; api.stats.frames = [];
    for (const a of AXES) { const v = D.views[a], d = v.pos.map((p, i) => p - v.tgt[i]), l = Math.hypot(...d); orbit[a] = { t:v.tgt.slice(), d:l, d0:l, az:Math.atan2(d[0], d[2]), el:Math.asin(d[1] / l), fov:v.fov }; }
    sign = axis === "y" ? -1 : faces(axis); document.body.classList.add("sectioning"); face(); buttons(); tag(); H.controls.enabled = false;
    setTimeout(() => { if (!on) return; const t = performance.now();      // the words are up before the work starts
      Object.assign(s, { level:"whole", back:true, roof:true, trees:true, walk:false, doorsOpen:false, clock:D.clock }); for (const k in s.lights) s.lights[k] = true; z.set(1, 1, 1, 1); const k = H.painted.on ? 1 : 0; H.painted.k = k; H.paintU.uPaint.value = k; H.sync(); H.paintU.uOpen.value = 0;
      build(); H.scene.updateMatrixWorld(true); extras(); const [groups, move] = gather(); dress(); for (const it of items) if (!it.off && it.clear && it.m.material.depthWrite === false && it.m.material.isMeshBasicMaterial) { (kit.glass ||= new Set()).add(it.m.material); it.m.material.depthWrite = true; }
      worker = new Worker("section-worker.js?v=2"); worker.onerror = e => { console.error("cross section", e.message); close(); };
      // the land's side faces hang a hair outside the trimmed land, so none of it pokes through
      worker.onmessage = ({ data:r }) => { if (!on) return; if (r.edge) { kit.edges.add(quad({ ...r, K:90 }, r.axis, r.at + Math.sign(r.at) * .014, true)); need(); } else if (r.ready) { api.stats.pieces = r; ask(SHARP); } else put(r); };
      const [x0, x1, z0, z1] = D.block; worker.postMessage({ data:D, groups, edges:[["x", x0 + .01], ["x", x1 - .01], ["z", z0 + .01], ["z", z1 - .01]] }, move); place(); api.stats.enter = performance.now() - t; ui.grip.focus({ focusVisible:false }); }, 60);
  }
  function close() {
    if (!on) return; on = false; clearTimeout(rest); rest = 0; cancelAnimationFrame(raf); raf = 0; worker?.terminate(); worker = null; removeEventListener("keydown", key, true); removeEventListener("resize", need); document.removeEventListener("pointerlockchange", free);
    if (kit) { whole(); for (const [m] of cut) m.geometry.dispose(); undress(); for (const m of kit.glass || []) m.depthWrite = false; for (const m of [...kit.over.children, ...kit.edges.children]) scrap(m); kit.rt.dispose(); kit.pick.dispose(); for (const m of [kit.geo, kit.where, kit.pen, kit.tint]) m.dispose(); kit.tintM.geometry.dispose(); kit.qs.children[0].geometry.dispose(); kit = null; } cut.clear();
    ui.root.remove(); ui = null; document.body.classList.remove("sectioning"); R.setPixelRatio(saved.pr);
    for (const k in H.state) if (typeof H.state[k] !== "function" && !(k in saved.state)) delete H.state[k]; Object.assign(H.state, saved.state); H.light.zoneOn.value.copy(saved.zone); H.painted.k = saved.k; H.paintU.uPaint.value = saved.up; H.paintU.uOpen.value = saved.uo; H.controls.enabled = saved.ctl; const c = R.domElement; R.setSize(c.clientWidth, c.clientHeight, false); H.sync(); H.need(); shown = null;
    if (opener?.isConnected) opener.focus?.({ focusVisible:false }); if (apart) H.setExplode(true); if (saved.plan) H.showTab("plan"); dispatchEvent(new Event("house-sync"));
  }
})();
