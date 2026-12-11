// Stipple lines: dots, pills, dashes or blocks threaded along lines, sized by the image's darkness.
(() => {
  const FX = window.FX, f = FX.fmt;
  const PALETTES = [
    ["#1c1a22","#5d4fa8","#a88be0","#e79cc6","#f6c4da","#f2b12a"],
    ["#c2123a","#e2416a","#f394ad","#ff8f4a","#ffd36b","#a8d0f2","#5a9fe0","#2160b8","#0f2f66"],
    ["#14213d","#2a6f97","#61a5c2","#a9d6e5","#f4a261","#e76f51"],
    ["#1b1b1b","#3a5a40","#7aa874","#c9d7a5","#f2cc8f","#e07a5f"],
    ["#111111","#444444","#888888","#bbbbbb","#e0e0e0","#ff4d2e"],
    ["#2b0f3a","#7b2cbf","#c77dff","#ff6fb5","#ffd166","#06d6a0"],
  ];
  const ROUND = {pill:1, rect:0, dash:0.35, square:0, mix:0.5};

  const defs = [
    {sec:"Shape", open:true},
    {id:"shape", type:"seg", label:"Shape", opts:[["pill","Pill"],["rect","Block"],["dash","Dash"],["square","Square"],["mix","Mixed"]], val:"pill",
      onSet:(st, v) => { st.round = ROUND[v]; if(v==="rect" && st.wvar<0.3) st.wvar = 0.7; }},
    {id:"dir", type:"select", label:"Line direction", opts:[["v","Vertical"],["h","Horizontal"]], val:"v"},
    {id:"round", type:"range", label:"Corner radius", min:0, max:1, step:0.01, val:1, fmt:f.pct},
    {id:"wvar", type:"range", label:"Width variation", min:0, max:1, step:0.01, val:0, fmt:f.pct},
    ...FX.canvasDefs({bg:"#ffffff"}),
    {sec:"Size & density", open:true},
    {id:"spacing", type:"range", label:"Line spacing", min:5, max:60, step:1, val:20, fmt:f.px},
    {id:"maxs", type:"range", label:"Max size", min:0.2, max:2, step:0.02, val:0.9, fmt:f.pct},
    {id:"mins", type:"range", label:"Min size", min:0.05, max:0.8, step:0.01, val:0.18, fmt:f.pct},
    {id:"density", type:"range", label:"Density", min:0.1, max:1, step:0.01, val:0.85, fmt:f.pct},
    {id:"gap", type:"range", label:"Gap", min:-0.5, max:1.5, step:0.02, val:0.18, fmt:f.n2},
    {id:"pill", type:"range", label:"Stretch chance", min:0, max:1, step:0.01, val:0.28, fmt:f.pct},
    {id:"pilllen", type:"range", label:"Max stretch", min:0.2, max:6, step:0.05, val:1.4, fmt:f.x},
    {id:"jitter", type:"range", label:"Jitter", min:0, max:0.8, step:0.01, val:0.04, fmt:f.n2},
    {id:"stray", type:"range", label:"Stray marks", min:0, max:0.1, step:0.002, val:0.012, fmt:f.n3},
    ...FX.toneDefs({thr:0.12, gamma:0.9, blur:2}),
    {sec:"Colour", open:true},
    {id:"palette", type:"palette", label:"Palette", val:PALETTES[0], palettes:PALETTES},
    {id:"cmode", type:"select", label:"Colour by", opts:[["random","Random"],["tone","Tone"],["mix","Blend"],["pos","Position"]], val:"random"},
    {id:"gdir", type:"select", label:"Gradient", opts:[["y","Top to bottom"],["x","Left to right"],["r","Centre out"]], val:"y", when:st => st.cmode==="pos"},
    {id:"opacity", type:"range", label:"Opacity", min:0.3, max:1, step:0.01, val:0.88, fmt:f.pct},
    {id:"multiply", type:"toggle", label:"Multiply blend", val:true},
    {id:"specks", type:"toggle", label:"Inner specks", val:true},
    {id:"grain", type:"toggle", label:"Grain", val:false},
    {id:"grainst", type:"range", label:"Grain amount", min:0.05, max:1, step:0.01, val:0.45, fmt:f.pct, when:st => st.grain},
    {sec:"Guide lines"},
    {id:"lines", type:"toggle", label:"Show lines", val:true},
    {id:"ticks", type:"toggle", label:"Tick marks", val:true},
    {id:"lw", type:"range", label:"Line weight", min:0.5, max:6, step:0.25, val:2.5, fmt:f.px},
    {id:"lc", type:"color", label:"Line colour", val:"#ebebeb"},
  ];

  const presets = [
    {name:"Beads", desc:"Dots on lines", v:{palette:PALETTES[0], shape:"pill", dir:"v", spacing:20,maxs:0.9,mins:0.18,density:0.85,gap:0.18,pill:0.28,pilllen:1.4,jitter:0.04,stray:0.012,round:1,wvar:0,opacity:0.88,blur:2,thr:0.12,gamma:0.9,lw:2.5,lines:true,ticks:true,specks:true,grain:false,multiply:true,cmode:"random"}},
    {name:"Momentum", desc:"Horizontal dashes", v:{palette:PALETTES[1], shape:"dash", dir:"h", spacing:13,maxs:0.85,mins:0.3,density:0.8,gap:0.6,pill:1,pilllen:3.2,jitter:0,stray:0.01,round:0.3,wvar:0.15,opacity:0.92,blur:10,thr:0.08,gamma:0.8,lw:1,lines:false,ticks:false,specks:false,grain:false,multiply:true,cmode:"pos",gdir:"y"}},
    {name:"Future", desc:"Grainy blocks", v:{palette:PALETTES[0], shape:"rect", dir:"v", spacing:24,maxs:1.05,mins:0.12,density:0.55,gap:0.12,pill:0.85,pilllen:2.4,jitter:0.45,stray:0.02,round:0,wvar:0.85,opacity:0.62,blur:8,thr:0.06,gamma:0.8,grainst:0.5,lw:1,lines:false,ticks:false,specks:false,grain:true,multiply:true,cmode:"tone"}},
    {name:"Dense", desc:"Tight pills", v:{palette:PALETTES[0], shape:"pill", dir:"v", spacing:11,maxs:0.95,mins:0.15,density:0.9,gap:0.25,pill:0.65,pilllen:1.8,jitter:0.02,stray:0.02,round:1,wvar:0.1,opacity:0.85,blur:6,thr:0.04,gamma:0.75,lw:1,lines:true,ticks:false,specks:true,grain:false,multiply:true,cmode:"tone"}},
  ];

  const lum = h => { const n=parseInt(h.slice(1),16); return 0.2126*(n>>16&255)+0.7152*(n>>8&255)+0.0722*(n&255); };
  const MIX = ["pill","rect","dash","square"];
  let noiseC = null, noiseK = "";
  function noise(st){
    const key = st.toFixed(2); if(noiseC && noiseK===key) return noiseC;
    const n = FX.mk(256,256), g = n.getContext("2d"), id = g.createImageData(256,256), r = FX.rng(99);
    for(let i=0;i<id.data.length;i+=4){
      if(r()<0.5){ id.data[i]=id.data[i+1]=id.data[i+2]=20; id.data[i+3]=Math.pow(r(),1.6)*255*st; }
      else { id.data[i]=id.data[i+1]=id.data[i+2]=255; id.data[i+3]=Math.pow(r(),2)*255*st*0.9; }
    }
    g.putImageData(id,0,0); noiseC = n; noiseK = key; return n;
  }
  function rr(g, x, y, w, h, r){
    r = Math.max(0, Math.min(r, w/2, h/2)); g.beginPath();
    if(r<0.01){ g.rect(x,y,w,h); return; }
    g.moveTo(x+r,y); g.arcTo(x+w,y,x+w,y+h,r); g.arcTo(x+w,y+h,x,y+h,r); g.arcTo(x,y+h,x,y,r); g.arcTo(x,y,x+w,y,r); g.closePath();
  }

  function build(p, W, rng){
    const T = FX.tone(p, W), H = T.H, u = W/1200;
    const pal = p.palette.length ? p.palette : ["#000000"], sorted = pal.slice().sort((a,b)=>lum(a)-lum(b));
    const cl = t => Math.min(0.999, Math.max(0, t));
    const pick = (v, cx, cy) => {
      const n = pal.length; if(n===1) return pal[0];
      if(p.cmode==="random") return pal[Math.floor(rng()*n)];
      if(p.cmode==="pos"){ let t = p.gdir==="y" ? cy/H : p.gdir==="x" ? cx/W : Math.min(1, Math.hypot(cx/W-0.5, (cy/H-0.5)*H/W)*1.6); return pal[Math.floor(cl(t + (rng()-0.5)*0.22)*n)]; }
      const t = p.cmode==="tone" ? cl(v*0.8 + 0.1 + (rng()-0.5)*0.75) : cl(rng()<0.5 ? v + (rng()-0.5)*0.5 : rng());
      return sorted[Math.floor((1-t)*n)];
    };
    const sizeFor = (sh, v, S) => {
      const maxW = S*p.maxs, minW = S*p.mins; let thick, len;
      if(sh==="dash"){
        thick = Math.max(u, maxW*0.42*(0.6+0.4*v) * (1 - p.wvar*0.5 + p.wvar*rng()));
        len = Math.max(thick * (1.5 + (rng()<p.pill ? v*rng()*p.pilllen*7 : rng()*2)), minW);
      } else {
        thick = minW + (maxW-minW) * v * (0.55 + 0.45*rng());
        if(p.wvar>0) thick *= (1 - p.wvar*0.75 + p.wvar*1.5*rng());
        thick = Math.max(1.2*u, thick); len = thick;
        if(sh==="rect"){ if(rng() < p.pill) len = thick * (1 + rng()*p.pilllen*2.2) * (0.5+v); len = Math.max(len, thick*0.8); }
        else if(rng() < p.pill*(0.4+0.6*v)) len = thick * (1 + rng()*p.pilllen*1.6);
        if(sh!=="square" && sh!=="rect" && v<0.25 && rng()<p.pill*0.6){ thick*=0.75; len = thick*(1.5+rng()*3); }
      }
      return [thick, len];
    };
    const dots = [], lines = [], S = p.spacing*u, horiz = p.dir==="h";
    const LEN = horiz ? W : H, CROSS = horiz ? H : W, maxW = S*p.maxs;
    for(let c = S/2; c < CROSS; c += S){
      const ticks = [];
      if(p.ticks){ let t = rng()*40*u; while(t<LEN){ ticks.push(t); t += (18 + rng()*70)*u; } }
      lines.push({c, ticks});
      let a = rng()*maxW;
      while(a < LEN){
        const v = FX.sample(T, horiz ? a + maxW*0.5 : c, horiz ? c : a + maxW*0.5);
        const stray = rng() < p.stray;
        if((v>0.01 && rng() < Math.min(1, v*1.15) * p.density) || stray){
          const vv = stray ? 0.15+rng()*0.25 : v;
          const sh = p.shape==="mix" ? MIX[Math.floor(rng()*MIX.length)] : p.shape;
          const [thick, len] = sizeFor(sh, vv, S);
          const cc = c + (rng()-0.5)*p.jitter*S*2;
          const x = horiz ? a : cc - thick/2, y = horiz ? cc - thick/2 : a, w = horiz ? len : thick, h = horiz ? thick : len;
          const col = pick(vv, x+w/2, y+h/2), op = p.opacity * (0.75 + 0.25*rng());
          const r = Math.min(w,h)/2 * (p.shape==="mix" ? ROUND[sh] : p.round);
          const speck = p.specks && Math.min(w,h)>5*u && rng()<0.6 ? {dx:(rng()-0.5)*w*0.4, dy:(rng()-0.5)*h*0.4, r:(0.6+rng()*Math.min(1.6,Math.min(w,h)/u*0.06))*u} : null;
          dots.push({x, y, w, h, r, c:col, op, speck});
          a += len + thick*p.gap + 0.5*u;
        } else a += Math.max(2*u, maxW*0.35);
      }
    }
    const lw = p.lw*u;
    return {
      W, H, info:`${dots.length} shapes`,
      draw(g, s){
        const cw = Math.round(W*s), ch = Math.round(H*s);
        g.save(); g.setTransform(1,0,0,1,0,0); g.globalCompositeOperation="source-over"; g.globalAlpha=1;
        if(!p._nobg){ g.fillStyle = p.bg; g.fillRect(0,0,cw,ch); } g.scale(s,s);
        if(p.lines){
          g.fillStyle = p.lc;
          for(const l of lines) horiz ? g.fillRect(0, l.c-lw/2, W, lw) : g.fillRect(l.c-lw/2, 0, lw, H);
          if(p.ticks){ g.fillStyle = "rgba(90,90,90,.35)"; for(const l of lines) for(const t of l.ticks) horiz ? g.fillRect(t, l.c-0.6*u, 2.5*u, 1.2*u) : g.fillRect(l.c-0.6*u, t, 1.2*u, 2.5*u); }
        }
        g.restore();
        const layer = FX.mk(cw,ch), L = layer.getContext("2d"); L.scale(s,s);
        L.globalCompositeOperation = p.multiply ? "multiply" : "source-over";
        for(const d of dots){ L.globalAlpha = d.op; L.fillStyle = d.c; rr(L, d.x, d.y, d.w, d.h, d.r); L.fill(); }
        if(p.specks){ L.globalCompositeOperation="source-over"; L.fillStyle="#2a1f33"; L.globalAlpha=0.35; for(const d of dots){ if(!d.speck) continue; L.beginPath(); L.arc(d.x+d.w/2+d.speck.dx, d.y+d.h/2+d.speck.dy, d.speck.r, 0, Math.PI*2); L.fill(); } }
        if(p.grain){
          L.setTransform(1,0,0,1,0,0); L.globalAlpha = 1; L.globalCompositeOperation = "source-atop";
          const pat = L.createPattern(noise(p.grainst), "repeat"); pat.setTransform(new DOMMatrix().scale(Math.max(1, s*u*0.9)));
          L.fillStyle = pat; L.fillRect(0,0,cw,ch);
        }
        g.save(); g.setTransform(1,0,0,1,0,0); g.globalCompositeOperation = p.multiply ? "multiply" : "source-over"; g.drawImage(layer,0,0); g.restore();
      },
      svg(){
        const F = FX.f2, o = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`], defs = [];
        if(p.multiply) defs.push(`<style>.d{mix-blend-mode:multiply}</style>`);
        if(p.grain){ const st = p.grainst; defs.push(`<filter id="grain" x="0" y="0" width="100%" height="100%" filterUnits="userSpaceOnUse"><feTurbulence type="fractalNoise" baseFrequency="${F(0.85/u)}" numOctaves="2" seed="4" result="t"/><feColorMatrix in="t" type="matrix" values="0 0 0 0 0.08  0 0 0 0 0.08  0 0 0 0 0.08  ${F(3.2*st)} 0 0 0 ${F(-1.25*st)}" result="dk"/><feColorMatrix in="t" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 ${F(-3*st)} 0 0 ${F(1.2*st)}" result="lt"/><feMerge result="n"><feMergeNode in="dk"/><feMergeNode in="lt"/></feMerge><feComposite in="n" in2="SourceGraphic" operator="in" result="g"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="g"/></feMerge></filter>`); }
        if(defs.length) o.push(`<defs>${defs.join("")}</defs>`);
        if(!p._nobg) o.push(`<rect width="${W}" height="${H}" fill="${p.bg}"/>`);
        if(p.lines){
          o.push(`<g fill="${p.lc}">`); for(const l of lines) o.push(horiz ? `<rect x="0" y="${F(l.c-lw/2)}" width="${W}" height="${F(lw)}"/>` : `<rect x="${F(l.c-lw/2)}" y="0" width="${F(lw)}" height="${H}"/>`); o.push(`</g>`);
          if(p.ticks){ o.push(`<g fill="#5a5a5a" fill-opacity=".35">`); for(const l of lines) for(const t of l.ticks) o.push(horiz ? `<rect x="${F(t)}" y="${F(l.c-0.6*u)}" width="${F(2.5*u)}" height="${F(1.2*u)}"/>` : `<rect x="${F(l.c-0.6*u)}" y="${F(t)}" width="${F(1.2*u)}" height="${F(2.5*u)}"/>`); o.push(`</g>`); }
        }
        o.push(`<g style="isolation:isolate"${p.grain?' filter="url(#grain)"':""}>`);
        for(const d of dots){ const rx = d.r>0.01 ? ` rx="${F(Math.min(d.r,d.w/2,d.h/2))}"` : ""; o.push(`<rect class="d" x="${F(d.x)}" y="${F(d.y)}" width="${F(d.w)}" height="${F(d.h)}"${rx} fill="${d.c}" fill-opacity="${F(d.op)}"/>`); }
        if(p.specks){ o.push(`<g fill="#2a1f33" fill-opacity=".35">`); for(const d of dots){ if(!d.speck) continue; o.push(`<circle cx="${F(d.x+d.w/2+d.speck.dx)}" cy="${F(d.y+d.h/2+d.speck.dy)}" r="${F(d.speck.r)}"/>`); } o.push(`</g>`); }
        o.push(`</g></svg>`); return o.join("\n");
      }
    };
  }

  FX.effects.push({ id:"stipple", name:"Stipple", layerName:"Stipple lines", tag:"Lines", desc:"Dots and dashes threaded along lines", defs, presets, build, seed:1337 });
})();
