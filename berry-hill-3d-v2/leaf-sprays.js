// Real-sized oak leaves (Mike 12-24: "these leaves seem way too long and big"). The tree library draws ONE leaf on each
// cut-out, 0.4-0.5 m long, and its lighter trees stretch that to over a metre. Here each cut-out carries a twig of many
// small leaves instead, painted from the library's own leaf pictures, so the trees keep the same number of triangles.
import { createMaps } from "./vendor/procthreetree/src/maps.js";

// width: cut-out width / length. leaf: leaf length / cut-out length. shoots: side shoots. step: gap between leaves along a shoot.
// clear: how close two leaves may sit (in leaf lengths), so light shows between them. turn: how far a leaf leans off its shoot.
export const SPRAY = {
  oak:       { width:.90, leaf:.235, shoots:6, step:.055, clear:.34, turn:[.35, 1.15] },      // white oak: lobed leaves
  willowOak: { width:.80, leaf:.185, shoots:6, step:.034, clear:.20, turn:[.30, .95] },       // willow oak: narrow leaves
};

const rand = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

// aspect = width / length of the single leaf in the library's picture
export function sprayMaps(leaf, kind, aspect, size = 1024) {
  const s = SPRAY[kind], n0 = leaf.albedo.image.width, half0 = n0 / 2, half = size / 2, rnd = rand(kind.length * 977 + 5);
  const src = ["albedo", "normal", "orm"].map(k => leaf[k].image.data), out = src.map(() => new Uint8ClampedArray(size * size * 4));
  for (let i = 0; i < size * size * 4; i += 4) { out[1][i] = out[1][i + 1] = 128; out[1][i + 2] = out[1][i + 3] = 255; out[2][i] = 255; out[2][i + 1] = 190; out[2][i + 3] = 128; }
  // The clear part keeps the leaf's own green, so no dark rim shows at the edges.
  let mean = [0, 0, 0], c = 0; for (let i = 0; i < src[0].length; i += 4) if (src[0][i + 3] > 200) { for (let k = 0; k < 3; k++) mean[k] += src[0][i + k]; c++; } mean = mean.map(v => v / c);
  for (let i = 0; i < size * size * 4; i += 4) for (let k = 0; k < 3; k++) out[0][i + k] = mean[k];

  for (let tile = 0; tile < 4; tile++) {
    const ox = tile % 2 * half, oy = (tile >> 1) * half;      // cut-out space: x -width/2 to width/2, y 0 (where it joins the branch) to 1
    const put = (px, py, rgb, a, nx, ny, rough) => { const i = ((oy + py) * size + ox + px) * 4;
      for (let k = 0; k < 3; k++) out[0][i + k] = rgb[k]; out[0][i + 3] = a; out[1][i] = 128 + nx * 110; out[1][i + 1] = 128 + ny * 110; out[1][i + 2] = 128 + 127 * Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)); out[2][i + 1] = rough; };
    // a crooked main twig with side shoots of uneven length, no two the same
    const line = (x, y, a, len, w) => { const pts = [[x, y, a]], n = Math.ceil(len / .02); let lean = (rnd() - .5) * .05;
      for (let i = 0; i < n; i++) { if (rnd() < .25) lean = (rnd() - .5) * .12; a += lean; x += Math.sin(a) * .02; y += Math.cos(a) * .02; pts.push([x, y, a]); } return { pts, w }; };
    const main = line(0, 0, (rnd() - .5) * .16, .93 - s.leaf, .0062), shoots = [main]; let side = rnd() < .5 ? -1 : 1;
    for (let i = 0; i < s.shoots; i++) { const t = .10 + (i + rnd() * .6) / s.shoots * .72, [x, y, a] = main.pts[Math.floor(t * (main.pts.length - 1))];
      shoots.push(line(x, y, a + side * (.62 + rnd() * .5), (s.width * .5 - s.leaf * .62) * (.62 + rnd() * .5), .0042)); side = -side; }
    const leaves = [], room = f => { const cx = f.x + Math.sin(f.a) * f.l * .55, cy = f.y + Math.cos(f.a) * f.l * .55, m = f.l * .5; f.cx = cx; f.cy = cy;
      return Math.abs(f.x + Math.sin(f.a) * f.l) < s.width / 2 - .02 && f.y + Math.cos(f.a) * f.l < .985 && cy > m * .6 && leaves.every(o => { const dx = o.cx - cx, dy = o.cy - cy, u = dx * Math.sin(f.a) + dy * Math.cos(f.a), v = dx * Math.cos(f.a) - dy * Math.sin(f.a); return Math.hypot(u * .55, v) > s.clear * s.leaf; }); };
    for (const h of shoots) { const last = h.pts.at(-1); let hand = rnd() < .5 ? -1 : 1;
      const add = ([x, y, a], turn, l) => { const f = { x, y, a:a + turn, l:s.leaf * l }; if (room(f)) leaves.push(f); };
      add(last, (rnd() - .5) * .3, .95 + rnd() * .15);
      for (let d = 0; d < h.pts.length - 1; d += s.step / .02) { const p = h.pts[h.pts.length - 1 - Math.floor(d)]; for (const g of [hand, -hand]) add(p, g * (s.turn[0] + rnd() * (s.turn[1] - s.turn[0])), .72 + rnd() * .36); hand = -hand; } }
    for (const h of shoots) for (let i = 1; i < h.pts.length; i++) { const [xa, ya] = h.pts[i - 1], [xb, yb] = h.pts[i], w = h.w * (1.2 - .6 * i / h.pts.length), rx = w / s.width * half, ry = w * half;
      for (let k = 0; k <= 6; k++) { const X = ((xa + (xb - xa) * k / 6) / s.width + .5) * half, Y = (ya + (yb - ya) * k / 6) * half;
        for (let py = Math.max(0, Math.floor(Y - ry)); py <= Math.min(half - 1, Y + ry); py++) for (let px = Math.max(1, Math.floor(X - rx)); px <= Math.min(half - 2, X + rx); px++) put(px, py, mean.map(v => v * .6), 255, 0, 0, 215); } }
    // the leaves, back ones first; each a little lighter or darker and tipped its own way, so they read as separate leaves
    for (const f of leaves.sort((p, q) => p.y - q.y)) {
      const v = Math.floor(rnd() * 4), vx = v % 2 * half0, vy = (v >> 1) * half0, shade = .74 + rnd() * .46, tilt = (rnd() - .5) * .7, dx = Math.sin(f.a), dy = Math.cos(f.a), wide = f.l * aspect, r = f.l * 1.05 + wide;
      const x0 = Math.max(1, Math.floor(((f.x - r) / s.width + .5) * half)), x1 = Math.min(half - 1, Math.ceil(((f.x + r) / s.width + .5) * half)), y0 = Math.max(1, Math.floor((f.y - r) * half)), y1 = Math.min(half - 1, Math.ceil((f.y + r) * half));
      for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) {
        const X = ((px + .5) / half - .5) * s.width - f.x, Y = (py + .5) / half - f.y, along = (X * dx + Y * dy) / f.l, across = (X * dy - Y * dx) / wide + .5;
        if (along <= 0 || along >= 1 || across <= 0 || across >= 1) continue;
        const j = ((vy + Math.floor(along * half0)) * n0 + vx + Math.floor(across * half0)) * 4; if (src[0][j + 3] < 110) continue;
        const nx = (src[1][j] - 128) / 127 + tilt, ny = (src[1][j + 1] - 128) / 127;
        put(px, py, [src[0][j] * shade, src[0][j + 1] * shade, src[0][j + 2] * shade], 255, Math.max(-.7, Math.min(.7, nx * dy + ny * dx)), Math.max(-.7, Math.min(.7, ny * dy - nx * dx)), src[2][j + 1]);
      }
    }
  }
  return createMaps({ albedo:out[0], normal:out[1], orm:out[2], tree:true }, size, "leaf");
}

// The library's cut-outs are only as wide as one leaf: widen each about its own centre line to fit a twig.
export function widenBlades(geometry, count, kind, aspect) {
  const p = geometry.attributes.position, a = p.array, k = SPRAY[kind].width / aspect;
  for (let v = 0; v + 2 < count * 6; v += 3) for (const e of [0, 2]) for (let j = 0; j < 3; j++) a[(v + e) * 3 + j] = a[(v + 1) * 3 + j] + (a[(v + e) * 3 + j] - a[(v + 1) * 3 + j]) * k;
  p.needsUpdate = true;
}
