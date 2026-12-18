// The npm package ships 16 JSON presets; Berry Hill passes its own options, so presets are not copied.
import TreeOptions from './options.js';
export function loadPreset() { return new TreeOptions(); }
