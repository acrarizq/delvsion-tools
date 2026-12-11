// Shared engine pieces: random numbers, the source image, tone sampling, primitive rendering, saving files.
(() => {
  const FX = window.FX = { effects: [] };

  FX.rng = a => function(){ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
  FX.mk = (w,h) => { const c=document.createElement("canvas"); c.width=Math.max(1,Math.round(w)); c.height=Math.max(1,Math.round(h)); return c; };
  FX.clamp = (v,a,b) => Math.max(a, Math.min(b, v));
  FX.f2 = n => Math.round(n*100)/100;
  FX.mixHex = (a, b, t) => {
    const A = parseInt(a.slice(1),16), B = parseInt(b.slice(1),16), ch = (n,s) => n>>s&255, m = s => Math.round(ch(A,s)+(ch(B,s)-ch(A,s))*t);
    return "#"+[m(16),m(8),m(0)].map(v=>v.toString(16).padStart(2,"0")).join("");
  };

  // ---------- source image ----------
  let src = null, srcName = "", srcId = 0;
  function sample(){
    const c = FX.mk(900,1100), g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0,0,c.width,c.height);
    g.fillStyle = "#000"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "bold 1050px Georgia, 'Times New Roman', serif";
    g.fillText("&", c.width/2, c.height/2+40);
    return c;
  }
  FX.source = () => src || (src = sample(), srcName = "Sample", src);
  FX.sourceId = () => srcId;
  FX.sourceName = () => srcName;
  FX.sourceURL = () => { const s = FX.source(); return s instanceof HTMLCanvasElement ? s.toDataURL() : s.src; };
  FX.loadFile = file => new Promise((resolve, reject) => {
    if(!file) return reject(new Error("No file"));
    const isSvg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
    const done = el => { src = el; srcName = file.name.replace(/\.[^.]+$/,""); srcId++; toneCache.key = ""; resolve(file.name); };
    if(isSvg){
      const r = new FileReader();
      r.onload = () => {
        let txt = String(r.result);
        if(!/<svg[^>]*\swidth=/.test(txt)){
          const vb = txt.match(/viewBox="([\d.\s,-]+)"/);
          if(vb){ const p = vb[1].trim().split(/[\s,]+/).map(Number), s = 2400/Math.max(p[2],p[3]); txt = txt.replace(/<svg/, `<svg width="${p[2]*s}" height="${p[3]*s}"`); }
        }
        const img = new Image();
        img.onload = () => {
          const w = img.naturalWidth||1200, h = img.naturalHeight||1200, sc = 2400/Math.max(w,h), c = FX.mk(w*sc, h*sc);
          c.getContext("2d").drawImage(img,0,0,c.width,c.height); done(c);
        };
        img.onerror = () => reject(new Error("Couldn’t render that SVG"));
        img.src = URL.createObjectURL(new Blob([txt],{type:"image/svg+xml"}));
      };
      r.readAsText(file);
    } else {
      const r = new FileReader();
      r.onload = () => { const img = new Image(); img.onload = () => done(img); img.onerror = () => reject(new Error("Couldn’t read that image")); img.src = r.result; };
      r.readAsDataURL(file);
    }
  });

  // ---------- tone map shared by every effect ----------
  const ASPECT = { a:1.4142, sq:1, wide:9/16, story:16/9 };
  FX.heightFor = (p, W) => {
    const s = FX.source(), sw = s.naturalWidth||s.width, sh = s.naturalHeight||s.height;
    return p.aspect==="image" ? Math.round(W*sh/sw) : Math.round(W*ASPECT[p.aspect]);
  };
  let toneCache = {key:""};
  FX.tone = (p, W) => {
    const H = FX.heightFor(p, W);
    const key = [W,H,p.aspect,p.margin,p.offx,p.offy,p.blur,p.autolevel,p.invert,p.thr,p.gamma,srcId].join("|");
    if(toneCache.key===key) return toneCache;
    const s = FX.source(), sw = s.naturalWidth||s.width, sh = s.naturalHeight||s.height;
    const k = 0.5, tw = Math.max(2,Math.round(W*k)), th = Math.max(2,Math.round(H*k));
    const c = FX.mk(tw,th), g = c.getContext("2d",{willReadFrequently:true});
    g.fillStyle = "#fff"; g.fillRect(0,0,tw,th);
    const m = p.margin/100, sc = Math.min(tw*(1-2*m)/sw, th*(1-2*m)/sh), dw = sw*sc, dh = sh*sc;
    if(p.blur>0) g.filter = `blur(${p.blur*k*W/1200}px)`;
    g.drawImage(s, (tw-dw)/2 + p.offx/100*tw*0.5, (th-dh)/2 + p.offy/100*th*0.5, dw, dh);
    g.filter = "none";
    const d = g.getImageData(0,0,tw,th).data, raw = new Float32Array(tw*th);
    let mn=1, mx=0;
    for(let i=0,j=0;i<raw.length;i++,j+=4){
      const a = d[j+3]/255; let l = (0.2126*d[j]+0.7152*d[j+1]+0.0722*d[j+2])/255; l = l*a + (1-a);
      const dk = 1-l; raw[i] = dk; if(dk<mn) mn=dk; if(dk>mx) mx=dk;
    }
    const v = new Float32Array(tw*th);
    for(let i=0;i<v.length;i++){
      let x = raw[i];
      if(p.autolevel && mx-mn>0.02) x = (x-mn)/(mx-mn);
      if(p.invert) x = 1-x;
      x = (x-p.thr)/(1-p.thr);
      v[i] = x<=0 ? 0 : Math.pow(Math.min(1,x), p.gamma);
    }
    const S1 = new Float64Array((tw+1)*(th+1)), S2 = new Float64Array((tw+1)*(th+1));
    for(let y=0;y<th;y++){ let r1=0, r2=0; for(let x=0;x<tw;x++){ const q=v[y*tw+x]; r1+=q; r2+=q*q; const i=(y+1)*(tw+1)+(x+1); S1[i]=S1[i-tw-1]+r1; S2[i]=S2[i-tw-1]+r2; } }
    toneCache = {key, W, H, k, tw, th, v, S1, S2};
    return toneCache;
  };
  FX.sample = (T, x, y) => T.v[FX.clamp(Math.floor(y*T.k),0,T.th-1)*T.tw + FX.clamp(Math.floor(x*T.k),0,T.tw-1)];
  FX.stats = (T, x, y, w, h) => {
    const c = FX.clamp, x0 = c(Math.floor(x*T.k),0,T.tw), y0 = c(Math.floor(y*T.k),0,T.th), x1 = c(Math.ceil((x+w)*T.k),0,T.tw), y1 = c(Math.ceil((y+h)*T.k),0,T.th);
    const n = Math.max(1,(x1-x0)*(y1-y0)), W1 = T.tw+1;
    const s = T.S1[y1*W1+x1]-T.S1[y0*W1+x1]-T.S1[y1*W1+x0]+T.S1[y0*W1+x0];
    const q = T.S2[y1*W1+x1]-T.S2[y0*W1+x1]-T.S2[y1*W1+x0]+T.S2[y0*W1+x0];
    const mean = s/n; return {mean, std: Math.sqrt(Math.max(0, q/n - mean*mean))};
  };

  // ---------- primitives → canvas / SVG (Quadtree, Circuit) ----------
  FX.primResult = (W, H, bg, prims, info) => ({
    W, H, info,
    draw(g, s){
      g.save(); g.setTransform(s,0,0,s,0,0); if(bg){ g.fillStyle = bg; g.fillRect(0,0,W,H); }
      for(const q of prims){
        if(q.t==="path"){ const p2 = new Path2D(q.d); if(q.fill){ g.fillStyle=q.fill; g.fill(p2); } if(q.stroke){ g.strokeStyle=q.stroke; g.lineWidth=q.sw; g.lineCap="round"; g.lineJoin="round"; g.stroke(p2); } continue; }
        g.beginPath();
        if(q.t==="rect"){ if(q.rx>0.01 && g.roundRect) g.roundRect(q.x,q.y,q.w,q.h,q.rx); else g.rect(q.x,q.y,q.w,q.h); }
        else g.arc(q.cx,q.cy,q.r,0,Math.PI*2);
        if(q.fill){ g.fillStyle=q.fill; g.fill(); }
        if(q.stroke){ g.strokeStyle=q.stroke; g.lineWidth=q.sw; g.stroke(); }
      }
      g.restore();
    },
    svg(){
      const f = FX.f2, o = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`]; if(bg) o.push(`<rect width="${W}" height="${H}" fill="${bg}"/>`);
      const paint = q => `fill="${q.fill||"none"}"` + (q.stroke ? ` stroke="${q.stroke}" stroke-width="${f(q.sw)}"` : "");
      for(const q of prims){
        if(q.t==="rect") o.push(`<rect x="${f(q.x)}" y="${f(q.y)}" width="${f(q.w)}" height="${f(q.h)}"${q.rx>0.01?` rx="${f(q.rx)}"`:""} ${paint(q)}/>`);
        else if(q.t==="circle") o.push(`<circle cx="${f(q.cx)}" cy="${f(q.cy)}" r="${f(q.r)}" ${paint(q)}/>`);
        else o.push(`<path d="${q.d}" ${paint(q)}${q.stroke?' stroke-linecap="round" stroke-linejoin="round"':""}/>`);
      }
      o.push("</svg>"); return o.join("\n");
    }
  });

  // ---------- saving files: Claude's download capability when present, a normal browser download otherwise ----------
  let dl; const dlReady = (async () => { try { dl = window.claude && window.claude.use ? await window.claude.use("downloads") : null; } catch(e){ dl = null; } })();
  FX.save = async (filename, data) => {
    await Promise.race([dlReady, new Promise(r => setTimeout(r, 1500))]);
    if(dl){
      try { await dl.save({filename, data}); return "saved"; }
      catch(e){ if(e && e.code==="declined") return "declined"; if(e && e.code==="rate_limited") return "busy"; }
    }
    const blob = data instanceof Blob ? data : new Blob([data], {type: filename.endsWith(".svg") ? "image/svg+xml" : "application/octet-stream"});
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return "saved";
  };
})();

// Shared control groups every effect gets: canvas framing and how the image is read.
(() => {
  const FX = window.FX;
  FX.fmt = {
    pct: v => Math.round(v*100)+"%",
    px: v => v+"px",
    pc: v => v+"%",
    x: v => "×"+(+v).toFixed(2).replace(/\.?0+$/,""),
    deg: v => v+"°",
    n2: v => (+v).toFixed(2),
    n3: v => (+v).toFixed(3),
    int: v => String(Math.round(v)),
  };
  FX.canvasDefs = (d = {}) => [
    {sec:"Canvas", open:true},
    {id:"aspect", type:"select", label:"Aspect ratio", opts:[["image","Match image"],["a","A4 portrait"],["sq","Square 1:1"],["wide","Landscape 16:9"],["story","Portrait 9:16"]], val:d.aspect||"a"},
    {id:"bg", type:"color", label:"Background", val:d.bg||"#ffffff"},
    {id:"width", type:"range", label:"Export width", min:600, max:3600, step:100, val:1200, fmt:FX.fmt.px},
    {id:"margin", type:"range", label:"Image margin", min:0, max:30, step:1, val:d.margin??6, fmt:FX.fmt.pc},
    {id:"offx", type:"range", label:"Offset X", min:-50, max:50, step:1, val:d.offx??0, fmt:FX.fmt.pc},
    {id:"offy", type:"range", label:"Offset Y", min:-50, max:50, step:1, val:0, fmt:FX.fmt.pc},
  ];
  FX.toneDefs = (d = {}) => [
    {sec:"Tone"},
    {id:"autolevel", type:"toggle", label:"Auto contrast", val:true},
    {id:"invert", type:"toggle", label:"Invert", val:false},
    {id:"thr", type:"range", label:"Threshold", min:0, max:0.9, step:0.01, val:d.thr??0.1, fmt:FX.fmt.n2},
    {id:"gamma", type:"range", label:"Contrast", min:0.3, max:3, step:0.05, val:d.gamma??0.9, fmt:FX.fmt.n2},
    {id:"blur", type:"range", label:"Softness", min:0, max:24, step:0.5, val:d.blur??3, fmt:FX.fmt.px},
  ];
})();
