// Front of the house, sharp (test, 12-18): planting, walk, drive and beds placed from the straight-on photo
// photos/front-of-house-1.jpg. The camera below was solved against that photo (16 window and door corners, ~3 px),
// so positions are picked in photo pixels (900 x 600) and dropped onto the model's own ground.
export function buildFront({ THREE, site, light, need }) {
  const root = new THREE.Group(); root.name = "front_sharp";
  const cam = new THREE.PerspectiveCamera(61.809, 1.5, .1, 100);
  cam.position.set(.511, 2.58, 12.754); cam.lookAt(.441, 2.229, 0); cam.updateProjectionMatrix();
  cam.projectionMatrix.elements[8] = -.084; cam.projectionMatrix.elements[9] = .064; cam.updateMatrixWorld();
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

  // the ground: only the site triangles around the front, then a height grid read once from them
  site.updateWorldMatrix(true, false);
  const P = site.geometry.attributes.position, I = site.geometry.index, v = [0, 1, 2].map(() => new THREE.Vector3()), near = [];
  for (let t = 0; t < I.count; t += 3) {
    v.forEach((p, k) => p.fromBufferAttribute(P, I.getX(t + k)).applyMatrix4(site.matrixWorld));
    if (v.some(p => p.x > -13 && p.x < 12 && p.z > 4.6 && p.z < 17) && v.every(p => p.y < 1.2 && p.y > -4)) v.forEach(p => near.push(p.x, p.y, p.z));
  }
  const X0 = -12, Z0 = 4.7, STEP = .25, NX = 93, NZ = 45, H = new Float32Array(NX * NZ).fill(-1e9);
  for (let t = 0; t < near.length; t += 9) {      // stamp each triangle into the grid cells it covers
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = near.slice(t, t + 9), det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(det) < 1e-7) continue;
    for (let j = Math.max(0, Math.ceil((Math.min(az, bz, cz) - Z0) / STEP)); j < NZ && Z0 + j * STEP <= Math.max(az, bz, cz); j++)
      for (let i = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - X0) / STEP)); i < NX && X0 + i * STEP <= Math.max(ax, bx, cx); i++) {
        const x = X0 + i * STEP, z = Z0 + j * STEP, a = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, b = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det, c = 1 - a - b;
        if (a < -.01 || b < -.01 || c < -.01) continue;
        const y = a * ay + b * by + c * cy; if (y < .45 && y > H[j * NX + i]) H[j * NX + i] = y;      // never the porch floor or the piers
      }
  }
  const at = (i, j) => H[Math.min(NZ - 1, Math.max(0, j)) * NX + Math.min(NX - 1, Math.max(0, i))];
  for (let pass = 0; pass < 40; pass++) for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (H[j * NX + i] < -100) {
    const n = [at(i + 1, j), at(i - 1, j), at(i, j + 1), at(i, j - 1)].filter(y => y > -100); if (n.length) H[j * NX + i] = n.reduce((s, y) => s + y, 0) / n.length; }
  const ground = (x, z) => { const fx = (x - X0) / STEP, fz = (z - Z0) / STEP, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, w = fz - j;
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w; };
  const ray = new THREE.Raycaster();
  const spot = (px, py) => {      // where a photo pixel meets the ground
    ray.setFromCamera(new THREE.Vector2(px / 450 - 1, 1 - py / 300), cam);
    const o = ray.ray.origin, d = ray.ray.direction, p = new THREE.Vector3();
    for (let s = 3; s < 25; s += .03) { p.copy(o).addScaledVector(d, s); if (p.y <= ground(p.x, p.z)) return p; }
    return p; };
  const metres = (px, p) => px * p.distanceTo(cam.position) * 2 * Math.tan(cam.fov * Math.PI / 360) / 600;

  // one light for everything here, following the same sun, sky and lamps as the house
  const mat = (kind, extra = {}) => new THREE.ShaderMaterial({ side:THREE.DoubleSide, vertexColors:true,
    uniforms:{ sunAmt:light.sunAmt, skyAmt:light.skyAmt, lampAmt:light.lampAmt, sunCol:light.sunCol, skyCol:light.skyCol, ...extra },
    defines:{ [kind]:1 },
    vertexShader:"varying vec3 vW, vN, vC; void main(){ mat4 m = modelMatrix;\n#ifdef USE_INSTANCING\nm = m * instanceMatrix;\n#endif\nvec4 w = m * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(m) * normal); vC = color;\n#ifdef USE_INSTANCING_COLOR\nvC *= instanceColor;\n#endif\ngl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader:`varying vec3 vW, vN, vC; uniform float sunAmt, skyAmt, lampAmt; uniform vec3 sunCol, skyCol; uniform sampler2D tMap;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec3 n = normalize(vN); if (dot(n, cameraPosition - vW) < 0.) n = -n;
        vec3 c = vC;
        #ifdef CONCRETE
        float fine = noise(vW.xz * 90.) - .5, broad = noise(vW.xz * 1.3) - .5; c *= 1. + fine * .14 * (1. - smoothstep(.01, .03, fwidth(vW.x))) + broad * .12;
        float jx = abs(fract((vW.x + .9) / 6.2) - .5) * 6.2, w = max(fwidth(vW.x), .006); c *= 1. - .18 * (1. - smoothstep(w, w * 2., 3.1 - jx));      // saw-cut joints
        #endif
        #ifdef MULCH
        vec3 g = texture2D(tMap, vW.xz / 1.3).rgb; c *= (.35 + 1.9 * dot(g, vec3(.3, .59, .11))) * (.7 + .6 * noise(vW.xz * 22.)) * (.85 + .3 * noise(vW.xz * 3.));
        #endif
        float sun = .45 + .55 * max(dot(n, normalize(vec3(-.3, .8, .5))), 0.);
        vec3 lit = sunCol * sunAmt * sun * .85 + skyCol * skyAmt * .34 + vec3(.05, .045, .04) * lampAmt;
        gl_FragColor = vec4(c * lit, 1.); }` });

  const col = hex => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);      // this page writes colours as they are
  // a flat shape laid over the ground, cut fine enough to follow it
  const lay = (pts, lift, hex, material) => {
    const shape = pts.map(p => new THREE.Vector2(p.x, p.z)), tris = THREE.ShapeUtils.triangulateShape(shape, []), pos = [], nor = [], clr = [], C = col(hex);
    const tri = (a, b, c) => {
      const l = [a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)], m = Math.max(...l);
      if (m > .3) { const k = l.indexOf(m), [p, q, r] = [[a, b, c], [b, c, a], [c, a, b]][k], h = p.clone().add(q).multiplyScalar(.5); tri(p, h, r); tri(h, q, r); return; }
      for (const p of [a, b, c]) { pos.push(p.x, ground(p.x, p.y) + lift, p.y); nor.push(0, 1, 0); clr.push(C.r, C.g, C.b); } };
    for (const t of tris) tri(shape[t[0]], shape[t[1]], shape[t[2]]);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(clr, 3));
    const mesh = new THREE.Mesh(g, material); root.add(mesh); return mesh; };
  const V = (x, z) => new THREE.Vector3(x, 0, z);

  const mulchMap = new THREE.TextureLoader().load("assets/detail/mulch.jpg", need); mulchMap.wrapS = mulchMap.wrapT = THREE.RepeatWrapping; mulchMap.colorSpace = THREE.NoColorSpace; mulchMap.anisotropy = 8;
  const mulch = mat("MULCH", { tMap:{ value:mulchMap } }), concrete = mat("CONCRETE"), plain = mat("PLAIN");

  // walk and drive, traced on the photo
  const wl = spot(170, 505), wr = spot(283, 505), bl = spot(28, 574), br = spot(184, 573), elbowL = spot(96, 552), elbowR = spot(232, 538);
  const edge = spot(450, 585).z, edgeL = spot(20, 582).z;
  lay([V(wl.x, wl.z), V(wr.x, wr.z), V(elbowR.x, elbowR.z), V(br.x, edge), V(bl.x, edge), V(elbowL.x, elbowL.z)], .11, 0x66727b, concrete);
  lay([V(-12, edgeL), V(bl.x, edge), V(11.5, edge), V(11.5, edge + 4.6), V(-12, edge + 4.6)], .09, 0x646f78, concrete);
  // mulch beds either side of the walk
  lay([V(wr.x, 4.8), V(8.6, 4.8), V(8.6, edge), V(br.x, edge), V(elbowR.x, elbowR.z), V(wr.x, wr.z)], .075, 0x4e4038, mulch);
  lay([V(-10.5, 5.2), V(wl.x - .1, 5.2), V(wl.x, wl.z), V(elbowL.x, elbowL.z), V(bl.x, edge), V(-10.5, edgeL)], .07, 0x4b3d34, mulch);
  // the flagstones that wander through the right bed
  const stone = (px, py, w) => { const p = spot(px, py), r = metres(w, p) / 2, pts = [];
    for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2 + px, f = .75 + .25 * Math.abs(Math.sin(px * 3.1 + k * 1.7)); pts.push(V(p.x + Math.cos(a) * r * f, p.z + Math.sin(a) * r * .65 * f)); }
    lay(pts, .1, 0x927d63, plain); };
  [[283, 527, 30], [305, 531, 34], [334, 537, 36], [362, 543, 34], [392, 550, 38], [414, 558, 34], [424, 569, 46]].forEach(s => stone(...s));

  // ---- plants: thousands of small leaves, so they stay sharp up close
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const leafGeo = (() => { const g = new THREE.BufferGeometry(), p = [0, -.5, 0, .3, 0, .06, 0, .5, 0, -.3, 0, .06]; g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
    g.setAttribute("color", new THREE.Float32BufferAttribute(new Array(12).fill(1), 3)); return g; })();
  const dummy = new THREE.Object3D(), out = new THREE.Vector3();
  const leaves = (p, rx, h, count, size, shades, opts = {}) => {      // a mound of leaves, its foot on the ground at p
    const m = new THREE.InstancedMesh(leafGeo, plain, count), C = new THREE.Color(), lumps = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3(rnd() * 2 - 1, rnd(), rnd() * 2 - 1).normalize());
    for (let i = 0; i < count; i++) {
      out.set(rnd() * 2 - 1, rnd() * 1.7 - .7, rnd() * 2 - 1); if (out.lengthSq() > 1) { i--; continue; }
      out.normalize(); const bump = .82 + .3 * Math.max(...lumps.map(l => Math.max(0, out.dot(l)) ** 6)), deep = .62 + .38 * Math.sqrt(rnd());
      dummy.position.set(p.x + out.x * rx * bump * deep, p.y + h * .46 + out.y * h * .56 * bump * deep, p.z + out.z * rx * bump * deep);
      dummy.lookAt(dummy.position.x + out.x + (rnd() - .5) * 1.4, dummy.position.y + out.y + (opts.flat ? 2.2 : .5) + (rnd() - .5), dummy.position.z + out.z + (rnd() - .5) * 1.4);
      dummy.rotateZ(rnd() * 6.3); dummy.scale.setScalar(size * (.7 + rnd() * .6)); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      const shade = (.45 + .55 * deep) * (.72 + .28 * Math.max(0, out.y + .3)); m.setColorAt(i, C.copy(col(shades[Math.floor(rnd() * shades.length)])).multiplyScalar(shade * (opts.flat ? 1.25 : 1.12))); }
    m.frustumCulled = false; root.add(m); };
  const shadow = (p, r) => { const pts = []; for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; pts.push(V(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r * .8 + .03)); } lay(pts, .085, 0x2c2017, plain); };
  const shrub = (px, py, w, h, shades, count = 2200, size = .055, out = 0) => { const p = spot(px, py), r = metres(w, p) / 2; p.z = Math.max(p.z, 4.8 + r * .8, out); shadow(p, r * .9); leaves(p, r, metres(h, p), count, size, shades); };
  const BOX = [0x6f8a4e, 0x5f7a44, 0x84996a, 0x566f3c], DARK = [0x46602f, 0x3c5429, 0x577038], SILVER = [0x7c9470, 0x94a98a, 0x677f5c];
  // the row along the wall, the upright one by the porch post
  shrub(460, 511, 66, 46, BOX); shrub(545, 511, 66, 48, BOX); shrub(638, 515, 68, 47, BOX); shrub(749, 521, 62, 42, DARK); shrub(862, 525, 66, 40, DARK);
  shrub(345, 514, 52, 68, BOX, 2600, .055, 6.95);      // stands in front of the porch pier
  // low ones out in the bed
  shrub(490, 541, 54, 27, BOX, 900, .045); shrub(570, 553, 64, 34, BOX, 1200, .045); shrub(685, 557, 40, 22, DARK, 600, .04); shrub(772, 552, 62, 36, SILVER, 1200, .045); shrub(826, 537, 40, 28, SILVER, 700, .045);
  // left of the walk
  shrub(25, 488, 100, 58, DARK, 2600, .075); shrub(98, 492, 56, 56, SILVER, 1600, .05);
  // the red maple at the corner
  // its crown is picked in the photo and set just off the corner; the ground falls away behind it
  ray.setFromCamera(new THREE.Vector2(866 / 450 - 1, 1 - 470 / 300), cam); const maple = ray.ray.at((6 - ray.ray.origin.z) / ray.ray.direction.z, new THREE.Vector3()); maple.y -= .5; shadow(maple, .7);
  const RED = [0x9c2f3c, 0x7c2434, 0xb0414c, 0x8a2c38];
  for (const [dx, dy, dz, rx, h] of [[0, .2, 0, .55, .5], [-.3, .08, .2, .36, .36], [.36, .15, -.08, .42, .4], [.08, .5, 0, .36, .32]]) leaves(new THREE.Vector3(maple.x + dx, maple.y + dy, maple.z + dz), rx, h, 1700, .07, RED, { flat:true });
  // ornamental grasses
  const blade = (() => { const p = [], idx = [], c = []; for (let k = 0; k <= 6; k++) { const t = k / 6, w = .5 * (1 - t * t); p.push(-w, t - .55 * t * t * t, .9 * t * t, w, t - .55 * t * t * t, .9 * t * t); const s = .55 + .45 * t; c.push(s, s, s, s, s, s); if (k < 6) { const a = k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; })();
  const grass = (px, py, w, h, shades, count = 420) => { const p = spot(px, py), r = metres(w, p) / 2, tall = metres(h, p), m = new THREE.InstancedMesh(blade, plain, count); shadow(p, r * .8);
    for (let i = 0; i < count; i++) { const a = rnd() * 6.3, d = Math.sqrt(rnd()) * r * .45; dummy.position.set(p.x + Math.cos(a) * d, p.y + .05, p.z + Math.sin(a) * d); dummy.rotation.set(0, Math.PI / 2 - a + (rnd() - .5), 0);
      const reach = r * (.5 + rnd() * .6); dummy.scale.set(.016, tall * (.8 + rnd() * .7), reach); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, col(shades[Math.floor(rnd() * shades.length)])); }
    m.frustumCulled = false; root.add(m); };
  const MONDO = [0x8f9a4c, 0xa7ac62, 0x76863c, 0xb5ab6c];
  grass(120, 526, 72, 40, MONDO, 600); grass(45, 553, 108, 52, MONDO, 800); grass(40, 514, 84, 32, MONDO, 450); grass(805, 512, 44, 32, [0xa9bd66, 0x93aa52], 260); grass(824, 566, 78, 22, [0x7d9460, 0x8ea672], 320);
  // the boulder
  const rock = new THREE.IcosahedronGeometry(1, 2).toNonIndexed(), rp = rock.attributes.position, rc = [], grey = col(0x9a8a76);
  for (let i = 0; i < rp.count; i++) { const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), f = 1 + .18 * Math.sin(x * 5.1 + y * 3.3) * Math.sin(z * 4.7 + x * 2.1); rp.setXYZ(i, x * f, y * f, z * f); const s = .85 + .15 * Math.sin(x * 11 + z * 9); rc.push(grey.r * s, grey.g * s, grey.b * s); }
  rock.setAttribute("color", new THREE.Float32BufferAttribute(rc, 3)); rock.computeVertexNormals();
  const boulder = new THREE.Mesh(rock, plain), bp = spot(812, 551), br2 = metres(56, bp) / 2; boulder.position.set(bp.x, bp.y + br2 * .25, bp.z); boulder.scale.set(br2, br2 * .55, br2 * .7); root.add(boulder);
  need();
  return root;
}
