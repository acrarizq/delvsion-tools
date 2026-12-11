(() => {
  const FX = window.FX, f = FX.fmt, f2 = FX.f2, clamp = FX.clamp;
  // Circuit: coloured pixels where the image is dark, crossed by rounded arrow routes and circuit traces.
  const defs = [
    {sec:"Pixels", open:true},
    {id:"cell", type:"range", label:"Cell size", min:6, max:48, step:0.5, val:16, fmt:f.px},
    {id:"density", type:"range", label:"Density", min:0.05, max:1, step:0.01, val:0.9, fmt:f.pct},
    {id:"sq", type:"range", label:"Pixel size", min:0.2, max:0.95, step:0.01, val:0.48, fmt:f.pct},
    {id:"outline", type:"range", label:"Outlined cells", min:0, max:1, step:0.01, val:0.4, fmt:f.pct},
    {id:"stray", type:"range", label:"Stray pixels", min:0, max:0.1, step:0.002, val:0.01, fmt:f.n3},
    ...FX.canvasDefs({bg:"#000000"}),
    {sec:"Routes", open:true},
    {id:"routes", type:"range", label:"Routes", min:0, max:40, step:1, val:16, fmt:f.int},
    {id:"rlen", type:"range", label:"Route length", min:0.2, max:2, step:0.05, val:1, fmt:f.x},
    {id:"radius", type:"range", label:"Corner radius", min:0, max:80, step:1, val:26, fmt:f.px},
    {id:"rw", type:"range", label:"Line weight", min:0.4, max:5, step:0.1, val:1.3, fmt:f.px},
    {id:"arrows", type:"range", label:"Arrow spacing", min:20, max:300, step:5, val:90, fmt:f.px},
    {id:"asize", type:"range", label:"Arrow size", min:2, max:14, step:0.5, val:5, fmt:f.px},
    {sec:"Traces"},
    {id:"traces", type:"range", label:"Traces", min:0, max:24, step:1, val:6, fmt:f.int},
    {id:"nodes", type:"range", label:"Nodes", min:0, max:1, step:0.01, val:0.55, fmt:f.pct},
    ...FX.toneDefs({thr:0.1, gamma:0.9, blur:4}),
    {sec:"Colour", open:true},
    {id:"c1", type:"color", label:"Pixel 1", val:"#ffff00"},
    {id:"c2", type:"color", label:"Pixel 2", val:"#00aeef"},
    {id:"c3", type:"color", label:"Pixel 3", val:"#ec008c"},
    {id:"c4", type:"color", label:"Pixel 4", val:"#ffffff"},
    {id:"rc", type:"color", label:"Routes", val:"#ffffff"},
    {id:"tc", type:"color", label:"Traces", val:"#29a9e1"},
  ];
  const presets = [
    {name:"CMYK", desc:"Print primaries", v:{c1:"#ffff00",c2:"#00aeef",c3:"#ec008c",c4:"#ffffff",rc:"#ffffff",tc:"#29a9e1",bg:"#000000",cell:16,sq:0.48,outline:0.4,routes:16,traces:6,radius:26}},
    {name:"Mono", desc:"White on black", v:{c1:"#ffffff",c2:"#bdbdbd",c3:"#7a7a7a",c4:"#ffffff",rc:"#ffffff",tc:"#8a8a8a",bg:"#050505",cell:14,sq:0.5,outline:0.3,routes:14,traces:5,radius:22}},
    {name:"Paper", desc:"Ink on cream", v:{c1:"#1d1d1f",c2:"#e4572e",c3:"#2e86ab",c4:"#1d1d1f",rc:"#1d1d1f",tc:"#2e86ab",bg:"#f3efe6",cell:16,sq:0.5,outline:0.35,routes:12,traces:5,radius:30}},
    {name:"Terminal", desc:"Green phosphor", v:{c1:"#39ff88",c2:"#1fbf62",c3:"#a8ffcf",c4:"#0f7a3e",rc:"#a8ffcf",tc:"#39ff88",bg:"#03100a",cell:12,sq:0.55,outline:0.25,routes:18,traces:8,radius:18}},
  ];
  function build(p, W, rng){
      const T = FX.tone(p, W), H = T.H, u = W/1000, prims = [];
      const C = p.cell*u, cols = Math.ceil(W/C), rows = Math.ceil(H/C), ox = (W - cols*C)/2, oy = (H - rows*C)/2;
      const pal = [p.c1, p.c2, p.c3, p.c4];
      const occ = new Uint8Array(cols*rows);
      // pixels
      const pixels = [], outlines = [];
      for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
        const x = ox+c*C, y = oy+r*C, v = FX.sample(T, x+C/2, y+C/2);
        const on = (v>0.02 && rng() < Math.min(1, v*1.2)*p.density) || rng() < p.stray;
        if(!on) continue;
        occ[r*cols+c] = 1;
        const s = C*p.sq;
        pixels.push({t:"rect", x:x+(C-s)/2, y:y+(C-s)/2, w:s, h:s, rx:0, fill: pal[Math.floor(rng()*4)]});
        if(rng() < p.outline*(0.5+v*0.7)) outlines.push({t:"rect", x:x+0.5*u, y:y+0.5*u, w:C-1*u, h:C-1*u, rx:0, fill:null, stroke:p.rc, sw:Math.max(0.5,0.9*u)});
      }
      prims.push(...pixels, ...outlines);

      // circuit traces (straight, with nodes)
      const tw = Math.max(0.6, 1.1*u);
      for(let i=0;i<p.traces;i++){
        let x = ox + Math.floor(rng()*cols)*C + C/2, y = oy + Math.floor(rng()*rows)*C + C/2;
        let dir = Math.floor(rng()*4);
        const pts = [[x,y]], segs = 2 + Math.floor(rng()*4);
        for(let s=0;s<segs;s++){
          const L = Math.round((3 + rng()*12))*C;
          const dx = [1,0,-1,0][dir], dy = [0,1,0,-1][dir];
          x = clamp(x+dx*L, C/2, W-C/2); y = clamp(y+dy*L, C/2, H-C/2);
          pts.push([x,y]);
          dir = (dir + (rng()<0.5?1:3)) % 4;
        }
        prims.push({t:"path", d: "M"+pts.map(q=>f2(q[0])+" "+f2(q[1])).join("L"), stroke:p.tc, sw:tw});
        // nodes along segments
        for(let s=1;s<pts.length;s++){
          const [ax,ay] = pts[s-1], [bx,by] = pts[s], len = Math.hypot(bx-ax,by-ay), n = Math.floor(len/C);
          for(let k=1;k<n;k++){
            if(rng() > p.nodes*0.35) continue;
            const t = k/n, nx = ax+(bx-ax)*t, ny = ay+(by-ay)*t, kind = rng();
            if(kind<0.55) prims.push({t:"circle", cx:nx, cy:ny, r:1.8*u, fill:p.tc});
            else if(kind<0.85) prims.push({t:"circle", cx:nx, cy:ny, r:3.4*u, fill:p.bg, stroke:p.tc, sw:tw});
            else { // branch stub
              const perp = ax===bx ? [1,0] : [0,1], sgn = rng()<0.5?-1:1, bl = (1+Math.floor(rng()*3))*C;
              const ex = nx+perp[0]*sgn*bl, ey = ny+perp[1]*sgn*bl;
              prims.push({t:"path", d:`M${f2(nx)} ${f2(ny)}L${f2(ex)} ${f2(ey)}`, stroke:p.tc, sw:tw});
              prims.push({t:"circle", cx:ex, cy:ey, r:3*u, fill:p.bg, stroke:p.tc, sw:tw});
            }
          }
        }
        // ends
        for(const e of [pts[0], pts[pts.length-1]]){
          const kind = rng();
          if(kind < p.nodes*0.4){ for(let k=0;k<3;k++) prims.push({t:"circle", cx:e[0], cy:e[1], r:(4+k*4)*u, fill:null, stroke:p.tc, sw:tw}); }
          else if(kind < p.nodes*0.9) prims.push({t:"circle", cx:e[0], cy:e[1], r:(7+rng()*6)*u, fill:p.bg, stroke:p.tc, sw:tw});
          else prims.push({t:"circle", cx:e[0], cy:e[1], r:3*u, fill:p.bg, stroke:p.tc, sw:tw});
        }
      }

      // arrow routes (rounded, orthogonal)
      const rw = Math.max(0.5, p.rw*u), R = p.radius*u, A = p.asize*u;
      for(let i=0;i<p.routes;i++){
        const side = Math.floor(rng()*4);
        let x, y, dir;
        const snap = v => Math.round(v/C)*C + (C/2);
        if(side===0){ x = -10*u; y = snap(rng()*H); dir = 0; }
        else if(side===1){ x = W+10*u; y = snap(rng()*H); dir = 2; }
        else if(side===2){ x = snap(rng()*W); y = -10*u; dir = 1; }
        else { x = snap(rng()*W); y = H+10*u; dir = 3; }
        const pts = [[x,y]], segs = 2 + Math.floor(rng()*5);
        for(let s=0;s<segs;s++){
          const dx = [1,0,-1,0][dir], dy = [0,1,0,-1][dir];
          const L = (s===segs-1 ? 2000 : (120 + rng()*420)*p.rlen)*u;
          x += dx*L; y += dy*L;
          const out = x<-20*u || y<-20*u || x>W+20*u || y>H+20*u;
          if(out){ x = clamp(x, -20*u, W+20*u); y = clamp(y, -20*u, H+20*u); pts.push([x,y]); break; }
          pts.push([x,y]);
          dir = (dir + (rng()<0.5?1:3)) % 4;
        }
        if(pts.length<2) continue;
        // path with rounded corners
        let d = `M${f2(pts[0][0])} ${f2(pts[0][1])}`;
        const straight = [];
        let cur = pts[0];
        for(let k=1;k<pts.length;k++){
          const P = pts[k], N = pts[k+1];
          const inL = Math.hypot(P[0]-cur[0], P[1]-cur[1]);
          if(!N){ d += `L${f2(P[0])} ${f2(P[1])}`; straight.push([cur, P]); break; }
          const outL = Math.hypot(N[0]-P[0], N[1]-P[1]);
          const r = Math.min(R, inL/2, outL/2);
          const ix = (P[0]-cur[0])/(inL||1), iy = (P[1]-cur[1])/(inL||1), nx2 = (N[0]-P[0])/(outL||1), ny2 = (N[1]-P[1])/(outL||1);
          const a = [P[0]-ix*r, P[1]-iy*r], b = [P[0]+nx2*r, P[1]+ny2*r];
          d += `L${f2(a[0])} ${f2(a[1])}Q${f2(P[0])} ${f2(P[1])} ${f2(b[0])} ${f2(b[1])}`;
          straight.push([cur, a]); cur = b;
        }
        prims.push({t:"path", d, stroke:p.rc, sw:rw});
        // arrows in small groups along straight runs
        for(const [s0, s1] of straight){
          const len = Math.hypot(s1[0]-s0[0], s1[1]-s0[1]); if(len < A*4) continue;
          const tx = (s1[0]-s0[0])/len, ty = (s1[1]-s0[1])/len, step = p.arrows*u;
          for(let t = step*(0.4+rng()*0.6); t < len - A*2; t += step*(0.6+rng()*0.8)){
            const g = 1 + (rng()<0.35 ? 1 : 0) + (rng()<0.2 ? 1 : 0);
            for(let k=0;k<g;k++){
              const tt = t + k*A*1.9; if(tt > len-A) break;
              const cx = s0[0]+tx*tt, cy = s0[1]+ty*tt;
              if(cx<0||cy<0||cx>W||cy>H) continue;
              const nx = -ty, ny = tx;
              prims.push({t:"path", d:`M${f2(cx+tx*A)} ${f2(cy+ty*A)}L${f2(cx-tx*A*0.6+nx*A*0.62)} ${f2(cy-ty*A*0.6+ny*A*0.62)}L${f2(cx-tx*A*0.6-nx*A*0.62)} ${f2(cy-ty*A*0.6-ny*A*0.62)}Z`, fill:p.rc});
            }
          }
        }
      }
      return FX.primResult(W, H, p._nobg ? null : p.bg, prims, `${pixels.length} pixels`);
    }
  FX.effects.push({ id:"circuit", name:"Circuit", tag:"Pixels", desc:"Pixels crossed by arrow routes and traces", defs, presets, build, seed:7 });
})();
