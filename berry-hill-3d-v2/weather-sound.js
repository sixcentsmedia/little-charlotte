// Rain and thunder (Mike 12-31: "find real recordings for the rain and thunder"). Real recordings, all in the public domain:
// rain-light and thunder-near: National Park Service (Devils Postpile rain; Natural Sounds and Night Skies Division thunder), nps.gov/subjects/sound/gallery.htm
// rain-heavy, thunder-mid and thunder-far: ezwa, PDSounds records 683, 685 and 686, by way of Wikimedia Commons
// Inside the house everything is softer and duller. Thunder follows each flash by a moment: the nearer the strike, the sooner and sharper.
const CLAPS = [["thunder-near", .95, .78], ["thunder-mid", .6, .62], ["thunder-far", .2, .60]];      // file, nearness, loudness

// audio: the viewer's own sound (its on/off switch rules here too). hear(): is the 3D view on screen; inside(): is the camera in the house
export function buildWeatherSound({ audio, hear, inside }) {
  let g = null, last = -1; const claps = [], asked = new Set();
  const live = () => audio.ctx && audio.ctx.state === "running" && !(audio.ctx instanceof OfflineAudioContext);
  // each recording is fetched the first time its weather is picked
  const get = (name, then) => { if (asked.has(name)) return; asked.add(name); fetch(`assets/sfx/weather/${name}.mp3?v=1`).then(r => r.arrayBuffer()).then(b => g.ctx.decodeAudioData(b)).then(then).catch(console.warn); };
  function make() {
    const ctx = audio.ctx, node = (to, hz) => { const f = ctx.createBiquadFilter(), v = ctx.createGain(); f.type = "lowpass"; f.frequency.value = hz; f.Q.value = .3; v.gain.value = 0; f.connect(v).connect(to); return [f, v]; };
    const [dull, out] = node(audio.master, 16000), [wall, boom] = node(audio.master, 16000), gain = () => { const v = ctx.createGain(); v.gain.value = 0; v.connect(dull); return v; };
    g = { ctx, dull, out, wall, boom, light:gain(), heavy:gain() };
  }
  const loop = (name, secs, to) => get(name, b => { const s = g.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = .2; s.loopEnd = .2 + secs; s.connect(to); s.start(); });      // each file repeats its first half second at the end, so the turn is silent
  return {
    // rain down 7 dB and thunder down 2 dB on 12-31 (Mike: "rain is too loud, thunder is ok, maybe -2db")
    // called four times a second. rain 0..1, storm 0..1
    level(rain, storm) {
      if (!live() || !g && rain < .001) return; if (!g) make();
      if (rain > .001) { loop("rain-light", 20, g.light); if (storm > .001) { loop("rain-heavy", 24, g.heavy); for (const c of CLAPS) get(c[0], b => claps.push([...c, b])); } }
      const t = g.ctx.currentTime, on = hear() ? 1 : 0, inn = inside(), to = (p, v, s = .35) => p.setTargetAtTime(v, t, s);
      to(g.out.gain, on * (inn ? .5 : 1), on ? .35 : .12); to(g.dull.frequency, inn ? 900 : 16000); to(g.wall.frequency, inn ? 700 : 16000);
      to(g.boom.gain, on * (inn ? .60 : .79) * (storm > .05 ? 1 : 0), storm > .05 ? .12 : .6);
      to(g.light.gain, Math.min(1, rain / .45) * .22, .5); to(g.heavy.gain, storm * .27, .5);
    },
    strike() {
      if (!live() || !claps.length || !hear()) return null; let k; do k = Math.floor(Math.random() * claps.length); while (k === last && claps.length > 1); last = k;      // never the same clap twice running
      const [, near, loud, b] = claps[k], s = g.ctx.createBufferSource(), v = g.ctx.createGain(); s.buffer = b; s.playbackRate.value = .90 + .2 * Math.random(); v.gain.value = loud * (.85 + .15 * Math.random()); s.connect(v).connect(g.wall); s.start(g.ctx.currentTime + .2 + 2.4 * (1 - near)); return near; },
    get state() { return g && { out:g.out.gain.value, light:g.light.gain.value, heavy:g.heavy.gain.value, dull:g.dull.frequency.value, claps:claps.length }; },
  };
}
