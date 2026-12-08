(() => {
  const FX = window.FX, I = window.ICONS, $ = id => document.getElementById(id);
  const clone = o => JSON.parse(JSON.stringify(o));
  const store = {
    get(k){ try { return JSON.parse(localStorage.getItem("sl2:"+k)); } catch(e){ return null; } },
    set(k,v){ try { localStorage.setItem("sl2:"+k, JSON.stringify(v)); } catch(e){} }
  };
  const EFFECTS = FX.effects, byId = id => EFFECTS.find(e => e.id===id);

  // ---------- state ----------
  const defaults = {}, states = {}, seeds = {}, hist = {};
  EFFECTS.forEach(e => {
    let sec = "";
    e.defs.forEach(d => { if(d.sec) sec = d.sec; else d._sec = sec; });
    defaults[e.id] = Object.fromEntries(e.defs.filter(d => d.id).map(d => [d.id, clone(d.val)]));
    const saved = store.get("state:"+e.id) || {};
    if(e.id==="stipple" && saved.offx===15 && !store.get("mig:offx")){ saved.offx = 0; store.set("mig:offx", 1); }
    states[e.id] = Object.assign(clone(defaults[e.id]), Object.fromEntries(Object.entries(saved).filter(([k]) => k in defaults[e.id])));
    seeds[e.id] = store.get("seed:"+e.id) || e.seed;
    hist[e.id] = {list:[clone(states[e.id])], i:0};
  });
  let cur = byId(store.get("mode")) ? store.get("mode") : EFFECTS[0].id;
  const E = () => byId(cur), S = () => states[cur];
  const same = (a,b) => JSON.stringify(a)===JSON.stringify(b);

  // ---------- icons ----------
  const icon = (el, name) => { el.innerHTML = I[name]; };
  document.querySelectorAll(".grab").forEach(b => icon(b, "grab"));
  icon($("undo"), "undo"); icon($("redo"), "redo"); icon($("shuffle"), "refresh"); icon($("peek"), "eye");
  $("redo").innerHTML = I.redo.replace('class="i"', 'class="i" style="transform:scaleX(-1)"');
  $("srcAdd").innerHTML = `<span>${I.plus}</span>`;

  // ---------- toast ----------
  let tt; const toast = m => { const t = $("toast"); t.textContent = m; t.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("on"), 1800); };

  // ---------- render ----------
  let raf = 0;
  const schedule = () => { if(!raf) raf = requestAnimationFrame(render); };
  function paperSize(p){
    const st = $("stage").getBoundingClientRect(), ratio = FX.heightFor(p, 1000)/1000;
    const aw = Math.max(120, st.width-48), ah = Math.max(120, st.height-48);
    const w = Math.min(aw, ah/ratio); return {w, h:w*ratio, ratio};
  }
  function render(){
    raf = 0;
    const e = E(), p = S(), sz = paperSize(p), dpr = Math.min(2, window.devicePixelRatio||1);
    const px = Math.round(sz.w*dpr), Wp = Math.max(300, Math.min(p.width, px));
    const t0 = performance.now();
    const r = e.build(p, Wp, FX.rng(seeds[cur]));
    const cv = $("view"); cv.width = px; cv.height = Math.round(px*r.H/r.W);
    cv.style.width = sz.w+"px"; cv.style.height = (sz.w*r.H/r.W)+"px";
    r.draw(cv.getContext("2d"), px/r.W);
    $("stat").textContent = `${p.width} × ${FX.heightFor(p, p.width)} · ${r.info} · ${Math.round(performance.now()-t0)}ms`;
  }
  function fitView(){
    const cv = $("view"); if(!cv.width) return;
    const sz = paperSize(S()), h = sz.w*cv.height/cv.width;
    cv.style.width = sz.w+"px"; cv.style.height = h+"px";
  }
  let settleT = 0;
  new ResizeObserver(() => { fitView(); clearTimeout(settleT); settleT = setTimeout(schedule, 140); }).observe($("stage"));

  // ---------- compare (hold) ----------
  function showOriginal(on){
    const c = $("compare"), v = $("view");
    if(on){
      const p = S(); c.width = v.width; c.height = v.height; c.style.width = v.style.width; c.style.height = v.style.height;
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

  // ---------- history ----------
  function commit(){
    const h = hist[cur], s = clone(S());
    if(same(h.list[h.i], s)) return;
    h.list = h.list.slice(0, h.i+1); h.list.push(s); if(h.list.length > 100) h.list.shift(); h.i = h.list.length-1;
    store.set("state:"+cur, s); updHist(); queueThumbs();
  }
  function step(dir){
    const h = hist[cur], ni = h.i + dir; if(ni<0 || ni>=h.list.length) return;
    h.i = ni; states[cur] = clone(h.list[ni]); store.set("state:"+cur, states[cur]);
    refresh(); schedule(); updHist(); queueThumbs(); toast(dir<0 ? "Undo" : "Redo");
  }
  const updHist = () => { const h = hist[cur]; $("undo").disabled = h.i<=0; $("redo").disabled = h.i>=h.list.length-1; };
  $("undo").onclick = () => step(-1); $("redo").onclick = () => step(1);

  // ---------- value setters ----------
  const ctrls = [];
  function setVal(key, v, doCommit){
    const d = E().defs.find(x => x.id===key);
    S()[key] = v; if(d && d.onSet) d.onSet(S(), v);
    refresh(); schedule(); if(doCommit) commit();
  }
  function refresh(){
    const st = S();
    ctrls.forEach(c => { c.update(); if(c.def.when) c.row.hidden = !c.def.when(st); });
    document.querySelectorAll("#settings .sec[data-sec]").forEach(sec => {
      const keys = E().defs.filter(d => d.id && d._sec===sec.dataset.sec).map(d => d.id);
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
    // pointer: jump + drag, rubber-band past the ends, click the value to type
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
    // ticks sit only in the empty track between label and value, as in the reference
    const fitTicks = () => {
      const r = row.getBoundingClientRect(), a = row.querySelector(".lab").getBoundingClientRect().right + 6, b = val.getBoundingClientRect().left - 6;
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
    const sel = document.createElement("select"); sel.setAttribute("aria-label", d.label);
    sel.innerHTML = d.opts.map(o=>`<option value="${o[0]}">${o[1]}</option>`).join(""); row.appendChild(sel);
    sel.onchange = () => setVal(d.id, sel.value, true);
    const update = () => { sel.value = S()[d.id]; const o = d.opts.find(o=>o[0]===S()[d.id]); val.innerHTML = `${o?o[1]:""}${I.chevron}`; row.classList.toggle("mod", isMod(d)); };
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
    const e = E();
    $("rightTitle").textContent = "Adjust";
    // presets with live previews
    const ps = section("Presets", true, null), pb = ps.querySelector(".sec-body");
    pb.innerHTML = `<div class="presets">${e.presets.map((pr,i)=>`<button type="button" class="preset" data-i="${i}" aria-pressed="false"><span class="txt"><span>${pr.name}</span><span class="mono">${pr.desc}</span></span><canvas width="316" height="128" class="loading" aria-hidden="true"></canvas></button>`).join("")}</div>`;
    pb.querySelectorAll(".preset").forEach(b => b.onclick = () => { Object.assign(S(), clone(e.presets[+b.dataset.i].v)); refresh(); schedule(); commit(); toast("Preset · "+e.presets[+b.dataset.i].name); });
    host.appendChild(ps);
    let body = null;
    e.defs.forEach(d => {
      if(d.sec){ const s = section(d.sec, !!d.open, d.sec); host.appendChild(s); body = s.querySelector(".sec-body"); return; }
      const c = d.type==="range" ? sliderRow(d) : d.type==="seg" ? segRow(d, d.label===d._sec) : d.type==="select" ? selectRow(d)
        : d.type==="color" ? colorRow(d) : d.type==="toggle" ? toggleRow(d) : paletteRow(d);
      c.def = d; body.appendChild(c.row); ctrls.push(c);
    });
    // export: scale + format, primary Download, secondary Copy SVG
    const ex = section("Export", true, null), eb = ex.querySelector(".sec-body");
    const sc = store.get("scale") || 2, fmtSel = store.get("format") || "png";
    eb.innerHTML = `
      <div class="ex-opts">
        <label class="row pick scale-pick"><span class="val">${sc}×${I.chevron}</span>
          <select id="xScale" aria-label="PNG scale">${[1,2,3,4].map(n=>`<option value="${n}" ${n===sc?"selected":""}>${n}×</option>`).join("")}</select></label>
        <label class="row pick fmt-pick"><span class="lab">${fmtSel.toUpperCase()}</span><span class="val">${I.chevron}</span>
          <select id="xFormat" aria-label="File format"><option value="png" ${fmtSel==="png"?"selected":""}>PNG</option><option value="svg" ${fmtSel==="svg"?"selected":""}>SVG</option></select></label>
      </div>
      <button type="button" class="btn-primary" id="xDownload">Download</button>
      <button type="button" class="btn-secondary" id="xCopy">Copy SVG to clipboard</button>`;
    host.appendChild(ex);
    const syncEx = () => {
      const f = $("xFormat").value, n = +$("xScale").value;
      eb.querySelector(".fmt-pick .lab").textContent = f.toUpperCase();
      eb.querySelector(".scale-pick .val").innerHTML = `${n}×${I.chevron}`;
      eb.querySelector(".scale-pick").classList.toggle("off", f==="svg");
      store.set("scale", n); store.set("format", f);
    };
    $("xScale").onchange = syncEx; $("xFormat").onchange = syncEx; syncEx();
    $("xDownload").onclick = () => $("xFormat").value==="svg" ? exportSvg() : exportPng();
    $("xCopy").onclick = copySvg;
    refresh();
    queueThumbs(true);
  }

  // ---------- export ----------
  const fullResult = () => { const p = S(); return E().build(p, p.width, FX.rng(seeds[cur])); };
  const fname = ext => `${E().id}-${FX.sourceName().toLowerCase().replace(/[^a-z0-9]+/g,"-")}.${ext}`;
  async function exportSvg(){ const r = fullResult(), res = await FX.save(fname("svg"), r.svg()); toast(res==="saved" ? "SVG saved" : res==="declined" ? "Cancelled" : "Try again in a moment"); }
  async function exportPng(){
    toast("Rendering…");
    const s = store.get("scale") || 2;
    setTimeout(() => {
      const r = fullResult(), c = FX.mk(r.W*s, r.H*s); r.draw(c.getContext("2d"), s);
      c.toBlob(async b => { if(!b){ toast("Too large · lower the scale"); return; } const res = await FX.save(fname("png").replace(".png", `@${s}x.png`), b); toast(res==="saved" ? `PNG saved · ${s}×` : res==="declined" ? "Cancelled" : "Try again in a moment"); }, "image/png");
    }, 30);
  }
  async function copySvg(){ try { await navigator.clipboard.writeText(fullResult().svg()); toast("SVG copied"); } catch(e){ toast("Clipboard blocked"); } }

  // ---------- preset thumbnails (rendered with each preset on the current image) ----------
  let thumbT = 0, thumbKey = "";
  function queueThumbs(force){
    clearTimeout(thumbT);
    thumbT = setTimeout(() => {
      const e = E(), presetKeys = new Set(e.presets.flatMap(p => Object.keys(p.v)));
      const base = Object.fromEntries(Object.entries(S()).filter(([k]) => !presetKeys.has(k) && k!=="width"));
      const key = cur+"|"+FX.sourceId()+"|"+JSON.stringify(base);
      if(!force && key===thumbKey) return; thumbKey = key;
      const cards = [...document.querySelectorAll(".preset canvas")];
      cards.forEach(c => c.classList.add("loading"));
      let i = 0;
      const one = () => {
        if(i>=cards.length || cur!==e.id) return;
        const p = Object.assign(clone(S()), clone(e.presets[i].v));
        const r = e.build(p, 520, FX.rng(seeds[e.id])), off = FX.mk(r.W, r.H); r.draw(off.getContext("2d"), 1);
        const c = cards[i], cw = c.width, ch = c.height, sc = Math.max(cw/r.W, ch/r.H) * 1.6;
        const sw = cw/sc, sh = ch/sc, g = c.getContext("2d");
        g.drawImage(off, (r.W-sw)/2, (r.H-sh)/2, sw, sh, 0, 0, cw, ch);
        c.classList.remove("loading"); i++; setTimeout(one, 0);
      };
      one();
    }, force ? 30 : 500);
  }

  // ---------- left: effect list + hover preview ----------
  const list = $("fxList");
  list.innerHTML = EFFECTS.map((e,i)=>`<li><button type="button" class="fx-row" role="option" data-id="${e.id}" aria-selected="false"><i class="dot" aria-hidden="true"></i><span class="name">${e.name}</span><span class="tag mono">${e.tag}</span></button></li>`).join("");
  const card = $("peekCard"); let peekId = null, hideT = 0;
  const peekCache = {};
  function drawPeek(id){
    const e = byId(id), p = states[id], key = FX.sourceId()+JSON.stringify(p)+seeds[id];
    const c = $("peekCanvas");
    if(!peekCache[id] || peekCache[id].key!==key){
      const r = e.build(p, 420, FX.rng(seeds[id])), off = FX.mk(r.W, r.H); r.draw(off.getContext("2d"), 1);
      peekCache[id] = {key, off};
    }
    const off = peekCache[id].off; c.width = off.width; c.height = off.height; c.getContext("2d").drawImage(off,0,0);
  }
  list.querySelectorAll(".fx-row").forEach((row, i) => {
    row.onclick = () => { switchTo(row.dataset.id); hidePeek(true); showSettings(true); };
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
  function hidePeek(now){ clearTimeout(hideT); hideT = setTimeout(() => { card.classList.remove("on"); card.setAttribute("aria-hidden","true"); list.querySelectorAll(".fx-row").forEach(r => r.classList.remove("hot")); }, now===true ? 0 : 60); }
  list.addEventListener("pointerleave", () => hidePeek()); list.addEventListener("focusout", () => hidePeek());

  function switchTo(id){
    if(!byId(id)) return;
    cur = id; store.set("mode", id);
    list.querySelectorAll(".fx-row").forEach(r => r.setAttribute("aria-selected", r.dataset.id===id));
    buildPanel(); updHist(); schedule();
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

  // ---------- panels: collapse + drag ----------
  // left panel: collapses into an icon button in its corner
  {
    const p = $("left"), b = $("leftToggle"), dock = p.querySelector(".dock");
    dock.innerHTML = I.browse; dock.title = "Open Browse"; dock.setAttribute("aria-label", "Open Browse panel");
    const set = open => {
      p.classList.toggle("collapsed", !open); document.body.classList.toggle("left-shut", !open);
      b.setAttribute("aria-expanded", open); b.title = "Close Browse"; b.setAttribute("aria-label", "Close Browse panel");
      dock.tabIndex = open ? -1 : 0; store.set("panel:left", open);
      if(!open){ p.style.translate = ""; hidePeek(true); }
    };
    icon(b, "layout");
    set(store.get("panel:left") !== false);
    b.onclick = () => set(false);
    dock.onclick = () => set(true);
  }
  // right panel: slides in from the right when an effect is picked, disappears when closed
  const right = $("right");
  icon($("rightToggle"), "cross");
  function showSettings(on){
    right.classList.toggle("away", !on); right.setAttribute("aria-hidden", !on); right.inert = !on;
    document.body.classList.toggle("right-away", !on);
    if(!on) right.style.translate = "";
  }
  $("rightToggle").onclick = () => showSettings(false);
  showSettings(false);
  document.querySelectorAll(".grab").forEach(g => {
    const p = $(g.dataset.drag); let sx, sy, ox = 0, oy = 0, on = false;
    g.addEventListener("pointerdown", e => { on = true; sx = e.clientX - ox; sy = e.clientY - oy; g.setPointerCapture(e.pointerId); p.classList.add("dragging"); });
    g.addEventListener("pointermove", e => { if(!on) return; ox = e.clientX - sx; oy = FX.clamp(e.clientY - sy, -8, innerHeight-80); p.style.translate = `${ox}px ${oy}px`; });
    const end = () => { on = false; p.classList.remove("dragging"); };
    g.addEventListener("pointerup", end); g.addEventListener("pointercancel", end);
    g.addEventListener("dblclick", () => { ox = oy = 0; p.style.translate = ""; });
  });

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
    seeds[cur] = Math.floor(Math.random()*1e9); store.set("seed:"+cur, seeds[cur]); schedule(); queueThumbs(true);
  };

  // ---------- keyboard ----------
  const typing = t => t && (t.tagName==="INPUT" || t.tagName==="TEXTAREA" || t.tagName==="SELECT" || t.isContentEditable);
  addEventListener("keydown", e => {
    if(typing(e.target)) return;
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if(mod && k==="z"){ e.preventDefault(); step(e.shiftKey ? 1 : -1); return; }
    if(mod && k==="y"){ e.preventDefault(); step(1); return; }
    if(mod || e.altKey) return;
    if(k==="r") $("shuffle").click();
    else if(k==="c" && !e.repeat) showOriginal(true);
    else if(/^[1-9]$/.test(k) && EFFECTS[+k-1]){ switchTo(EFFECTS[+k-1].id); showSettings(true); }
    else if(k==="escape") showSettings(false);
  });
  addEventListener("keyup", e => { if(e.key.toLowerCase()==="c") showOriginal(false); });

  // ---------- go ----------
  syncSrc(); switchTo(cur);
  if(document.fonts && document.fonts.ready) document.fonts.ready.then(() => refresh());
})();
