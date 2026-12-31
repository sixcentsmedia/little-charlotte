// The planting bed by the front door (Mike 12-26: "Put them in"): the red Japanese maple at the corner, the evergreens along
// the stone, the low mounds, the broad-leaf bushes and the one by the porch post, matched to front-of-house-1 and -2.
// The maple is built in weeping-maple.js; the rest are grown by ProcThreeTree and thinned to about a third of the triangles. ?oldbed in the address shows the earlier plants.
import * as THREE from "three";
import { ThreeJSTreeGen, createMeshLOD, generateMaps } from "threejs-tree-gen";
import { wind, look } from "./trees-ptt.js";
import { buildMaple } from "./weeping-maple.js?v=1";

const KEEP = .3;      // how much of each full plant is drawn
const RES = 256;      // leaf and bark picture size: making these pictures is most of the load time
const KINDS = {
  mound:   { species:"Japanese Holly", height:.9, seed:41, variant:"vase", spread:.62, start:.05, organ:"none", leafSize:.12, leaf:"#465c2c", tips:"#8a9e56", density:1.8, gain:1.6 },
  azalea:  { species:"Satsuki Azalea", height:.6, seed:12, spread:.8, organ:"none", leaf:"#56702c", tips:"#8a9c3e", gain:1.35 },
  broad:   { species:"Mountain Laurel", height:1, seed:9, spread:.66, organ:"none", leaf:"#46602a", tips:"#7d9648", gain:1.2 },
  upright: { species:"Japanese Holly", height:1.3, seed:5, spread:.42, organ:"none", leaf:"#355227", tips:"#a9a34a", gain:1.4 },
};
// kind: [x, z, height in metres, turn], in viewer metres; each stands on the ground below it
const PLACES = {
  upright: [[-1.4, 7.1, 1.05, 0]],
  mound:   [[.1, 5.65, .8, 0], [1.3, 5.65, .85, 2], [2.9, 5.7, .85, 4], [4.6, 5.8, .85, 1]],
  azalea:  [[.3, 7, .42, 0], [1.1, 6.8, .28, 2], [2, 7, .32, 1], [1.7, 7.7, .36, 3]],
  broad:   [[3.7, 7.3, .5, 0], [4.7, 7.6, .55, 2], [6, 7.7, .5, 1]],
};
const MAPLE = [6.9, 5.9, -.35];      // x, z, turn

// The viewer's own tone curve goes on top of the library's materials, so the plants follow the time of day like the trees do.
export function dress(mat, gain) {
  const prior = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = function (shader, r) {
    prior?.call(this, shader, r);
    Object.assign(shader.uniforms, { uTone:look.tone, uExpo:look.expo });
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", `uniform float uTone, uExpo;
      vec3 bedTone(vec3 x){ x *= uExpo; return pow(clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.), vec3(1./2.2)); }
      void main() {`)
      .replace("#include <dithering_fragment>", `#include <dithering_fragment>\nif (uTone > .5) gl_FragColor.rgb = bedTone(gl_FragColor.rgb * ${gain.toFixed(2)});`);
  };
  mat.customProgramCacheKey = () => key() + "-bed" + gain;
}

export function shadowMaterial() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d"), q = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  q.addColorStop(0, "rgba(20,12,6,.75)"); q.addColorStop(.6, "rgba(20,12,6,.45)"); q.addColorStop(1, "rgba(20,12,6,0)");
  x.fillStyle = q; x.fillRect(0, 0, 128, 128);
  return new THREE.MeshBasicMaterial({ map:new THREE.CanvasTexture(c), transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-4, polygonOffsetUnits:-4 });
}

function clearOld(node) {
  const v = new THREE.Vector3();
  for (const n of ["veg_low", "veg_low_cards"]) {
    const o = node[n]; if (!o) continue;
    const g = o.geometry, I = g.index.array, P = g.attributes.position, keep = []; o.updateWorldMatrix(true, false);
    for (let t = 0; t < I.length; t += 3) {
      v.fromBufferAttribute(P, I[t]).applyMatrix4(o.matrixWorld);
      if (v.x > -2.2 && v.x < 9.6 && v.z > 4.4 && v.z < 9.4 && v.y < 2.5) continue;
      keep.push(I[t], I[t + 1], I[t + 2]);
    }
    g.setIndex(new THREE.BufferAttribute(new I.constructor(keep), 1));
  }
}

export function buildFrontBed(node) {
  const g = new THREE.Group(); g.name = "front bed"; g.userData.tick = () => {};
  if (!node.site || new URLSearchParams(location.search).has("oldbed")) return g;
  const t0 = performance.now(), ms = {}, plants = [];
  let twig = null;      // the bushes share one bark picture; their stems hardly show
  for (const [kind, { gain, ...rest }] of Object.entries(KINDS)) {
    const t = performance.now(), recipe = { ...rest, resolution:RES }, bark = twig ??= generateMaps(recipe, "bark");
    const full = new ThreeJSTreeGen(recipe, { bark, leaf:generateMaps(recipe, "leaf") }), light = createMeshLOD(full, KEEP);
    full.children.forEach(m => dress(m.material, gain)); plants.push([kind, recipe.height, full, light]); ms[kind] = Math.round(performance.now() - t);
  }

  const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), at = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), size = new THREE.Vector3();
  const spots = Object.values(PLACES).flat(), shade = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), shadowMaterial(), spots.length + 1); let s = 0, tris = 0;
  const groundAt = (x, z) => { ray.set(at.set(x, 12, z), down); return ray.intersectObject(node.site, false)[0]?.point.y ?? -.4; };
  node.site.updateWorldMatrix(true, false);
  for (const [kind, tall, full, light] of plants) {
    const list = PLACES[kind], meshes = light.children.map(m => { const im = new THREE.InstancedMesh(m.geometry, m.material, list.length); im.castShadow = im.receiveShadow = false; g.add(im); tris += m.geometry.index.count / 3 * list.length; return im; });
    list.forEach(([x, z, h, turn], i) => {
      const y = groundAt(x, z);
      m4.compose(at.set(x, y - .02, z), q.setFromAxisAngle(up, turn), size.setScalar(h / tall)); for (const m of meshes) m.setMatrixAt(i, m4);
      shade.setMatrixAt(s++, m4.compose(at.set(x + .05, y + .03, z + .05), q.identity(), size.setScalar(h * .72)));
    });
    for (const m of meshes) m.computeBoundingSphere();
    for (const m of full.children) m.geometry.dispose();
  }
  const t = performance.now(), maple = buildMaple(THREE, look, wind), [mx, mz, turn] = MAPLE, my = groundAt(mx, mz);
  maple.position.set(mx, my - .02, mz); maple.rotation.y = turn; g.add(maple); tris += maple.userData.tris; ms.maple = Math.round(performance.now() - t);
  shade.setMatrixAt(s++, m4.compose(at.set(mx + .05, my + .03, mz + .05), q.identity(), size.setScalar(1.5)));
  shade.computeBoundingSphere(); g.add(shade);
  clearOld(node);
  g.userData.tick = () => { for (const [, , full] of plants) full.updateWind(wind.time.value, Math.min(1, wind.strength.value)); };
  window.__frontBed = { group:g, ms, total:Math.round(performance.now() - t0), tris };
  return g;
}
