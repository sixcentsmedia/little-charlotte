// The clean front (Mike 12-24). It only draws the words and presses the viewer's own switches, which stay in the page out of sight.
// What it says comes from property.json: "clean" for the floors and rooms, "facts" for the numbers.
(() => {
  if (innerWidth <= 860) return;      // a desktop viewer: small screens keep the old menus
  const $ = s => document.querySelector(s), body = document.body; body.classList.add("lux");
  const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, line = (t, x, cls = "") => `<div${cls ? ` class="${cls}"` : ""}><strong>${t}</strong>${x}</div>`, say = t => `<span>${t}</span>`, sw = (t, s) => `<button type="button" data-p='${s}'>${t}</button>`;
  const ex = (side, t) => `<button type="button" class="lxX" data-x="${side}" aria-label="${t}" title="${t}">${icon('<path d="M6 6l12 12M18 6L6 18"/>')}</button>`;      // each menu closes on its own (Mike 12-31) and leaves a small button to bring it back
  const root = document.createElement("div"); root.id = "lux";
  root.innerHTML = `
  <div class="left">${ex("left", "Close this menu")}<h1></h1><div class="seg" role="group" aria-label="Floor"></div><p class="big"><b></b><span></span></p><p class="say"></p><ul class="rows"></ul>
    <div class="opts" id="lxOpts" hidden>
      ${line("Go to", `<button type="button" data-home>Home</button>${sw("Front", '[data-cam="front"]')}${sw("Lake", '[data-cam="lake"]')}${sw("Above", '[data-cam="top"]')}`, "fly")}
      ${line("House", sw("Roof", "#roof") + sw("Back wall", "#back") + sw("Explode", "#explodeBtn"), "fly")}
      ${line("Lights", sw("Upper floors", '.bulb[data-zone="main"]') + sw("Lower", '.bulb[data-zone="lower"]') + sw("Outside", '.bulb[data-zone="out"]'))}
      ${line("Look", sw("Painted", "#lookPaint") + sw("Original", "#lookReal"), "fly")}
      ${line("Trees", sw("Sway in the wind", "#swayBtn"))}
      ${line("Sound", sw("Rain, thunder and house sounds", "#tourSound"))}</div>
    <div class="opts" id="lxHow" hidden>
      ${line("Look", say("Hold the left mouse button and drag"), "fly")}${line("Zoom", say("Roll the mouse wheel, 0 goes back"), "fly")}${line("Move", say("W A S D or the arrow keys"), "fly")}${line("Up, down", say("E goes up, Q goes down"), "fly")}${line("Go there", say("Double-click any spot"), "fly")}${line("Menus", say("H hides them, H brings them back"), "fly")}
      ${line("Look", say("Hold the left mouse button and drag"), "foot2")}${line("Zoom", say("Roll the mouse wheel, 0 goes back"), "foot2")}${line("Walk", say("W A S D or the arrow keys"), "foot2")}${line("Faster", say("Hold Shift"))}${line("Go there", say("Double-click any spot"), "foot2")}${line("Menus", say("H hides them, H brings them back"), "foot2")}${line("Leave", say("Click The house"), "foot2")}</div></div>
  <nav class="chap" aria-label="Pages"><button type="button" data-page="house">The house</button><button type="button" data-page="plan">Floor plan</button><button type="button" data-page="section" hidden>Cross section</button><button type="button" data-page="walk">Walk inside</button><button type="button" data-page="videos">Videos</button><button type="button" data-page="list">Listing</button></nav>
  <div class="topr"><div class="acts">
    <button type="button" data-open="lxHow" aria-expanded="false">${icon('<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>')}<span>How to move</span></button>
    <button type="button" data-open="lxOpts" aria-expanded="false">${icon('<path d="M3 7h10M19 7h2M3 17h2M11 17h10"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>')}<span>View options</span></button>
    <button type="button" data-p="#camBtn">${icon('<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.6"/>')}<span>Grab your camera</span></button>
    <button type="button" id="lxHide" data-p="#hide">${icon('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>')}<span>Hide menus</span></button>
    <button type="button" id="lxShow" data-p="#hide"><span>Show menus (H)</span></button></div></div>
  <div class="day">${ex("day", "Close time and weather")}<div class="top"><b></b><span></span></div><div class="track"></div><div class="marks"></div>
    <div class="season"><div class="top"><b>Summer</b><span>Season</span></div><div class="track"><input type="range" id="season" min="0" max="3" step="0.02" value="1" disabled aria-label="Season, spring to winter"></div><div class="smarks"></div></div>
    <div class="wx"><div class="wmarks" role="group" aria-label="Weather"></div></div></div>
  <button type="button" class="lxBack l" data-back="left">${icon('<path d="M4 7h16M4 12h16M4 17h10"/>')}<span>Rooms</span></button>
  <button type="button" class="lxBack r" data-back="day">${icon('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>')}<span></span></button>`;
  body.append(root);
  const q = s => root.querySelector(s), all = s => [...root.querySelectorAll(s)];
  let L8 = null, lit = null, inside = false;      // the room lit up on the model
  let H, C, facts = {}, shown = "whole", room = null, ready = false;

  // ---- time of day: the viewer's own slider, with a dot at sunrise and sunset
  const slider = $("#time"), label = $("#timeLabel"), sun = $("#sunTimes"); q(".track").append(slider);
  const at = m => { const lo = +slider.min, hi = +slider.max, f = (m - lo) / (hi - lo); return `calc(${(f * 100).toFixed(2)}% + ${((.5 - f) * 22).toFixed(1)}px)`; };      // 22 = the knob
  const tag = () => { q(".lxBack.r span").textContent = [q(".day > .top b").textContent, q(".season b")?.textContent].filter(Boolean).join(", "); };      // the small button still tells the time and season
  const day = () => { const [t, w = ""] = label.textContent.split(" · "); q(".day b").textContent = t; q(".day .top span").textContent = w; tag(); q(".track").style.setProperty("--v", at(+slider.value)); };
  const marks = () => { all(".track i, .marks span").forEach(n => n.remove());
    for (const [, name, h, m, a] of sun.textContent.matchAll(/(sunrise|sunset) (\d+):(\d+) ([AP]M)/gi)) { const x = at((h % 12 + (a === "PM" ? 12 : 0)) * 60 + +m), i = document.createElement("i"), s = document.createElement("span"); i.style.left = s.style.left = x; s.textContent = name[0].toUpperCase() + name.slice(1).toLowerCase(); slider.before(i); q(".marks").append(s); } };
  new MutationObserver(marks).observe(sun, { childList:true, characterData:true, subtree:true });

  // ---- the season (12-31): spring to winter, with a name to press under each
  const sIn = q("#season"), sAt = v => `calc(${(v / 3 * 100).toFixed(2)}% + ${((.5 - v / 3) * 22).toFixed(1)}px)`, SN = ["Spring", "Summer", "Autumn", "Winter"];
  const season = v => { sIn.value = v; const n = H.seasons.set(v); q(".season b").textContent = n; tag(); sIn.setAttribute("aria-valuetext", n); q(".season .track").style.setProperty("--v", sAt(v)); all(".smarks button").forEach((b, i) => b.setAttribute("aria-pressed", i === Math.round(v))); };
  q(".season .track").style.setProperty("--v", sAt(1));
  SN.forEach((n, i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = n; b.style.left = sAt(i); b.disabled = true; b.setAttribute("aria-pressed", i === 1); b.addEventListener("click", () => season(i)); q(".smarks").append(b); });
  sIn.addEventListener("input", () => season(+sIn.value)); sIn.addEventListener("pointerup", () => sIn.blur());

  // ---- the weather (12-31)
  const WN = ["Sunny", "Overcast", "Light rain", "Thunderstorm", "Snow"], weather = k => { H.weather.set(k); all(".wmarks button").forEach((b, i) => b.setAttribute("aria-pressed", i === k)); };
  WN.forEach((n, i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = n; b.disabled = true; b.setAttribute("aria-pressed", i === 0); b.addEventListener("click", () => weather(i)); q(".wmarks").append(b); });

  // ---- the words on the left
  const show = k => {
    if (!C) return; if (k !== shown) dark(); shown = k; const f = C.floors[k], row = (a, b, c) => { const li = document.createElement("li"); li.append(a); for (const [t, x] of [["b", b[0]], ["span", b[1]], ["em", b[2]]]) if (x) { const n = document.createElement(t); n.textContent = x; a.append(n); } return li; };
    q("h1").textContent = f ? f.title : C.title;
    q(".big b").textContent = f ? f.rooms.length : facts[C.headline[0]]?.value || ""; q(".big span").textContent = f ? f.count : C.headline[1];
    q(".say").textContent = f ? "" : C.say.replace(/\{(\w+)\}/g, (_, n) => facts[n]?.value ?? ""); q(".say").hidden = !!f;
    q(".rows").replaceChildren(...(f ? f.rooms.map(r => { const b = document.createElement("button"); b.type = "button"; b.addEventListener("click", () => light(k, r)); return row(b, [null, r.name, r.size]); })
      : C.rows.filter(([n]) => facts[n]?.value).map(([n, t, sub]) => row(document.createElement("p"), [facts[n].value, t, sub && facts[n].sub?.replace(/ · /g, ", ")]))));
    paint();
  };
  const page = () => ["plan", "videos", "list", "tour"].find(k => $({ plan:"#tabPlan", videos:"#tabVideos", list:"#tabList", tour:"#tabTour" }[k]).getAttribute("aria-selected") === "true");
  function paint() {      // every button copies the state of the switch it presses
    const on = page(), walking = body.classList.contains("walking"), here = on === "tour" ? "list" : on || (walking ? "walk" : "house"); body.classList.toggle("lux-page", !!on);
    for (const b of all(".chap button")) { if (b.dataset.page === here) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); b.disabled = !ready || { plan:"#tabPlan", walk:"#walkBtn" }[b.dataset.page] && $({ plan:"#tabPlan", walk:"#walkBtn" }[b.dataset.page]).disabled; }
    for (const b of all("[data-p]")) { const s = $(b.dataset.p); if (!s) continue; b.disabled = s.disabled; if (s.hasAttribute("aria-pressed") && b.dataset.p !== "#hide" && !b.dataset.p.startsWith("[data-cam")) b.setAttribute("aria-pressed", s.getAttribute("aria-pressed")); }
    for (const b of all(".seg button")) { b.setAttribute("aria-pressed", !walking && b.dataset.f === shown); if (b.dataset.f === "whole") b.textContent = walking ? "Front door" : C.tab; }
    all(".rows button").forEach((b, i) => b.setAttribute("aria-current", !!(room || lit) && C.floors[shown]?.rooms[i] === (room || lit)));
  }
  const follow = () => { if (!H || body.classList.contains("planning")) return; if (lit && (H.state.walk || page() || $("#explodeBtn").getAttribute("aria-pressed") === "true")) dark(); if (!H.state.walk && !room && H.state.level !== shown) show(H.state.level); else paint(); };

  // ---- going places
  const open = id => { for (const p of ["lxOpts", "lxHow"]) { q("#" + p).hidden = p !== id; q(`[data-open="${p}"]`).setAttribute("aria-expanded", p === id); } root.classList.toggle("panel", !!id); };
  function pick(k, keep) {      // a floor: open the house there and look down into it
    const s = $("#levelSel"); room = null; inside = false; dark(); if (!keep) open(null); s.value = k; s.dispatchEvent(new Event("change", { bubbles:true }));      // on foot this walks you to that floor
    if (H.state.walk) return; const v = k === "whole" ? H.P.cameras.home : C.floors[k].view;
    if (H.camera.fov !== 34) { H.camera.fov = 34; H.camera.updateProjectionMatrix(); }      // a room leaves its own wide lens on
    if (v) H.fly(H.HB(...v[0]), H.HB(...v[1])); show(k);
  }
  function dark() { if (!lit) return; lit = null; L8.hide(); }
  function light(k, r) {      // a room name lights the room up on the open floor (Mike 12-31); Step inside then goes in
    if (!L8 || !r.area) return enter(k, r);
    if (lit === r) { dark(); return paint(); }
    if (inside || room || H.state.level !== k) pick(k);
    dark(); lit = r; L8.show(r, C.floors[k].floorY || 0, r.cam || r.go ? () => { dark(); enter(k, r); } : null); H.setNow(r.name); paint();
  }
  function enter(k, r) { if (r.floor) return pick(k); inside = true; room = r; H.photoCam(r.cam || H.P.photoCams[r.go]); H.setNow(r.name); paint(); }

  root.addEventListener("click", e => { const b = e.target.closest("button"); if (!b || !ready) return; const d = b.dataset;
    if (d.x || d.back) { const side = d.x || d.back; if (d.x === "left") { open(null); if (H.state.walk) try { localStorage.setItem("bh3d-how", "hidden"); } catch {} }
      body.classList.toggle("no" + side, !!d.x); if (!e.detail) q(d.x ? `[data-back="${side}"]` : `[data-x="${side}"]`).focus(); }      // from the keyboard, the focus goes along
    else if (d.f) pick(d.f);
    else if ("home" in d) pick("whole", true);
    else if (d.open) { const shut = q("#" + d.open).hidden; open(shut ? d.open : null); if (d.open === "lxHow" && H.state.walk) try { localStorage.setItem("bh3d-how", shut ? "open" : "hidden"); } catch {} }
    else if (d.page) { open(null); if (d.page === "section") window.__section.open(); else if (d.page === "house") { H.showTab("model"); if (H.state.walk) $("#flyBtn").click(); follow(); } else if (d.page === "walk") { H.showTab("model"); $("#walkBtn").click(); } else $({ plan:"#tabPlan", videos:"#tabVideos", list:"#tabList" }[d.page]).click(); }
    else if (d.p) { if (d.p.startsWith("[data-cam") || ["#roof", "#back", "#explodeBtn"].includes(d.p)) room = null; $(d.p)?.click(); follow(); } });

  // ---- nothing but the picture (Mike 12-31): Hide menus, or H. The way back shows while the mouse moves, then fades too
  let quiet = 0; const stir = () => { if (!body.classList.contains("plain")) return; root.classList.remove("quiet"); clearTimeout(quiet); quiet = setTimeout(() => root.classList.add("quiet"), 2200); };
  addEventListener("pointermove", e => { if (!e.buttons) stir(); }); $("#hide").addEventListener("click", () => setTimeout(stir));
  addEventListener("keydown", e => { if (e.key.toLowerCase() !== "h" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !ready || page() || body.classList.contains("camming") || window.__section?.on || e.target.matches?.("input:not([type=range]), select, textarea")) return; $("#hide").click(); });

  const paint2 = () => { if (ready) paint(); };
  let onFoot = false;
  new MutationObserver(() => { const w = body.classList.contains("walking"); if (w !== onFoot) { onFoot = w; room = null; let hid = false; try { hid = localStorage.getItem("bh3d-how") === "hidden"; } catch {} open(w && !hid ? "lxHow" : null); follow(); } }).observe(body, { attributes:true, attributeFilter:["class"] });
  new MutationObserver(follow).observe($(".stage"), { attributes:true, attributeFilter:["aria-selected"], subtree:true });      // a page opened or closed
  const eye = new MutationObserver(paint2); for (const n of [".stage", ".side"]) eye.observe($(n), { attributes:true, attributeFilter:["aria-pressed", "disabled"], subtree:true });      // the old switches only, never our own buttons
  addEventListener("house-sync", () => { day(); follow(); }); slider.addEventListener("input", day);

  addEventListener("house-ready", () => {
    H = window.__house3d; C = H.P.clean; if (!C) { body.classList.remove("lux"); root.remove(); return; }      // a house without a clean front keeps the old menus
    for (const f of H.P.facts) facts[f.label] = f;
    q(".seg").innerHTML = ["whole", ...Object.keys(C.floors)].map(k => `<button type="button" data-f="${k}">${k === "whole" ? C.tab : C.floors[k].tab}</button>`).join("");
    if ($("#wpBtn")) { const b = document.createElement("button"); b.type = "button"; b.dataset.p = "#wpBtn"; b.innerHTML = icon('<circle cx="5" cy="18" r="2.4"/><circle cx="19" cy="6" r="2.4"/><path d="M7.4 18H15a3.5 3.5 0 0 0 0-7H9a3 3 0 0 1 0-5h7.6"/>') + "<span>Build a Moment</span>"; q("#lxHide").before(b); }      // only where the builder itself shows (his computer, or ?build)
    const L = H.P.listing, top = $("#listPane .top");
    if (L && top) { const n = document.createElement("div"); n.className = "lxlinks"; if (L.tourUrl) { const b = document.createElement("button"); b.type = "button"; b.textContent = "Zillow 3D tour"; b.addEventListener("click", () => H.showTab("tour")); n.append(b); } if (L.url) { const a = document.createElement("a"); a.href = L.url; a.target = "_blank"; a.rel = "noopener"; a.textContent = "See it on Zillow"; n.append(a); } top.after(n); }
    q('[data-page="section"]').hidden = !H.P.section || !window.__section;      // only a house whose cut is described
    if (H.seasons) { sIn.disabled = false; all(".smarks button").forEach(b => b.disabled = false); const w = SN.findIndex(n => n.toLowerCase() === new URLSearchParams(location.search).get("season")); if (w > -1) season(w); } else q(".season").remove();
    if (H.weather) { all(".wmarks button").forEach(b => b.disabled = false); const w = WN.findIndex(n => n.toLowerCase().replace(" ", "-") === new URLSearchParams(location.search).get("weather")); if (w > 0) weather(w); } else q(".wx").remove();
    import("./roomlight.js?v=4").then(m => L8 = m.roomLight(H, root), console.warn);
    ready = true; show("whole"); day(); marks();
  }, { once:true });
})();
