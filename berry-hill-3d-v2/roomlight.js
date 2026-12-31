// Lights up a room on the open floor: a gold line round its edge, a soft wash on the floor, a low glow along the walls and its name (Mike 12-31).
// The edges come from property.json: clean.floors[...].rooms[].area = [x0, z0, x1, z1] in viewer metres, and floorY for the height of that floor.
export function roomLight(H, host) {
  const { THREE, scene, camera, need } = H, GOLD = new THREE.Color().setHex(0xfdc82f, THREE.LinearSRGBColorSpace), W = .11, UP = 1.1, group = new THREE.Group(); group.renderOrder = 900; group.visible = false; scene.add(group);
  const flat = (opacity, depthTest) => new THREE.MeshBasicMaterial({ color:GOLD, transparent:true, opacity, depthTest, depthWrite:false, side:THREE.DoubleSide, toneMapped:false, fog:false });
  const line = flat(1, false), wash = flat(.2, false), glow = flat(.75, true); glow.vertexColors = true;
  const tag = document.createElement("div"); tag.className = "lxRoom"; tag.hidden = true; tag.innerHTML = '<b></b><span></span><button type="button">Step inside</button>'; host.append(tag);
  const [name, size, go] = tag.children, spot = new THREE.Vector3(); let on = false, t0 = 0, enter = null, still = matchMedia("(prefers-reduced-motion:reduce)").matches;
  go.addEventListener("click", e => { e.stopPropagation(); enter?.(); });
  const mesh = (pos, idx, mat, order, col) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); if (col) g.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); const m = new THREE.Mesh(g, mat); m.renderOrder = order; m.raycast = () => {}; m.frustumCulled = false; group.add(m); };
  const ends = [new THREE.Vector3(), new THREE.Vector3()], px = p => { spot.copy(p).project(camera); return [(spot.x + 1) / 2 * innerWidth, (1 - spot.y) / 2 * innerHeight, spot.z]; };
  function place() {      // the name stands above the room, or below it when the buttons along the top are in the way
    let [a, b] = ends.map(px); if (a[1] > b[1]) [a, b] = [b, a]; const under = a[1] < 100 + tag.offsetHeight, [x, y, z] = under ? b : a, off = z > 1 || x < 0 || x > innerWidth || y < 0 || y > innerHeight;
    tag.style.visibility = off ? "hidden" : ""; tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,${under ? "10px" : "calc(-100% - 10px)"})`; }
  let run = 0;
  function tick(t, me) { if (!on || me !== run) return; requestAnimationFrame(t => tick(t, me)); place();
    const a = Math.min(1, (t - t0) / 450); if (a < 1 || line.opacity !== 1) { const e = still ? 1 : a * (2 - a); line.opacity = e; wash.opacity = .2 * e; glow.opacity = .75 * e; need(); } }
  return {
    show(r, y, inside) {
      this.hide(); const [x0, z0, x1, z1] = r.area, h = y + .03;
      const out = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], inn = [[x0 + W, z0 + W], [x1 - W, z0 + W], [x1 - W, z1 - W], [x0 + W, z1 - W]];
      mesh(out.flatMap(([x, z]) => [x, h, z]), [0, 2, 1, 0, 3, 2], wash, 900);
      mesh([...out, ...inn].flatMap(([x, z]) => [x, h, z]), [0, 1, 2, 3].flatMap(i => { const j = (i + 1) % 4; return [i, j, i + 4, j, j + 4, i + 4]; }), line, 902);
      mesh([...inn.flatMap(([x, z]) => [x, h, z]), ...inn.flatMap(([x, z]) => [x, h + UP, z])], [0, 1, 2, 3].flatMap(i => { const j = (i + 1) % 4; return [i, j, i + 4, j, j + 4, i + 4]; }), glow, 901, [...Array(4).fill([1, 1, 1, .6]), ...Array(4).fill([1, 1, 1, 0])].flat());
      ends[0].set((x0 + x1) / 2, h, z0); ends[1].set((x0 + x1) / 2, h, z1); name.textContent = r.name; size.textContent = r.size; enter = inside; go.hidden = !inside;
      line.opacity = 0; t0 = performance.now(); on = group.visible = true; tag.hidden = false; { const me = ++run; requestAnimationFrame(t => tick(t, me)); } need();
    },
    hide() { if (!on) return; on = group.visible = false; tag.hidden = true; for (const m of [...group.children]) { m.geometry.dispose(); group.remove(m); } need(); },
  };
}
