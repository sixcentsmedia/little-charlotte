// From @dgreenheck/ez-tree 1.1.0 (MIT): same textures, loaded by URL instead of a bundler import.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const url = p => new URL(`./assets/${p}`, import.meta.url).href;
const load = (p, srgb = true) => { const t = loader.load(url(p)); t.premultiplyAlpha = true; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
const bark = type => ({ ao:load(`bark/${type}_ao_1k.jpg`, false), color:load(`bark/${type}_color_1k.jpg`), normal:load(`bark/${type}_normal_1k.jpg`, false), roughness:load(`bark/${type}_roughness_1k.jpg`, false) });
const cache = { bark:{}, leaves:{} };

export function getBarkTexture(barkType, fileType, scale = { x:1, y:1 }) {
  const t = (cache.bark[barkType] ||= bark(barkType))[fileType];
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.x = scale.x; t.repeat.y = 1 / scale.y;
  return t;
}
export function getLeafTexture(leafType) { return cache.leaves[leafType] ||= load(`leaves/${leafType}_color.png`); }
