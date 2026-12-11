(() => {
  const FX = window.FX, f = FX.fmt, f2 = FX.f2, clamp = FX.clamp;
  // Quadtree: a grid of squares with a mark in each; dark or detailed areas split into smaller squares.
  const defs = [
    {sec:"Grid", open:true},
    {id:"cols", type:"range", label:"Columns", min:3, max:40, step:1, val:10, fmt:f.int},
    {id:"depth", type:"range", label:"Max splits", min:0, max:6, step:1, val:2, fmt:f.int},
    {id:"mode", type:"seg", label:"Split by", opts:[["tone","Tone"],["detail","Edges"],["both","Both"]], val:"tone"},
    {id:"bias", type:"range", label:"Split amount", min:0, max:2, step:0.01, val:1, fmt:f.n2},
    {id:"jitter", type:"range", label:"Randomness", min:0, max:1, step:0.01, val:0.25, fmt:f.pct},
    {id:"frame", type:"range", label:"Frame margin", min:0, max:15, step:0.5, val:3, fmt:f.pc},
    ...FX.canvasDefs({bg:"#0b0b0d"}),
    {sec:"Cells", open:true},
    {id:"lw", type:"range", label:"Line weight", min:0, max:6, step:0.1, val:1.6, fmt:f.px},
    {id:"gap", type:"range", label:"Cell gap", min:0, max:12, step:0.25, val:0, fmt:f.px},
    {id:"radius", type:"range", label:"Corner radius", min:0, max:0.5, step:0.01, val:0, fmt:f.pct},
    {id:"fillcells", type:"toggle", label:"Fill by tone", val:false},
    {sec:"Marks", open:true},
    {id:"mark", type:"seg", label:"Mark", opts:[["dot","Dot"],["ring","Ring"],["cross","Cross"],["square","Square"],["none","None"]], val:"dot"},
    {id:"msize", type:"range", label:"Mark size", min:0.5, max:20, step:0.25, val:3.6, fmt:f.n2},
    {id:"mscale", type:"toggle", label:"Scale with cell", val:false},
    ...FX.toneDefs({thr:0.1, gamma:0.9, blur:4}),
    {sec:"Colour", open:true},
    {id:"lc", type:"color", label:"Lines", val:"#e9e9e9"},
    {id:"mc", type:"color", label:"Marks", val:"#ffffff"},
    {id:"fc", type:"color", label:"Cell fill", val:"#3a3a40", when:st => st.fillcells},
  ];
  const presets = [
    {name:"Mono grid", desc:"White on black", v:{bg:"#0b0b0d",lc:"#e9e9e9",mc:"#ffffff",fc:"#3a3a40",mark:"dot",msize:3.6,mscale:false,lw:1.6,gap:0,radius:0,fillcells:false,cols:10,depth:2,mode:"tone",bias:1,jitter:0.25}},
    {name:"Paper", desc:"Black on white", v:{bg:"#f4f2ee",lc:"#1a1a1a",mc:"#1a1a1a",fc:"#d9d5cc",mark:"dot",msize:3,mscale:false,lw:1.2,gap:0,radius:0,fillcells:false,cols:12,depth:3,mode:"both",bias:1,jitter:0.2}},
    {name:"Blueprint", desc:"Rings, rounded", v:{bg:"#10295a",lc:"#9fbfff",mc:"#ffffff",fc:"#1b3a78",mark:"ring",msize:5,mscale:true,lw:1,gap:3,radius:0.18,fillcells:true,cols:9,depth:3,mode:"tone",bias:1,jitter:0.3}},
    {name:"Tiles", desc:"Filled, no lines", v:{bg:"#111114",lc:"#111114",mc:"#f2e9dc",fc:"#ff5a36",mark:"square",msize:3,mscale:true,lw:0,gap:2,radius:0.08,fillcells:true,cols:11,depth:3,mode:"tone",bias:1.1,jitter:0.15}},
  ];
  function build(p, W, rng){
      const T = FX.tone(p, W), H = T.H, u = W/1000, prims = [];
      const fm = W*p.frame/100, innerW = W-2*fm, S = innerW/p.cols;
      const rows = Math.max(1, Math.floor((H-2*fm)/S + 0.001)), oy = (H - rows*S)/2, ox = fm;
      const lw = p.lw*u, gap = p.gap*u;
      const leaf = (x, y, s, mean) => {
        const gx = x+gap/2, gy = y+gap/2, gs = Math.max(0.5, s-gap);
        const rx = gs*p.radius;
        let fill = null;
        if(p.fillcells){ const a = clamp(mean*1.15, 0, 1); if(a>0.04) fill = FX.mixHex(p.bg, p.fc, a); }
        if(fill || lw>0) prims.push({t:"rect", x:gx+lw/2, y:gy+lw/2, w:gs-lw, h:gs-lw, rx, fill, stroke: lw>0 ? p.lc : null, sw:lw});
        const r = p.mscale ? Math.max(0.6*u, gs*p.msize/100*2.2) : p.msize*u;
        const cx = x+s/2, cy = y+s/2;
        if(p.mark==="dot") prims.push({t:"circle", cx, cy, r, fill:p.mc});
        else if(p.mark==="ring") prims.push({t:"circle", cx, cy, r, fill:null, stroke:p.mc, sw:Math.max(0.6*u, lw*0.8)});
        else if(p.mark==="square") prims.push({t:"rect", x:cx-r, y:cy-r, w:r*2, h:r*2, rx:0, fill:p.mc});
        else if(p.mark==="cross") prims.push({t:"path", d:`M${f2(cx-r)} ${f2(cy)}H${f2(cx+r)}M${f2(cx)} ${f2(cy-r)}V${f2(cy+r)}`, stroke:p.mc, sw:Math.max(0.8*u, lw*0.9)});
      };
      const split = (x, y, s, d) => {
        const st = FX.stats(T, x, y, s, s);
        // darkness: split with a probability that grows with tone, so solid areas still mix cell sizes
        const pTone = Math.pow(clamp(st.mean*p.bias*0.92, 0, 0.97), 1 + d*0.45) * (1 - p.jitter*0.35) + (p.jitter*0.35)*(st.mean>0.05 ? rng() : 0);
        // detail: split where the cell holds an edge
        const tDet = st.std*p.depth*p.bias*4.5 + (rng()-0.5)*p.jitter*2;
        const byTone = rng() < pTone, byDet = tDet > d+0.5;
        const go = p.mode==="tone" ? byTone : p.mode==="detail" ? byDet : (byTone || byDet);
        if(d < p.depth && go && s/2 > 2*u){
          const h2 = s/2;
          split(x,y,h2,d+1); split(x+h2,y,h2,d+1); split(x,y+h2,h2,d+1); split(x+h2,y+h2,h2,d+1);
        } else leaf(x, y, s, st.mean);
      };
      for(let r=0;r<rows;r++) for(let c=0;c<p.cols;c++) split(ox+c*S, oy+r*S, S, 0);
      return FX.primResult(W, H, p._nobg ? null : p.bg, prims, `${prims.filter(q=>q.t==="rect").length} cells`);
    }
  FX.effects.push({ id:"quad", name:"Quadtree", tag:"Grid", desc:"Squares that split where the image is dark", defs, presets, build, seed:2024 });
})();
