// "Grab your camera" (Mike 12-20): hold a real camera inside the model. Lens, exposure, focus, hand shake, looks and light.
// Hooked into index.html by ~/.claude/scripts/berry-painted/cam/patch.py. Distances inside are metres; the menu shows feet.
import * as THREE from "three";

const FT = 3.28084, V3 = THREE.Vector3, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ramp = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const SENSOR_W = 36, SENSOR_H = 20.25;      // full frame, 16:9

// ---- the menu: [setting, label, low, high, step, unit]
const MENU = {
  Video:[
    ["", [["aa", "Anti-aliasing", 0, 3, 1, ""], ["post", "Focus blur quality", 0, 3, 1, ""], ["screen", "Screen percentage", 50, 100, 5, "%"]]],
  ],
  Camera:[
    ["Exposure", [["aperture", "Aperture", 1.2, 22, .1, "f/"], ["shutter", "Shutter speed", 1, 16000, 1, "1/s", "number"], ["comp", "Exposure comp.", -5, 5, .1, "EV"], ["photo", "Photographic exposure", "check"], ["iso", "ISO", 25, 102400, 1, "", "number"], ["angle", "Shutter angle", 1, 360, 1, "deg", "number"], ["fps", "Capture rate", 1, 240, 1, "fps", "number"]]],
    ["Lens and movement", [["squeeze", "Squeeze factor", 1, 2, .05, "x"], ["zoomStep", "Zoom step", .5, 20, .5, "mm"], ["bokeh", "Bokeh size", .2, 8, .1, "%"], ["flare", "Flare int.", 0, 2, .05, "x"], ["lag", "Lag speed", .5, 12, .1, ""], ["rot", "Rot. speed", .1, 2, .05, ""], ["speed", "Char. speed", .05, 2, .05, ""], ["shake", "Shake power", 0, 5, .1, ""]]],
    ["Focus", [["focus", "Focus mode", "select", [["center", "Center AF"], ["point", "Picked point"], ["manual", "Manual"]]], ["dist", "Focus distance", .5, 900, .1, "ft", "number"], ["pick", "Pick focus (K)", "button"], ["pickNote", "", "note"]]],
    ["Options", [["bars", "Constrain ratio", "check"], ["lock", "Lock mode", "check", "J: select target / J again: unlock"], ["fly", "Flying (G)", "check"], ["debug", "Draw debug", "check"], ["useAngle", "Use shutter angle", "check"], ["shutterBlur", "Shutter controls motion blur", "check"]]],
  ],
  Effects:[
    ["", [["sharp", "Sharpness", 0, 2, .05, ""], ["maxBlur", "MB max blur", 0, 5, .1, "%"], ["blur", "MB amount", 0, 5, .1, ""], ["grain", "Grain intensity", 0, 100, .2, "%"], ["dirt", "Dirt", 0, 100, .2, ""], ["bloomScale", "Bloom scale", 0, 50, .2, ""], ["bloom", "Bloom", 0, 10, .1, "x"], ["sat", "Saturation", 0, 2, .05, "x"], ["contrast", "Contrast", 0, 2, .05, "x"], ["ca", "C aberration", 0, 4.5, .1, "%"], ["caOff", "C offset", 0, 100, 1, "%"]]],
  ],
  Lighting:[
    ["", [["timeSpeed", "Time speed", 0, 4, .1, "h/s"], ["north", "North offset", -180, 180, .2, "\u00b0"], ["hour", "Time", 0, 24, .1, "h"], ["date", "Date", "date"], ["sunNote", "", "note"]]],
  ],
};
const FOLDED = new Set(["Options"]);
const SUBS = { Video:"How sharp and smooth the picture is drawn.", Camera:"Lens, exposure and focus. Drag a slider or type a number.", Effects:"The look of the picture, like a film camera.", Lighting:"The real sun at Lake Tillery, by date and time." };
const ICON = {"Video": "M3 6h12v12H3zM15 10l6-3v10l-6-3z", "Camera": "M4 7h4l2-2h4l2 2h4v12H4zM12 10a3.5 3.5 0 1 0 .01 0z", "Effects": "M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z", "Lighting": "M12 2a6 6 0 0 0-3 11v3h6v-3a6 6 0 0 0-3-11zM9 19h6v2H9z"};
const START = { aa:2, post:2, screen:100, squeeze:1, zoomStep:5, bokeh:1.9, flare:0, lag:6, rot:.5, speed:.5, shake:0, aperture:2.8, comp:0, photo:false, iso:400, shutter:60, angle:180, fps:30,
  focus:"center", dist:15, bars:false, lock:false, fly:false, debug:false, useAngle:false, shutterBlur:true, sharp:0, maxBlur:4, blur:1, grain:0, dirt:0, bloom:0, bloomScale:10, north:0, date:"", sat:1, contrast:1, ca:0, caOff:50, hour:12, timeSpeed:.5, run:false, torch:false };

const VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";
const HEAD = "precision highp float; varying vec2 vUv; uniform sampler2D tPic, tDepth; uniform float near, far;\n float dist(vec2 p){ return near * far / (far - texture2D(tDepth, p).x * (far - near)); }\n";

// Focus blur, flashlight and exposure. Comes out in linear light with the highlights kept above 1 for the glow.
const LENS = HEAD + /* glsl */`
  uniform vec2 res; uniform float focus, cocK, maxR, squeeze, gain, torch; uniform mat4 invP;
  float coc(float d){ return min(maxR, abs(cocK * .5 * (d - focus) / d)); }
  vec3 lin(vec3 c){ return pow(max(c, 0.), vec3(2.2)); }
  vec3 eye(vec2 p){ vec4 q = invP * vec4(p * 2. - 1., texture2D(tDepth, p).x * 2. - 1., 1.); return q.xyz / q.w; }
  void main(){
    float cd = dist(vUv), cs = coc(cd); vec3 sum = lin(texture2D(tPic, vUv).rgb); float tot = 1.;
    #if TAPS > 0
    if (maxR > .6) {
      float turn = 6.28318 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), gap = maxR / float(TAPS);
      for (int i = 0; i < TAPS; i++) {
        float r = (float(i) + .6) * gap, a = float(i) * 2.399963 + turn, w = r + .4; vec2 p = vUv + vec2(cos(a) / squeeze, sin(a)) * r / res;
        float sd = dist(p), ss = coc(sd); if (sd > cd) ss = min(ss, cs * 2.);      // a sharp thing in front keeps its edge
        vec3 s = lin(textureLod(tPic, p, clamp(log2(sqrt(6.28 * r * gap)) - .5, 0., 2.)).rgb);
        sum += mix(sum / tot, s, smoothstep(r - .7, r + .7, ss)) * w; tot += w; } }
    #endif
    vec3 c = sum / tot;
    if (torch > 0. && cd < far * .9) {
      vec2 h = 1.5 / res; vec3 p = eye(vUv), ax = eye(vUv + vec2(h.x, 0.)) - p, bx = p - eye(vUv - vec2(h.x, 0.)), ay = eye(vUv + vec2(0., h.y)) - p, by = p - eye(vUv - vec2(0., h.y));
      vec3 n = normalize(cross(abs(ax.z) < abs(bx.z) ? ax : bx, abs(ay.z) < abs(by.z) ? ay : by)), l = normalize(-p); float cone = smoothstep(.90, .985, dot(-l, vec3(0., 0., -1.)));
      c += (c * 9. + .012) * torch * cone * (.35 + .65 * max(0., dot(n, l))) * min(1.6, 14. / (dot(p, p) + 3.)); }
    gl_FragColor = vec4(c * gain, 1.); }`;

const MOTION = HEAD + /* glsl */`
  uniform mat4 invVP, prevVP; uniform float amount, longest, aspect;
  void main(){
    vec4 w = invVP * vec4(vUv * 2. - 1., texture2D(tDepth, vUv).x * 2. - 1., 1.), q = prevVP * vec4(w.xyz / w.w, 1.); vec2 v = (vUv - (q.xy / q.w * .5 + .5)) * amount;
    float l = length(v * vec2(aspect, 1.)); if (q.w <= 0. || l < .0006) { gl_FragColor = texture2D(tPic, vUv); return; }
    v *= min(1., longest / l); vec3 s = vec3(0.); float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    for (int i = 0; i < 16; i++) s += texture2D(tPic, clamp(vUv + v * ((float(i) + j) / 16. - .5), .001, .999)).rgb;
    gl_FragColor = vec4(s / 16., 1.); }`;

const BLUR = /* glsl */`
  precision highp float; varying vec2 vUv; uniform sampler2D tPic; uniform vec2 dir; uniform float cut;
  void main(){ vec3 s = vec3(0.); float t = 0.;
    for (int i = -7; i <= 7; i++) { float x = float(i), w = exp(-x * x / 18.); vec3 c = texture2D(tPic, vUv + dir * x).rgb; if (cut > 0.) { float m = max(c.r, max(c.g, c.b)); c = min(c, 6.) * smoothstep(cut, cut + .5, m); } s += c * w; t += w; }
    gl_FragColor = vec4(s / t, 1.); }`;

const FINAL = HEAD + /* glsl */`
  uniform sampler2D tGlow, tWide, tDirt; uniform vec2 res, sun; uniform float bloom, dirt, sharp, grain, sat, contrast, ca, caOff, gain, flare, sunOn, bokeh, squeeze, time;
  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + time) * 43758.5453); }
  vec3 ghost(vec2 p, vec2 c, float r, vec3 tint){ vec2 d = (p - c) * vec2(squeeze, 1.); float a = atan(d.y, d.x), k = cos(3.14159 / 7.) / cos(mod(a, 6.28318 / 7.) - 3.14159 / 7.), l = length(d) / (r * k); return tint * (smoothstep(1., .93, l) * (.35 + .65 * l * l)); }
  void main(){
    float asp = res.x / res.y; vec2 q = vUv - .5; float r = length(q) * 1.4142, e = ca * max(0., r - caOff) / max(.05, 1. - caOff);
    vec3 c = texture2D(tPic, vUv).rgb; if (e > 0.) { c.r = texture2D(tPic, vUv - q * e).r; c.b = texture2D(tPic, vUv + q * e).b; }
    if (sharp > 0.) { vec2 h = 1. / res; vec3 m = (texture2D(tPic, vUv + vec2(h.x, 0.)).rgb + texture2D(tPic, vUv - vec2(h.x, 0.)).rgb + texture2D(tPic, vUv + vec2(0., h.y)).rgb + texture2D(tPic, vUv - vec2(0., h.y)).rgb) * .25; c = max(vec3(0.), c + clamp(c - m, -.15, .15) * sharp * 1.6); }
    vec3 glow = vec3(0.); if (bloom > 0. || dirt > 0.) { vec3 g = texture2D(tGlow, vUv).rgb, w = texture2D(tWide, vUv).rgb; c += (g * .5 + w * .7) * bloom; glow = w * 1.5 + g * .4; }
    if (flare > 0. && sunOn > 0.) {
      float seen = 0.; for (int i = 0; i < 12; i++) { float a = float(i) * 2.4; vec2 p = sun + vec2(cos(a) / asp, sin(a)) * .004 * sqrt(float(i)); seen += (p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1.) ? 0. : step(far * .9, dist(p)); }
      float k = flare * sunOn * seen / 12.;
      if (k > 0.) { vec2 A = vec2(asp, 1.), p = q * A, s = (sun - .5) * A, d = p - s; float l = length(d), b = bokeh; vec3 f = vec3(1., .86, .62) * (.0016 / (l * l + .0016) + .05 / (l * 9. + .12) * .5);
        f += vec3(1., .7, .4) * exp(-abs(d.y) * 260.) * exp(-abs(d.x) * 2.2) * .5 * (squeeze - .6);
        f += ghost(p, s * .55, b * .9, vec3(.10, .07, .03)) + ghost(p, s * .28, b * .5, vec3(.05, .10, .06)) + ghost(p, -s * .18, b * 1.5, vec3(.03, .06, .10)) + ghost(p, -s * .45, b * .7, vec3(.12, .06, .04)) + ghost(p, -s * .75, b * 2.4, vec3(.04, .05, .09)) + ghost(p, -s * 1.1, b * 3.6, vec3(.06, .05, .02));
        c += f * k; glow += vec3(1., .88, .7) * k * .5 * exp(-l * 1.6); } }
    if (dirt > 0.) c += glow * texture2D(tDirt, vUv).r * dirt;
    if (gain > 1.) c = c / (1. + (1. - 1. / gain) * c);      // bright parts roll off instead of clipping hard
    c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
    c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, sat); c = (c - .5) * contrast + .5;
    if (grain > 0.) { vec2 g = floor(gl_FragCoord.xy / max(1., res.y / 1100.)); c += (hash(g) + hash(g + 7.3) - 1.) * grain * .16 * (1. - .5 * dot(c, vec3(.333))); }
    gl_FragColor = vec4(clamp(c, 0., 1.), 1.); }`;

const PROBE = HEAD + /* glsl */`
  uniform vec2 at, spread;
  void main(){ float d = min(texture2D(tDepth, clamp(at + (gl_FragCoord.xy - 1.5) * spread, .001, .999)).x, .999999); vec4 e = fract(d * vec4(1., 255., 65025., 16581375.)); gl_FragColor = e - e.yzww * vec4(1. / 255., 1. / 255., 1. / 255., 0.); }`;

const CSS = /* css */`
  .camui { display:none; } .camming .camui { display:block; }
  .camming .facts, .camming .rooms, .camming .side, .camming .foot, .camming .tools, .camming .tabs, .camming .hint, .camming .help, .camming .pcard, .camming #hide, .camming #xp { display:none !important; }
  .camming .stage { position:fixed !important; inset:0 !important; margin:0 !important; z-index:30 !important; }
  .camming .view::before { display:none; }
  .camming #c { cursor:grab; } .camming #c:active { cursor:grabbing; } .camming.picking #c { cursor:crosshair; } .camming.shut #c { cursor:pointer; }
  .camui { color:#fff; font:600 13px/1.2 'Segoe UI', system-ui, sans-serif; }
  .camui button, .camui select, .camui input { font:inherit; color:inherit; }
  .camhow { position:absolute; zoom:var(--z,1); right:calc(16px / var(--z,1)); top:calc(16px / var(--z,1)); z-index:6; width:300px; border-radius:14px; overflow:hidden; font:400 13.5px/1.3 Inter, 'Segoe UI', system-ui, sans-serif; text-shadow:0 1px 2px rgba(0,0,0,.6); } .shut .camhow { display:none; }
  .camhow > button { width:100%; display:flex; justify-content:space-between; align-items:center; padding:12px 16px; border:0; background:none; color:#fdc82f; font:700 13px 'Chakra Petch', sans-serif; letter-spacing:.12em; text-transform:uppercase; cursor:pointer; text-shadow:none; } .camhow > button::after { content:"\\2212"; color:#cfd3df; font-size:15px; } .camhow.fold > button::after { content:"+"; }
  .camhow dl { display:grid; grid-template-columns:auto 1fr; gap:7px 12px; margin:0; padding:0 16px 14px; align-items:center; } .camhow.fold dl { display:none; }
  .camhow dt { white-space:nowrap; color:#fff; } .camhow dd { margin:0; color:#d5dae6; }
  .camhow kbd { display:inline-block; min-width:17px; padding:1px 5px; margin-right:2px; border:1px solid rgba(255,255,255,.55); border-radius:4px; text-align:center; font:700 12px 'JetBrains Mono', Consolas, monospace; color:#fff; background:rgba(0,0,0,.25); }
  .camhow .m { display:inline-block; padding:1px 6px; border-radius:9px; background:rgba(253,200,47,.18); border:1px solid rgba(253,200,47,.55); font:600 12px 'Chakra Petch', sans-serif; letter-spacing:.04em; color:#fff; }
  .camhow hr { grid-column:1 / -1; width:100%; height:1px; margin:2px 0; border:0; background:rgba(255,255,255,.12); }
  .camglass { background:rgba(14,12,24,.4); -webkit-backdrop-filter:blur(14px) saturate(1.2); backdrop-filter:blur(14px) saturate(1.2); border:1px solid rgba(255,255,255,.16); box-shadow:0 10px 30px rgba(0,0,0,.25); }
  .cammenu { position:absolute; zoom:var(--z,1); left:calc(16px / var(--z,1)); top:calc(16px / var(--z,1)); z-index:6; display:flex; width:var(--w,350px); max-height:calc(100% - (50px + 102px * var(--dz,1)) / var(--z,1)); border-radius:14px; overflow:hidden; font:400 12px/1.2 Inter, 'Segoe UI', system-ui, sans-serif; text-shadow:0 1px 2px rgba(0,0,0,.6); }
  .shut .cammenu { display:none; } .camopen { display:none; }
  .camui .camexit { display:none; position:absolute; right:16px; top:16px; z-index:6; align-items:center; gap:9px; padding:9px 16px 9px 10px; border:0; border-radius:99px; background:rgba(8,10,13,.78); -webkit-backdrop-filter:blur(14px); backdrop-filter:blur(14px); color:#f1ebdf; font:500 14px/1.3 Montserrat, 'Segoe UI', sans-serif; cursor:pointer; } .shut .camexit { display:flex; } .camui .camexit:hover { color:#dcb76c; }
  .camexit kbd { padding:2px 7px; border:1px solid rgba(241,235,223,.45); border-radius:5px; font:500 12px/1.3 Montserrat, 'Segoe UI', sans-serif; }
  .cammenu .top { flex:none; width:60px; padding:10px 0; display:flex; flex-direction:column; align-items:center; gap:4px; border-right:1px solid rgba(255,255,255,.12); }
  .cammenu .top button { width:50px; padding:7px 0 6px; border:0; border-radius:10px; background:none; display:grid; justify-items:center; gap:4px; color:#cfd3df; font:600 9px 'Chakra Petch', sans-serif; letter-spacing:.08em; text-transform:uppercase; cursor:pointer; text-shadow:none; }
  .cammenu .top button svg { width:19px; height:19px; } .cammenu .top button:hover { background:rgba(255,255,255,.1); color:#fff; } .cammenu .top button[aria-selected="true"] { background:#fdc82f; color:#111; }
  .campane { flex:1; min-width:0; display:flex; flex-direction:column; } .camscroll { flex:1; min-height:0; overflow-y:auto; padding:13px 15px 4px; scrollbar-width:thin; scrollbar-color:rgba(255,255,255,.4) transparent; }
  .campane h2 { margin:0 0 4px; font:700 17px 'Chakra Petch', sans-serif; letter-spacing:.06em; text-transform:uppercase; } .campane .sub { margin:0 0 4px; font-size:11px; color:#c9cdd8; }
  .camfoot { flex:none; display:flex; gap:8px; padding:9px 15px; border-top:1px solid rgba(255,255,255,.12); }
  .camfoot button { flex:1; min-height:30px; border:0; border-radius:8px; background:rgba(255,255,255,.1); font:600 11px 'Chakra Petch', sans-serif; letter-spacing:.08em; text-transform:uppercase; cursor:pointer; text-shadow:none; } .camfoot button:hover { background:rgba(255,255,255,.2); } .camfoot .down { background:#fff; color:#111; } .camfoot .down:hover { background:#fdc82f; }
  .camcols[hidden] { display:none; }
  .camsec h3 { margin:0; } .camsec h3 button { width:100%; display:flex; justify-content:space-between; align-items:center; padding:9px 0 4px; border:0; background:none; font:700 11px 'Chakra Petch', sans-serif; letter-spacing:.14em; text-transform:uppercase; color:#fdc82f; cursor:pointer; text-shadow:none; }
  .camsec h3 button::after { content:"\\25BE"; color:#9aa0b0; } .camsec.fold h3 button::after { content:"\\25B8"; } .camsec.fold > :not(h3) { display:none; }
  .camrow { display:grid; grid-template-columns:minmax(0,96px) minmax(36px,1fr) 44px 22px; align-items:center; gap:0 7px; min-height:24px; }
  .camrow.wide { grid-template-columns:minmax(0,1fr) auto 30px; } .camrow.check { grid-template-columns:minmax(0,1fr) 28px; cursor:pointer; }
  .camrow small { display:block; margin-top:1px; font-size:11px; color:#c9cdd8; }
  .camrow .u { font-size:11.5px; color:#c9cdd8; } .camrow.off { opacity:.42; }
  .camrow input[type=number] { width:44px; height:20px; box-sizing:border-box; padding:0 2px; border:0; border-radius:5px; background:none; font:700 11px 'JetBrains Mono', Consolas, monospace; text-align:right; appearance:textfield; } .camrow input[type=number]:hover, .camrow input[type=number]:focus { background:rgba(255,255,255,.14); }
  .camrow.wide input[type=number] { width:74px; } .camrow input::-webkit-inner-spin-button { display:none; }
  .camrow input[type=range] { --p:50%; width:100%; min-width:0; height:22px; margin:0; background:none; appearance:none; -webkit-appearance:none; cursor:pointer; }
  .camrow input[type=range]::-webkit-slider-runnable-track { height:4px; border-radius:2px; background:linear-gradient(90deg,#fdc82f var(--p),rgba(255,255,255,.22) var(--p)); }
  .camrow input[type=range]::-moz-range-track { height:4px; border-radius:2px; background:linear-gradient(90deg,#fdc82f var(--p),rgba(255,255,255,.22) var(--p)); }
  .camrow input[type=range]::-webkit-slider-thumb { -webkit-appearance:none; width:14px; height:14px; margin-top:-5px; border:0; border-radius:50%; background:#fff; box-shadow:0 0 0 3px #fdc82f, 0 2px 6px rgba(0,0,0,.5); } .camrow input[type=range]::-moz-range-thumb { width:14px; height:14px; border:0; border-radius:50%; background:#fff; box-shadow:0 0 0 3px #fdc82f; }
  .camrow input[type=checkbox] { position:relative; width:28px; height:16px; margin:0; border-radius:8px; background:rgba(255,255,255,.22); appearance:none; -webkit-appearance:none; cursor:pointer; transition:background .15s; } .camrow input[type=checkbox]::after { content:""; position:absolute; left:2px; top:2px; width:12px; height:12px; border-radius:50%; background:#fff; transition:left .15s; }
  .camrow input[type=checkbox]:checked { background:#3ee08f; } .camrow input[type=checkbox]:checked::after { left:14px; }
  .camrow select { grid-column:2 / -1; height:24px; padding:0 8px; border:0; border-radius:8px; background:rgba(255,255,255,.16); color:#fff; text-shadow:none; } .camrow option { color:#14101f; }
  .camrow input[type=date] { grid-column:2 / 3; height:26px; padding:0 8px; border:0; border-radius:8px; background:rgba(255,255,255,.16); color:#fff; color-scheme:dark; text-shadow:none; }
  .campick { width:100%; min-height:28px; margin:6px 0; border:0; border-radius:10px; background:#2fa8ff; color:#0b1220 !important; font:700 11px 'Chakra Petch', sans-serif !important; letter-spacing:.08em; text-transform:uppercase; text-shadow:none; cursor:pointer; } .campick:hover { background:#5cbcff; } .campick[aria-pressed="true"] { background:#3ee08f; }
  .camnote { margin:4px 0 0; font-size:12px; color:#e3e7f0; min-height:1.2em; }
  .camui :focus-visible { outline:2px solid #fff; outline-offset:2px; }
  .camkeys { display:grid; grid-template-columns:auto 1fr; gap:5px 12px; padding:2px 0 8px; font-size:12px; color:#d5dae6; } .camkeys kbd { display:inline-block; min-width:15px; padding:0 4px; margin-right:3px; border:1px solid rgba(255,255,255,.5); border-radius:4px; text-align:center; font:700 10.5px 'JetBrains Mono', Consolas, monospace; color:#fff; }
  .cambot { position:absolute; zoom:var(--z,1); left:50%; bottom:calc(16px / var(--z,1)); transform:translateX(-50%); z-index:6; display:flex; align-items:center; gap:2px; padding:6px; border-radius:16px; }
  .cambot output { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
  .camdial { position:relative; width:80px; height:86px; padding:3px 0 0; border:0; border-radius:11px; background:none; display:grid; justify-items:center; align-content:start; cursor:ns-resize; touch-action:none; user-select:none; text-shadow:0 1px 2px rgba(0,0,0,.6); }
  .camdial:hover, .camdial:focus-visible { background:rgba(255,255,255,.1); outline:none; } .camdial.on { background:rgba(255,255,255,.12); box-shadow:inset 0 0 0 1.5px #fdc82f; } .camdial.dim { opacity:.55; }
  .camdial svg { width:66px; height:66px; margin-top:-3px; } .camdial .v { position:absolute; top:25px; left:0; right:0; text-align:center; pointer-events:none; } .camdial b { font:700 12px 'JetBrains Mono', Consolas, monospace; } .camdial i { margin-left:1px; font-style:normal; font-size:9px; color:#c6cad6; }
  .camdial small { margin-top:-5px; font:600 9px 'Chakra Petch', sans-serif; letter-spacing:.14em; text-transform:uppercase; color:#d2d6e0; }
  .camui .cammore { width:72px; height:86px; border:0; border-radius:11px; background:rgba(255,255,255,.08); display:grid; place-content:center; justify-items:center; gap:4px; font:600 9.5px 'Chakra Petch', sans-serif; letter-spacing:.1em; text-transform:uppercase; cursor:pointer; text-shadow:none; } .cammore b { font-size:16px; line-height:1; } .cammore:hover { background:rgba(255,255,255,.18); }
  .camsay { position:absolute; left:50%; bottom:calc(16px + 102px * var(--dz,1)); border-radius:999px; transform:translateX(-50%); z-index:6; padding:9px 16px; background:rgba(9,6,20,.86); font-size:14px; white-space:nowrap; } .camsay[hidden] { display:none; }
  .cambar { position:absolute; z-index:4; background:#000; pointer-events:none; }
  .camspot { position:absolute; left:0; top:0; z-index:5; width:34px; height:24px; margin:-12px 0 0 -17px; pointer-events:none; background:linear-gradient(#fff,#fff) 0 0/8px 1.5px,linear-gradient(#fff,#fff) 0 0/1.5px 8px,linear-gradient(#fff,#fff) 100% 0/8px 1.5px,linear-gradient(#fff,#fff) 100% 0/1.5px 8px,linear-gradient(#fff,#fff) 0 100%/8px 1.5px,linear-gradient(#fff,#fff) 0 100%/1.5px 8px,linear-gradient(#fff,#fff) 100% 100%/8px 1.5px,linear-gradient(#fff,#fff) 100% 100%/1.5px 8px; background-repeat:no-repeat; filter:drop-shadow(0 0 2px rgba(0,0,0,.8)); }
  .camline { position:absolute; inset:0; z-index:4; width:100%; height:100%; pointer-events:none; } .camline text { font:700 14px 'Segoe UI', sans-serif; fill:#fff; paint-order:stroke; stroke:rgba(0,0,0,.75); stroke-width:3px; }
  .camshoot { position:absolute; right:18px; bottom:calc(16px + 102px * var(--dz,1)); z-index:6; display:flex; align-items:center; gap:18px; max-width:min(760px,calc(100% - 56px)); }
  .camui .camfire { flex:none; display:grid; justify-items:center; gap:3px; margin:0 5px 0 8px; padding:0; border:0; background:none; color:#fff; font:600 9px 'Chakra Petch', sans-serif; letter-spacing:.1em; text-transform:uppercase; cursor:pointer; text-shadow:0 1px 3px rgba(0,0,0,.9); } .camfire i { width:60px; height:60px; box-sizing:border-box; border:3px solid #fff; border-radius:50%; background:radial-gradient(circle,#fff 0 22px,transparent 23px); box-shadow:0 1px 8px rgba(0,0,0,.55), inset 0 0 0 4px rgba(9,6,20,.5); }
  .camfire:hover i { background:radial-gradient(circle,#ff3b1d 0 22px,transparent 23px); } .camfire:active i { background:radial-gradient(circle,#ff3b1d 0 18px,transparent 19px); } .camfire:focus-visible { outline:none; } .camfire:focus-visible i { outline:3px solid #fff; outline-offset:4px; }
  .camroll { display:flex; gap:8px; min-width:0; overflow-x:auto; padding:4px; scrollbar-width:thin; scrollbar-color:#fff transparent; } .camroll:empty { display:none; }
  .camroll button { flex:none; position:relative; height:56px; padding:0; border:2px solid #fff; background:#110c1e; cursor:pointer; } .camroll img { display:block; height:100%; width:auto; } .camroll span { position:absolute; left:6px; bottom:4px; font-size:12px; font-weight:700; text-shadow:0 0 3px #000, 0 1px 3px #000; } .camroll button:hover { border-color:#ff3b1d; }
  .camblink { position:absolute; inset:0; z-index:5; background:#000; opacity:0; pointer-events:none; }
  .camphoto { width:min(1500px,94vw); max-width:none; max-height:96vh; box-sizing:border-box; padding:0; border:0; background:#110c1e; color:#fff; } .camphoto::backdrop { background:rgba(9,6,20,.86); } .camphoto img { display:block; width:auto; height:auto; max-width:100%; max-height:calc(96vh - 76px); margin:0 auto; }
  .camphoto div { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; padding:14px 18px; } .camphoto p { margin:0 auto 0 0; font-size:15px; font-variant-numeric:tabular-nums; } .camphoto small { display:block; margin-top:3px; font-size:12.5px; font-weight:600; color:#c9d0e0; }
  .camphoto button, .camphoto a { min-height:40px; box-sizing:border-box; padding:0 16px; border:1.5px solid #fff; background:none; color:#fff; font:700 14px/37px 'Chakra Petch', sans-serif; letter-spacing:.04em; text-transform:uppercase; text-decoration:none; cursor:pointer; } .camphoto button:hover { background:#fff; color:#110c1e; } .camphoto a { border-color:#dc2f16; background:#dc2f16; } .camphoto a:hover { border-color:#f04426; background:#f04426; } .camphoto button:disabled { opacity:.35; pointer-events:none; }
  .camui .camgrip { position:absolute; z-index:2; width:18px; height:18px; padding:0; border:0; background:none; color:#fdc82f; opacity:.75; touch-action:none; } .camui .camgrip:hover, .camui .camgrip:focus-visible { opacity:1; } .camgrip svg { display:block; width:100%; height:100%; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; }
  .cammenu .camgrip { right:0; bottom:0; cursor:nwse-resize; } .camhow .camgrip { left:0; bottom:0; cursor:nesw-resize; } .camhow .camgrip svg { transform:scaleX(-1); } .camhow.fold .camgrip { display:none; } .cambot .camgrip { right:0; top:0; cursor:nesw-resize; } .cambot .camgrip svg { transform:scaleY(-1); }
  .camedge { position:absolute; z-index:1; right:0; top:0; bottom:18px; width:7px; cursor:ew-resize; touch-action:none; } .camedge:hover, .camedge:active { background:rgba(253,200,47,.55); }
  @media (max-width:860px) { #camBtn { display:none !important; } }
`;

export function buildCamera(ctx) {
  const { renderer, scene, camera, controls, canvas, state, walk, EYE, stand, nearest, mid, slide, need, sync, applyLight, finish, sunDir, insideView, groundUnder } = ctx;
  const s = { ...START }, rows = {}, keys = new Set(), $ = id => document.getElementById(id);
  const cam = { on:false, s, focal:24, zoomed:1, focusAt:5, focusWant:5, yaw:0, pitch:0, tyaw:0, tpitch:0, vel:new V3(), pos:new V3(), point:null, target:null, menu:true };
  let picking = null, quick = false, drag = null, inner = 0, last = 0, bob = 0, reading = false, readAt = 0, ask = null, fresh = true, walkFocal = null;

  // ---- the menu
  const el = (t, c, h) => { const n = document.createElement(t); if (c) n.className = c; if (h != null) n.innerHTML = h; return n; };
  document.head.append(el("style", "", CSS));
  const ui = el("div", "camui"), menu = el("div", "cammenu camglass"), top = el("div", "top"), pane = el("div", "campane"), scroll = el("div", "camscroll"), head = el("div", "", "<h2></h2><p class=\"sub\"></p>"); menu.setAttribute("role", "region"); menu.setAttribute("aria-label", "Camera settings"); top.setAttribute("role", "tablist");
  const tabs = {}; menu.append(top, pane); pane.append(scroll); scroll.append(head);
  for (const [name, cols] of Object.entries(MENU)) {
    const b = el("button", "", `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[name]}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>${name}`), box = el("div", "camcols"); b.type = "button"; b.setAttribute("role", "tab"); b.addEventListener("click", () => showTab(name)); top.append(b); tabs[name] = [b, box];
    for (const [title, list] of cols) { const c = el("div", "camsec" + (FOLDED.has(title) ? " fold" : ""), title ? `<h3><button type="button" aria-expanded="${!FOLDED.has(title)}">${title}</button></h3>` : ""); c.querySelector("h3 button")?.addEventListener("click", e => { const f = c.classList.toggle("fold"); e.currentTarget.setAttribute("aria-expanded", !f); e.currentTarget.blur(); }); for (const r of list) c.append(makeRow(r)); box.append(c); }
    scroll.append(box);
  }
  const reset = el("button", "reset", "Reset"), down = el("button", "down", "Put the camera down"), hideB = el("button", "hide", "Hide menu"), openB = el("button", "camopen", "Show menu (P)"); reset.type = down.type = hideB.type = openB.type = "button"; const foot = el("div", "camfoot"); hideB.textContent = "Hide \u00b7 P"; down.textContent = "Exit \u00b7 Esc"; down.title = "Put the camera down (Esc)"; foot.append(reset, hideB, down); pane.append(foot);
  const keysBox = el("div", "camsec fold", `<h3><button type="button" aria-expanded="false">Keys</button></h3><div class="camkeys"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span><span>Move</span><span><kbd>E</kbd><kbd>Q</kbd></span><span>Up, down</span><span>Wheel</span><span>Zoom (over a dial: change it)</span><span>Right button</span><span>Hold for a quick zoom</span><span><kbd>Space</kbd></span><span>Take a photo</span><span><kbd>P</kbd></span><span>Hide or show this menu</span><span><kbd>K</kbd></span><span>Pick focus</span><span><kbd>J</kbd></span><span>Lock on a target</span><span><kbd>G</kbd></span><span>Fly</span><span><kbd>F</kbd></span><span>Flashlight</span><span><kbd>N</kbd></span><span>Move the sun</span><span><kbd>Esc</kbd></span><span>Put the camera down</span></div>`); keysBox.querySelector("button").addEventListener("click", e => { const f = keysBox.classList.toggle("fold"); e.currentTarget.setAttribute("aria-expanded", !f); e.currentTarget.blur(); }); scroll.append(keysBox);
  hideB.addEventListener("click", () => setMenu(false, false)); openB.addEventListener("click", () => setMenu(true));      // hide just clears the view; the mouse stays free (Mike 12-20)
  reset.addEventListener("click", () => { const keep = { hour:s.hour, fly:s.fly, date:s.date }; Object.assign(s, START, keep); cam.point = cam.target = null; setPick(null); cam.focal = walkFocal; cam.zoomWant = null; sunMove(); show(); });
  down.addEventListener("click", () => leave());
  const exitB = el("button", "camexit", "<kbd>Esc</kbd>to exit"); exitB.type = "button"; exitB.addEventListener("click", () => leave());      // with the menu hidden, the one sign of the way out (Mike 12-24)
  const bot = el("div", "cambot camglass", `<output aria-live="off"></output>`), out = bot.querySelector("output");
  const say = el("div", "camsay"), spot = el("div", "camspot"), bars = [el("div", "cambar"), el("div", "cambar")]; say.hidden = true; say.setAttribute("role", "status");
  const line = document.createElementNS("http://www.w3.org/2000/svg", "svg"); line.setAttribute("class", "camline"); line.innerHTML = '<line stroke="#ff3b1d" stroke-width="2"/><circle r="5" fill="#ff3b1d"/><text></text>';
  // ---- the dial strip along the bottom (Mike 12-20, mockup C): the settings you reach for most. Scroll over a dial or drag it up and down.
  const more = el("button", "cammore", "<b>\u22EF</b>All settings"); more.type = "button"; more.addEventListener("click", () => { setMenu(!cam.menu, false); more.blur(); });
  const stop3 = (v, n, lo, hi) => clamp(v * 2 ** (n / 3), lo, hi), lg = (v, lo, hi) => Math.log(v / lo) / Math.log(hi / lo);
  const shut1 = () => s.useAngle ? s.angle : 1 / shutterTime();
  const DIALS = [
    { k:"aperture", t:"Aperture", c:"#fdc82f", get:() => s.aperture, at:v => lg(v, 1.2, 22), show:v => ["f/" + (+v.toFixed(1)), ""], step(n) { s.aperture = +stop3(s.aperture, n / 2, 1.2, 22).toFixed(1); changed("aperture"); } },
    { k:"shutter", t:"Shutter", c:"#fdc82f", get:shut1, at:v => s.useAngle ? v / 360 : 1 - lg(v, 1, 16000), show:v => s.useAngle ? [Math.round(v), "\u00b0"] : [v >= 2.5 ? "1/" + Math.round(v) : (+(1 / v).toFixed(1)) + "s", ""], step(n) { if (s.useAngle) s.angle = clamp(Math.round(s.angle / 15) * 15 + n * 15, 15, 360); else s.shutter = Math.round(stop3(s.shutter, n, 1, 16000)); changed("shutter"); } },
    { k:"iso", t:"ISO", c:"#fdc82f", get:() => s.iso, at:v => lg(v, 25, 102400), show:v => s.photo ? [Math.round(v), ""] : ["Auto", ""], step(n) { if (!s.photo) { flip("photo", true); return; } s.iso = Math.round(stop3(s.iso, n, 25, 102400)); changed("iso"); } },
    { k:"comp", t:"Exp. comp", c:"#fdc82f", get:() => s.comp, at:v => (v + 5) / 10, show:v => [(v > 0 ? "+" : "") + v.toFixed(1), "EV"], step(n) { s.comp = clamp(Math.round((s.comp + n / 3) * 3) / 3, -5, 5); changed("comp"); } },
    { k:"focus", t:"Focus", c:"#2fa8ff", get:() => cam.focusAt * FT, at:v => lg(clamp(v, .5, 900), .5, 900), show:v => v > 400 ? ["Far", ""] : [v < 20 ? v.toFixed(1) : Math.round(v), "ft"], step(n) { if (s.focus !== "manual") { s.focus = "manual"; s.dist = +(cam.focusAt * FT).toFixed(1); } s.dist = +clamp(s.dist * 1.08 ** n, .5, 900).toFixed(1); show(); } },
    { k:"lens", t:"Lens", c:"#ff5a3c", get:() => cam.zoomWant ?? cam.mm ?? cam.focal, at:v => lg(v, 12, 300), show:v => [Math.round(v), "mm"], step(n) { cam.zoomWant = clamp(Math.round((cam.zoomWant ?? cam.focal) * 2 ** (n / 8)), 12, 300); need(); } },
    { k:"bokeh", t:"Bokeh", c:"#2fa8ff", get:() => s.bokeh, at:v => (v - .2) / 7.8, show:v => [v.toFixed(1), "%"], step(n) { s.bokeh = clamp(Math.round((s.bokeh + n * .1) * 10) / 10, .2, 8); changed("bokeh"); } },
  ];
  const R = 31, P0 = 220, SWEEP = 260, pt = a => { a *= Math.PI / 180; return [(43 + R * Math.cos(a)).toFixed(1), (43 - R * Math.sin(a)).toFixed(1)]; }, [ax, ay] = pt(P0), [ex, ey] = pt(P0 - SWEEP);
  const dials = DIALS.map(d => {
    const n = el("div", "camdial", `<svg viewBox="0 0 86 86" aria-hidden="true"><path d="M${ax} ${ay} A${R} ${R} 0 1 1 ${ex} ${ey}" stroke="rgba(255,255,255,.22)" stroke-width="5" fill="none" stroke-linecap="round"/><path stroke="${d.c}" stroke-width="5" fill="none" stroke-linecap="round"/><circle r="6" fill="#fff"/></svg><div class="v"><b></b><i></i></div><small>${d.t}</small>`);
    n.tabIndex = 0; n.setAttribute("role", "slider"); n.setAttribute("aria-label", d.t); n.title = `${d.t}: scroll, or drag up and down`;
    const [, arc, dot] = n.firstChild.children, [b, u] = n.querySelector(".v").children; let was = "";
    d.n = n; d.draw = () => { const v = d.get(), f = clamp(d.at(v), 0, 1), [t, unit] = d.show(v), key = f.toFixed(3) + t + unit; n.classList.toggle("dim", d.k === "iso" && !s.photo || d.k === "shutter" && false); if (key === was) return; was = key;
      const [x, y] = pt(P0 - SWEEP * f); arc.setAttribute("d", f < .002 ? "" : `M${ax} ${ay} A${R} ${R} 0 ${SWEEP * f > 180 ? 1 : 0} 1 ${x} ${y}`); dot.setAttribute("cx", x); dot.setAttribute("cy", y); b.textContent = t; u.textContent = unit; n.setAttribute("aria-valuetext", t + " " + unit); };
    const pick = () => { for (const o of DIALS) o.n.classList.toggle("on", o === d); };
    n.addEventListener("wheel", e => { e.preventDefault(); e.stopPropagation(); pick(); d.step(e.deltaY < 0 ? 1 : -1); d.draw(); }, { passive:false });
    let y0 = null, acc = 0; n.addEventListener("pointerdown", e => { if (e.button) return; e.preventDefault(); pick(); y0 = e.clientY; acc = 0; n.setPointerCapture(e.pointerId); });
    n.addEventListener("pointermove", e => { if (y0 == null) return; acc += y0 - e.clientY; y0 = e.clientY; while (Math.abs(acc) >= 10) { const k = Math.sign(acc); acc -= k * 10; d.step(k); } d.draw(); });
    n.addEventListener("pointerup", () => { y0 = null; n.blur(); }); n.addEventListener("pointercancel", () => { y0 = null; });
    n.addEventListener("keydown", e => { const k = e.key; if (k !== "ArrowUp" && k !== "ArrowDown" && k !== "ArrowRight" && k !== "ArrowLeft") return; e.preventDefault(); e.stopPropagation(); pick(); d.step(k === "ArrowUp" || k === "ArrowRight" ? 1 : -1); d.draw(); });
    return d;
  });
  // ---- how to work it: always on screen while you hold the camera, folds away, and goes with the menu when you press P (Mike 12-20)
  const how = el("div", "camhow camglass" + (localStorage.getItem("bh3d-camhow") === "fold" ? " fold" : ""), `<button type="button" aria-expanded="true">How to use the camera</button><dl>
    <dt><span class="m">Drag</span></dt><dd>Look around</dd>
    <dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></dt><dd>Walk or fly</dd>
    <dt><kbd>E</kbd><kbd>Q</kbd></dt><dd>Up and down</dd>
    <dt><kbd>Shift</kbd></dt><dd>Go faster</dd>
    <dt><span class="m">Wheel</span></dt><dd>Zoom the lens</dd>
    <dt><span class="m">Hold right</span></dt><dd>Quick zoom in</dd>
    <hr>
    <dt><kbd>Space</kbd></dt><dd>Take a photo</dd>
    <dt><kbd>K</kbd></dt><dd>Pick what is sharp</dd>
    <dt><kbd>G</kbd></dt><dd>Fly on or off</dd>
    <dt><kbd>F</kbd></dt><dd>Flashlight</dd>
    <dt><kbd>N</kbd></dt><dd>Run the sun</dd>
    <dt><kbd>P</kbd></dt><dd>Hide the menus and steer with the mouse (click shoots)</dd>
    <dt><kbd>Esc</kbd></dt><dd>Exit the camera</dd></dl>`);
  { const b = how.firstChild; const fold = f => { how.classList.toggle("fold", f); b.setAttribute("aria-expanded", !f); localStorage.setItem("bh3d-camhow", f ? "fold" : "open"); }; b.setAttribute("aria-expanded", !how.classList.contains("fold")); b.addEventListener("click", () => { fold(!how.classList.contains("fold")); b.blur(); }); }
  const blink = el("div", "camblink"), shoot = el("div", "camshoot", '<div class="camroll" role="group" aria-label="Your photos"></div><button type="button" class="camfire" aria-label="Take a photo"><i></i><span>Space</span></button>'), roll = shoot.firstChild, fire = shoot.lastChild; bot.append(...dials.map(d => d.n), more, fire);
  const photoBox = el("dialog", "camphoto", '<img alt=""><div><p></p><button type="button">Back</button><button type="button">Next</button><button type="button">Delete</button><a>Save</a><button type="button" autofocus>Close</button></div>');
  ui.append(line, ...bars, spot, blink, menu, how, openB, exitB, bot, shoot, say, photoBox); canvas.parentElement.append(ui);
  // ---- any of the three panels can be made bigger: drag its corner and everything in it grows; drag the settings panel's side for longer sliders.
  // Sizes are remembered on this computer; double-click the corner or the side to put it back (Mike 12-31)
  const sizes = (() => { try { return JSON.parse(localStorage.getItem("bh3d-camsize")) || {}; } catch { return {}; } })(), WIDE = 350, room = () => canvas.parentElement.clientWidth, held = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const fits = { menu:() => room() * .62 / WIDE, how:() => room() * .34 / 300, bot:() => (room() - 32) / (bot.offsetWidth || 720) };
  const fitAll = () => { const z = k => held(+sizes[k] || 1, .8, Math.max(.8, Math.min(2.4, fits[k]()))), m = z("menu"), d = z("bot"); menu.style.setProperty("--z", m); how.style.setProperty("--z", z("how")); bot.style.setProperty("--z", d); ui.style.setProperty("--dz", d); menu.style.setProperty("--w", held(+sizes.wide || WIDE, 300, Math.max(300, room() * .62 / m)) + "px"); };
  const keepSize = () => { try { localStorage.setItem("bh3d-camsize", JSON.stringify(sizes)); } catch {} };
  const pull = (g, start, move, back) => { let at = null; const end = () => { if (at) { at = null; keepSize(); } };
    g.addEventListener("pointerdown", e => { if (e.button) return; e.preventDefault(); e.stopPropagation(); at = { x:e.clientX, y:e.clientY, ...start() }; g.setPointerCapture(e.pointerId); });
    g.addEventListener("pointermove", e => { if (!at) return; e.stopPropagation(); move(at, e.clientX - at.x, e.clientY - at.y); fitAll(); });
    g.addEventListener("pointerup", end); g.addEventListener("pointercancel", end); g.addEventListener("dblclick", e => { e.stopPropagation(); back(); fitAll(); keepSize(); }); };
  for (const [n, k, sx, sy, what] of [[menu, "menu", 1, 1, "settings"], [how, "how", -1, 1, "directions"], [bot, "bot", 2, -1, "dials"]]) {
    const g = el("button", "camgrip", '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M14 6l-8 8M14 11l-3 3"/></svg>'), now = () => +n.style.getPropertyValue("--z") || 1; g.type = "button"; g.title = "Drag to make this bigger or smaller. Double-click to put it back"; g.setAttribute("aria-label", `Size of the ${what} panel`); n.append(g);
    pull(g, () => { const b = n.getBoundingClientRect(); return { w:b.width, h:b.height, z:now() }; }, (a, dx, dy) => { sizes[k] = held(a.z * (1 + (dx * sx * a.w + dy * sy * a.h) / (a.w * a.w + a.h * a.h)), .8, 2.4); }, () => { delete sizes[k]; });
    g.addEventListener("keydown", e => { const d = { ArrowUp:1, ArrowRight:1, ArrowDown:-1, ArrowLeft:-1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); sizes[k] = held(now() + d * .1, .8, 2.4); fitAll(); keepSize(); }); }
  { const g = el("div", "camedge"); g.title = "Drag for longer sliders. Double-click to put it back"; menu.append(g); pull(g, () => ({ w:parseFloat(menu.style.getPropertyValue("--w")), z:+menu.style.getPropertyValue("--z") }), (a, dx) => { sizes.wide = a.w + dx / a.z; }, () => { delete sizes.wide; }); }
  addEventListener("resize", fitAll); fitAll();

  function makeRow([k, label, a, b, step, unit, kind]) {
    if (a === "date") { const n = el("div", "camrow", `<label for="cam-${k}">${label}</label><input type="date" id="cam-${k}">`), i = n.lastChild; i.addEventListener("change", () => { if (!i.value) return show(); s[k] = i.value; ctx.setSunDate(new Date(i.value + "T12:00")); sunMove(); show(); }); rows[k] = { n, i, set() { if (document.activeElement !== i) i.value = s[k]; } }; return n; }
    if (a === "button") { const n = el("button", "campick", label); n.type = "button"; n.setAttribute("aria-pressed", false); n.addEventListener("click", () => { setPick(picking === "focus" ? null : "focus"); n.blur(); }); rows[k] = { n, set() { n.setAttribute("aria-pressed", picking === "focus"); } }; return n; }
    if (a === "note") { const n = el("p", "camnote"); rows[k] = { n, set() { if (k === "sunNote") { n.textContent = sunText(); return; } n.textContent = picking ? "Click a surface. Press the key again to cancel." : cam.target ? "Locked on your target. Press J to let go." : ""; } }; return n; }
    const id = "cam-" + k;
    if (a === "check") { const n = el("label", "camrow check", `<span>${label}${b ? `<small>${b}</small>` : ""}</span><input type="checkbox" id="${id}">`), i = n.lastChild; i.addEventListener("change", () => { flip(k, i.checked); i.blur(); }); rows[k] = { n, i, set() { i.checked = !!s[k]; } }; return n; }
    if (a === "select") { const n = el("div", "camrow", `<label for="${id}">${label}</label><select id="${id}">${b.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select>`), i = n.lastChild; i.addEventListener("change", () => { s[k] = i.value; if (i.value === "point" && !cam.point) setPick("focus"); if (i.value === "manual") s.dist = +(cam.focusAt * FT).toFixed(1); i.blur(); show(); }); rows[k] = { n, i, set() { i.value = s[k]; } }; return n; }
    const wide = kind === "number", n = el("div", "camrow" + (wide ? " wide" : ""), `<label for="${id}">${label}</label>${wide ? "" : `<input type="range" id="${id}" min="${a}" max="${b}" step="${step}">`}<input type="number" ${wide ? `id="${id}"` : `aria-label="${label}, type a value"`} min="${a}" max="${b}" step="any"><span class="u">${unit}</span>`);
    const num = n.querySelector("[type=number]"), bar = n.querySelector("[type=range]"), put = v => { if (!Number.isFinite(v)) return show(); s[k] = clamp(v, a, b); changed(k); };
    num.addEventListener("change", () => put(parseFloat(num.value))); num.addEventListener("keydown", e => { if (e.key === "Enter") num.blur(); });
    if (bar) { bar.addEventListener("input", () => put(+bar.value)); bar.addEventListener("pointerup", () => bar.blur()); }
    rows[k] = { n, num, bar, set(v = s[k]) { if (bar) { bar.value = v; bar.style.setProperty("--p", (clamp((v - a) / (b - a), 0, 1) * 100).toFixed(1) + "%"); } if (document.activeElement !== num) num.value = +(+v).toFixed(k === "hour" ? 2 : step < .1 ? 2 : step < 1 ? 1 : 0); } }; return n;
  }
  function off(k, no) { const r = rows[k]; r.n.classList.toggle("off", no); for (const i of r.n.querySelectorAll("input")) i.disabled = no; }
  function show() {
    for (const r of Object.values(rows)) r.set();
    const t = shutterTime(); if (s.useAngle) rows.shutter.set(1 / t); else rows.angle.set(clamp(360 * s.fps * t, 1, 360));
    off("iso", !s.photo); off("shutter", s.useAngle); off("angle", !s.useAngle); off("dist", s.focus !== "manual"); need();
  }
  function changed(k) { if (k === "hour" || k === "north") { state.clock = s.hour * 60 % 1440; sunMove(); } show(); }
  function showTab(n) { for (const [k, [b, box]] of Object.entries(tabs)) { b.setAttribute("aria-selected", k === n); box.hidden = k !== n; } head.firstChild.textContent = n; head.lastChild.textContent = SUBS[n]; scroll.scrollTop = 0; }
  function setMenu(on, steer = true) { cam.menu = on; document.body.classList.toggle("shut", !on); if (on) { if (locked()) { ours = true; document.exitPointerLock(); } } else if (steer) grab(); need(); }
  function setPick(what) { picking = what; document.body.classList.toggle("picking", !!what); say.hidden = !what; say.textContent = what === "focus" ? `${locked() ? "Aim at" : "Click"} what should be sharp. Press K again to cancel.` : what ? `${locked() ? "Aim at your target and click" : "Click your target"}. Press J again to cancel.` : ""; show(); }
  function flip(k, v = !s[k]) {
    if (k === "lock") { if (cam.target) { cam.target = null; s.lock = false; cam.tyaw = cam.yaw; cam.tpitch = cam.pitch; setPick(null); } else { s.lock = false; setPick(picking === "lock" ? null : "lock"); } return; }
    s[k] = v; if (k === "fly" && !v) land(); if (k === "photo" && v) meter(); show();
  }

  // ---- the sun: its true height and compass direction at Lake Tillery for the date picked, so time moves it along that day's real path
  const LAKE_FACES = 68, sunWas = sunDir.clone(), lightWas = ctx.sunLight.position.clone(), sunAt = new V3();      // compass bearing of the lake side, measured on Google's satellite view 12-20; North offset turns it from there
  const sun = () => ctx.sun().at(state.clock), clockText = m => { m = Math.round(m); return `${(Math.floor(m / 60) + 11) % 12 + 1}:${String(m % 60).padStart(2, "0")} ${m % 1440 < 720 ? "AM" : "PM"}`; };
  function sunMove() {
    const p = sun(), a = (p.az - LAKE_FACES + s.north) * Math.PI / 180, put = e => sunAt.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); sunDir.copy(put(clamp(p.el, 4, 90) * Math.PI / 180)); ctx.sunLight.position.copy(sunDir).multiplyScalar(48); applyLight(); need();
  }
  function sunText() { const S = ctx.sun(), p = sun(), side = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"][Math.round(p.az / 45) % 8]; return `Sunrise ${clockText(S.rise)}, sunset ${clockText(S.set)}. ` + (p.el > -.8 ? `At ${clockText(state.clock)} the sun is ${Math.max(0, Math.round(p.el))}\u00b0 up in the ${side}.` : `At ${clockText(state.clock)} the sun is down.`); }

  // ---- light: real numbers. The scene has a brightness like a light meter reads it; the camera settings are weighed against it.
  const shutterTime = () => s.useAngle ? s.angle / 360 / s.fps : Math.min(1 / s.shutter, 1 / s.fps);
  function sceneEV() { const e = sun().el, day = ramp(-7, 1, e) * 6 + ramp(0, 22, e) * 5.5, outside = 3 + day, inside = 6 + day * .22; return outside + (inside - outside) * inner; }
  function meter() {      // switching it on starts from a correct exposure: ISO first, then a faster shutter when it is too bright for ISO 100
    inner = insideView() ? 1 : 0; const N = s.aperture, ev = sceneEV(), iso = 100 * N * N / shutterTime() / 2 ** ev; s.iso = clamp(+iso.toPrecision(2), 100, 12800);
    if (iso < 100) { const t = N * N / 2 ** ev; if (s.useAngle) s.angle = clamp(+(360 * s.fps * t).toPrecision(2), 1, 360); else s.shutter = clamp(Math.round(1 / t), 1, 16000); }
  }
  const gain = () => 2 ** (s.comp + (s.photo ? sceneEV() - Math.log2(s.aperture ** 2 / shutterTime()) + Math.log2(s.iso / 100) : 0));

  // ---- picking it up and putting it down
  const btn = $("camBtn");
  function enter() {
    if (cam.on || !walk.map) return; ctx.stopMoves();
    scene.traverse(o => { const u = o.material?.uniforms; if (u && u.uPSun?.value === sunDir && u.tStroke && !u.tPano) { o.material.uniforms = { ...u, uPSun:{ value:sunWas } }; o.material.dispose(); } });      // the boulders keep the light the house and the ground were baked with, or they turn black beside it
    const p = camera.position.clone(), d = camera.getWorldDirection(new V3()), wasWalking = state.walk, fov = camera.fov / (camera.zoom || 1);
    if (wasWalking) ctx.setWalk(false); ctx.stopMoves();
    cam.on = state.cam = true; controls.enabled = false; camera.rotation.order = "YXZ"; keys.clear(); cam.vel.set(0, 0, 0); fresh = true; cam.pos.copy(p);
    cam.yaw = cam.tyaw = Math.atan2(-d.x, -d.z); cam.pitch = cam.tpitch = Math.asin(clamp(d.y, -1, 1)); cam.point = cam.target = null; s.lock = s.run = false;
    const screen = canvas.clientWidth / Math.max(1, canvas.clientHeight); walkFocal = cam.focal = clamp(SENSOR_W / 2 / (Math.tan(fov * Math.PI / 360) * screen), 14, 60); cam.zoomed = 1;
    s.hour = state.clock / 60; { const d = new Date(); s.date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; } s.fly = !(wasWalking || insideView()); inner = insideView() ? 1 : 0;
    document.body.classList.add("camming"); camera.position.copy(p); if (!s.fly) land(); if (s.focus === "point") s.focus = "center"; setPick(null); setMenu(true); showTab("Camera"); sync(); sunMove(); size(); need();
  }
  function leave() {
    if (!cam.on) return; if (locked()) document.exitPointerLock(); setPick(null); drag = null; quick = false; keys.clear();
    cam.on = state.cam = false; document.body.classList.remove("camming", "shut");
    const d = new V3(-Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), -Math.cos(cam.yaw) * Math.cos(cam.pitch)), inside = insideView();
    ctx.setSunDate(new Date()); sunDir.copy(sunWas); ctx.sunLight.position.copy(lightWas); state.clock = clamp(Math.round(state.clock), ctx.sun().lo, ctx.sun().hi); $("time").value = state.clock;
    camera.position.copy(cam.pos); camera.rotation.order = "XYZ"; camera.fov = 34; camera.near = .12; camera.updateProjectionMatrix(); controls.target.copy(cam.pos).addScaledVector(d, inside ? 2.5 : clamp(cam.focusAt, 6, 30));
    controls.enabled = true; controls.update(); for (const t of Object.values(rt)) t?.dispose(); rt = {}; sync(); ctx.setLanded(inside); btn.focus({ preventScroll:true }); need();
  }
  btn.addEventListener("click", enter); btn.disabled = false;
  function land() {      // from the air to the nearest floor below
    let f = null, x = cam.pos.x, y = -cam.pos.z; for (const g of [0, -.3, .3, -.6]) if ((f = stand(x, y, cam.pos.y - EYE + g)) !== null) break;
    if (f === null) { const n = nearest(x, y, cam.pos.y - EYE, true) || nearest(x, y, cam.pos.y - EYE); if (!n) { s.fly = true; return; } [x, y] = mid(n[0], n[1]); f = n[2]; }
    Object.assign(walk, { x, y, z:f, path:null }); walk.eye = cam.pos.y - EYE;
  }

  // ---- hands
  const locked = () => document.pointerLockElement === canvas, grab = () => { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch {} };
  // While the mouse steers, the browser keeps the first Esc for itself and only lets the mouse go. That press leaves the camera too, so Esc always takes one press. Switching windows does not.
  let ours = false, steered = false;
  document.addEventListener("pointerlockchange", () => { if (locked()) { steered = true; ours = false; return; } const esc = steered && !ours; steered = ours = false; if (esc && cam.on && !photoBox.open && !document.hidden && document.hasFocus()) leave(); });
  const turn = (dx, dy) => { if (cam.target) return; const k = .0022 * s.rot / .5 * clamp(Math.tan(camera.fov * Math.PI / 360) / .6, .05, 1.2); cam.tyaw -= dx * k; cam.tpitch = clamp(cam.tpitch - dy * k, -1.55, 1.55); need(); };
  const zoom = n => { cam.zoomWant = clamp((cam.zoomWant ?? cam.focal) + n * s.zoomStep, 12, 300); need(); };
  const onPicture = e => e.target === canvas, eat = e => { e.stopImmediatePropagation(); };
  addEventListener("pointerdown", e => { if (!cam.on || !onPicture(e)) return; eat(e); document.activeElement?.blur?.();
    if (e.button === 2) { quick = true; need(); return; } if (e.button) return;
    if (locked()) { if (picking) take(.5, .5); else press(); return; }
    drag = { x:e.clientX, y:e.clientY, far:0 }; try { canvas.setPointerCapture(e.pointerId); } catch {} }, true);
  addEventListener("pointermove", e => { if (!cam.on || !drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.far += Math.hypot(dx, dy); if (drag.far > 4) turn(-dx * 1.2, -dy * 1.2); }, true);
  addEventListener("mousemove", e => { if (cam.on && locked()) turn(e.movementX, e.movementY); }, true);
  addEventListener("pointerup", e => { if (!cam.on) return; if (e.button === 2) { quick = false; need(); return; } const d = drag; drag = null; if (!d || d.far > 4) return; const r = canvas.getBoundingClientRect(); if (picking) take((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height); else if (!cam.menu) grab(); }, true);
  addEventListener("pointercancel", () => { drag = null; quick = false; }, true);
  addEventListener("dblclick", e => { if (cam.on && onPicture(e)) eat(e); }, true);
  addEventListener("contextmenu", e => { if (cam.on && onPicture(e)) e.preventDefault(); }, true);
  addEventListener("wheel", e => { if (!cam.on || !onPicture(e) || !e.deltaY) return; e.preventDefault(); eat(e); zoom(-Math.sign(e.deltaY)); }, { capture:true, passive:false });
  addEventListener("blur", () => { keys.clear(); drag = null; quick = false; });
  const HOLD = new Set(["w", "a", "s", "d", "q", "e", "shift", "arrowup", "arrowdown", "arrowleft", "arrowright"]);
  addEventListener("keydown", e => { if (!cam.on || e.ctrlKey || e.metaKey || e.altKey) return; eat(e); const k = e.key.toLowerCase(), t = e.target;
    if (photoBox.open) { if (k === "arrowleft" && at) openPhoto(at - 1); else if (k === "arrowright" && at < photos.length - 1) openPhoto(at + 1); return; }
    if (k === " ") { if (t.matches?.("input[type=number], input[type=date], select") || t.matches?.("button, input") && t.matches(":focus-visible") && !t.matches("[type=range]")) return; e.preventDefault(); t.blur?.(); if (!e.repeat) press(); return; }
    if (t.closest?.(".camdial") && k.startsWith("arrow") || t.matches?.("input[type=number]") && k !== "escape" || t.matches?.("select") && k !== "escape" || t.matches?.("input[type=range]") && k.startsWith("arrow")) return;
    if (HOLD.has(k)) { if (k !== "shift") e.preventDefault(); keys.add(k); need(); return; } if (e.repeat) return;
    if (k === "escape") { if (t.matches?.("input, select")) t.blur(); else if (picking) setPick(null); else leave(); return; }
    if (k === "p") setMenu(!cam.menu); else if (k === "k") setPick(picking === "focus" ? null : "focus"); else if (k === "j") flip("lock"); else if (k === "g") flip("fly"); else if (k === "f") flip("torch"); else if (k === "n") flip("run"); else return; e.preventDefault(); }, true);
  addEventListener("keyup", e => { keys.delete(e.key.toLowerCase()); }, true);

  // ---- the shutter: keeps the next finished picture, without the menus on it. Photos stay until the page is closed.
  const photos = [], [toBack, toNext, toBin, toClose] = photoBox.querySelectorAll("button"), toSave = photoBox.querySelector("a"); let pressed = false, shots = 0, at = 0;
  function press() { if (!cam.on || pressed || photoBox.open) return; pressed = true; need(); }
  function keep() {      // called right after the picture is drawn, while it is still on the canvas
    pressed = false; let w = canvas.width, h = canvas.height, x = 0, y = 0; const ratio = SENSOR_W / SENSOR_H * s.squeeze;
    if (s.bars) { const fw = Math.min(w, Math.round(h * ratio)), fh = Math.min(h, Math.round(w / ratio)); x = (w - fw) >> 1; y = (h - fh) >> 1; w = fw; h = fh; }      // the black bars are not part of the photo
    const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(canvas, x, y, w, h, 0, 0, w, h);
    const n = ++shots, mm = Math.round(cam.mm), f = +s.aperture.toFixed(1), text = `${mm} mm   f/${f}   ${clockText(state.clock)}`;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) blink.animate([{ opacity:1 }, { opacity:1, offset:.55 }, { opacity:0 }], 150);
    c.toBlob(b => { if (!b) { shots--; say.hidden = false; say.textContent = "That photo did not take. Try again."; setTimeout(() => { if (!picking) say.hidden = true; }, 3000); return; }
      const url = URL.createObjectURL(b), t = el("button", "", `<img alt="" src="${url}"><span>${mm} mm</span>`), p = { url, t, text, size:`${w} x ${h}`, name:`Berry Hill ${String(n).padStart(2, "0")} - ${mm}mm f${f}.jpg` };
      t.type = "button"; t.setAttribute("aria-label", `Open photo ${n}, ${mm} millimeters`); t.addEventListener("click", () => openPhoto(photos.indexOf(p))); photos.push(p); roll.append(t); t.firstChild.decode().catch(() => {}).then(() => { roll.scrollLeft = roll.scrollWidth; });
    }, "image/jpeg", .95);
  }
  function openPhoto(i) {
    const p = photos[at = clamp(i, 0, photos.length - 1)]; if (!p) { photoBox.close(); return; } keys.clear();
    photoBox.querySelector("img").src = p.url; photoBox.querySelector("img").alt = `Photo at ${p.text}`; photoBox.querySelector("p").innerHTML = `<span style="white-space:pre">${p.text}</span><small>Photo ${at + 1} of ${photos.length}, ${p.size}. Save the ones you want: they are gone when you close the page.</small>`;
    toSave.href = p.url; toSave.download = p.name; toBack.disabled = !at; toNext.disabled = at === photos.length - 1; if (!photoBox.open) photoBox.showModal();
  }
  fire.addEventListener("click", () => { press(); fire.blur(); }); toBack.addEventListener("click", () => openPhoto(at - 1)); toNext.addEventListener("click", () => openPhoto(at + 1)); toClose.addEventListener("click", () => photoBox.close());
  ui.addEventListener("click", e => { if (e.detail && !photoBox.contains(e.target)) e.target.closest("button, [type=checkbox]")?.blur(); });      // a button clicked with the mouse lets go, so Space is the shutter again
  toBin.addEventListener("click", () => { const [p] = photos.splice(at, 1); p.t.remove(); URL.revokeObjectURL(p.url); openPhoto(at); });
  photoBox.addEventListener("click", e => { if (e.target === photoBox) photoBox.close(); }); photoBox.addEventListener("close", () => document.activeElement?.blur?.());

  // ---- every frame: move, aim, zoom
  const noise = (t, a) => Math.sin(t * 1.1 + a) * .5 + Math.sin(t * 2.3 + a * 2.7) * .3 + Math.sin(t * 5.1 + a * 4.1) * .14 + Math.sin(t * 9.7 + a * 1.3) * .06;
  function frame(dt, now) {
    const t = now / 1000, has = (...k) => k.some(x => keys.has(x)) ? 1 : 0, f = has("w", "arrowup") - has("s", "arrowdown"), r = has("d") - has("a"), u = has("e") - has("q"), swing = has("arrowleft") - has("arrowright"); if (swing) turn(-swing * dt * 620, 0);
    if (s.run) { state.clock = (state.clock + s.timeSpeed * 60 * dt) % 1440; s.hour = state.clock / 60; rows.hour.set(); rows.sunNote.set(); sunMove(); }
    const speed = s.speed * 5 * (s.fly ? 2 : 1) * (keys.has("shift") ? 2.2 : 1), sn = Math.sin(cam.yaw), cs = Math.cos(cam.yaw), cp = s.fly ? Math.cos(cam.pitch) : 1, want = new V3(-sn * cp * f + cs * r, s.fly ? Math.sin(cam.pitch) * f + u : 0, -cs * cp * f - sn * r); if (want.lengthSq() > 1) want.normalize();
    cam.vel.lerp(want.multiplyScalar(speed), 1 - Math.exp(-dt * 8)); if (cam.vel.lengthSq() < 1e-5) cam.vel.set(0, 0, 0);
    const keep = cam.target && r && !f ? Math.hypot(cam.pos.x - cam.target.x, cam.pos.z - cam.target.z) : 0;
    if (s.fly) {
      const prev = cam.pos.clone(); cam.pos.addScaledVector(cam.vel, dt); if (keep) { const dx = cam.pos.x - cam.target.x, dz = cam.pos.z - cam.target.z, l = Math.hypot(dx, dz) || 1; cam.pos.x = cam.target.x + dx / l * keep; cam.pos.z = cam.target.z + dz / l * keep; }      // sideways on a locked target is a true circle
      cam.pos.x = clamp(cam.pos.x, -64, 26); cam.pos.z = clamp(cam.pos.z, -60, 52); const land = ctx.groundAt?.(cam.pos.x, cam.pos.z) ?? -99; cam.pos.y = clamp(cam.pos.y, Math.max(land > -99 ? land + .35 : cam.pos.z > 8 ? .2 : -2.2, groundUnder(cam.pos.x, cam.pos.z, cam.pos.y + .1) + .25), 40);      // never under the hillside (Mike 12-20)
      if (ctx.keepOut?.(prev, cam.pos)) cam.vel.multiplyScalar(.5);      // and never into the house (Mike 12-20)
    } else {
      let left = Math.hypot(cam.vel.x, cam.vel.z) * dt; const l = Math.hypot(cam.vel.x, cam.vel.z) || 1; while (left > 1e-4) { const d = Math.min(.05, left); left -= d; if (!slide(cam.vel.x / l * d, -cam.vel.z / l * d)) break; }
      walk.eye += (walk.z - walk.eye) * Math.min(1, dt * 9); cam.pos.set(walk.x, walk.eye + EYE, -walk.y);
    }
    if (cam.target) { const d = cam.target.clone().sub(cam.pos); cam.tyaw = cam.yaw + Math.atan2(Math.sin(Math.atan2(-d.x, -d.z) - cam.yaw), Math.cos(Math.atan2(-d.x, -d.z) - cam.yaw)); cam.tpitch = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -1.55, 1.55); }
    const ease = 1 - Math.exp(-dt * (cam.target ? Math.max(8, s.lag) : s.lag)); cam.yaw += (cam.tyaw - cam.yaw) * ease; cam.pitch += (cam.tpitch - cam.pitch) * ease;
    const moving = Math.min(1, cam.vel.length() / 2.5), amp = s.shake * (.0022 + .0055 * moving); bob += dt * moving * (s.fly ? 0 : 8.5);
    camera.position.copy(cam.pos); if (!s.fly) camera.position.y += Math.sin(bob) * .012 * s.shake * moving;
    camera.rotation.set(cam.pitch + noise(t * (1 + moving), 1) * amp, cam.yaw + noise(t * (1 + moving), 5) * amp, noise(t, 9) * amp * .6);
    if (cam.zoomWant != null) { cam.focal += (cam.zoomWant - cam.focal) * (1 - Math.exp(-dt * 10)); if (Math.abs(cam.zoomWant - cam.focal) < .05) { cam.focal = cam.zoomWant; cam.zoomWant = null; } }
    cam.zoomed += ((quick ? 2.5 : 1) - cam.zoomed) * (1 - Math.exp(-dt * 9)); const mm = cam.mm = cam.focal * cam.zoomed, screen = canvas.clientWidth / Math.max(1, canvas.clientHeight), ratio = SENSOR_W / SENSOR_H * s.squeeze;
    const tanV = s.bars && screen > ratio ? SENSOR_H / 2 / mm : SENSOR_W * s.squeeze / 2 / mm / screen; camera.fov = Math.atan(tanV) * 360 / Math.PI; camera.aspect = screen; camera.near = .05; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    const fwd = camera.getWorldDirection(new V3()); controls.target.copy(cam.pos).addScaledVector(fwd, 5);
    inner += ((insideView() ? 1 : 0) - inner) * Math.min(1, dt * 2.5);
    cam.focusWant = s.focus === "manual" ? s.dist / FT : s.focus === "point" && cam.point ? Math.max(.2, cam.point.clone().sub(camera.position).dot(fwd)) : cam.focusWant;
    const a = 1 / cam.focusAt, b = 1 / Math.max(.15, cam.focusWant); cam.focusAt = 1 / (a + (b - a) * (1 - Math.exp(-dt * 7)));
    overlay(screen, ratio, fwd); last = dt; need();
  }
  const v = new V3();
  function overlay(screen, ratio, fwd) {
    const w = canvas.clientWidth, h = canvas.clientHeight, side = Math.max(0, (w - h * ratio) / 2), tall = Math.max(0, (h - w / ratio) / 2);
    bars.forEach((b, i) => { b.hidden = !s.bars; b.style.cssText = side ? `top:0;bottom:0;width:${side}px;${i ? "right" : "left"}:0` : `left:0;right:0;height:${tall}px;${i ? "bottom" : "top"}:0`; });
    let x = w / 2, y = h / 2, seen = true; if (s.focus === "point" && cam.point) { v.copy(cam.point).project(camera); seen = v.z < 1; x = (v.x + 1) / 2 * w; y = (1 - v.y) / 2 * h; }
    spot.hidden = s.focus === "manual" || !seen; spot.style.display = spot.hidden ? "none" : ""; spot.style.transform = `translate(${x}px,${y}px)`;
    line.style.display = s.debug && seen ? "" : "none"; if (s.debug) { const [l, c, t] = line.children; l.setAttribute("x1", w / 2); l.setAttribute("y1", h); l.setAttribute("x2", x); l.setAttribute("y2", y); c.setAttribute("cx", x); c.setAttribute("cy", y); t.setAttribute("x", x + 26); t.setAttribute("y", y + 5); t.textContent = feet(cam.focusAt); }
    if (s.focus !== "manual") rows.dist.set(cam.focusAt * FT);
    const sh = shutterTime(), txt = `${Math.round(cam.mm)} mm   f/${+s.aperture.toFixed(1)}   ${sh >= .4 ? +sh.toFixed(1) + " s" : "1/" + Math.round(1 / sh)}   ${s.photo ? "ISO " + Math.round(s.iso) : "Auto exposure"}   Focus ${feet(cam.focusAt)}`; if (out.textContent !== txt) out.textContent = txt; for (const d of dials) d.draw();
  }
  const feet = m => m * FT > 400 ? "far away" : `${(m * FT).toFixed(m * FT < 20 ? 1 : 0)} ft`;

  // ---- what the lens sees
  const tri = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); tri.frustumCulled = false; flat.add(tri);
  const mat = (fs, u, defines = {}) => new THREE.ShaderMaterial({ vertexShader:VS, fragmentShader:fs, defines, depthTest:false, depthWrite:false, blending:THREE.NoBlending, uniforms:Object.fromEntries(Object.entries({ tPic:null, tDepth:null, near:.05, far:400, ...u }).map(([k, value]) => [k, { value }])) });
  const TAPS = [0, 24, 44, 80], M4 = () => new THREE.Matrix4(), V2 = () => new THREE.Vector2();
  const lens = TAPS.map(n => mat(LENS, { res:V2(), focus:5, cocK:0, maxR:0, squeeze:1, gain:1, torch:0, invP:M4() }, { TAPS:n })), motion = mat(MOTION, { invVP:M4(), prevVP:M4(), amount:0, longest:.05, aspect:1 }), blur = mat(BLUR, { dir:V2(), cut:0 });
  const final = mat(FINAL, { tGlow:null, tWide:null, tDirt:dirtMap(), res:V2(), sun:V2(), bloom:0, dirt:0, sharp:0, grain:0, sat:1, contrast:1, ca:0, caOff:.5, gain:1, flare:0, sunOn:0, bokeh:.02, squeeze:1, time:0 }), probe = mat(PROBE, { at:V2(), spread:V2() });
  let rt = {}; const full = V2(), prev = M4(), vp = M4(), probeRT = new THREE.WebGLRenderTarget(3, 3, { depthBuffer:false, minFilter:THREE.NearestFilter, magFilter:THREE.NearestFilter });
  function size() {
    renderer.getDrawingBufferSize(full); const w = Math.max(2, Math.round(full.x * s.screen / 100)), h = Math.max(2, Math.round(full.y * s.screen / 100)), n = Math.min([0, 2, 4, 8][Math.round(s.aa)], renderer.capabilities.maxSamples); if (rt.w === w && rt.h === h && rt.n === n) return;
    for (const t of Object.values(rt)) t?.dispose?.(); const o = { type:THREE.HalfFloatType, colorSpace:THREE.NoColorSpace, depthBuffer:false }, mips = { ...o, generateMipmaps:true, minFilter:THREE.LinearMipmapLinearFilter };
    const q = k => new THREE.WebGLRenderTarget(Math.max(1, w / k | 0), Math.max(1, h / k | 0), o);
    rt = { a:new THREE.WebGLRenderTarget(w, h, { ...mips, depthBuffer:true, samples:n, depthTexture:new THREE.DepthTexture(w, h) }), b:new THREE.WebGLRenderTarget(w, h, mips), c:q(1), d:q(1), g:q(4), g2:q(4), x:q(12), x2:q(12) }; Object.assign(rt, { w, h, n }); fresh = true;
    for (const k of ["w", "h", "n"]) Object.defineProperty(rt, k, { enumerable:false, value:rt[k] });
  }
  function pass(m, pic, to) { if (pic) m.uniforms.tPic.value = pic.texture; if (m.uniforms.tDepth) m.uniforms.tDepth.value = rt.a.depthTexture; if (m.uniforms.near) { m.uniforms.near.value = camera.near; m.uniforms.far.value = camera.far; } tri.material = m; renderer.setRenderTarget(to); renderer.render(flat, eye); }
  function draw(paint, paintScene) {
    size(); const { w, h } = rt; renderer.setRenderTarget(rt.a); renderer.clear(); paintScene(); let pic = rt.a;
    if (paint > .002) { const u = finish.mat.uniforms, was = u.tPic.value; u.px.value.set(1 / w, 1 / h); u.amt.value = paint; u.rad.value = Math.min(1, Math.max(.8, h / 1000)); u.tPic.value = rt.a.texture; tri.material = finish.mat; renderer.setRenderTarget(rt.b); renderer.render(flat, eye); u.tPic.value = was; pic = rt.b; }
    const g = gain(), L = lens[Math.round(s.post)], u = L.uniforms, S = cam.focusAt * 1000, mm = cam.mm, frameW = s.bars ? Math.min(w, h * SENSOR_W / SENSOR_H * s.squeeze) : w;
    u.res.value.set(w, h); u.focus.value = cam.focusAt; u.cocK.value = mm * mm / (s.aperture * Math.max(10, S - mm)) / (SENSOR_W * s.squeeze) * frameW; u.squeeze.value = s.squeeze; u.gain.value = g; u.torch.value = s.torch ? 1 : 0; u.invP.value.copy(camera.projectionMatrixInverse);
    u.maxR.value = Math.min(w * .022, u.cocK.value * .5 * Math.max(1, cam.focusAt / .35 - 1)); pass(L, pic, rt.c); pic = rt.c;
    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); if (fresh) { prev.copy(vp); fresh = false; }
    const open = (s.shutterBlur ? shutterTime() : 1 / 60) * s.blur; if (open > 0 && s.maxBlur > 0 && last > 0) { const m = motion.uniforms; m.invVP.value.copy(vp).invert(); m.prevVP.value.copy(prev); m.amount.value = open / Math.max(last, .004); m.longest.value = s.maxBlur / 100 * w / h; m.aspect.value = w / h; pass(motion, pic, rt.d); pic = rt.d; } prev.copy(vp);
    const F = final.uniforms, b = blur.uniforms; if (s.bloom > 0 || s.dirt > 0) { const k = .25 + s.bloomScale / 13; b.cut.value = .55; b.dir.value.set(k * 4 / w, 0); pass(blur, pic, rt.g2); b.cut.value = 0; b.dir.value.set(0, k * 4 / h); pass(blur, rt.g2, rt.g); b.dir.value.set(k * 12 / w, 0); pass(blur, rt.g, rt.x2); b.dir.value.set(0, k * 12 / h); pass(blur, rt.x2, rt.x); }
    F.tGlow.value = rt.g.texture; F.tWide.value = rt.x.texture; F.res.value.set(w, h); for (const k of ["sharp", "sat", "contrast", "flare", "squeeze"]) F[k].value = s[k]; F.bloom.value = s.bloom * .35; F.dirt.value = s.dirt / 40; F.grain.value = s.grain / 100; F.ca.value = s.ca / 100; F.caOff.value = s.caOff / 100; F.gain.value = g; F.bokeh.value = s.bokeh / 100; F.time.value = performance.now() / 1000 % 10;
    if (s.flare > 0) { const el = sun().el; v.copy(sunDir).multiplyScalar(300).add(camera.position); const ahead = v.clone().sub(camera.position).dot(camera.getWorldDirection(new V3())) > 0; v.project(camera); F.sun.value.set(v.x / 2 + .5, v.y / 2 + .5); F.sunOn.value = ahead ? ramp(-1.5, 2, el) : 0; }
    pass(final, pic, null); if (pressed) keep(); readDepth();
  }
  // The focus distance is read back from the picture's own depth, so it follows anything you can see.
  function readDepth() {
    if (reading || (!ask && (s.focus !== "center" || performance.now() - readAt < 80))) return; const job = ask; ask = null; reading = true; readAt = performance.now();
    const P = probe.uniforms, x = job ? job.x : .5, y = job ? job.y : .5, inv = M4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert(), n = camera.near, f = camera.far, px = new Uint8Array(36);
    P.at.value.set(x, y); P.spread.value.set(job ? 1 / rt.w : 5 / rt.w, job ? 1 / rt.h : 5 / rt.h); pass(probe, null, probeRT); renderer.setRenderTarget(null);
    renderer.readRenderTargetPixelsAsync(probeRT, 0, 0, 3, 3, px).then(() => {
      const d = []; for (let i = 0; i < 36; i += 4) d.push(px[i] / 255 + px[i + 1] / 255 / 255 + px[i + 2] / 255 / 65025 + px[i + 3] / 255 / 16581375); d.sort((a, b) => a - b); const z = d[4], far = n * f / (f - z * (f - n));
      if (!job) { if (s.focus === "center") cam.focusWant = Math.min(far, 250); return; }
      if (far > f * .9) { say.hidden = false; say.textContent = "That is the sky. Click something solid."; return; }
      const p = new V3(x * 2 - 1, y * 2 - 1, z * 2 - 1).applyMatrix4(inv); if (job.what === "focus") { cam.point = p; s.focus = "point"; } else { cam.target = p; s.lock = true; } setPick(null);
    }).catch(console.warn).finally(() => { reading = false; need(); });
  }
  function take(x, y) { ask = { x, y, what:picking }; need(); }
  function dirtMap() {
    const c = document.createElement("canvas"); c.width = 1024; c.height = 576; const g = c.getContext("2d"); let n = 7; const rnd = () => (n = n * 16807 % 2147483647) / 2147483647; g.fillStyle = "#070707"; g.fillRect(0, 0, 1024, 576); g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 420; i++) { const r = 1.5 + rnd() ** 4 * 46, x = rnd() * 1024, y = rnd() * 576, a = .03 + rnd() * .16 * (r < 12 ? 2 : 1), q = g.createRadialGradient(x, y, r * .2, x, y, r); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(.8, `rgba(255,255,255,${a * .7})`); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
    g.lineWidth = 1; for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(255,255,255,${.05 + rnd() * .12})`; const x = rnd() * 1024, y = rnd() * 576; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + rnd() * 60 - 30, y + rnd() * 60 - 30, x + rnd() * 160 - 80, y + rnd() * 90 - 45); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t;
  }
  Object.assign(cam, { enter, leave, frame, draw, flip, show, setMenu, setPick, take, press, photos, meter, gain, sceneEV, rows }); return cam;
}
