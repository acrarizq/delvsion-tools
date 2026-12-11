(() => {
  const FX = window.FX, I = window.ICONS, $ = id => document.getElementById(id);
  const clone = o => JSON.parse(JSON.stringify(o));
  const store = {
    get(k){ try { return JSON.parse(localStorage.getItem("sl2:"+k)); } catch(e){ return null; } },
    set(k,v){ try { localStorage.setItem("sl2:"+k, JSON.stringify(v)); } catch(e){} }
  };
  const EFFECTS = FX.effects, byId = id => EFFECTS.find(e => e.id===id);
  const MAXL = 6, SHARED = ["aspect", "width", "bg"];   // canvas keys that belong to the bottom layer only
  const SIZE = ["aspect", "width"];                       // carried over when another layer becomes the bottom one
  const strip = p => Object.fromEntries(Object.entries(p).filter(([k]) => !SHARED.includes(k)));
  const lastOf = id => store.get("last2:"+id);

  // ---------- defaults ----------
  const defaults = {};
  EFFECTS.forEach(e => {
    let sec = "";
    e.defs.forEach(d => { if(d.sec) sec = d.sec; else d._sec = sec; });
    defaults[e.id] = Object.fromEntries(e.defs.filter(d => d.id).map(d => [d.id, clone(d.val)]));
  });
  const fresh = (fx, from) => Object.assign(clone(defaults[fx]), Object.fromEntries(Object.entries(from||{}).filter(([k]) => k in defaults[fx])));
  const same = (a,b) => JSON.stringify(a)===JSON.stringify(b);

  // ---------- layers (bottom → top) ----------
  let uid = 1;
  const newLayer = (fx, p) => ({uid: uid++, fx, p: fresh(fx, p), seed: byId(fx).seed, on: true});
  // every visit starts on an empty canvas: nothing is applied until an effect is picked or dropped on the layers
  let layers = [];
  let act = 0;
  const lname = fx => byId(fx).layerName || byId(fx).name;
  const L = () => layers[act], E = () => byId(L().fx), S = () => L().p;
  let cur = layers.length ? L().fx : EFFECTS[0].id;
  const owner = () => { const i = layers.findIndex(l => l.on); return i<0 ? 0 : i; };    // the layer that sets the canvas
  const canvasP = () => layers.length ? layers[owner()].p : defaults[EFFECTS[0].id];
  const save = () => { layers.forEach(l => store.set("last2:"+l.fx, strip(l.p))); };

  // ---------- icons ----------
  const icon = (el, name) => { el.innerHTML = I[name]; };
  document.querySelectorAll(".grab").forEach(b => icon(b, "grab"));
  icon($("undo"), "undo"); icon($("redo"), "redo"); icon($("shuffle"), "refresh"); icon($("peek"), "eye");
  $("redo").innerHTML = I.redo.replace('class="i"', 'class="i" style="transform:scaleX(-1)"');
  $("srcAdd").innerHTML = `<span>${I.plus}</span>`;

  // ---------- toast ----------
  let tt; const toast = m => { const t = $("toast"); t.textContent = m; t.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 1800); };

  // ---------- render: every visible layer, bottom first; only the bottom one paints the background ----------
  let raf = 0;
  const schedule = () => { if(!raf) raf = requestAnimationFrame(render); };
  function paperSize(p){
    const st = $("stage").getBoundingClientRect(), ratio = FX.heightFor(p, 1000)/1000;
    const aw = Math.max(120, st.width-48), ah = Math.max(120, st.height-48);
    const w = Math.min(aw, ah/ratio); return {w, h:w*ratio, ratio};
  }
  const layerParams = (l, i, cp) => Object.assign({}, l.p, {aspect: cp.aspect, width: cp.width, _nobg: i>0});
  function buildAll(W){
    const cp = canvasP(), vis = layers.filter(l => l.on);
    return vis.map((l, i) => byId(l.fx).build(layerParams(l, i, cp), W, FX.rng(l.seed)));
  }
  function render(){
    raf = 0;
    const cp = canvasP(), sz = paperSize(cp), dpr = Math.min(2, window.devicePixelRatio||1);
    // backing resolution follows the zoom so zooming in stays sharp (capped to keep it fast)
    const px = Math.round(Math.min(6000, sz.w*dpr*Math.max(1, view.z))), Wp = Math.max(300, Math.min(cp.width, px)); view.rendered = px;
    const t0 = performance.now(), rs = buildAll(Wp), cv = $("view"), g = cv.getContext("2d");
    const H = rs.length ? rs[0].H : Math.round(Wp*sz.ratio);
    cv.width = px; cv.height = Math.round(px*H/Wp);
    cv.style.width = sz.w+"px"; cv.style.height = (sz.w*H/Wp)+"px";
    g.setTransform(1,0,0,1,0,0); g.fillStyle = "#fafafa"; g.fillRect(0,0,cv.width,cv.height);
    rs.forEach(r => r.draw(g, px/r.W));
    const info = rs.length ? rs.map(r => r.info).join(" + ") : layers.length ? "all layers hidden" : "no effect";
    $("stat").textContent = `${cp.width} × ${FX.heightFor(cp, cp.width)} · ${info} · ${Math.round(performance.now()-t0)}ms`;
  }
  function fitView(){
    const cv = $("view"); if(!cv.width) return;
    const sz = paperSize(canvasP()), h = sz.w*cv.height/cv.width;
    cv.style.width = sz.w+"px"; cv.style.height = h+"px";
  }
  let settleT = 0;
  new ResizeObserver(() => { fitView(); applyView(); clearTimeout(settleT); settleT = setTimeout(schedule, 140); }).observe($("stage"));

  // ---------- infinite canvas: pinch / ⌘-scroll to zoom, two-finger scroll or drag to pan ----------
  const view = {z: 1, x: 0, y: 0, rendered: 0};
  const paperEl = $("paper"), stageEl = $("stage");
  let resT = 0;
  function applyView(){
    paperEl.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.z})`;
    paperEl.style.setProperty("--z", view.z);
    const r = stageEl.getBoundingClientRect(), cx = r.left + r.width/2, cy = r.top + r.height/2;
    let step = 16*view.z; while(step < 10) step *= 2; while(step > 40) step /= 2;      // keep the dot grid readable at any zoom
    document.body.style.backgroundSize = `${step}px ${step}px`;
    document.body.style.backgroundPosition = `${cx + view.x - view.z*cx}px ${cy + view.y - view.z*cy}px`;
    const z = $("zoomPct"); z.textContent = Math.round(view.z*100) + "%"; z.parentNode.classList.toggle("on", Math.abs(view.z-1) > 0.001 || !!view.x || !!view.y);
    const dpr = Math.min(2, window.devicePixelRatio||1), want = Math.min(6000, paperSize(canvasP()).w*dpr*Math.max(1, view.z));
    if(want > view.rendered*1.15){ clearTimeout(resT); resT = setTimeout(schedule, 160); }
  }
  function zoomAt(mx, my, nz){
    nz = FX.clamp(nz, 0.1, 16);
    const r = stageEl.getBoundingClientRect(), cx = r.left + r.width/2, cy = r.top + r.height/2, k = nz/view.z;
    view.x = mx - cx - k*(mx - cx - view.x); view.y = my - cy - k*(my - cy - view.y); view.z = nz;
    applyView();
  }
  function resetView(){
    paperEl.classList.add("easing"); view.z = 1; view.x = view.y = 0; applyView();
    setTimeout(() => paperEl.classList.remove("easing"), 320);
  }
  const zoomCenter = k => { const r = stageEl.getBoundingClientRect(); paperEl.classList.add("easing"); zoomAt(r.left + r.width/2, r.top + r.height/2, view.z*k); setTimeout(() => paperEl.classList.remove("easing"), 240); };
  const onUI = t => t.closest && t.closest(".panel, .toolbar, .peek-card, .menu, .toast, .drag-ghost");
  addEventListener("wheel", e => {
    if(e.target.closest && e.target.closest(".menu")) return;
    if(e.ctrlKey || e.metaKey){                        // trackpad pinch arrives as ctrl+wheel
      e.preventDefault();
      const d = e.deltaMode===1 ? e.deltaY*16 : e.deltaY;
      zoomAt(e.clientX, e.clientY, view.z * Math.exp(-d * (e.ctrlKey && Math.abs(d) < 50 ? 0.01 : 0.002)));
      return;
    }
    if(onUI(e.target)) return;
    e.preventDefault();
    const m = e.deltaMode===1 ? 16 : 1;
    if(e.shiftKey && !e.deltaX){ view.x -= e.deltaY*m; } else { view.x -= e.deltaX*m; view.y -= e.deltaY*m; }
    applyView();
  }, {passive:false});
  // Safari pinch
  let gz = 1;
  addEventListener("gesturestart", e => { e.preventDefault(); gz = view.z; }, {passive:false});
  addEventListener("gesturechange", e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, gz*e.scale); }, {passive:false});
  addEventListener("gestureend", e => e.preventDefault(), {passive:false});
  // drag on the canvas area (or hold space) to pan
  let pan = null, spaceDown = false;
  addEventListener("pointerdown", e => {
    if(onUI(e.target) || dnd || (e.button!==0 && e.button!==1)) return;
    if(!(e.target===document.body || e.target.closest("#stage"))) return;
    pan = {x: e.clientX - view.x, y: e.clientY - view.y, id: e.pointerId};
    document.body.classList.add("panning"); e.preventDefault();
  });
  addEventListener("pointermove", e => { if(!pan) return; view.x = e.clientX - pan.x; view.y = e.clientY - pan.y; applyView(); });
  const endPan = () => { if(!pan) return; pan = null; document.body.classList.remove("panning"); };
  addEventListener("pointerup", endPan); addEventListener("pointercancel", endPan);
  addEventListener("dblclick", e => { if(!onUI(e.target) && (e.target===document.body || e.target.closest("#stage"))) resetView(); });
  $("zoomPct").onclick = resetView;

  // ---------- compare (hold) ----------
  function showOriginal(on){
    const c = $("compare"), v = $("view");
    if(on){
      const p = canvasP(); c.width = v.width; c.height = v.height; c.style.width = v.style.width; c.style.height = v.style.height;
      const g = c.getContext("2d"), s = FX.source(), sw = s.naturalWidth||s.width, sh = s.naturalHeight||s.height, W = c.width, H = c.height;
      g.fillStyle = "#fff"; g.fillRect(0,0,W,H);
      const m = p.margin/100, sc = Math.min(W*(1-2*m)/sw, H*(1-2*m)/sh), dw = sw*sc, dh = sh*sc;
      g.drawImage(s, (W-dw)/2 + p.offx/100*W*0.5, (H-dh)/2 + p.offy/100*H*0.5, dw, dh);
    }
    c.hidden = !on; $("compareTag").hidden = !on; $("peek").classList.toggle("pressed", on);
  }
  const pk = $("peek");
  pk.addEventListener("pointerdown", e => { pk.setPointerCapture(e.pointerId); showOriginal(true); });
  ["pointerup","pointercancel","lostpointercapture"].forEach(ev => pk.addEventListener(ev, () => showOriginal(false)));

  // ---------- history (whole layer stack) ----------
  const snapshot = () => ({layers: clone(layers.map(l => ({uid:l.uid, fx:l.fx, p:l.p, seed:l.seed, on:l.on}))), act});
  const hist = {list:[snapshot()], i:0};
  function commit(){
    const s = snapshot();
    if(same(hist.list[hist.i], s)) return;
    hist.list = hist.list.slice(0, hist.i+1); hist.list.push(s); if(hist.list.length > 150) hist.list.shift(); hist.i = hist.list.length-1;
    save(); updHist(); queueThumbs(); drawLayers();
  }
  function step(dir){
    const ni = hist.i + dir; if(ni<0 || ni>=hist.list.length) return;
    const before = layers.length ? L().uid+"|"+L().fx : "";
    hist.i = ni; const s = clone(hist.list[ni]); layers = s.layers; act = s.act; save();
    if(!layers.length) showSettings(false);
    else if(before !== L().uid+"|"+L().fx) buildPanel(); else { refresh(); queueThumbs(); }
    syncList(); drawLayers(); schedule(); updHist(); toast(dir<0 ? "Undo" : "Redo");
  }
  const updHist = () => { $("undo").disabled = hist.i<=0; $("redo").disabled = hist.i>=hist.list.length-1; };
  $("undo").onclick = () => step(-1); $("redo").onclick = () => step(1);

  // ---------- value setters ----------
  const ctrls = [];
  function setVal(key, v, doCommit){
    const d = E().defs.find(x => x.id===key);
    S()[key] = v; if(d && d.onSet) d.onSet(S(), v);
    refresh(); schedule(); if(doCommit) commit();
  }
  function refresh(){
    if(!layers.length) return;
    const st = S(), notOwner = act !== owner();
    ctrls.forEach(c => { c.update(); c.row.hidden = (c.def.when && !c.def.when(st)) || (notOwner && SHARED.includes(c.def.id)); });
    document.querySelectorAll("#settings .sec[data-sec]").forEach(sec => {
      const keys = E().defs.filter(d => d.id && d._sec===sec.dataset.sec && !(notOwner && SHARED.includes(d.id))).map(d => d.id);
      sec.classList.toggle("dirty", keys.some(k => !same(st[k], defaults[cur][k])));
    });
    document.querySelectorAll(".preset").forEach((b, i) => {
      const v = E().presets[i].v; b.setAttribute("aria-pressed", Object.keys(v).every(k => same(st[k], v[k])));
    });
  }
  const snap = (v, d) => { const dec = (String(d.step).split(".")[1]||"").length; return +FX.clamp(Math.round((v-d.min)/d.step)*d.step + d.min, d.min, d.max).toFixed(dec); };
  const isMod = (d) => !same(S()[d.id], defaults[cur][d.id]);

  // ---------- controls ----------
  function rowShell(cls, d){
    const row = document.createElement("div"); row.className = "row "+cls;
    row.innerHTML = `<span class="lab">${d.label}<i class="moddot"></i></span><span class="val"></span>`;
    return row;
  }
  function sliderRow(d){
    const row = rowShell("slider", d), val = row.querySelector(".val");
    row.tabIndex = 0; row.setAttribute("role","slider"); row.setAttribute("aria-label", d.label);
    row.setAttribute("aria-valuemin", d.min); row.setAttribute("aria-valuemax", d.max);
    row.insertAdjacentHTML("afterbegin", `<i class="fill"></i><span class="ticks">${Array.from({length:10},(_,k)=>`<i style="left:${(k+0.5)*10}%"></i>`).join("")}</span><i class="handle"></i>`);
    const fill = row.querySelector(".fill"), handle = row.querySelector(".handle"), lab = row.querySelector(".lab");
    const pctOf = v => (v-d.min)/(d.max-d.min);
    let shown = pctOf(S()[d.id]), target = shown, anim = 0, rw = 0, labR = 0;
    const paint = () => {
      fill.style.width = `max(${shown*100}%, 3px)`;
      handle.style.left = `max(calc(${shown*100}% - 6.5px), 3px)`;
      // the white handle fades out as it runs into the label
      if(rw && (row.classList.contains("drag") || row.classList.contains("hot"))){
        const hx = shown*rw - 6.5, k = hx <= labR ? 0 : hx < labR + 28 ? (hx-labR)/28 : 1;
        handle.style.opacity = ((row.classList.contains("drag") ? 1 : 0.6) * k).toFixed(3);
      } else handle.style.opacity = "";
    };
    const tick = () => { shown += (target-shown)*0.3; if(Math.abs(target-shown) < 0.0008) shown = target; paint(); anim = shown!==target ? requestAnimationFrame(tick) : 0; };
    const update = () => {
      const v = S()[d.id]; target = pctOf(v); val.textContent = (d.fmt||String)(v);
      row.setAttribute("aria-valuenow", v); row.setAttribute("aria-valuetext", val.textContent); row.classList.toggle("mod", isMod(d));
      if(!anim) anim = requestAnimationFrame(tick);
    };
    paint();
    let drag = false, moved = false, onVal = false, x0 = 0;
    const fromX = (cx) => {
      const r = row.getBoundingClientRect(), raw = (cx - r.left)/r.width;
      const over = raw<0 ? -raw : raw>1 ? raw-1 : 0;
      if(over>0){ row.classList.add("stretch"); row.style.transformOrigin = raw<0 ? "right center" : "left center"; row.style.transform = `scaleX(${1 + Math.min(0.035, over*0.09)})`; }
      else { row.style.transform = ""; }
      const v = snap(d.min + FX.clamp(raw,0,1)*(d.max-d.min), d);
      if(v !== S()[d.id]) setVal(d.id, v, false);
    };
    row.addEventListener("pointerdown", e => {
      if(e.button!==0 || row.querySelector(".num-edit")) return;
      drag = true; moved = false; x0 = e.clientX; onVal = !!e.target.closest(".val");
      measure();
      row.setPointerCapture(e.pointerId); row.classList.add("drag");
      if(!onVal) fromX(e.clientX);
    });
    row.addEventListener("pointermove", e => {
      if(!drag) return;
      if(Math.abs(e.clientX-x0) > 3) moved = true;
      if(!onVal || moved) fromX(e.clientX);
    });
    const end = () => {
      if(!drag) return; drag = false;
      row.classList.remove("drag","stretch"); row.style.transform = ""; paint();
      if(onVal && !moved) edit(); else commit();
    };
    row.addEventListener("pointerup", end); row.addEventListener("pointercancel", end);
    const fitTicks = () => {
      const a = row.querySelector(".lab").getBoundingClientRect().right + 6, b = val.getBoundingClientRect().left - 6;
      row.querySelectorAll(".ticks i").forEach(t => { const x = t.getBoundingClientRect().left; t.style.opacity = (x > a && x < b) ? "" : "0"; });
    };
    const measure = () => { const rb = row.getBoundingClientRect(); rw = rb.width; labR = lab.getBoundingClientRect().right - rb.left + 2; };
    row.addEventListener("pointerenter", () => { row.classList.add("hot"); measure(); fitTicks(); paint(); });
    row.addEventListener("focus", fitTicks);
    row.addEventListener("pointerleave", () => { row.classList.remove("hot"); paint(); });
    row.addEventListener("dblclick", e => { if(!e.target.closest(".val")){ setVal(d.id, clone(defaults[cur][d.id]), true); } });
    row.addEventListener("keydown", e => {
      if(e.target!==row) return;
      const k = e.key, st = d.step*(e.shiftKey?10:1); let v = S()[d.id];
      if(k==="ArrowRight"||k==="ArrowUp") v += st; else if(k==="ArrowLeft"||k==="ArrowDown") v -= st;
      else if(k==="Home") v = d.min; else if(k==="End") v = d.max;
      else if(k==="Enter"){ e.preventDefault(); edit(); return; } else return;
      e.preventDefault(); setVal(d.id, snap(v, d), true);
    });
    function edit(){
      const factor = d.fmt===FX.fmt.pct ? 100 : 1, v = S()[d.id];
      const inp = document.createElement("input"); inp.className = "num-edit"; inp.inputMode = "decimal";
      inp.value = +(v*factor).toFixed(4); val.textContent = ""; val.appendChild(inp); inp.focus(); inp.select();
      let closed = false;
      const done = ok => {
        if(closed) return; closed = true;
        const n = parseFloat(String(inp.value).replace(",", "."));
        inp.remove();
        if(ok && isFinite(n)) setVal(d.id, snap(n/factor, d), true); else update();
        row.focus();
      };
      inp.addEventListener("keydown", e => { e.stopPropagation(); if(e.key==="Enter"){ e.preventDefault(); done(true); } else if(e.key==="Escape"){ done(false); } });
      inp.addEventListener("pointerdown", e => e.stopPropagation());
      inp.addEventListener("blur", () => done(true));
    }
    return {row, update};
  }
  function segRow(d, bare){
    const wrap = document.createElement("div"); wrap.className = "seg-wrap";
    if(!bare) wrap.innerHTML = `<span class="mono">${d.label}</span>`;
    const row = document.createElement("div"); row.className = "row seg"; row.setAttribute("role","radiogroup"); row.setAttribute("aria-label", d.label);
    row.innerHTML = `<div class="opts"><i class="pill"></i>${d.opts.map(o=>`<button type="button" role="radio" data-v="${o[0]}">${o[1]}</button>`).join("")}</div>`;
    wrap.appendChild(row);
    const pill = row.querySelector(".pill");
    row.querySelectorAll("button").forEach(b => b.onclick = () => { if(S()[d.id]!==b.dataset.v) setVal(d.id, b.dataset.v, true); });
    const update = () => {
      let on = null;
      row.querySelectorAll("button").forEach(b => { const a = b.dataset.v===S()[d.id]; b.setAttribute("aria-checked", a); if(a) on = b; });
      requestAnimationFrame(() => { if(on && on.offsetWidth){ pill.style.width = on.offsetWidth+"px"; pill.style.transform = `translateX(${on.offsetLeft}px)`; } });
    };
    return {row:wrap, update};
  }
  function selectRow(d){
    const row = rowShell("select", d), val = row.querySelector(".val");
    row.tabIndex = 0; row.setAttribute("role","button"); row.setAttribute("aria-haspopup","menu"); row.setAttribute("aria-expanded","false");
    const open = () => openChoice(row, d.opts, S()[d.id], v => setVal(d.id, v, true));
    row.addEventListener("click", open);
    row.addEventListener("keydown", e => { if(e.key==="Enter"||e.key===" "||e.key==="ArrowDown"){ e.preventDefault(); open(); } });
    const update = () => { const o = d.opts.find(o=>o[0]===S()[d.id]); val.innerHTML = `${o?o[1]:""}${I.chevron}`; row.setAttribute("aria-label", `${d.label}: ${o?o[1]:""}`); row.classList.toggle("mod", isMod(d)); };
    return {row, update};
  }
  function colorRow(d){
    const row = rowShell("color", d), val = row.querySelector(".val");
    const inp = document.createElement("input"); inp.type = "color"; inp.setAttribute("aria-label", d.label); row.appendChild(inp);
    inp.oninput = () => setVal(d.id, inp.value, false); inp.onchange = () => commit();
    const update = () => { inp.value = S()[d.id]; val.innerHTML = `${S()[d.id]}<i class="sw" style="background:${S()[d.id]}"></i>`; row.classList.toggle("mod", isMod(d)); };
    row.addEventListener("dblclick", () => setVal(d.id, defaults[cur][d.id], true));
    return {row, update};
  }
  function toggleRow(d){
    const row = rowShell("toggle", d), val = row.querySelector(".val");
    row.setAttribute("role","switch"); row.tabIndex = 0; row.setAttribute("aria-label", d.label);
    val.innerHTML = `<i class="switch" aria-hidden="true"></i>`;
    const flip = () => setVal(d.id, !S()[d.id], true);
    row.onclick = flip; row.onkeydown = e => { if(e.key===" "||e.key==="Enter"){ e.preventDefault(); flip(); } };
    const update = () => { row.setAttribute("aria-checked", !!S()[d.id]); row.classList.toggle("mod", isMod(d)); };
    return {row, update};
  }
  function paletteRow(d){
    const row = document.createElement("div"); row.className = "row palette";
    row.innerHTML = `<div class="chips"></div><div class="acts"><button type="button" title="Add colour" aria-label="Add colour">${I.plus}</button><button type="button" title="Remove last colour" aria-label="Remove colour">${I.minus}</button></div>`;
    const chips = row.querySelector(".chips"), [add, rem] = row.querySelectorAll(".acts button");
    add.onclick = () => { const p = S()[d.id].slice(); if(p.length<12){ p.push("#"+Math.floor(Math.random()*0xffffff).toString(16).padStart(6,"0")); setVal(d.id, p, true); } };
    rem.onclick = () => { const p = S()[d.id].slice(); if(p.length>1){ p.pop(); setVal(d.id, p, true); } };
    let sig = "";
    const update = () => {
      const p = S()[d.id], s = p.join();
      if(s===sig) return; sig = s;
      chips.innerHTML = p.map((c,i)=>`<label class="chip" style="--c:${c}" title="${c}"><i></i><input type="color" value="${c}" data-i="${i}" aria-label="Colour ${i+1}"></label>`).join("");
      add.disabled = p.length>=12; rem.disabled = p.length<=1;
      chips.querySelectorAll("input").forEach(inp => {
        inp.oninput = () => { const q = S()[d.id].slice(); q[+inp.dataset.i] = inp.value; S()[d.id] = q; inp.parentNode.style.setProperty("--c", inp.value); sig = q.join(); schedule(); };
        inp.onchange = () => { refresh(); commit(); };
      });
    };
    return {row, update};
  }

  // ---------- settings panel ----------
  function section(title, open, key){
    const sec = document.createElement("div"); sec.className = "sec"; if(key) sec.dataset.sec = key;
    const k = "open:"+cur+":"+title, saved = store.get(k), isOpen = saved===null ? open : saved;
    sec.classList.toggle("closed", !isOpen);
    sec.innerHTML = `<div class="sec-head"><button type="button" class="sec-title mono" aria-expanded="${isOpen}" style="flex:1;text-align:left;color:inherit">${title}</button><button type="button" class="sec-reset" title="Reset ${title.toLowerCase()}" aria-label="Reset ${title}">${I.reset}</button><button type="button" class="chev-btn" aria-hidden="true" tabindex="-1">${I.chevron.replace('class="i"','class="i chev"')}</button></div><div class="sec-body"></div>`;
    const toggle = () => { const c = sec.classList.toggle("closed"); sec.querySelector(".sec-title").setAttribute("aria-expanded", !c); store.set(k, !c); };
    sec.querySelector(".sec-title").onclick = toggle; sec.querySelector(".chev-btn").onclick = toggle;
    sec.querySelector(".sec-reset").onclick = () => {
      E().defs.filter(d => d.id && d._sec===key).forEach(d => { S()[d.id] = clone(defaults[cur][d.id]); });
      refresh(); schedule(); commit(); toast(title+" reset");
    };
    return sec;
  }
  function buildPanel(){
    const host = $("settings"); host.innerHTML = ""; ctrls.length = 0;
    if(!layers.length) return;
    cur = L().fx;
    const e = E();
    // presets with live previews
    const ps = section("Presets", true, null), pb = ps.querySelector(".sec-body");
    pb.innerHTML = `<div class="presets">${e.presets.map((pr,i)=>`<button type="button" class="preset" data-i="${i}" aria-pressed="false"><span class="txt"><span>${pr.name}</span><span class="mono">${pr.desc}</span></span><canvas width="280" height="116" class="loading" aria-hidden="true"></canvas></button>`).join("")}</div>`;
    pb.querySelectorAll(".preset").forEach(b => b.onclick = () => { Object.assign(S(), clone(e.presets[+b.dataset.i].v)); refresh(); schedule(); commit(); toast("Preset · "+e.presets[+b.dataset.i].name); });
    host.appendChild(ps);
    let body = null;
    e.defs.forEach(d => {
      if(d.sec){ const s = section(d.sec, !!d.open, d.sec); host.appendChild(s); body = s.querySelector(".sec-body"); return; }
      const c = d.type==="range" ? sliderRow(d) : d.type==="seg" ? segRow(d, d.label===d._sec) : d.type==="select" ? selectRow(d)
        : d.type==="color" ? colorRow(d) : d.type==="toggle" ? toggleRow(d) : paletteRow(d);
      c.def = d; body.appendChild(c.row); ctrls.push(c);
    });
    // export: scale + format + ⋯ (copy / paste settings), primary Download, secondary Copy SVG
    const ex = section("Export", true, null), eb = ex.querySelector(".sec-body");
    const sc = store.get("scale") || 2, fmtSel = store.get("format") || "png";
    eb.innerHTML = `
      <div class="ex-opts">
        <button type="button" class="row pick scale-pick" id="xScale" aria-haspopup="menu" aria-expanded="false"><span class="val"></span></button>
        <button type="button" class="row pick fmt-pick" id="xFormat" aria-haspopup="menu" aria-expanded="false"><span class="lab"></span><span class="val">${I.chevron}</span></button>
        <button type="button" class="more-btn" id="xMore" title="More" aria-label="More options" aria-haspopup="menu" aria-expanded="false">${I.more}</button>
      </div>
      <button type="button" class="btn-primary" id="xDownload">Download</button>
      <button type="button" class="btn-secondary" id="xCopy">Copy SVG to clipboard</button>`;
    host.appendChild(ex);
    const exState = {scale: sc, format: fmtSel};
    const syncEx = () => {
      $("xFormat").querySelector(".lab").textContent = exState.format.toUpperCase();
      $("xScale").querySelector(".val").innerHTML = `${exState.scale}×${I.chevron}`;
      $("xScale").classList.toggle("off", exState.format==="svg");
      $("xScale").setAttribute("aria-label", `PNG scale: ${exState.scale}×`); $("xFormat").setAttribute("aria-label", `File format: ${exState.format.toUpperCase()}`);
      store.set("scale", exState.scale); store.set("format", exState.format);
    };
    $("xScale").onclick = () => openChoice($("xScale"), [1,2,3,4].map(n => [n, n+"×"]), exState.scale, v => { exState.scale = v; syncEx(); }, "left");
    $("xFormat").onclick = () => openChoice($("xFormat"), [["png","PNG"],["svg","SVG"]], exState.format, v => { exState.format = v; syncEx(); }, "stretch");
    syncEx();
    $("xDownload").onclick = () => exState.format==="svg" ? exportSvg() : exportPng();
    $("xCopy").onclick = copySvg;
    $("xMore").onclick = () => openMore($("xMore"));
    refresh();
    queueThumbs(true);
  }

  // ---------- menus: one shared popover for every dropdown (styled after the ⋯ menu in Figma) ----------
  const menu = $("moreMenu"); let menuOwner = null;
  // items: [{label, onPick, disabled, checked, title}] · align: right (default), left, stretch (match the anchor's width)
  function openMenu(anchor, items, align){
    if(menuOwner===anchor){ closeMenu(); return; }
    closeMenu();
    menu.innerHTML = ""; menu.setAttribute("role","menu");
    items.forEach(it => {
      const b = document.createElement("button"); b.type = "button"; b.setAttribute("role", it.checked===undefined ? "menuitem" : "menuitemradio");
      if(it.checked!==undefined) b.setAttribute("aria-checked", it.checked);
      b.innerHTML = `<span>${it.label}</span>${it.checked ? I.check : ""}`; b.disabled = !!it.disabled; if(it.title) b.title = it.title;
      b.onclick = () => { closeMenu(true); it.onPick(); };
      menu.appendChild(b);
    });
    menu.hidden = false; menuOwner = anchor; anchor.setAttribute("aria-expanded","true"); anchor.classList.add("open");
    const r = anchor.getBoundingClientRect();
    menu.style.width = align==="stretch" ? Math.max(120, r.width)+"px" : "";
    const mw = menu.offsetWidth, mh = menu.offsetHeight, up = r.bottom + 4 + mh > innerHeight - 8;
    menu.classList.toggle("up", up);
    menu.style.left = FX.clamp(align==="left"||align==="stretch" ? r.left : r.right - mw, 8, innerWidth - mw - 8) + "px";
    menu.style.top = (up ? r.top - 4 - mh : r.bottom + 4) + "px";
    (menu.querySelector('[aria-checked="true"]') || menu.querySelector("button:not(:disabled)") || menu).focus();
  }
  function closeMenu(refocus){
    if(menu.hidden) return; menu.hidden = true;
    if(menuOwner){ menuOwner.setAttribute("aria-expanded","false"); menuOwner.classList.remove("open"); if(refocus && document.contains(menuOwner)) menuOwner.focus(); }
    menuOwner = null;
  }
  const openChoice = (anchor, opts, value, pickFn, align) =>
    openMenu(anchor, opts.map(([v, label]) => ({label, checked: v===value, onPick: () => { if(v!==value) pickFn(v); }})), align);
  function openMore(btn){
    const clip = store.get("clip"), ok = !!(clip && byId(clip.fx));
    openMenu(btn, [
      {label:"Copy settings", onPick: copySettings},
      {label:"Paste settings", onPick: pasteSettings, disabled: !ok, title: ok ? `Paste ${byId(clip.fx).name} settings` : "Copy settings first"},
    ]);
  }
  addEventListener("pointerdown", e => { if(!menu.hidden && !menu.contains(e.target) && !(menuOwner && menuOwner.contains(e.target))) closeMenu(); }, true);
  $("settings").addEventListener("scroll", () => closeMenu());
  addEventListener("resize", () => closeMenu());
  menu.addEventListener("keydown", e => {
    const items = [...menu.querySelectorAll("button:not(:disabled)")], i = items.indexOf(document.activeElement);
    if(e.key==="ArrowDown"||e.key==="ArrowUp"){ e.preventDefault(); const n = items[(i + (e.key==="ArrowDown"?1:-1) + items.length) % items.length]; if(n) n.focus(); }
    else if(e.key==="Escape"||e.key==="Tab"){ e.preventDefault(); e.stopPropagation(); closeMenu(true); }
  });
  async function copySettings(){
    const clip = {app:"stipple-lines", fx: L().fx, p: clone(S())};
    store.set("clip", clip);
    try { await navigator.clipboard.writeText(JSON.stringify(clip)); } catch(e){}
    toast(E().name+" settings copied");
  }
  function pasteSettings(){
    const clip = store.get("clip");
    if(!clip || !byId(clip.fx) || !layers.length) return;
    const keep = Object.fromEntries(SIZE.map(k => [k, S()[k]]));
    const changed = L().fx !== clip.fx;
    L().fx = clip.fx; L().p = fresh(clip.fx, clip.p);
    Object.assign(L().p, keep);
    if(changed){ L().seed = byId(clip.fx).seed; buildPanel(); syncList(); } else refresh();
    schedule(); commit(); toast("Settings pasted");
  }

  // ---------- export (all visible layers) ----------
  const fname = ext => `${layers.filter(l=>l.on).map(l=>l.fx).join("+") || "blank"}-${FX.sourceName().toLowerCase().replace(/[^a-z0-9]+/g,"-")}.${ext}`;
  function composedSvg(){
    const cp = canvasP(), rs = buildAll(cp.width);
    if(!rs.length) return `<svg xmlns="http://www.w3.org/2000/svg" width="${cp.width}" height="${FX.heightFor(cp, cp.width)}"/>`;
    if(rs.length===1) return rs[0].svg();
    const parts = rs.map(r => r.svg());
    const head = parts[0].match(/^<svg[^>]*>/)[0];
    const inner = parts.map((s, i) => `<g id="layer-${i+1}">\n` + s.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "")
      .replace(/id="grain"/g, `id="grain${i}"`).replace(/url\(#grain\)/g, `url(#grain${i})`) + `\n</g>`);
    return head + "\n" + inner.join("\n") + "\n</svg>";
  }
  async function exportSvg(){ const res = await FX.save(fname("svg"), composedSvg()); toast(res==="saved" ? "SVG saved" : res==="declined" ? "Cancelled" : "Try again in a moment"); }
  async function exportPng(){
    toast("Rendering…");
    const s = store.get("scale") || 2;
    setTimeout(() => {
      const cp = canvasP(), rs = buildAll(cp.width), W = cp.width, H = rs.length ? rs[0].H : FX.heightFor(cp, W);
      const c = FX.mk(W*s, H*s), g = c.getContext("2d");
      if(!rs.length){ g.fillStyle = "#fff"; g.fillRect(0,0,c.width,c.height); }
      rs.forEach(r => r.draw(g, s));
      c.toBlob(async b => { if(!b){ toast("Too large · lower the scale"); return; } const res = await FX.save(fname("png").replace(".png", `@${s}x.png`), b); toast(res==="saved" ? `PNG saved · ${s}×` : res==="declined" ? "Cancelled" : "Try again in a moment"); }, "image/png");
    }, 30);
  }
  async function copySvg(){ try { await navigator.clipboard.writeText(composedSvg()); toast("SVG copied"); } catch(e){ toast("Clipboard blocked"); } }

  // ---------- dark-mode previews ----------
  // Flips lightness while keeping hue (white paper → near-black, ink → light), then fits everything into the UI's range.
  function darkify(c){
    const g = c.getContext("2d"), im = g.getImageData(0,0,c.width,c.height), d = im.data, W = c.width, H = c.height;
    let s = 0; [[1,1],[W-2,1],[1,H-2],[W-2,H-2],[W>>1,1],[1,H>>1]].forEach(([x,y]) => { const i = (y*W+x)*4; s += (d[i]+d[i+1]+d[i+2])/765; });
    const light = s/6 > 0.5, lo = 22, hi = 235, k = (hi-lo)/255;
    for(let i=0; i<d.length; i+=4){
      let r = d[i], gg = d[i+1], b = d[i+2];
      if(light){ const sh = 255 - Math.max(r,gg,b) - Math.min(r,gg,b); r += sh; gg += sh; b += sh; }
      d[i] = lo + r*k; d[i+1] = lo + gg*k; d[i+2] = lo + b*k; d[i+3] = 255;
    }
    g.putImageData(im, 0, 0); return c;
  }
  // render one effect on its own, cropped to fill the target; focus=true zooms into the busiest patch of the pattern
  function previewInto(target, fx, p, seed, zoom, focus){
    const r = byId(fx).build(Object.assign({}, p, {_nobg:false}), focus ? 1000 : 520, FX.rng(seed)), off = FX.mk(r.W, r.H); r.draw(off.getContext("2d"), 1);
    const cw = target.width, ch = target.height, sc = Math.max(cw/r.W, ch/r.H) * zoom, sw = cw/sc, sh = ch/sc;
    let cx = r.W/2, cy = r.H/2;
    if(focus){
      const n = 90, m = Math.max(2, Math.round(n*r.H/r.W)), ds = FX.mk(n, m), dg = ds.getContext("2d");
      dg.drawImage(off, 0, 0, n, m);
      const d = dg.getImageData(0, 0, n, m).data, br = d[0], bgc = d[1], bb = d[2];
      const S = new Float64Array((n+1)*(m+1));
      for(let y=0; y<m; y++) for(let x=0; x<n; x++){
        const i = (y*n+x)*4, v = (Math.abs(d[i]-br) + Math.abs(d[i+1]-bgc) + Math.abs(d[i+2]-bb))/765;
        S[(y+1)*(n+1)+x+1] = v + S[y*(n+1)+x+1] + S[(y+1)*(n+1)+x] - S[y*(n+1)+x];
      }
      const ww = Math.min(n, Math.max(1, Math.round(sw/r.W*n))), wh = Math.min(m, Math.max(1, Math.round(sh/r.W*n)));
      let best = -1, bx = (n-ww)/2, by = (m-wh)/2;
      for(let y=0; y<=m-wh; y++) for(let x=0; x<=n-ww; x++){
        const sum = S[(y+wh)*(n+1)+x+ww] - S[y*(n+1)+x+ww] - S[(y+wh)*(n+1)+x] + S[y*(n+1)+x];
        const dist = Math.hypot((x+ww/2)/n-0.5, (y+wh/2)/m-0.5), score = sum*(1 - 0.35*dist);
        if(score > best){ best = score; bx = x; by = y; }
      }
      cx = (bx + ww/2)/n*r.W; cy = (by + wh/2)/m*r.H;
    }
    const sx = FX.clamp(cx - sw/2, 0, Math.max(0, r.W - sw)), sy = FX.clamp(cy - sh/2, 0, Math.max(0, r.H - sh));
    const tmp = FX.mk(cw, ch); tmp.getContext("2d").drawImage(off, sx, sy, sw, sh, 0, 0, cw, ch);
    darkify(tmp); target.getContext("2d").drawImage(tmp, 0, 0);
  }

  // ---------- preset thumbnails (each preset on the current image) ----------
  let thumbT = 0, thumbKey = "";
  function queueThumbs(force){
    clearTimeout(thumbT);
    if(!layers.length) return;
    thumbT = setTimeout(() => {
      const e = E(), lay = L(), presetKeys = new Set(e.presets.flatMap(p => Object.keys(p.v)));
      const base = Object.fromEntries(Object.entries(S()).filter(([k]) => !presetKeys.has(k) && k!=="width"));
      const key = lay.uid+"|"+cur+"|"+FX.sourceId()+"|"+lay.seed+"|"+JSON.stringify(base);
      if(!force && key===thumbKey) return; thumbKey = key;
      const cards = [...document.querySelectorAll(".preset canvas")];
      cards.forEach(c => c.classList.add("loading"));
      let i = 0;
      const one = () => {
        if(i>=cards.length || !layers.length || L()!==lay) return;
        previewInto(cards[i], e.id, Object.assign(clone(S()), clone(e.presets[i].v)), lay.seed, 3.2, true);
        cards[i].classList.remove("loading"); i++; setTimeout(one, 0);
      };
      one();
    }, force ? 30 : 500);
  }

  // ---------- left: effect list + hover preview ----------
  const list = $("fxList");
  list.innerHTML = EFFECTS.map(e=>`<li><button type="button" class="fx-row" role="option" data-id="${e.id}" aria-selected="false"><i class="dot" aria-hidden="true"></i><span class="name">${e.name}</span><span class="tag mono">${e.tag}</span></button></li>`).join("");
  const card = $("peekCard"); let peekId = null, hideT = 0;
  const peekCache = {};
  const paramsFor = id => { const l = [...layers].reverse().find(l => l.fx===id); return l ? {p:l.p, seed:l.seed} : {p:defaults[id], seed:byId(id).seed}; };
  function drawPeek(id){
    const {p, seed} = paramsFor(id), key = FX.sourceId()+JSON.stringify(p)+seed, c = $("peekCanvas");
    if(!peekCache[id] || peekCache[id].key!==key){
      const off = FX.mk(448, 448); previewInto(off, id, p, seed, 1.15);
      peekCache[id] = {key, off};
    }
    c.width = 448; c.height = 448; c.getContext("2d").drawImage(peekCache[id].off, 0, 0);
  }
  list.querySelectorAll(".fx-row").forEach(row => {
    row.onclick = () => { if(dnd && dnd.done){ dnd = null; return; } pick(row.dataset.id); hidePeek(true); };
    row.addEventListener("pointerenter", () => {
      clearTimeout(hideT);
      list.querySelectorAll(".fx-row").forEach(r => r.classList.toggle("hot", r===row));
      const e = byId(row.dataset.id);
      if(peekId!==e.id){ peekId = e.id; drawPeek(e.id); $("peekName").textContent = e.name; $("peekDesc").textContent = e.desc; }
      const r = row.getBoundingClientRect(), lr = $("left").getBoundingClientRect(), ch = card.offsetHeight || 320;
      card.style.left = (lr.right + 12) + "px";
      card.style.top = FX.clamp(r.top + r.height/2 - ch/2, 16, innerHeight - ch - 16) + "px";
      card.classList.add("on"); card.setAttribute("aria-hidden","false");
    });
    row.addEventListener("focus", () => { if(row.matches(":focus-visible")) row.dispatchEvent(new Event("pointerenter")); });
  });
  function hidePeek(now){ clearTimeout(hideT); hideT = setTimeout(() => { card.classList.remove("on"); card.setAttribute("aria-hidden","true"); list.querySelectorAll(".fx-row").forEach(r => r.classList.remove("hot")); peekId = null; }, now===true ? 0 : 60); }
  list.addEventListener("pointerleave", () => hidePeek()); list.addEventListener("focusout", () => hidePeek());
  const syncList = () => {};

  // picking an effect: same as the selected layer → just open its settings; otherwise stack a new layer on top
  let enterUid = 0;
  // a click only applies the very first effect; after that effects go onto the layers by drag & drop
  function pick(id){
    if(!byId(id)) return;
    if(layers.length){ hintDrag(); return; }
    const l = newLayer(id, lastOf(id));
    layers.push(l); act = 0; enterUid = l.uid;
    buildPanel(); syncList(); schedule(); commit(); showSettings(true);
  }
  let hintT = 0;
  function hintDrag(){
    showSettings(true); if(layersP.classList.contains("collapsed")) foldLayers(false);
    layersP.classList.remove("hint"); void layersP.offsetWidth; layersP.classList.add("hint");
    clearTimeout(hintT); hintT = setTimeout(() => layersP.classList.remove("hint"), 1300);
    toast("Drag the effect onto a layer to replace it, or onto an empty slot to add it");
  }
  function select(i){
    if(i===act || !layers[i]) return;
    act = i; save(); buildPanel(); syncList(); drawLayers();
  }

  // ---------- layers panel ----------
  const layerList = $("layerList");
  function drawLayers(){
    const rows = [];
    for(let i = layers.length-1; i >= 0; i--){
      const l = layers[i], e = byId(l.fx);
      rows.push(`<li class="layer${l.on?"":" off"}${l.uid===enterUid?" enter":""}" data-i="${i}" aria-current="${i===act}" tabindex="0" role="button" aria-label="${lname(l.fx)} layer${l.on?"":" (hidden)"}">
        <span class="nm">${lname(l.fx)}</span>
        <span class="acts"><button type="button" class="vis" title="${l.on?"Hide":"Show"} layer" aria-label="${l.on?"Hide":"Show"} layer" aria-pressed="${!l.on}">${l.on?I.eyeOn:I.eyeOff}</button><button type="button" class="del" title="Delete layer" aria-label="Delete layer">${I.trash}</button></span></li>`);
    }
    for(let k = layers.length; k < MAXL; k++) rows.push(`<li class="layer vacant" aria-hidden="true"><span class="nm">No effect</span><span class="acts"><span>${I.eyeOn}</span><span>${I.trash}</span></span></li>`);
    layerList.innerHTML = rows.join(""); enterUid = 0;
  }
  layerList.addEventListener("click", e => {
    const li = e.target.closest(".layer:not(.vacant)"); if(!li) return;
    const i = +li.dataset.i;
    if(e.target.closest(".vis")){
      layers[i].on = !layers[i].on;
      refresh(); schedule(); commit(); return;
    }
    if(e.target.closest(".del")){
      const name = lname(layers[i].fx);
      store.set("last2:"+layers[i].fx, strip(layers[i].p));
      const wasOwner = i===owner(), shared = Object.fromEntries(SIZE.map(k => [k, layers[i].p[k]]));
      layers.splice(i, 1);
      if(wasOwner && layers.length) Object.assign(layers[owner()].p, shared);   // the canvas moves up with the new bottom layer
      if(!layers.length){ act = 0; showSettings(false); $("settings").innerHTML = ""; }
      else { act = FX.clamp(i>act ? act : act-1, 0, layers.length-1); buildPanel(); }
      syncList(); schedule(); commit(); toast(name+" layer deleted"); return;
    }
    select(i);
  });
  layerList.addEventListener("keydown", e => {
    const li = e.target.closest(".layer:not(.vacant)"); if(!li || e.target!==li) return;
    if(e.key==="Enter"||e.key===" "){ e.preventDefault(); select(+li.dataset.i); }
    else if(e.key==="Delete"||e.key==="Backspace"){ e.preventDefault(); li.querySelector(".del").click(); }
  });

  // ---------- drag an effect from Browse onto the layers ----------
  // onto a layer → replaces it · onto an empty slot or the canvas → new layer on top
  let dnd = null;
  const ghost = document.createElement("div"); ghost.className = "drag-ghost"; ghost.hidden = true; document.body.appendChild(ghost);
  list.addEventListener("pointerdown", e => {
    const row = e.target.closest(".fx-row"); if(!row || e.button!==0) return;
    dnd = {id: row.dataset.id, x0: e.clientX, y0: e.clientY, on: false, done: false, shown: false};
  });
  const dropTarget = (x, y) => {
    ghost.hidden = true; const el = document.elementFromPoint(x, y); ghost.hidden = false;
    if(!el) return null;
    const li = el.closest("#layerList .layer"); if(li) return li;
    if(el.closest("#stage") && !el.closest(".panel")) return $("stage");
    return null;
  };
  let lastT = null;
  addEventListener("pointermove", e => {
    if(!dnd || dnd.done) return;
    if(!dnd.on){
      if(Math.hypot(e.clientX-dnd.x0, e.clientY-dnd.y0) < 5) return;
      dnd.on = true; hidePeek(true);
      const fx = byId(dnd.id);
      ghost.innerHTML = `<span>${fx.name}</span><span class="mono">${fx.tag}</span>`; ghost.hidden = false;
      document.body.classList.add("dragging-fx");
      if(layersP.classList.contains("away")){ showPanel(layersP, true); dnd.shown = true; }
      if(layersP.classList.contains("collapsed")) foldLayers(false);
    }
    ghost.style.transform = `translate(${e.clientX+12}px, ${e.clientY+10}px)`;
    const t = dropTarget(e.clientX, e.clientY);
    if(t !== lastT){ if(lastT) lastT.classList.remove("drop-on"); if(t) t.classList.add("drop-on"); lastT = t; }
    ghost.classList.toggle("replace", !!(t && t.classList.contains("layer") && !t.classList.contains("vacant")));
  });
  const endDrag = e => {
    if(!dnd) return;
    if(!dnd.on){ dnd = null; return; }
    const t = lastT, id = dnd.id; if(lastT) lastT.classList.remove("drop-on"); lastT = null;
    ghost.hidden = true; document.body.classList.remove("dragging-fx");
    dnd.done = true; setTimeout(() => { dnd = null; }, 0);
    if(e.type==="pointerup" && t){
      if(t.classList.contains("layer") && !t.classList.contains("vacant")) replaceLayer(+t.dataset.i, id);
      else addLayer(id);
    } else if(dnd.shown && !layers.length) showPanel(layersP, false);
  };
  addEventListener("pointerup", endDrag); addEventListener("pointercancel", endDrag);
  function addLayer(id){
    if(layers.length >= MAXL){ toast(`Layer limit (${MAXL}) · drop onto a layer to replace it`); return; }
    const l = newLayer(id, lastOf(id)); layers.push(l); act = layers.length-1; enterUid = l.uid;
    buildPanel(); schedule(); commit(); showSettings(true);
  }
  function replaceLayer(i, id){
    const l = layers[i]; if(!l) return;
    if(l.fx===id){ select(i); showSettings(true); return; }
    store.set("last2:"+l.fx, strip(l.p));
    const shared = Object.fromEntries(SIZE.map(k => [k, l.p[k]]));
    l.fx = id; l.p = fresh(id, lastOf(id)); l.seed = byId(id).seed; l.on = true;
    Object.assign(l.p, shared);
    act = i; enterUid = l.uid; buildPanel(); schedule(); commit(); showSettings(true);
    toast("Replaced with "+lname(id));
  }

  // tabs
  const tabs = [...document.querySelectorAll("#tabs button")];
  tabs.forEach((t, i) => t.onclick = () => {
    tabs.forEach(x => x.setAttribute("aria-selected", x===t));
    document.querySelector(".tabs-ind").style.transform = `translateX(${i*100}%)`;
    const pattern = t.dataset.tab==="pattern";
    list.hidden = !pattern; $("emptyTab").hidden = pattern;
    $("emptyCopy").textContent = t.dataset.tab==="shapes" ? "Shape effects are on the way" : "Texture effects are on the way";
  });

  // ---------- brand marks ----------
  $("brand").innerHTML = I.logoWord;
  const leftP = $("left"), dock = leftP.querySelector(".dock");
  dock.innerHTML = I.logoMark;
  // click the wordmark: a quick fill wave
  $("brand").onclick = () => { const b = $("brand"); b.classList.remove("filled"); void b.offsetWidth; b.classList.add("filled"); setTimeout(() => b.classList.remove("filled"), 700); };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  // expanding: the three stacked circles roll out of the corner mark into the wordmark
  function rollOut(){
    if(reduced.matches) return;
    const G = I.logoGeo, ws = 52/G.wordW, ms = 19/G.markW;              // px per SVG unit
    const headW = 318, dockC = [20, 20], wordC = [1 + headW/2, 21];     // panel-relative centres
    const groups = $("brand").querySelectorAll(".lg");
    groups.forEach((g, i) => {
      const [wx, wy, wr] = G.word[i], [mx, my] = G.mark[i];
      const fx = wordC[0] + (wx - G.wordW/2)*ws, fy = wordC[1] + (wy - 14)*ws;           // final, px
      const sx = dockC[0] + (mx - G.markW/2)*ms, sy = dockC[1] + (my - 14)*ms;           // start, px
      const dx = (sx - fx)/ws, dy = (sy - fy)/ws, turn = -(fx - sx)/(wr*ws) * 180/Math.PI;
      g.animate([
        {transform:`translate(${dx}px, ${dy}px) rotate(${turn}deg) scale(${ms/ws})`, opacity:0.0, offset:0},
        {opacity:1, offset:0.12},
        {transform:"translate(0,0) rotate(0deg) scale(1)", opacity:1}
      ], {duration: 820, delay: 120 + (2-i)*70, easing:"cubic-bezier(.22,.9,.25,1)", fill:"backwards"});
    });
  }

  // ---------- panels: collapse + drag ----------
  {
    const b = $("leftToggle");
    dock.title = "Open Browse"; dock.setAttribute("aria-label", "Open Browse panel");
    const set = (open, anim) => {
      leftP.classList.toggle("collapsed", !open); document.body.classList.toggle("left-shut", !open);
      b.setAttribute("aria-expanded", open); b.title = "Close Browse"; b.setAttribute("aria-label", "Close Browse panel");
      dock.tabIndex = open ? -1 : 0;
      if(!open){ leftP.style.translate = ""; hidePeek(true); }
      else if(anim) rollOut();
    };
    icon(b, "layout");
    set(false, false);
    b.onclick = () => set(false);
    dock.onclick = () => set(true, true);
  }
  // right panel + layers: slide in when an effect is picked, disappear when closed
  const right = $("right"), layersP = $("layers");
  icon($("rightToggle"), "cross"); icon($("layersToggle"), "cross");
  function showPanel(p, on){ p.classList.toggle("away", !on); p.setAttribute("aria-hidden", !on); p.inert = !on; if(!on) p.style.translate = ""; }
  function showSettings(on){
    if(on && !layers.length) return;
    showPanel(right, on); showPanel(layersP, on);
    document.body.classList.toggle("right-away", !on);
    if(!on) closeMenu();
  }
  $("rightToggle").onclick = () => showSettings(false);
  // layers: × folds the panel into an icon button in its top-right corner
  const layersDock = layersP.querySelector(".dock"); layersDock.innerHTML = I.layers;
  // fold/unfold by animating the real height (auto ↔ 40px) together with the width, so it moves as one shape
  function foldLayers(fold, instant){
    const was = layersP.classList.contains("collapsed");
    layersDock.tabIndex = fold ? 0 : -1;
    $("layersToggle").setAttribute("aria-expanded", !fold); store.set("layersFolded", fold);
    if(fold) layersP.style.translate = "";
    if(instant || was===fold || reduced.matches){ layersP.classList.toggle("collapsed", fold); layersP.style.height = fold ? "40px" : ""; return; }
    const from = layersP.offsetHeight;
    // measure the open height for real (same frame, nothing paints in between)
    layersP.style.transition = "none"; layersP.classList.remove("collapsed"); layersP.style.height = "auto";
    const full = layersP.offsetHeight;
    layersP.classList.toggle("collapsed", was); layersP.style.height = from + "px"; void layersP.offsetHeight;
    layersP.style.transition = "";
    layersP.classList.toggle("collapsed", fold);
    layersP.style.height = (fold ? 40 : full) + "px";
    const done = e => {
      if(e && e.propertyName!=="height") return;
      layersP.removeEventListener("transitionend", done);
      if(!layersP.classList.contains("collapsed")) layersP.style.height = "";
    };
    layersP.addEventListener("transitionend", done);
  }
  $("layersToggle").onclick = () => foldLayers(true);
  layersDock.onclick = () => foldLayers(false);
  foldLayers(!!store.get("layersFolded"), true);
  showSettings(false);
  document.querySelectorAll(".grab").forEach(g => {
    const p = $(g.dataset.drag); let sx, sy, ox = 0, oy = 0, on = false;
    g.addEventListener("pointerdown", e => { on = true; sx = e.clientX - ox; sy = e.clientY - oy; g.setPointerCapture(e.pointerId); p.classList.add("dragging"); });
    g.addEventListener("pointermove", e => { if(!on) return; ox = e.clientX - sx; oy = FX.clamp(e.clientY - sy, -8, innerHeight-80); p.style.translate = `${ox}px ${oy}px`; });
    const end = () => { on = false; p.classList.remove("dragging"); };
    g.addEventListener("pointerup", end); g.addEventListener("pointercancel", end);
    g.addEventListener("dblclick", () => { ox = oy = 0; p.style.translate = ""; });
  });

  // ---------- footer: last GitHub update ----------
  {
    const REPO = "acrarizq/delvsion-tools", FALLBACK = "2026-12-10";
    const fmt = iso => { const d = new Date(iso); return isNaN(d) ? null : d.toLocaleDateString("en-GB", {day:"numeric", month:"short", year:"numeric"}); };
    const show = iso => { const t = fmt(iso); if(t) $("updated").textContent = "Last updated " + t; $("status").title = "Up to date · " + (t||""); };
    const cached = store.get("updated");
    show(cached && cached.iso || (document.lastModified && location.protocol.startsWith("http") ? new Date(document.lastModified).toISOString() : FALLBACK));
    if(!cached || Date.now() - cached.at > 36e5){
      fetch(`https://api.github.com/repos/${REPO}/commits?per_page=1`, {headers:{Accept:"application/vnd.github+json"}})
        .then(r => r.ok ? r.json() : null)
        .then(j => { const iso = j && j[0] && j[0].commit && j[0].commit.committer.date; if(iso){ store.set("updated", {iso, at:Date.now()}); show(iso); } })
        .catch(() => {});
    }
  }

  // ---------- source image ----------
  const syncSrc = () => { $("srcImg").src = FX.sourceURL(); };
  async function load(file){
    try { const n = await FX.loadFile(file); syncSrc(); Object.keys(peekCache).forEach(k => delete peekCache[k]); schedule(); queueThumbs(true); toast("Loaded · "+n); }
    catch(e){ toast(e.message || "Couldn’t load that file"); }
  }
  $("srcTile").onclick = $("srcAdd").onclick = () => $("file").click();
  $("file").onchange = e => { load(e.target.files[0]); e.target.value = ""; };
  let dragDepth = 0;
  addEventListener("dragenter", e => { if([...e.dataTransfer.types].includes("Files")){ e.preventDefault(); dragDepth++; $("dropzone").hidden = false; } });
  addEventListener("dragover", e => e.preventDefault());
  addEventListener("dragleave", () => { if(--dragDepth<=0){ dragDepth = 0; $("dropzone").hidden = true; } });
  addEventListener("drop", e => { e.preventDefault(); dragDepth = 0; $("dropzone").hidden = true; const f = e.dataTransfer.files[0]; if(f) load(f); });
  addEventListener("paste", e => { const f = [...(e.clipboardData||{}).files||[]].find(f => /^image\//.test(f.type)); if(f) load(f); });

  // ---------- randomize ----------
  function randomizeSettings(){
    if(!layers.length) return;
    const e = E(), st = S();
    e.defs.forEach(d => {
      if(!d.id || d._sec==="Canvas" || d._sec==="Tone") return;
      if(d.type==="range"){ const span = d.max-d.min, base = defaults[cur][d.id]; st[d.id] = snap(base + (Math.random()-0.5)*span*0.6, d); }
      else if(d.type==="seg" && Math.random()<0.5){ st[d.id] = d.opts[Math.floor(Math.random()*d.opts.length)][0]; if(d.onSet) d.onSet(st, st[d.id]); }
    });
    refresh(); schedule(); commit();
  }
  $("shuffle").onclick = e => {
    const b = $("shuffle"); b.classList.toggle("spin");
    if(e.shiftKey){ randomizeSettings(); toast("Settings randomized"); return; }
    layers.forEach(l => { if(l.on) l.seed = Math.floor(Math.random()*1e9); });
    schedule(); queueThumbs(true); commit();
  };

  // ---------- keyboard ----------
  const typing = t => t && (t.tagName==="INPUT" || t.tagName==="TEXTAREA" || t.tagName==="SELECT" || t.isContentEditable);
  addEventListener("keydown", e => {
    if(typing(e.target)) return;
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if(mod && k==="z"){ e.preventDefault(); step(e.shiftKey ? 1 : -1); return; }
    if(mod && k==="y"){ e.preventDefault(); step(1); return; }
    if(mod && (k==="=" || k==="+")){ e.preventDefault(); zoomCenter(1.25); return; }
    if(mod && k==="-"){ e.preventDefault(); zoomCenter(0.8); return; }
    if(mod && k==="0"){ e.preventDefault(); resetView(); return; }
    if(e.shiftKey && (e.code==="Digit1" || e.code==="Digit0")){ e.preventDefault(); resetView(); return; }
    if(mod || e.altKey) return;
    if(k==="r") $("shuffle").click();
    else if(k==="c" && !e.repeat) showOriginal(true);
    else if(/^[1-9]$/.test(k) && !e.shiftKey && EFFECTS[+k-1]) pick(EFFECTS[+k-1].id);
    else if(k==="escape"){ if(!menu.hidden) closeMenu(); else showSettings(false); }
  });
  addEventListener("keyup", e => { if(e.key.toLowerCase()==="c") showOriginal(false); });

  // ---------- go ----------
  syncSrc(); buildPanel(); syncList(); drawLayers(); updHist(); save(); applyView(); schedule();
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(() => refresh());
})();
