// The cut face of the cross section (Mike 12-27). It gets the house's triangles once, sorts them into thin slices along each
// direction, and then draws the cut at any place: hatched walls, floors and roof, plain furniture, glass, and the earth below the ground line.
// Cut faces come from the model only. A thin closed outline (under "thin" metres to its middle) is solid; a wide one is a room.
let G = [], D, BIN = .1, ground = null;      // G: groups { cat, name, mesh, tris, n, bins, comp }
const AX = { x:[0, 2, 1], z:[2, 0, 1], y:[1, 0, 2] };      // cut direction, across the picture, up the picture

function bins(T, a) {      // which triangles cross each thin slice
  const n = T.length / 9, lo = new Int32Array(n), hi = new Int32Array(n); let mn = 1e9, mx = -1e9;
  for (let i = 0; i < n; i++) { const p = T[i * 9 + a], q = T[i * 9 + 3 + a], r = T[i * 9 + 6 + a]; lo[i] = Math.floor(Math.min(p, q, r) / BIN); hi[i] = Math.floor(Math.max(p, q, r) / BIN); if (lo[i] < mn) mn = lo[i]; if (hi[i] > mx) mx = hi[i]; }
  if (!n) return null; const start = new Uint32Array(mx - mn + 2); for (let i = 0; i < n; i++) for (let b = lo[i]; b <= hi[i]; b++) start[b - mn + 1]++;
  for (let b = 1; b < start.length; b++) start[b] += start[b - 1]; const list = new Uint32Array(start[start.length - 1]), at = start.slice();
  for (let i = 0; i < n; i++) for (let b = lo[i]; b <= hi[i]; b++) list[at[b - mn]++] = i;
  return { mn, start, list };
}
function slice(g, axis, at, skip) {
  const [a, u, v] = AX[axis], B = (g.bins[axis] ||= bins(g.tris, a)), out = []; if (!B) return out; const b = Math.floor(at / BIN) - B.mn; if (b < 0 || b >= B.start.length - 1) return out;
  const T = g.tris;
  for (let k = B.start[b]; k < B.start[b + 1]; k++) { const t = B.list[k], i = t * 9; if (skip && g.comp && skip[g.comp[t]]) continue;
    const d0 = T[i + a] - at, d1 = T[i + 3 + a] - at, d2 = T[i + 6 + a] - at, s0 = d0 > 0, s1 = d1 > 0, s2 = d2 > 0; if (s0 === s1 && s1 === s2) continue;
    if (s0 !== s1) { const q = d0 / (d0 - d1); out.push(T[i + u] + q * (T[i + 3 + u] - T[i + u]), T[i + v] + q * (T[i + 3 + v] - T[i + v])); }
    if (s1 !== s2) { const q = d1 / (d1 - d2); out.push(T[i + 3 + u] + q * (T[i + 6 + u] - T[i + 3 + u]), T[i + 3 + v] + q * (T[i + 6 + v] - T[i + 3 + v])); }
    if (s2 !== s0) { const q = d2 / (d2 - d0); out.push(T[i + 6 + u] + q * (T[i + u] - T[i + 6 + u]), T[i + 6 + v] + q * (T[i + v] - T[i + 6 + v])); } }
  return out;
}
// ---- furniture: which triangles belong to one piece, so a piece in the way of the cut can be left out whole
let pieces = null;
function findPieces() {
  const Q = .03, key = (x, y, z) => ((Math.floor(x / Q) + 600) * 1200 + (Math.floor(z / Q) + 600)) * 600 + Math.floor(y / Q) + 200, id = new Map(), par = [], box = [];
  const find = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }, uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
  const own = (x, y, z) => { const k = key(x, y, z); let i = id.get(k); if (i === undefined) { i = par.length; id.set(k, i); par.push(i); box.push([x, z, x, z]); } else { const b = box[i]; if (x < b[0]) b[0] = x; if (z < b[1]) b[1] = z; if (x > b[2]) b[2] = x; if (z > b[3]) b[3] = z; } return i; };
  for (const g of G) if (g.piece) { const T = g.tris, n = T.length / 9; g.comp = new Uint32Array(n); for (let t = 0, i = 0; t < n; t++, i += 9) { const a = own(T[i], T[i + 1], T[i + 2]), b = own(T[i + 3], T[i + 4], T[i + 5]), c = own(T[i + 6], T[i + 7], T[i + 8]); uni(a, b); uni(b, c); g.comp[t] = a; } }
  for (const [k, i] of id) for (const d of [1, 600, 720000, 601, 720001, 720600]) { const j = id.get(k + d); if (j !== undefined) uni(i, j); }
  const num = new Map(); pieces = { box:[], hung:[] };
  for (let i = 0; i < par.length; i++) { const r = find(i); let n = num.get(r); if (n === undefined) { n = pieces.box.length; num.set(r, n); pieces.box.push([9e9, 9e9, -9e9, -9e9]); } const p = pieces.box[n], b = box[i]; p[0] = Math.min(p[0], b[0]); p[1] = Math.min(p[1], b[1]); p[2] = Math.max(p[2], b[2]); p[3] = Math.max(p[3], b[3]); }
  for (const g of G) if (g.comp) { let lone = 9e9, hi = 0; for (let t = 0; t < g.comp.length; t++) { const c = g.comp[t] = num.get(find(g.comp[t])); if (g.whole) { if (lone === 9e9) lone = c; if (c !== lone) { const p = pieces.box[lone], q = pieces.box[c]; p[0] = Math.min(p[0], q[0]); p[1] = Math.min(p[1], q[1]); p[2] = Math.max(p[2], q[2]); p[3] = Math.max(p[3], q[3]); g.comp[t] = lone; } } if (g.deep) pieces.hung[c] = .35; } }
}
function touched(axis, at, sign) {      // the pieces the cut runs through, and thin things hanging on a wall that is cut away
  const lo = axis === "x" ? 0 : 1, out = new Uint8Array(pieces.box.length); let any = false;
  pieces.box.forEach((b, i) => { const a = b[lo], z = b[lo + 2], w = pieces.hung[i] || .15; if (a < at - .05 && z > at + .05 || (sign > 0 ? z > at && z < at + w : a < at && a > at - w)) { out[i] = 1; any = true; } });
  return any ? out : null;
}
// ---- filling
function flood(line, W, H) {
  const id = new Int32Array(W * H), st = new Int32Array(W * H), info = [null]; let n = 0;
  for (let s = 0; s < W * H; s++) { if (id[s] || line[s]) continue; n++; let sp = 0, c = 0; st[sp++] = s; id[s] = n;
    while (sp) { const p = st[--sp], x = p % W; c++;
      if (x > 0 && !id[p - 1] && !line[p - 1]) { id[p - 1] = n; st[sp++] = p - 1; } if (x < W - 1 && !id[p + 1] && !line[p + 1]) { id[p + 1] = n; st[sp++] = p + 1; }
      if (p >= W && !id[p - W] && !line[p - W]) { id[p - W] = n; st[sp++] = p - W; } if (p < W * (H - 1) && !id[p + W] && !line[p + W]) { id[p + W] = n; st[sp++] = p + W; } }
    info[n] = { c, r:0 }; }
  return { id, info };
}
function thick(id, info, W, H) {
  const d = new Uint16Array(W * H); for (let y = 1; y < H - 1; y++) for (let p = y * W + 1; p < y * W + W - 1; p++) if (id[p]) d[p] = Math.min(d[p - 1] + 3, d[p - W] + 3, d[p - W - 1] + 4, d[p - W + 1] + 4);
  for (let y = H - 2; y > 0; y--) for (let p = y * W + W - 2; p > y * W; p--) if (id[p]) { d[p] = Math.min(d[p], d[p + 1] + 3, d[p + W] + 3, d[p + W + 1] + 4, d[p + W - 1] + 4); const o = info[id[p]]; if (d[p] > o.r) o.r = d[p]; }
}
const cans = [];
function cap(o) {
  const { axis, at, sign, K, only } = o, [x0, x1, z0, z1] = D.block, level = axis === "y", u0 = axis === "x" ? z0 : x0, u1 = axis === "x" ? z1 : x1, v0 = level ? z0 : D.bottom, v1 = level ? z1 : D.top;
  const W = Math.round((u1 - u0) * K), H = Math.round((v1 - v0) * K), X = u => (u - u0) * K, Y = level ? v => (v - v0) * K : v => (v1 - v) * K;
  const skip = o.whole && !level && pieces ? touched(axis, at, sign) : null, S = {}, cat = { s:[], g:[], l:[], f:[] };
  for (const g of G) { if (g.cat === "x" || only && g.cat !== "l") continue; const s = slice(g, axis, at, skip); if (s.length) { cat[g.cat].push(s); (S[g.name] ||= []).push(s); } }
  const g = (cans[0] ||= new OffscreenCanvas(1, 1)), c = g.getContext("2d", { willReadFrequently:true });
  const strokes = (ctx, lists, w, color) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.beginPath(); for (const s of lists) for (let i = 0; i < s.length; i += 4) { ctx.moveTo(X(s[i]), Y(s[i + 1])); ctx.lineTo(X(s[i + 2]), Y(s[i + 3])); } ctx.stroke(); };
  const lineOf = (lists, w) => { g.width = W; g.height = H; const l = new Uint8Array(W * H); if (!lists.length) return l; strokes(c, lists, w, "#000"); const a = c.getImageData(0, 0, W, H).data; for (let i = 0, j = 3; i < l.length; i++, j += 4) l[i] = a[j] > 90 ? 1 : 0; return l; };
  const w = Math.max(1.6, K * .012), im = new ImageData(W, H), px = new Uint32Array(im.data.buffer), rgb = (r, q, b) => 0xff000000 | b << 16 | q << 8 | r;
  // the ground line: lowest land line in each column; where the house stands, the bottom of the house
  const low = new Float32Array(W).fill(NaN), sl = new Float32Array(W).fill(NaN), hi = new Float32Array(W).fill(NaN), site = S[D.land] || [];
  if (!level) {
    const each = (lists, f) => { for (const s of lists) for (let i = 0; i < s.length; i += 4) { let a = X(s[i]), b = X(s[i + 2]), ya = s[i + 1], yb = s[i + 3]; if (a > b) { [a, b] = [b, a]; [ya, yb] = [yb, ya]; } for (let x = Math.max(0, Math.ceil(a)); x <= Math.min(W - 1, b); x++) f(x, ya + (yb - ya) * (b - a < 1e-6 ? 0 : (x - a) / (b - a))); } };
    each(site, (x, y) => { if (y > -9 && !(y >= low[x])) low[x] = y; if (y < 1 && !(y <= hi[x])) hi[x] = y; });
    if (only) { const r = Math.round(K * .1); for (let x = 0; x < W; x++) { const q = []; for (let j = Math.max(0, x - r); j <= Math.min(W - 1, x + r); j++) if (!isNaN(hi[j])) q.push(hi[j]); q.sort((a, b) => a - b); low[x] = q.length ? q[q.length >> 1] : NaN; } }
    for (const n of D.shellNames) each(S[n] || [], (x, y) => { if (!(y >= sl[x])) sl[x] = y; });
    const base = D.floors[0].y + .1; let last = NaN; for (let x = 0; x < W; x++) { if (isNaN(low[x])) low[x] = !only && sl[x] < base ? sl[x] : last; last = low[x]; } for (let x = W - 1; x >= 0; x--) { if (isNaN(low[x])) low[x] = last; last = low[x]; }
  }
  const masonry = () => {      // the chimney: the model has its faces only, so its body is given as boxes (mass) with the fireboxes left open (holes)
    const a = AX[axis][0], [, u, v] = AX[axis], m = new Uint8Array(W * H); let any = false; for (const [boxes, val] of [[D.mass || [], 1], [D.holes || [], 0]]) for (const b of boxes) { if (at <= b[a * 2] || at >= b[a * 2 + 1]) continue; any = true;
      const q = [Y(b[v * 2]), Y(b[v * 2 + 1])].sort((i, j) => i - j).map(Math.round), l = Math.max(0, Math.round(X(b[u * 2]))), r = Math.min(W, Math.round(X(b[u * 2 + 1]))); for (let y = Math.max(0, q[0]); y < Math.min(H, q[1]); y++) m.fill(val, y * W + l, y * W + r); } return any ? m : null; };
  const solid = new Uint8Array(W * H), furn = new Uint8Array(W * H); let line = solid;
  if (!only) {
    line = lineOf(cat.s, w); const core = masonry(); let shut = line; if (core) { shut = line.slice(); for (let p = 0; p < W * H; p++) if (core[p]) shut[p] = 1; } const f = flood(shut, W, H); thick(f.id, f.info, W, H); const lim = D.thin * K * 3; for (let p = 0; p < W * H; p++) if (shut[p] || f.info[f.id[p]].r < lim) solid[p] = 1;
    if (cat.f.length) { const l = lineOf(cat.f, w * .8), q = flood(l, W, H); let sky = q.id[0]; for (let p = 0; p < W * H; p++) if (!solid[p] && (l[p] || q.id[p] !== sky)) furn[p] = 1; }
    if (!level) {
      for (let x = 0; x < W; x++) { const d = hi[x] - low[x]; if (d > .03 && d < .35) for (let y = Math.max(0, Math.round(Y(hi[x]))); y <= Math.min(H - 1, Math.round(Y(low[x]))); y++) solid[y * W + x] = 1; }
      if (K > 60) { const q = flood(lineOf(site, w), W, H); for (let p = 0; p < W * H; p++) { const j = q.id[p]; if (!solid[p] && j > 1 && q.info[j].c > 40 && q.info[j].c < K * K * 3 && Y(hi[p % W]) <= (p / W | 0) + 2) solid[p] = 1; } }
    }
  }
  const hp = Math.max(4, Math.round(K * .062)), e = Math.max(K > 60 ? 2 : 1, Math.round(K * .018)), ke = Math.max(1, e >> 1), HL = Math.max(K > 60 ? 2 : 1, hp * .2);
  const edge = (m, p, k) => { const x = p % W; return x >= k && x < W - k && p >= W * k && p < W * (H - k) && !(m[p - k] && m[p + k] && m[p - W * k] && m[p + W * k]); };
  let run = null; const R = D.run.flatMap(n => S[n] || []);      // the tall kitchen cabinets are built in: the model has them open at the back, so their body is filled here
  if (!only && R.length) { const l = lineOf(R, w * 1.2); for (let p = 0; p < W * H; p++) if (solid[p]) l[p] = 1; const f = flood(l, W, H), b = [9e9, -9e9, 9e9, -9e9]; for (const s of R) for (let i = 0; i < s.length; i += 2) { const a = X(s[i]), y = Y(s[i + 1]); b[0] = Math.min(b[0], a); b[1] = Math.max(b[1], a); b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], y); }
    const out = new Set(), m = Math.round(K * .08), cx = x => Math.min(W - 1, Math.max(0, Math.round(x))), cy = y => Math.min(H - 1, Math.max(0, Math.round(y))), see = (x, y) => { const i = f.id[cy(y) * W + cx(x)]; if (i) out.add(i); };      // the air of the room: whatever reaches the edge of the box around them
    for (let x = b[0] - m; x <= b[1] + m; x++) { see(x, b[2] - m); see(x, b[3] + m); } for (let y = b[2] - m; y <= b[3] + m; y++) { see(b[0] - m, y); see(b[1] + m, y); }
    run = p => { const x = p % W, y = p / W | 0; return x >= b[0] && x <= b[1] && y >= b[2] && y <= b[3] && !out.has(f.id[p]); }; }
  const core = only || !D.cores ? null : new Uint8Array(W * H); if (core) { const [c, u, v] = AX[axis]; let any = false; for (const b of D.cores) { if (at <= b[c * 2] || at >= b[c * 2 + 1]) continue; any = true; const xs = [X(b[u * 2]), X(b[u * 2 + 1])].sort((a, b) => a - b), ys = [Y(b[v * 2]), Y(b[v * 2 + 1])].sort((a, b) => a - b); for (let y = Math.max(0, Math.round(ys[0])); y <= Math.min(H - 1, ys[1]); y++) for (let x = Math.max(0, Math.round(xs[0])); x <= Math.min(W - 1, xs[1]); x++) core[y * W + x] = 1; }
    if (any) { const inner = run; run = p => core[p] || !!inner && inner(p); } }      // cupboards with nothing drawn between door and body: given as plain boxes, so the fill does not depend on the doors
  const C = { ink:rgb(24, 26, 30), mid:rgb(120, 112, 100), hatch:rgb(92, 86, 78), wall:rgb(250, 247, 240), cabE:rgb(52, 30, 18), cab:rgb(112, 66, 38), fE:rgb(90, 84, 76), f:rgb(226, 218, 204), gE:rgb(40, 34, 28), gH:rgb(112, 92, 72), g:rgb(150, 126, 101) };
  const soil = (x, y, dd) => { const q = ((x - y) % (hp * 6) + hp * 6) % (hp * 6); return dd < e * 1.3 ? C.gE : q < hp * 2 && q % hp < hp * .16 && ((x >> 5) + (y >> 5)) % 2 === 0 ? C.gH : C.g; };
  const land = level ? groundGrid() : null; let inkL = W, inkR = 0;
  for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, p++) {
    if (solid[p]) { px[p] = edge(solid, p, e) ? C.ink : line[p] ? C.mid : (x + y) % hp < HL ? C.hatch : C.wall; if (x < inkL) inkL = x; if (x > inkR) inkR = x; }
    else if (run && run(p)) px[p] = furn[p] && edge(furn, p, ke) ? C.cabE : C.cab;
    else if (furn[p]) px[p] = edge(furn, p, ke) ? C.fE : C.f;
    else if (level) { const h = land.at(x / K, y / K); if (h > at) px[p] = soil(x, y, land.at((x - e) / K, y / K) > at && land.at((x + e) / K, y / K) > at && land.at(x / K, (y - e) / K) > at && land.at(x / K, (y + e) / K) > at ? 99 : 0); }
    else { const t = Y(low[x]); if (t <= y) px[p] = soil(x, y, y - t); } }
  g.width = W; g.height = H; c.putImageData(im, 0, 0); if (cat.g.length) strokes(c, cat.g, w * 1.4, "#5d8fb3");
  const res = { u0, u1, v0, v1, level, bmp:g.transferToImageBitmap() };
  if (skip) res.keep = G.filter(g => g.comp).map(g => { let n = 0; const T = g.comp; for (let t = 0; t < T.length; t++) if (!skip[T[t]]) n++; if (n === T.length) return null; const l = new Uint32Array(n); for (let t = 0, j = 0; t < T.length; t++) if (!skip[T[t]]) l[j++] = t; return { mesh:g.mesh, list:l }; }).filter(Boolean);
  if (o.whole && !only && !level) res.sheet = measure(axis, at, S, u0 + inkL / K, u0 + inkR / K, x => low[Math.min(W - 1, Math.max(0, Math.round(X(x))))]);
  return res;
}
function groundGrid() {      // the height of the land over the block; empty where the house stands
  if (ground) return ground; const [x0, x1, z0, z1] = D.block, q = 25, W = Math.ceil((x1 - x0) * q), H = Math.ceil((z1 - z0) * q), h = new Float32Array(W * H).fill(-99);
  for (const g of G) if (g.name === D.land) { const T = g.tris; for (let i = 0; i < T.length; i += 9) { const ax = (T[i] - x0) * q, az = (T[i + 2] - z0) * q, bx = (T[i + 3] - x0) * q, bz = (T[i + 5] - z0) * q, cx = (T[i + 6] - x0) * q, cz = (T[i + 8] - z0) * q, den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(den) < 1e-6) continue;
    for (let z = Math.max(0, Math.ceil(Math.min(az, bz, cz) - .5)); z <= Math.min(H - 1, Math.max(az, bz, cz) + .5); z++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)); x <= Math.min(W - 1, Math.max(ax, bx, cx) + .5); x++) { const l = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den, m = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den; if (l < -.02 || m < -.02 || l + m > 1.02) continue; const y = l * T[i + 1] + m * T[i + 4] + (1 - l - m) * T[i + 7]; if (y < 1.2 && y > h[z * W + x]) h[z * W + x] = y; } } }
  return ground = { at(x, z) { const i = Math.min(W - 1, Math.max(0, Math.round(x * q))), j = Math.min(H - 1, Math.max(0, Math.round(z * q))); return h[j * W + i]; } };
}
// ---- the straight-on sheet: every number is read off this cut
function measure(axis, at, S, left, right, soilAt) {
  const all = names => names.flatMap(n => S[n] || []), RM = all(D.roomNames), hits = (u, lists) => { const o = []; for (const s of lists) for (let i = 0; i < s.length; i += 4) { const a = s[i], y = s[i + 1], b = s[i + 2], z = s[i + 3]; if (a !== b && Math.min(a, b) <= u && Math.max(a, b) >= u) o.push(y + (z - y) * (u - a) / (b - a)); } return o.sort((a, b) => a - b); };
  const med = a => { a = a.slice().sort((x, y) => x - y); return a[a.length >> 1]; }, top = lists => { let m = -9e9; for (const s of lists) for (let i = 1; i < s.length; i += 2) m = Math.max(m, s[i]); return m; };
  const out = { left, right, roof:null, floors:[], rooms:[] }, r = top(all(D.roofNames)); if (r > -9e8) out.roof = r;
  for (const f of D.floors) {
    const here = f.rooms.filter(([, a, b, c, d]) => axis === "x" ? at > a && at < c : at > b && at < d).map(([n, a, b, c, d]) => axis === "x" ? [n, b, d] : [n, a, c]).sort((p, q) => p[1] - q[1]); if (!here.length) continue;
    const join = []; for (const q of here) { const l = join[join.length - 1]; if (l && l[0] === q[0]) l[2] = Math.max(l[2], q[2]); else join.push(q.slice()); }
    let level = null; const got = [];
    for (const [name, a, b] of join) { const F = [], C = []; for (let i = 1; i < 12; i++) { const h = hits(a + (b - a) * i / 12, RM), fl = h.filter(y => Math.abs(y - f.y) < .09).pop(); if (fl === undefined) continue; const c = h.find(y => y > fl + 1.7); F.push(fl); if (c !== undefined) C.push(c); }
      if (F.length < 3) continue; level ??= med(F); if (C.length < 3) continue; const lo = Math.min(...C), hi = Math.max(...C), slope = hi - lo > .5; let c = med(C);
      if (slope) { c = -9; for (const q of RM) for (let i = 0; i < q.length; i += 2) { const u = q[i]; if (u <= a + .01 || u >= b - .01) continue; const h = hits(u, RM).find(y => y > med(F) + 1.7); if (h > c) c = h; } }      // a sloped ceiling: its highest corner
      got.push({ name, a, b, floor:med(F), ceil:c, slope, flat:C.filter(y => y > c - .1).length > 2, storey:f.id }); }
    if (level !== null) out.floors.push({ id:f.id, name:f.name, y:level });
    if (got.length) { const buried = (u, g) => soilAt(u) > g.ceil - 1; const A = got[0], B = got[got.length - 1]; if (!buried(left + .02, A) && !buried(A.a - .9, A)) out.rooms.push({ ...A, side:0 }); if (!buried(B.b + .9, B)) out.rooms.push({ ...B, side:1 }); }
  }
  const r4 = v => Math.round(v * 1e4) / 1e4; for (const q of out.rooms) { q.floor = r4(q.floor); q.ceil = r4(q.ceil); } for (const f of out.floors) f.y = r4(f.y); if (out.roof !== null) out.roof = r4(out.roof);
  // one line per room name on the sheet, and never two dimensions over the same height on one side
  const seen = new Set(), used = [[], []]; out.rooms = out.rooms.filter(q => { if (seen.has(q.name) || used[q.side].some(([a, b]) => q.floor < b - .1 && q.ceil > a + .1)) return false; seen.add(q.name); used[q.side].push([q.floor, q.ceil]); return true; });
  return out;
}
let want = null, busy = false;
function next() { if (!want || busy) return; const o = want; want = null; busy = true; const t = performance.now(), r = cap(o); r.id = o.id; r.axis = o.axis; r.at = o.at; r.sign = o.sign; r.K = o.K; r.ms = Math.round(performance.now() - t); postMessage(r, [r.bmp, ...(r.keep || []).map(k => k.list.buffer)]); busy = false; if (want) setTimeout(next); }
onmessage = e => { const m = e.data;
  if (m.data) { D = m.data; G = m.groups.map(g => ({ ...g, bins:{} })); ground = null; for (const [axis, at] of m.edges) { const r = cap({ axis, at, sign:1, K:90, only:true }); postMessage({ edge:true, axis, at, ...r }, [r.bmp]); } const t = performance.now(); findPieces(); postMessage({ ready:true, ms:Math.round(performance.now() - t), pieces:pieces.box.length }); }
  else { want = m; setTimeout(next); } };      // while one cut is being drawn, only the newest request is kept
