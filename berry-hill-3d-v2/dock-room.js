// The green room on the dock: its window is open, as in dock-17 and the tour video, with the pine room of dock-13 behind it (Mike 12-31).
// The boards that shut the window are taken out of the wall and the room behind is lined from that photo. Viewer metres.
import * as THREE from "three";
export function openHatch(room, site, light) {
  const g = room.geometry, P = g.attributes.position, I = g.index.array, v = new THREE.Vector3(), keep = []; room.updateWorldMatrix(true, false); let cut = 0;
  for (let t = 0; t < I.length; t += 3) {
    let shut = true; for (let k = 0; k < 3 && shut; k++) { v.fromBufferAttribute(P, I[t + k]).applyMatrix4(room.matrixWorld); const d = -.8437 * v.x - .5368 * v.z; shut = d > 40.7 && d < 40.866 && v.y > -12.2 && v.y < -11.355; }
    if (shut) cut++; else keep.push(I[t], I[t + 1], I[t + 2]);
  }
  if (!cut) return console.warn("dock window: nothing to open"); g.setIndex(keep);
  const load = n => { const t = new THREE.TextureLoader().load(`assets/dock/${n}.jpg?v=1`); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return t; }, mats = [];
  const mat = (map, color = 0xffffff) => { const m = new THREE.MeshBasicMaterial({ map, side:THREE.DoubleSide, toneMapped:false }); m.userData.base = new THREE.Color().setHex(color, THREE.LinearSRGBColorSpace); mats.push(m); return m; };
  const pine = load("pine"), box = new THREE.Group(); pine.wrapS = pine.wrapT = THREE.RepeatWrapping; box.name = "dock room";
  const quad = (a, b, y0, y1, m, ru = 1, rv = 1) => { const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.Float32BufferAttribute([a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]], 3)); q.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, ru, 0, ru, rv, 0, rv], 2)); q.setIndex([0, 1, 2, 0, 2, 3]); const o = new THREE.Mesh(q, m); o.raycast = () => {}; box.add(o); return o; };
  const wood = mat(pine, 0xd8c8b4), C = -12.42, T = -11.0, X = -16.02, Z = -48.66, R = -10.7;
  quad([-17.36, Z], [X, Z], C, T, mat(load("shelf"))); quad([-17.36, Z], [X, Z], T, R, wood, 1.3, .5);      // shelves and cabinet on the lake wall
  quad([X, Z], [X, -45.52], -13.3, R, wood, 3.1, 3.6); quad([X - .012, Z + .62], [X - .012, Z + 1.3], C, T, mat(load("clock")));      // the clock, and plain pine past it
  quad([X, -45.52], [-18.4, -45.52], -13.3, R, wood, 2.4, 3.6);
  const slab = (x0, y0, z0, x1, y1, z1, color) => { const o = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat(null, color)); o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); o.raycast = () => {}; box.add(o); };
  slab(-17.2, C - .05, Z, X, C, Z + .62, 0x4a2c20);      // the walnut counter
  const k = () => { const day = Math.min(1, light.skyAmt.value / .62), on = light.pavGlow.value; for (const m of mats) m.color.copy(m.userData.base).multiplyScalar(.16 + .60 * day * (light.sunAmt.value > .05 ? 1 : .5) + .55 * on); };
  box.traverse(o => { if (o.isMesh) o.onBeforeRender = k; }); k(); site.attach(box);
}
