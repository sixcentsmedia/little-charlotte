// What you see out of the windows: woods all round. The lot is thickly wooded, so even the lake side shows trees,
// not open water (Mike, 12-14: "there really is no clear view of the lake"). Shown only while the camera is inside the house, so the outside view
// stays a clean model on its stand. Lit by the same live sun and sky as the trees (trees.js).
import * as THREE from "three";
import { growForest, toneMaterial } from "./trees.js";

const LOW = -10;      // the bottom of the wooded bank on the lake side, about 10 m below the main floor

// A repeatable random number, so the forest is the same on every visit.
function rng(seed) { let s = seed >>> 0; return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 >>> 0) / 4294967296); }
const noise = (x, z) => Math.sin(x * .13 + Math.sin(z * .07) * 2) * Math.cos(z * .11 + x * .03) + .5 * Math.sin(x * .31 - z * .27);

// block: the land block's box; site: its mesh (used to read the ground height at the block's edges).
export function buildSurroundings(block, site) {
  const root = new THREE.Group(); root.name = "surroundings"; root.visible = false;
  const { min, max } = block, ray = new THREE.Raycaster(), dn = new THREE.Vector3(0, -1, 0);
  const groundAt = (x, z) => { ray.set(new THREE.Vector3(x, 40, z), dn); const h = ray.intersectObject(site, false)[0]; return h ? h.point.y : null; };
  // Edge heights, sampled every 4 m around the block, so the skirt meets the model.
  const edge = [];
  for (let x = min.x + .6; x <= max.x - .6; x += 4) for (const z of [min.z + .6, max.z - .6]) { const y = groundAt(x, z); if (y !== null) edge.push([x, z, y]); }
  for (let z = min.z + .6; z <= max.z - .6; z += 4) for (const x of [min.x + .6, max.x - .6]) { const y = groundAt(x, z); if (y !== null) edge.push([x, z, y]); }
  const edgeY = (x, z) => { let w = 0, s = 0; for (const [ex, ez, ey] of edge) { const k = 1 / (1e-3 + (ex - x) ** 2 + (ez - z) ** 2) ** 1.5; w += k; s += k * ey; } return w ? s / w : -3; };

  // Ground height outside the block: the lake side (-z) falls away down a wooded bank; the road side (+z) climbs gently.
  const height = (x, z) => {
    const cx = Math.max(min.x, Math.min(max.x, x)), cz = Math.max(min.z, Math.min(max.z, z)), d = Math.hypot(x - cx, z - cz);
    let y = edgeY(cx, cz) + noise(x, z) * Math.min(1, d / 10) * .8;
    if (z < min.z) y = THREE.MathUtils.lerp(y, LOW + noise(x * 1.7, z) * 1.2, THREE.MathUtils.smoothstep(min.z - z, 2, 26));
    else if (z > max.z) y += (z - max.z) * .12;
    if (d < .01) y -= 1.5;      // under the block: tucked out of sight
    if (Math.abs(x) < 9 && Math.abs(z) < 8.5) y = LOW;      // never through the lower level of the house
    return y;
  };

  // Forest floor skirt, 260 m across.
  const geo = new THREE.PlaneGeometry(260, 260, 130, 130).rotateX(-Math.PI / 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  geo.computeVertexNormals();
  const floorTex = new THREE.TextureLoader().load("assets/detail/mulch.jpg"); floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(90, 90); floorTex.colorSpace = THREE.SRGBColorSpace; floorTex.anisotropy = 8;
  root.add(new THREE.Mesh(geo, toneMaterial(new THREE.MeshLambertMaterial({ color:0x8c7a66, map:floorTex }))));

  // Behind the nearest trees: a ragged wall of more woods, so gaps between trunks show forest, not empty sky.
  const wall = new THREE.CylinderGeometry(72, 72, 1, 720, 1, true), wp = wall.attributes.position;
  for (let i = 0; i < wp.count; i++) { const a = Math.atan2(wp.getZ(i), wp.getX(i)); wp.setY(i, wp.getY(i) > 0 ? 30 + 3 * Math.sin(a * 9 + 1) + 2 * Math.sin(a * 41) + 1.4 * Math.sin(a * 173) + .8 * Math.sin(a * 431) : 0); }
  wall.computeVertexNormals();
  const far = new THREE.Mesh(wall, new THREE.MeshBasicMaterial({ color:0x3d5a33, side:THREE.BackSide, fog:false }));      // drawn flat, in the sky's colour space
  far.position.y = LOW - 2; root.add(far);

  // The trees: tall oaks with high open crowns, willow oaks, some loblolly pine, small trees under them.
  const rand = rng(1329), kinds = { oak:[], willowOak:[], pine:[], understory:[] }, R = 50;
  for (let n = 0; n < 6000 && Object.values(kinds).reduce((a, k) => a + k.length, 0) < 200; n++) {
    const x = (rand() * 2 - 1) * R, z = (rand() * 2 - 1) * R;
    if (x > min.x - 2 && x < max.x + 2 && z > min.z - 2 && z < max.z + 2) continue;      // the model's own ground has its own trees
    if (Math.hypot(x, z) > R) continue;
    const y = height(x, z), lake = z < min.z, gap = lake ? 13 : 28;      // thickest on the lake side: about 3.6 m apart there, 5.3 m elsewhere
    if (Object.values(kinds).some(k => k.some(([tx, , tz]) => (tx - x) ** 2 + (tz - z) ** 2 < gap))) continue;
    const r = lake && rand() < .25 ? .95 : rand(), turn = rand() * 6.28, s = .8 + rand() * .45;      // a few more small trees on the bank fill the middle height
    if (r < .45) kinds.oak.push([x, y, z, 21 * s, turn]);
    else if (r < .65) kinds.willowOak.push([x, y, z, 18 * s, turn]);
    else if (r < .8) kinds.pine.push([x, y, z, 24 * s, turn]);
    else kinds.understory.push([x, y, z, 6 * s, turn]);
  }
  let seed = 400;
  for (const [kind, places] of Object.entries(kinds)) if (places.length) {
    const off = ([x, , z]) => Math.hypot(Math.max(min.x - x, 0, x - max.x), Math.max(min.z - z, 0, z - max.z));      // metres from the model's ground
    const near = places.filter(p => off(p) < 12), far = places.filter(p => off(p) >= 12);      // 12-14 Mike: they don't all have to move; only the first row by the house sways
    if (near.length) root.add(growForest(kind, seed++, near, .45));
    if (far.length) root.add(growForest(kind, seed++, far, .45, true, true));
  }

  const fog = new THREE.Fog(0xc7d6e2, 45, 220), sky = new THREE.Color();
  return {
    root, fog, count:Object.values(kinds).reduce((a, k) => a + k.length, 0),
    // Sky seen from the windows: soft blue by day, warm at dusk, the page's night blue after dark.
    sky(dusk, night, nightCol) {
      sky.setRGB(.75, .86, .96).lerp(new THREE.Color(.86, .72, .66), dusk * .7).lerp(nightCol, night); fog.color.copy(sky);
      far.material.color.setRGB(.16, .24, .14).lerp(sky, .3).multiplyScalar(1 - .8 * night);      // deep woods, softened a little by the haze
      return sky;
    },
  };
}
