// The loft bed rebuilt from Mike's photo (12-19): cedar frame, draped bedspread, throw and pillows, made in Blender and lit by the same light layers as the rooms.
// assets/bed/: bed.bin (shape + which old triangles go), bed.jpg (colour), bed_lamps.jpg and bed_sky.jpg (light). Same outside size as the old bed, so the walkway is unchanged.
import * as THREE from "three";
const V = "?v=62";
// The 27 biggest pictures (4096 px) come in at half size first, so the house opens sooner; the full ones replace them a moment after it shows (12-20).
const HALF = fetch(`assets/bed/half.json${V}`).then(r => r.ok ? r.json() : []).then(l => new Set(l)).catch(() => new Set()), sharpen = [];
const tex = name => HALF.then(half => new Promise((ok, no) => { const small = half.has(name), go = left => new THREE.TextureLoader().load(`assets/bed/${small ? name.replace(/\.jpg$/, ".half.jpg") : name}${V}`, t => { if (small) sharpen.push([t, name]); ok(t); }, undefined, e => left ? setTimeout(go, 500, left - 1) : no(e)); go(4); }));
// After the house shows: each full picture is decoded off the main thread, then sent up one at a time with a breath between.
export async function sharpenAll(renderer, need, idle = () => true) {
  for (const [t, name] of sharpen.splice(0)) {
    try { const bmp = await createImageBitmap(await (await fetch(`assets/bed/${name}${V}`)).blob(), { colorSpaceConversion:"none", premultiplyAlpha:"none", imageOrientation:"none" });
      while (!idle()) await new Promise(r => setTimeout(r, 250));
      t.image = bmp; t.needsUpdate = true; renderer.initTexture(t); need(); } catch {}
    await new Promise(r => setTimeout(r, 300));
  }
}
const get = async name => { for (let i = 0; ; i++) { try { const r = await fetch(`assets/bed/${name}${V}`); if (r.ok) return r; } catch (e) { if (i > 3) throw e; } if (i > 3) throw new Error("no " + name); await new Promise(r => setTimeout(r, 500)); } };

export async function buildBed(up, aniso = 8) {
  const [J, B, col, lamps, sky] = await Promise.all([get("bed.json").then(r => r.json()), get("bed.bin").then(r => r.arrayBuffer()), tex("bed.jpg"), tex("bed_lamps.jpg"), tex("bed_sky.jpg")]);
  const old = up.geometry; if (old.index.count !== J.codes * 3) throw new Error("the upstairs model changed: the old bed stays");
  for (const t of [col, lamps, sky]) { t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso; }
  // the old bed goes (1), the nightstand and its lamp slide clear of the bedspread (2)
  const code = new Uint8Array(B, J.at[4], J.codes), I = old.index.array, pos = old.attributes.position, keep = [], moved = new Set(), inv = up.matrixWorld.clone().invert(), step = new THREE.Vector3(J.shift, 0, 0).transformDirection(inv).multiplyScalar(J.shift / up.matrixWorld.getMaxScaleOnAxis()), v = new THREE.Vector3();
  const other = new Set(); for (let t = 0; t < code.length; t++) if (code[t] !== 2) for (let k = 0; k < 3; k++) other.add(I[t * 3 + k]);
  const P2 = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); P2[i * 3] = v.x; P2[i * 3 + 1] = v.y; P2[i * 3 + 2] = v.z; }
  for (let t = 0; t < code.length; t++) { if (code[t] === 1) continue; for (let k = 0; k < 3; k++) { const a = I[t * 3 + k]; keep.push(a); if (code[t] === 2 && !moved.has(a) && !other.has(a)) { moved.add(a); P2[a * 3] += step.x; P2[a * 3 + 1] += step.y; P2[a * 3 + 2] += step.z; } } }
  const g0 = old.clone(); g0.setAttribute("position", new THREE.BufferAttribute(P2, 3)); g0.setIndex(new THREE.BufferAttribute(new I.constructor(keep), 1)); g0.computeBoundingBox(); g0.computeBoundingSphere();
  const g = new THREE.BufferGeometry(), q = new Uint16Array(B, J.at[0], J.n * 4), p = new Float32Array(J.n * 3); for (let i = 0; i < J.n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = J.lo[k] + q[i * 4 + k] / 65535 * (J.hi[k] - J.lo[k]);
  g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.BufferAttribute(new Uint16Array(B, J.at[1], J.n * 2), 2, true)); g.setAttribute("normal", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(B, J.at[2], J.n * 4), 4), 3, 0, true)); g.setAttribute("aMid", new THREE.BufferAttribute(new Float32Array(J.n), 1)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(B, J.at[3], J.tris * 3), 1)); g.computeBoundingBox(); g.computeBoundingSphere();
  const zone = new THREE.DataTexture(new Uint8Array([...J.zone.map(z => Math.round(z * 255)), 255]), 1, 1); zone.needsUpdate = true; const none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); none.needsUpdate = true;
  const m = up.material.clone(); m.uniforms = { ...up.material.uniforms, tSun:{ value:none }, tSky:{ value:sky }, tLamps:{ value:lamps }, tZone:{ value:zone }, tBed:{ value:col }, bedL:{ value:new THREE.Vector3().setScalar(J.lampScale) }, bedA:{ value:new THREE.Vector3().setScalar(J.skyScale) }, bedS:{ value:new THREE.Vector3() } }; m.defines = { ...up.material.defines, BED:1 };
  up.geometry = g0; old.dispose(); const bed = new THREE.Mesh(g, m); bed.name = "loft_bed"; return bed;
}

// The other beds (12-19): main bedroom, lake bedroom, and the bunk room's two twins and two fulls; and the sofas and chairs (great = main floor, lower = lower level). One folder per room in assets/bed/; a pair shares one shape.
// lamp / sky / sun in bed.json are how bright the old cover was in each light, so the new beds sit at the same brightness as the room.
const share = {};      // the two halves of the great room chimney use the same pictures
export async function buildBeds(room, old, aniso = 8) {
  const f = n => `${room}/${n}`, J = await get(f("bed.json")).then(r => r.json()), pic = n => share[`${J.tex || room}/${n}`] ??= tex(`${J.tex || room}/${n}`), [B, col, lamps, sky] = await Promise.all([get(f("bed.bin")).then(r => r.arrayBuffer()), pic("col.jpg"), pic("lamps.jpg"), pic("sky.jpg")]);
  const I = old.geometry.index.array, first = old.userData.bedCode ?? new Uint32Array(I.length / 3).map((_, i) => i);      // where each triangle sat before the first room was cut out
  if (!old.userData.bedCode && I.length !== J.codes * 3) throw new Error("the house model changed: the old beds stay");
  for (const t of [col, lamps, sky]) { t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso; }
  const bits = new Uint8Array(B, J.codeAt), keep = [], from = []; for (let t = 0; t < first.length; t++) { const o = first[t]; if (bits[o >> 3] >> (7 - (o & 7)) & 1) continue; keep.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]); from.push(o); }
  const list = [], none = v => { const t = new THREE.DataTexture(new Uint8Array([...v.map(z => Math.round(z * 255)), 255]), 1, 1); t.needsUpdate = true; return t; };
  for (const k of J.kinds) {
    const g = new THREE.BufferGeometry(), q = new Uint16Array(B, k.at[0], k.n * 4), p = new Float32Array(k.n * 3); for (let i = 0; i < k.n; i++) for (let a = 0; a < 3; a++) p[i * 3 + a] = k.lo[a] + q[i * 4 + a] / 65535 * (k.hi[a] - k.lo[a]);
    g.setAttribute("uv", new THREE.BufferAttribute(new Uint16Array(B, k.at[1], k.n * 2), 2, true)); g.setAttribute("normal", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(B, k.at[2], k.n * 4), 4), 3, 0, true)); g.setAttribute("aMid", new THREE.BufferAttribute(new Float32Array(k.n), 1)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(B, k.at[3], k.tris * 3), 1));
    for (const b of k.beds) {
      const h = g.clone(); h.setIndex(g.index); for (const n of ["uv", "normal", "aMid"]) h.setAttribute(n, g.attributes[n]);      // only the position differs inside a pair
      const P = new Float32Array(p); for (let i = 0; i < P.length; i += 3) { P[i] += b.at[0]; P[i + 1] += b.at[1]; P[i + 2] += b.at[2]; }
      if (room === "kitliv") for (let i = 0; i < P.length; i += 3) if (P[i + 1] > .7805 && P[i] > (P[i + 1] > 1.15 ? -.09 : .01) && P[i] < .34 && P[i + 2] > -.03 && P[i + 2] < .4) P[i + 2] -= .04;      // the console table lamp stands 4 cm forward: its shade was in the wall (Mike 12-23)
      h.setAttribute("position", new THREE.BufferAttribute(P, 3)); h.computeBoundingBox(); h.computeBoundingSphere();
      const u = old.material.uniforms; old.material.uniforms = {}; const m = old.material.clone(); old.material.uniforms = u; m.uniforms = { ...u, tSun:{ value:sky }, tSky:{ value:sky }, tLamps:{ value:lamps }, tZone:{ value:none(b.zone) }, tBed:{ value:col }, bedL:{ value:new THREE.Vector3(...b.lamp) }, bedA:{ value:new THREE.Vector3(...b.sky) }, bedS:{ value:new THREE.Vector3(...b.sun) }, gloss:{ value:b.gloss || 0 } }; m.defines = { ...old.material.defines, BED:1, ...(k.mesh && { MESH:1 }), ...(b.name === "fl_stuff_door" && { PINE:1 }) };      // PINE: the pantry door takes the deeper wood colour of the walls (12-22) if (b.gloss < 0) delete m.defines.GROUND;      // rocks are not ground
     
      const o = new THREE.Mesh(h, m); o.name = b.name; list.push(o);
    }
  }
  const G = old.geometry.clone(); G.setIndex(new THREE.BufferAttribute(new I.constructor(keep), 1)); old.geometry.dispose(); old.geometry = G; old.userData.bedCode = new Uint32Array(from); return list;
}
