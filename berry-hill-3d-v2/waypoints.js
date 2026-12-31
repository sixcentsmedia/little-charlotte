// Build a Moment (Mike 12-23): drop points like a drone waypoint flight, play it, save it.
// Only shown on this PC (localhost) or with ?build in the address. Points are kept in house metres [x, y to the lake, z up].
const SPEED = { slow:{ v:.8, turn:10 }, medium:{ v:1.8, turn:22 }, fast:{ v:4, turn:45 } };
const AIM = 10, RAMP = 1.2, KEY = "bh3d-my-moments", DRAFT = "bh3d-moment-draft";

export function buildWaypoints(ctx) {
  const { THREE, camera, controls, canvas, need } = ctx;
  if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !new URLSearchParams(location.search).has("build")) return null;
  const V = (a) => new THREE.Vector3(a[0], a[2], -a[1]), H = (v) => [v.x, -v.z, v.y].map(n => Math.round(n * 100) / 100);
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
  const wp = { on:false, playing:false, pts:[], sel:-1, name:"", saved:load(KEY, []) };
  let plan = null, play = null, hop = null, line = null, wasCam = false, tabBtn = null, tabOpen = false;
  const C = () => ctx.cam?.(), inCam = () => !!C()?.on;      // Grab your camera: the flight drives the camera in your hands (Mike 12-23)

  // ---- look
  const css = document.createElement("style"); css.textContent = `
  .wp-on .side, .wp-on .foot, .wp-on #lensBtn { visibility:hidden; }
  .wpP.inMenu { position:static; border:0; background:none; padding:8px 0 12px; overflow:visible; text-shadow:none; } .wpP.inMenu h3 { display:none; }
  .camscroll.wpOpen > .camsec { display:none; }
  .cammenu .top button.wpTab { font-size:8px; letter-spacing:.04em; }
  .wpP, .wpT, .wpTag { position:fixed; z-index:60; box-sizing:border-box; background:rgba(10,13,26,.95); color:#fff; font-family:Montserrat,system-ui,sans-serif; font-size:12px; }
  .wpP { border:1px solid #ff8a2a; padding:14px; overflow:auto; display:flex; flex-direction:column; gap:8px; }
  .wpP h3 { margin:0; font-size:12px; letter-spacing:.12em; color:#ff8a2a; font-weight:800; display:flex; justify-content:space-between; align-items:center; }
  .wpP label, .wpP .wpHint { font-size:11px; opacity:.72; }
  .wpP input { width:100%; box-sizing:border-box; background:none; border:1px solid rgba(255,255,255,.3); color:#fff; padding:8px 10px; font:700 14px Montserrat,system-ui,sans-serif; }
  .wpB { flex:1; min-height:34px; padding:0 6px; font:800 11px Montserrat,system-ui,sans-serif; letter-spacing:.06em; text-transform:uppercase; border:1px solid rgba(255,255,255,.3); background:none; color:#fff; cursor:pointer; }
  .wpB:hover { border-color:#fdc82f; } .wpB.on, .wpB.gold { background:#fdc82f; border-color:#fdc82f; color:#0a0d1a; } .wpB:disabled { opacity:.35; cursor:default; }
  .wpP[hidden], .wpT[hidden], .wpTag[hidden], .wpDots[hidden] { display:none; }
  .wpRow { display:flex; gap:6px; }
  .wpPt { display:flex; gap:10px; align-items:center; padding:7px 9px; border:1px solid rgba(255,255,255,.16); background:rgba(255,255,255,.04); cursor:pointer; }
  .wpPt.sel { border-color:#fdc82f; background:rgba(253,200,47,.12); }
  .wpPt i, .wpDot, .wpT b { font-style:normal; width:24px; height:24px; border-radius:50%; border:2px solid #fdc82f; color:#fdc82f; background:#0a0d1a; font-weight:800; font-size:12px; display:grid; place-items:center; flex:none; box-sizing:border-box; }
  .wpPt.sel i, .wpDot.sel, .wpT b.sel { background:#fdc82f; color:#0a0d1a; }
  .wpPt div { flex:1; min-width:0; } .wpPt div b { display:block; font-size:13px; } .wpPt div span { font-size:11px; opacity:.7; }
  .wpX { border:0; background:none; color:#fff; opacity:.55; font-size:15px; cursor:pointer; padding:4px; } .wpX:hover { opacity:1; }
  .wpDots { position:fixed; z-index:59; pointer-events:none; overflow:hidden; }
  .wpDot { position:absolute; width:32px; height:32px; margin:-16px 0 0 -16px; font-size:15px; border-width:3px; pointer-events:auto; cursor:grab; touch-action:none; }
  .wpTag { padding:6px 12px; background:#fdc82f; color:#0a0d1a; font-weight:800; letter-spacing:.1em; pointer-events:none; }
  .wpT { border:1px solid #fdc82f; padding:10px 18px; }
  .wpT .top { display:flex; justify-content:space-between; font-size:11px; letter-spacing:.08em; font-weight:800; } .wpT .top span:first-child { color:#fdc82f; }
  .wpT .bar { position:relative; height:38px; margin:8px 12px 0; } .wpT .bar::before, .wpT .fill { content:""; position:absolute; left:0; right:0; top:11px; height:3px; background:rgba(255,255,255,.25); }
  .wpT .fill { right:auto; background:#fdc82f; width:0; } .wpT b { position:absolute; top:0; margin-left:-12px; cursor:pointer; } .wpT em { position:absolute; top:25px; font-style:normal; font-size:11px; opacity:.75; transform:translateX(-50%); white-space:nowrap; }
  .wpSaved { border-top:1px solid rgba(255,255,255,.2); padding-top:8px; display:flex; flex-direction:column; gap:5px; }
  .wpSaved .it { display:flex; align-items:center; gap:4px; } .wpSaved .it b { flex:1; font-size:12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .wpSaved .wpB { flex:none; min-height:26px; padding:0 8px; font-size:10px; }`;
  document.head.append(css);
  const mk = (tag, cls, html = "") => { const n = document.createElement(tag); n.className = cls; n.innerHTML = html; return n; };
  const panel = mk("div", "wpP"), strip = mk("div", "wpT"), dots = mk("div", "wpDots"), tag = mk("div", "wpTag", "BUILDING A MOMENT · ONLY YOU SEE THIS");
  for (const n of [panel, strip, dots, tag]) { n.hidden = true; document.body.append(n); }
  const openBtn = mk("button", "pill", "Build a Moment"); openBtn.id = "wpBtn"; openBtn.setAttribute("aria-pressed", "false");
  (document.getElementById("makePills") || document.querySelector(".tgrp.move"))?.append(openBtn);      // Make your own box (menu regroup 12-23)
  openBtn.addEventListener("click", () => { openBtn.blur(); setOn(!wp.on); });
  for (const n of [panel, strip]) for (const t of ["pointerdown", "wheel"]) n.addEventListener(t, e => e.stopPropagation());
  const mine = (e) => panel.contains(e.target) || strip.contains(e.target) || dots.contains(e.target);

  // ---- the flight: a smooth curve through the points, timed leg by leg
  const feet = (p) => { const s = V(p), g = ctx.groundAt(s.x, s.z); return Math.max(0, Math.round((s.y - (g > -99 ? g : 0)) * 3.28)); };
  const aimOf = (pt) => { const p = V(pt.p), d = V(pt.q).sub(p); if (d.lengthSq() < 1e-6) d.set(0, 0, -1); return p.clone().addScaledVector(d.normalize(), AIM); };
  function compile(pts) {
    const n = pts.length; if (n < 2) return null;
    const P = pts.map(pt => V(pt.p)), Q = pts.map(aimOf), d = [];
    for (let i = 0; i < n - 1; i++) { const s = SPEED[pts[i].speed] || SPEED.slow, a = Q[i].clone().sub(P[i]).angleTo(Q[i + 1].clone().sub(P[i + 1])) * 180 / Math.PI; d.push(Math.max(1.5, P[i].distanceTo(P[i + 1]) / s.v, a / s.turn)); }
    const tan = (A) => A.map((_, i) => i === 0 ? A[1].clone().sub(A[0]).divideScalar(d[0]) : i === n - 1 ? A[n - 1].clone().sub(A[n - 2]).divideScalar(d[n - 2]) : A[i + 1].clone().sub(A[i - 1]).divideScalar(d[i - 1] + d[i]));
    const mP = tan(P), mQ = tan(Q), items = []; let at = 0, from = 0;
    const hold = (i) => { const s = +pts[i].stop || 0; if (s) { items.push({ hold:i, t0:at, dur:s }); at += s; } };
    hold(0);
    for (let i = 1; i < n; i++) if (i === n - 1 || +pts[i].stop) { let T = 0; for (let k = from; k < i; k++) T += d[k]; const r = Math.min(RAMP, T); items.push({ from, to:i, T, r, t0:at, dur:T + r }); at += T + r; hold(i); from = i; }
    const stamp = pts.map(() => 0); for (const it of items) if (it.to !== undefined) { let c = 0; for (let k = it.from; k < it.to; k++) { c += d[k]; stamp[k + 1] = it.t0 + (c / it.T) * it.dur; } stamp[it.from] = it.t0; }
    return { P, Q, d, mP, mQ, items, total:at, stamp, fov:pts.map(p => p.fov || 40), mm:pts.map(p => p.mm || 0) };
  }
  const herm = (A, M, i, s, d, out) => { const s2 = s * s, s3 = s2 * s; return out.set(0, 0, 0).addScaledVector(A[i], 2 * s3 - 3 * s2 + 1).addScaledVector(M[i], (s3 - 2 * s2 + s) * d).addScaledVector(A[i + 1], -2 * s3 + 3 * s2).addScaledVector(M[i + 1], (s3 - s2) * d); };
  const tp = new THREE.Vector3(), tq = new THREE.Vector3();
  function at(pl, t) {      // where the camera is, t seconds into the flight
    let it = pl.items[pl.items.length - 1]; for (const x of pl.items) if (t < x.t0 + x.dur) { it = x; break; }
    if (it.hold !== undefined) return { p:tp.copy(pl.P[it.hold]), q:tq.copy(pl.Q[it.hold]), fov:pl.fov[it.hold], mm:pl.mm[it.hold] };
    const u = Math.min(it.dur, Math.max(0, t - it.t0)), r = it.r; let tau = u < r ? u * u / (2 * r) : u > it.dur - r ? it.T - (it.dur - u) ** 2 / (2 * r) : u - r / 2, i = it.from;
    while (i < it.to - 1 && tau > pl.d[i]) tau -= pl.d[i++];
    const s = Math.min(1, tau / pl.d[i]), e = s * s * (3 - 2 * s);
    return { p:herm(pl.P, pl.mP, i, s, pl.d[i], tp), q:herm(pl.Q, pl.mQ, i, s, pl.d[i], tq), fov:pl.fov[i] + (pl.fov[i + 1] - pl.fov[i]) * e, mm:pl.mm[i] && pl.mm[i + 1] ? pl.mm[i] + (pl.mm[i + 1] - pl.mm[i]) * e : 0 };
  }
  function put(o) {
    const c = C();
    if (c?.on) {      // in camera mode the camera keeps its own lens, focus and effects; only where it is and where it points are driven
      const d = tq.copy(o.q).sub(o.p).normalize(); if (!c.s.fly) c.flip("fly", true);
      c.pos.copy(o.p); c.vel.set(0, 0, 0); if (!c.target) { c.yaw = c.tyaw = Math.atan2(-d.x, -d.z); c.pitch = c.tpitch = Math.asin(Math.max(-1, Math.min(1, d.y))); }
      if (o.mm) { c.focal = o.mm; c.zoomWant = null; } return;
    }
    camera.position.copy(o.p); controls.target.copy(o.q); if (Math.abs(camera.fov - o.fov) > .01) { camera.fov = o.fov; camera.updateProjectionMatrix(); }
  }

  function drawLine() {      // the flight as a list of spots along the curve; place() draws it over the picture
    plan = compile(wp.pts); line = null; if (!plan) return;
    line = []; for (const it of plan.items) if (it.to !== undefined) for (let i = it.from; i < it.to; i++) for (let k = i === it.from ? 0 : 1; k <= 24; k++) line.push(herm(plan.P, plan.mP, i, k / 24, plan.d[i], new THREE.Vector3()));
  }

  // ---- the numbered dots over the house
  const v3 = new THREE.Vector3();
  function place() {
    const r = canvas.getBoundingClientRect(); Object.assign(dots.style, { left:r.left + "px", top:r.top + "px", width:r.width + "px", height:r.height + "px" });
    dots.hidden = !wp.on || wp.playing; if (dots.hidden) return;
    { const L = ((inCam() ? document.querySelector(".cammenu") : document.querySelector(".tools"))?.getBoundingClientRect().right || r.left) - r.left + 6, R = inCam() ? 0 : r.right - (panel.getBoundingClientRect().left || r.right) + 6; dots.style.clipPath = `inset(0 ${Math.max(0, R)}px 0 ${Math.max(0, L)}px)`; }      // the line stays off the menus
    camera.updateMatrixWorld(); const els = dots.querySelectorAll(".wpDot"); let d = "", pen = false;
    for (const s of line || []) { v3.copy(s).project(camera); if (v3.z > 1 || v3.z < -1) { pen = false; continue; } d += `${pen ? "L" : "M"}${((v3.x * .5 + .5) * r.width).toFixed(1)},${((-v3.y * .5 + .5) * r.height).toFixed(1)}`; pen = true; }
    for (const p of dots.querySelectorAll("path")) p.setAttribute("d", d);
    wp.pts.forEach((pt, i) => { const e = els[i]; if (!e) return; const s = V(pt.p), near = s.distanceTo(camera.position) < 1.2; v3.copy(s).project(camera);
      e.style.display = near || v3.z > 1 || v3.z < -1 ? "none" : ""; e.style.left = (v3.x * .5 + .5) * r.width + "px"; e.style.top = (-v3.y * .5 + .5) * r.height + "px"; e.classList.toggle("sel", i === wp.sel); });
  }
  function dragDot(e, i) {
    e.preventDefault(); e.stopPropagation(); select(i, false); const r = canvas.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY; let moved = false;
    const p0 = V(wp.pts[i].p), q0 = V(wp.pts[i].q), z = p0.clone().project(camera).z;
    const mv = (ev) => { if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return; moved = true;
      const p = new THREE.Vector3((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height * 2 - 1), z).unproject(camera), g = ctx.groundAt(p.x, p.z); if (g > -99 && p.y < g + .6) p.y = g + .6;
      wp.pts[i].p = H(p); wp.pts[i].q = H(q0.clone().add(p).sub(p0)); drawLine(); place(); need(); };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); if (moved) { keep(); render(); } };
    addEventListener("pointermove", mv); addEventListener("pointerup", up);      // on the window: choosing the point redraws the dots
  }

  // ---- the panel
  const keep = () => { try { localStorage.setItem(DRAFT, JSON.stringify({ name:wp.name, pts:wp.pts })); localStorage.setItem(KEY, JSON.stringify(wp.saved)); } catch {} };
  const secs = (s) => `${Math.round(s)} sec`;
  function render() {
    drawLine(); const n = wp.pts.length, sel = wp.pts[wp.sel];
    const row = (pt, i) => `<div class="wpPt${i === wp.sel ? " sel" : ""}" data-i="${i}"><i>${i + 1}</i><div><b>Point ${i + 1}</b><span>${feet(pt.p)} ft up${i < n - 1 ? " · " + (pt.speed || "slow") : ""}${+pt.stop ? " · stop " + pt.stop + " sec" : ""}</span></div><button class="wpX" data-del="${i}" title="Take this point out">✕</button></div>`;
    const pick = (key, opts, cur) => opts.map(([v, t]) => `<button class="wpB${String(cur) === String(v) ? " on" : ""}" data-${key}="${v}">${t}</button>`).join("");
    panel.innerHTML = `<h3>BUILD A MOMENT <button class="wpX" data-act="close" title="Close">✕</button></h3>
      <label>Name</label><input id="wpName" maxlength="40" placeholder="Name this Moment" value="${wp.name.replace(/"/g, "&quot;")}">
      <div class="wpRow"><button class="wpB gold" data-act="add">+ Add a point here</button></div>
      <div class="wpHint">${n ? "Fly to the next spot, frame it, press the button. Click a point to go back to it." : "Fly to a spot, frame it, then press the button."}</div>
      ${wp.pts.map(row).join("")}
      ${sel ? `${wp.sel < n - 1 ? `<label>Speed after point ${wp.sel + 1}</label><div class="wpRow">${pick("speed", [["slow", "Slow"], ["medium", "Medium"], ["fast", "Fast"]], sel.speed || "slow")}</div>` : ""}
        <label>Stop at point ${wp.sel + 1}</label><div class="wpRow">${pick("stop", [[0, "None"], [2, "2 sec"], [5, "5 sec"]], +sel.stop || 0)}</div>
        <div class="wpRow"><button class="wpB" data-act="reset">Set point ${wp.sel + 1} to where I am now</button></div>` : ""}
      <div style="flex:1"></div>
      <div class="wpRow"><button class="wpB" data-act="play" ${n < 2 ? "disabled" : ""}>${wp.playing ? "■ Stop" : "▶ Play it"}</button><button class="wpB" data-act="clear" ${n ? "" : "disabled"}>Start over</button></div>
      <div class="wpRow"><button class="wpB gold" data-act="save" ${n < 2 ? "disabled" : ""}>Save to Moments</button></div>
      ${wp.saved.length ? `<div class="wpSaved"><label>Your Moments</label>${wp.saved.map((m, i) => `<div class="it"><b>${m.title.replace(/</g, "&lt;")}</b><button class="wpB" data-go="${i}">▶</button><button class="wpB" data-edit="${i}">Edit</button><button class="wpX" data-gone="${i}" title="Delete this Moment">✕</button></div>`).join("")}
        <div class="wpRow"><button class="wpB" data-act="copy">Copy for Claude</button></div></div>` : ""}`;
    dots.innerHTML = `<svg width="100%" height="100%" style="position:absolute;inset:0"><path fill="none" stroke="#0a0d1a" stroke-opacity=".55" stroke-width="7" stroke-linecap="round"/><path fill="none" stroke="#fdc82f" stroke-width="3.5" stroke-dasharray="1 10" stroke-linecap="round"/></svg>` + wp.pts.map((_, i) => `<div class="wpDot">${i + 1}</div>`).join(""); [...dots.querySelectorAll(".wpDot")].forEach((e, i) => e.addEventListener("pointerdown", ev => dragDot(ev, i)));
    const T = plan ? plan.total : 0;
    strip.innerHTML = `<div class="top"><span>FLIGHT · ${n} POINT${n === 1 ? "" : "S"}</span><span>${plan ? secs(T).toUpperCase() + " TOTAL" : "ADD TWO POINTS TO MAKE A FLIGHT"}</span></div><div class="bar"><div class="fill"></div>${plan ? plan.stamp.map((s, i) => `<b class="${i === wp.sel ? "sel" : ""}" data-i="${i}" style="left:${s / T * 100}%">${i + 1}</b>${i ? `<em style="left:${(s + plan.stamp[i - 1]) / 2 / T * 100}%">${secs(s - plan.stamp[i - 1])}</em>` : ""}`).join("") : ""}</div>`;
    layout(); place(); need();
  }
  function layout() {
    for (const n of [panel, strip, tag]) n.style.cssText = ""; tag.hidden = !wp.on || inCam();      // no label over the picture in camera mode
    panel.hidden = !wp.on || (inCam() && !tabOpen);
    if (inCam()) {      // camera mode: the menu lives in the camera's own side menu (Waypoints, under Lighting); the timeline runs along the top
      Object.assign(strip.style, { left:"382px", right:"332px", top:"16px", height:"84px" }); Object.assign(tag.style, { left:"382px", top:"110px" }); return;
    }
    const s = document.querySelector(".side")?.getBoundingClientRect(), f = document.querySelector(".foot")?.getBoundingClientRect(), c = canvas.getBoundingClientRect();
    if (s && s.width) Object.assign(panel.style, { left:s.left + "px", top:s.top + "px", width:s.width + "px", height:s.height + "px" }); else Object.assign(panel.style, { right:"8px", top:"116px", width:"294px", bottom:"8px" });
    if (f && f.width) Object.assign(strip.style, { left:f.left + "px", top:f.top + "px", width:f.width + "px", height:f.height + "px" }); else Object.assign(strip.style, { left:"335px", right:"320px", bottom:"8px", height:"88px" });
    const left = Math.max(c.left, document.querySelector(".tools")?.getBoundingClientRect().right || 0) + 14; Object.assign(tag.style, { left:left + "px", top:c.top + 50 + "px" });
  }
  addEventListener("resize", () => { if (wp.on) { layout(); place(); } });

  function select(i, go = true) { wp.sel = i; if (go && wp.pts[i]) { stop(); const n = now(); hop = { t0:performance.now(), p0:n.p, q0:n.q, p1:V(wp.pts[i].p), q1:aimOf(wp.pts[i]), f0:camera.fov, f1:wp.pts[i].fov || camera.fov, m0:n.mm, m1:wp.pts[i].mm || 0 }; } render(); }
  function now() {      // where the view is and where it points, in either mode
    const c = C(); if (c?.on) { const d = new THREE.Vector3(-Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), -Math.cos(c.yaw) * Math.cos(c.pitch)); return { p:c.pos.clone(), q:c.pos.clone().addScaledVector(d, AIM), mm:c.focal }; }
    return { p:camera.position.clone(), q:camera.position.clone().addScaledVector(controls.target.clone().sub(camera.position).normalize(), AIM), mm:0 };
  }
  function here() { const n = now(), o = { p:H(n.p), q:H(n.q), fov:Math.round(camera.fov * 10) / 10 }; if (n.mm) o.mm = Math.round(n.mm * 10) / 10; return o; }
  function start(pts, from = 0) { const pl = compile(pts); if (!pl) return; ctx.stopMoves(); hop = null; play = { pl, t0:performance.now() - from * 1000 }; wp.playing = true; if (wp.on) render(); need(); }
  function stop() { if (!wp.playing) return; play = null; wp.playing = false; if (wp.on) render(); need(); }
  panel.addEventListener("input", e => { if (e.target.id === "wpName") { wp.name = e.target.value; keep(); } });
  panel.addEventListener("click", e => {
    const b = e.target.closest("button, .wpPt"); if (!b) return; const d = b.dataset; if (b.blur) b.blur();
    if (d.del !== undefined) { wp.pts.splice(+d.del, 1); wp.sel = Math.min(wp.sel, wp.pts.length - 1); }
    else if (d.i !== undefined) return select(+d.i);
    else if (d.speed) wp.pts[wp.sel].speed = d.speed;
    else if (d.stop !== undefined) wp.pts[wp.sel].stop = +d.stop;
    else if (d.go !== undefined) return start(wp.saved[+d.go].path);
    else if (d.edit !== undefined) { const m = wp.saved[+d.edit]; wp.name = m.title; wp.pts = JSON.parse(JSON.stringify(m.path)); wp.sel = 0; }
    else if (d.gone !== undefined) { if (!confirm(`Delete "${wp.saved[+d.gone].title}"?`)) return; wp.saved.splice(+d.gone, 1); }
    else if (d.act === "close") return setOn(false);
    else if (d.act === "add") { stop(); wp.pts.push({ ...here(), speed:"slow", stop:0 }); wp.sel = wp.pts.length - 1; }
    else if (d.act === "reset") { delete wp.pts[wp.sel].mm; Object.assign(wp.pts[wp.sel], here()); }
    else if (d.act === "play") return wp.playing ? stop() : start(wp.pts);
    else if (d.act === "clear") { if (!confirm("Take out all the points and start over?")) return; wp.pts = []; wp.sel = -1; wp.name = ""; }
    else if (d.act === "save") { const title = wp.name.trim() || `My Moment ${wp.saved.length + 1}`, m = { title, path:JSON.parse(JSON.stringify(wp.pts)) }, k = wp.saved.findIndex(x => x.title === title); if (k >= 0) wp.saved[k] = m; else wp.saved.push(m); wp.name = title; b.textContent = "Saved"; keep(); return setTimeout(render, 900); }
    else if (d.act === "copy") { navigator.clipboard?.writeText(JSON.stringify(wp.saved)).then(() => { b.textContent = "Copied. Paste it to Claude"; }, () => { b.textContent = "Could not copy"; }); return; }
    keep(); render();
  });
  strip.addEventListener("click", e => { const b = e.target.closest("b[data-i]"); if (b) select(+b.dataset.i); });
  panel.addEventListener("keydown", e => { if (e.target.id === "wpName" && (e.key === "Enter" || e.key === "Escape")) e.target.blur(); });
  // Any touch hands the camera back. These listen first, on the window, because camera mode swallows what happens on the picture.
  const hands = (e) => { if (e.type !== "keydown" && e.target !== canvas) return; if (e.type === "keydown" && e.target.matches?.("input, select, textarea")) return; hop = null; stop(); };
  const typing = (e) => { if (mine(e) && e.target.matches?.("input")) e.stopImmediatePropagation(); };      // letters typed in the name box are not flying keys
  addEventListener("keydown", typing, true); addEventListener("keyup", typing, true);
  for (const t of ["pointerdown", "wheel", "keydown"]) addEventListener(t, hands, { capture:true, passive:true });

  function setOn(on, keepPlay = false) {
    if (on) { if (ctx.busy()) return; ctx.stopMoves(); const d = load(DRAFT, null); if (d && !wp.pts.length) { wp.pts = d.pts || []; wp.name = d.name || ""; wp.sel = wp.pts.length - 1; } } else if (!keepPlay) stop();
    const shut = !on && inCam() && tabOpen;
    wp.on = on; document.body.classList.toggle("wp-on", on); openBtn.setAttribute("aria-pressed", on); for (const n of [panel, strip, tag]) n.hidden = !on; render();
    if (shut) [...document.querySelectorAll(".cammenu .top button")].find(b => b.textContent.trim() === "Camera")?.click();      // closing it in camera mode goes back to the Camera tab
  }

  // ---- camera mode: a Waypoints icon under Lighting in the camera's side menu opens this menu there (Mike 12-23)
  function mountTab() {
    const top = document.querySelector(".cammenu .top"); if (tabBtn || !top) return;
    tabBtn = mk("button", "wpTab", `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5a2.5 2.5 0 1 0 .01 0zM18 15.5a2.5 2.5 0 1 0 .01 0zM6 8.5V13a5 5 0 0 0 5 5h4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>Waypoints`);
    tabBtn.type = "button"; tabBtn.setAttribute("role", "tab"); tabBtn.setAttribute("aria-selected", "false"); top.append(tabBtn);
    tabBtn.addEventListener("click", () => { tabBtn.blur(); openTab(); });
    top.addEventListener("click", e => { const b = e.target.closest("button"); if (b && b !== tabBtn && tabOpen) { tabOpen = false; top.parentElement.querySelector(".camscroll").classList.remove("wpOpen"); tabBtn.setAttribute("aria-selected", "false"); if (wp.on) setOn(false, true); else panel.hidden = true; } });      // another tab: the camera's own menu comes back (a flight that is playing keeps playing)
  }
  function openTab() {
    const m = document.querySelector(".cammenu"); if (!m) return;
    for (const b of m.querySelectorAll(".top button")) b.setAttribute("aria-selected", b === tabBtn); for (const c of m.querySelectorAll(".camcols")) c.hidden = true;
    m.querySelector(".camscroll h2").textContent = "Waypoints"; m.querySelector(".camscroll .sub").textContent = "Fly to a spot, add a point, then play the flight.";
    m.querySelector(".camscroll").append(panel); m.querySelector(".camscroll").classList.add("wpOpen"); panel.classList.add("inMenu"); tabOpen = true; m.querySelector(".camscroll").scrollTop = 0; if (wp.on) render(); else setOn(true);
  }
  wp.frame = () => {      // called from the viewer's frame loop, before it settles the camera
    if (inCam() !== wasCam) { wasCam = inCam(); if (wasCam) { mountTab(); if (wp.on) openTab(); } else { tabOpen = false; tabBtn?.setAttribute("aria-selected", "false"); document.querySelector(".camscroll")?.classList.remove("wpOpen"); document.body.append(panel); panel.classList.remove("inMenu"); if (wp.on) render(); } }
    if (hop) { const k = Math.min(1, (performance.now() - hop.t0) / 900), e = k * k * (3 - 2 * k); put({ p:tp.lerpVectors(hop.p0, hop.p1, e), q:new THREE.Vector3().lerpVectors(hop.q0, hop.q1, e), fov:hop.f0 + (hop.f1 - hop.f0) * e, mm:hop.m0 && hop.m1 ? hop.m0 + (hop.m1 - hop.m0) * e : 0 }); if (k === 1) hop = null; need(); }
    if (play) { const t = (performance.now() - play.t0) / 1000; put(at(play.pl, Math.min(t, play.pl.total))); const f = strip.querySelector(".fill"); if (f) f.style.width = Math.min(100, t / play.pl.total * 100) + "%"; if (t >= play.pl.total) stop(); need(); }
    if (wp.on) Promise.resolve().then(place);
  };
  wp.moving = () => !!(play || hop);
  wp.setOn = setOn; wp.start = start; wp.stop = stop;
  return wp;
}
