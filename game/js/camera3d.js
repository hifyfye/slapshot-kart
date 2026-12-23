"use strict";
/* SLAPSHOT KART module: camera3d.js (classic script, shared global scope, load order matters) */
/* ================================================================
   v6 presentation layer: genuine low-poly 3D on a single Canvas.
   v5 drew the chase view as scaled 2D sprites (billboards) — flat
   trees, flat karts, signs that clipped. v6 replaces that with a
   real polygon pipeline, the same route the Dec-3 champion used:
     world -> camera transform -> near-plane clip -> perspective
     projection -> flat-shaded polygons, painter-sorted by depth.
   Every visible object is a polyhedron with side/top faces and
   per-face lighting: track ribbon with board walls that have
   thickness, kart models (tapered body, wing on struts, cylinder
   wheels, faceted helmet), cone pines, box signs on posts,
   cylinder pucks. No images, no CDN, no network requests.
   Physics/world coordinates are unchanged; top-down view remains
   available (C / view button) and the opening overview uses it.
   ================================================================ */

/* ---------------- colour helpers ---------------- */
function mixHex(a,b,t){
  const pa=parseInt(a.slice(1),16),pb=parseInt(b.slice(1),16);
  const r=Math.round(lerp(pa>>16,pb>>16,t)),g=Math.round(lerp(pa>>8&255,pb>>8&255,t)),bl=Math.round(lerp(pa&255,pb&255,t));
  return "#"+((1<<24)+(r<<16)+(g<<8)+bl).toString(16).slice(1);
}
const shadeCache=new Map();
function shadeHex(hex,f){
  const key=hex+"|"+Math.round(f*24);
  let v=shadeCache.get(key);
  if(v)return v;
  const p=parseInt(hex.slice(1),16);
  const r=clamp(Math.round((p>>16)*f),0,255),g=clamp(Math.round((p>>8&255)*f),0,255),
        b=clamp(Math.round((p&255)*f),0,255);
  v="#"+((1<<24)+(r<<16)+(g<<8)+b).toString(16).slice(1);
  if(shadeCache.size>4000)shadeCache.clear();
  shadeCache.set(key,v);return v;
}

/* ---------------- 3D pipeline ----------------
   World: x/y = ground plane (same as physics), z = up.
   Camera basis: right / up / forward, focal in px.            */
const NEAR=14,FAR=2800;
let camPos=[0,0,100],camR=[0,1,0],camU=[0,0,1],camF=[1,0,0],focalPx=800;
let fogColor="#cfeaff",fogNear=650,fogFar=2100,lightDir=[-.38,-.30,.87];
let renderList=[],polyCount=0;
function setCamera(px,py,pz,tx,ty,tz,focal){
  camPos=[px,py,pz];focalPx=focal;
  const dx=tx-px,dy=ty-py,dz=tz-pz;
  const yaw=Math.atan2(dy,dx),pitch=Math.atan2(-dz,Math.hypot(dx,dy));
  const ca=Math.cos(yaw),sa=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  camF=[ca*cp,sa*cp,-sp];
  camR=[-sa,ca,0];
  camU=[ca*sp,sa*sp,cp];
}
function toCam(p){
  const dx=p[0]-camPos[0],dy=p[1]-camPos[1],dz=p[2]-camPos[2];
  return[dx*camR[0]+dy*camR[1]+dz*camR[2],
         dx*camU[0]+dy*camU[1]+dz*camU[2],
         dx*camF[0]+dy*camF[1]+dz*camF[2]];
}
function projCam(c){
  const s=focalPx/c[2];
  return[W/2+c[0]*s,H/2-c[1]*s];
}
/* Sutherland–Hodgman clip against the near plane, in camera space. */
function clipNear(pts){
  const out=[];
  for(let i=0;i<pts.length;i++){
    const a=pts[i],b=pts[(i+1)%pts.length];
    const ain=a[2]>=NEAR,bin=b[2]>=NEAR;
    if(ain)out.push(a);
    if(ain!==bin){
      const t=(NEAR-a[2])/(b[2]-a[2]);
      out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,NEAR]);
    }
  }
  return out;
}
function worldNormal(pts){
  const a=pts[0],b=pts[1],c=pts[2];
  const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
  const vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
  let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
  const l=Math.hypot(nx,ny,nz)||1;
  return[nx/l,ny/l,nz/l];
}
/* Queue one polygon. opts: alpha, bias (depth nudge, negative =
   drawn later/on top), double (no backface cull), flat (colour is
   final), emissive (skip lighting, keep fog), stroke, lw.       */
function addPoly(pts,color,opts){
  opts=opts||{};
  let cam=pts.map(toCam);
  let minZ=1e9,maxZ=-1e9;
  for(const c of cam){if(c[2]<minZ)minZ=c[2];if(c[2]>maxZ)maxZ=c[2];}
  if(maxZ<NEAR||minZ>FAR)return;
  if(!opts.double){
    /* backface cull: outward normal must face the camera */
    const a=cam[0],b=cam[1],c=cam[2];
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
    const vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
    if(uy*vz-uz*vy===0&&uz*vx-ux*vz===0&&ux*vy-uy*vx===0)return;
    if(ux*vy-uy*vx>=0)return;               // normal z >= 0: facing away
  }
  if(minZ<NEAR){cam=clipNear(cam);if(cam.length<3)return;}
  let depth=0;for(const c of cam)depth+=c[2];depth/=cam.length;
  const scr=cam.map(projCam);
  let minX=1e9,maxX=-1e9,minY=1e9,maxY=-1e9;
  for(const s of scr){
    if(s[0]<minX)minX=s[0];if(s[0]>maxX)maxX=s[0];
    if(s[1]<minY)minY=s[1];if(s[1]>maxY)maxY=s[1];
  }
  if(maxX<-60||minX>W+60||maxY<-60||minY>H+60)return;
  let fill=color;
  if(!opts.flat){
    let f=1;
    if(!opts.emissive){
      const n=worldNormal(pts);
      const d=Math.max(0,n[0]*lightDir[0]+n[1]*lightDir[1]+n[2]*lightDir[2]);
      f=.52+.62*d;
      if(opts.ambient!=null)f=Math.max(f,opts.ambient);
    }
    fill=shadeHex(color,f);
    const fogT=clamp((depth-fogNear)/(fogFar-fogNear),0,1)*.85;
    if(fogT>.02)fill=mixHex(fill,fogColor,fogT);
  }
  renderList.push({depth:depth+(opts.bias||0),scr,fill,
    alpha:opts.alpha==null?1:opts.alpha,stroke:opts.stroke,lw:opts.lw});
  polyCount++;
}
/* Queue a custom draw (text on a sign face, glow, label) at a depth. */
function addDraw(depth,fn){renderList.push({depth,fn});}
function flushRender(){
  renderList.sort((a,b)=>b.depth-a.depth);
  for(const it of renderList){
    if(it.fn){it.fn();continue;}
    ctx.globalAlpha=it.alpha;
    ctx.beginPath();
    it.scr.forEach((s,i)=>i===0?ctx.moveTo(s[0],s[1]):ctx.lineTo(s[0],s[1]));
    ctx.closePath();ctx.fillStyle=it.fill;ctx.fill();
    if(it.stroke){ctx.strokeStyle=it.stroke;ctx.lineWidth=it.lw||1.4;ctx.stroke();}
  }
  ctx.globalAlpha=1;
  renderList.length=0;
  window.__polyCount=polyCount;
}
/* Project a world point for labels/trails; null when behind. */
function projectPt(p){
  const c=toCam(p);
  if(c[2]<NEAR)return null;
  const s=projCam(c);
  return{x:s[0],y:s[1],z:c[2],s:focalPx/c[2]};
}

/* ---------------- geometry builders ----------------
   All builders take world-space axes so the same code serves the
   track (tangent/normal/up) and karts (forward/right/up).       */
function vAdd(a,b){return[a[0]+b[0],a[1]+b[1],a[2]+b[2]];}
function vScale(a,s){return[a[0]*s,a[1]*s,a[2]*s];}
function vComb(o,ax,ay,az,x,y,z){
  return[o[0]+ax[0]*x+ay[0]*y+az[0]*z,
         o[1]+ax[1]*x+ay[1]*y+az[1]*z,
         o[2]+ax[2]*x+ay[2]*y+az[2]*z];
}
/* Oriented box. faceColors: {px,nx,py,ny,pz,nz} or one colour. */
function addBox(o,ax,ay,az,hx,hy,hz,colors,opts){
  const c=(typeof colors==="string")
    ?{px:colors,nx:colors,py:colors,ny:colors,pz:colors,nz:colors}:colors;
  const P=(x,y,z)=>vComb(o,ax,ay,az,x*hx,y*hy,z*hz);
  const F=[
    [c.px,[P(1,-1,-1),P(1,1,-1),P(1,1,1),P(1,-1,1)]],
    [c.nx,[P(-1,1,-1),P(-1,-1,-1),P(-1,-1,1),P(-1,1,1)]],
    [c.py,[P(1,1,-1),P(-1,1,-1),P(-1,1,1),P(1,1,1)]],
    [c.ny,[P(-1,-1,-1),P(1,-1,-1),P(1,-1,1),P(-1,-1,1)]],
    [c.pz,[P(-1,-1,1),P(1,-1,1),P(1,1,1),P(-1,1,1)]],
  ];
  if(!opts||!opts.noBottom)
    F.push([c.nz,[P(-1,1,-1),P(1,1,-1),P(1,-1,-1),P(-1,-1,-1)]]);
  for(const[col,pts]of F)if(col)addPoly(pts,col,opts);
}
/* Tapered hull from cross-sections along local x:
   sections = [{x,hw,z0,z1}] (hw = half width). Closed solid. */
function addHull(o,ax,ay,az,sections,color,opts){
  const ring=s=>[
    vComb(o,ax,ay,az,s.x,-s.hw,s.z0),vComb(o,ax,ay,az,s.x,s.hw,s.z0),
    vComb(o,ax,ay,az,s.x,s.hw,s.z1),vComb(o,ax,ay,az,s.x,-s.hw,s.z1)];
  const rings=sections.map(ring);
  for(let i=0;i<rings.length-1;i++){
    const a=rings[i],b=rings[i+1];
    addPoly([a[0],a[1],b[1],b[0]],color,opts);   // bottom
    addPoly([a[1],a[2],b[2],b[1]],color,opts);   // right side
    addPoly([a[2],a[3],b[3],b[2]],color,opts);   // top
    addPoly([a[3],a[0],b[0],b[3]],color,opts);   // left side
  }
  const f=rings[0],l=rings[rings.length-1];
  addPoly([f[3],f[2],f[1],f[0]],color,opts);     // rear cap
  addPoly([l[0],l[1],l[2],l[3]],color,opts);     // front cap
}
/* Cylinder along an axis. capColor null = open ends. */
function addCylinder(o,axis,radius,len,sides,color,capColor,opts){
  const a=axis;
  const helper=Math.abs(a[2])<.9?[0,0,1]:[1,0,0];
  let u=[a[1]*helper[2]-a[2]*helper[1],a[2]*helper[0]-a[0]*helper[2],a[0]*helper[1]-a[1]*helper[0]];
  const ul=Math.hypot(u[0],u[1],u[2])||1;u=vScale(u,1/ul);
  const v=[a[1]*u[2]-a[2]*u[1],a[2]*u[0]-a[0]*u[2],a[0]*u[1]-a[1]*u[0]];
  const ring=(t)=>{
    const pts=[];
    for(let i=0;i<sides;i++){
      const th=i/sides*TAU,co=Math.cos(th)*radius,si=Math.sin(th)*radius;
      pts.push(vComb(o,u,v,a,co,si,t));
    }
    return pts;
  };
  const r0=ring(-len/2),r1=ring(len/2);
  for(let i=0;i<sides;i++){
    const j=(i+1)%sides;
    addPoly([r0[i],r0[j],r1[j],r1[i]],color,opts);
  }
  if(capColor){
    addPoly(r1,capColor,opts);
    addPoly([...r0].reverse(),capColor,opts);
  }
  return{u,v};
}
/* Cone (pine tiers, flames). base centre o, apex up +z. */
function addCone(o,radius,height,sides,color,opts){
  const apex=[o[0],o[1],o[2]+height];
  const base=[];
  for(let i=0;i<sides;i++){
    const th=i/sides*TAU;
    base.push([o[0]+Math.cos(th)*radius,o[1]+Math.sin(th)*radius,o[2]]);
  }
  for(let i=0;i<sides;i++){
    const j=(i+1)%sides;
    addPoly([base[i],base[j],apex],color,opts);
  }
}
/* Flat disc / annulus sector on the ground (shadows, rings). */
function addDisc(cx,cy,z,radius,sides,color,opts){
  const pts=[];
  for(let i=0;i<sides;i++){
    const th=i/sides*TAU;
    pts.push([cx+Math.cos(th)*radius,cy+Math.sin(th)*radius,z]);
  }
  addPoly(pts,color,Object.assign({double:true},opts));
}

/* ---------------- sky / far background ----------------
   Only the sky, sun/moon and distant mountain ridges are screen-
   space layers; everything inside the circuit is polygon 3D.   */
function drawSky3D(def,yaw){
  const night=!!def.night;
  const horizon=H/2-focalPx*Math.tan(Math.atan2(-camF[2],Math.hypot(camF[0],camF[1])));
  const sg=ctx.createLinearGradient(0,0,0,Math.max(horizon,1));
  if(night){sg.addColorStop(0,"#01040f");sg.addColorStop(.7,"#0a2148");sg.addColorStop(1,"#1d4476");}
  else if(condIdx===2){sg.addColorStop(0,"#2b2a63");sg.addColorStop(.55,"#b3546e");sg.addColorStop(1,"#ffb36b");}
  else if(condIdx===1){sg.addColorStop(0,"#5d84a8");sg.addColorStop(.62,"#a9c8de");sg.addColorStop(1,"#e8f4fb");}
  else{sg.addColorStop(0,"#2e7cc4");sg.addColorStop(.62,"#8fd0f5");sg.addColorStop(1,"#dff3ff");}
  ctx.fillStyle=sg;ctx.fillRect(0,0,W,H);
  const sunX=W*(.72-(((yaw%TAU)+TAU)%TAU)/TAU*.3);
  const sunY=horizon-H*.30;
  if(night){
    const sr=seededRand(99);ctx.fillStyle="rgba(220,240,255,.85)";
    for(let i=0;i<Math.round(90*quality);i++)ctx.fillRect(sr()*W,sr()*Math.max(horizon,1)*.8,2,2);
    ctx.fillStyle="#f4f9ff";ctx.beginPath();ctx.arc(sunX,sunY,24,0,TAU);ctx.fill();
    ctx.fillStyle="#0a2148";ctx.beginPath();ctx.arc(sunX+10,sunY-4,20,0,TAU);ctx.fill();
  }else{
    const gl=ctx.createRadialGradient(sunX,sunY,8,sunX,sunY,150);
    gl.addColorStop(0,"rgba(255,250,210,.95)");gl.addColorStop(.25,"rgba(255,240,170,.5)");
    gl.addColorStop(1,"rgba(255,240,170,0)");
    ctx.fillStyle=gl;ctx.fillRect(sunX-160,0,320,Math.max(horizon,1));
    ctx.fillStyle="#fff8d6";ctx.beginPath();ctx.arc(sunX,sunY,28,0,TAU);ctx.fill();
  }
  /* two muted mountain ridges: irregular peaks, two-tone slopes */
  const ridge=(amp,colLight,colDark,capCol,seed,par)=>{
    const off=yaw*W*par,step=76;
    const hash=n=>{const v=Math.sin(n*127.1+seed*311.7)*43758.5453;return v-Math.floor(v);};
    const x0=Math.floor((off-160)/step)*step;
    for(let wx=x0;wx<off+W+160;wx+=step){
      const idx=Math.round(wx/step);
      const h1=amp*(.45+hash(idx)*.75),h2=amp*(.45+hash(idx+1)*.75);
      const sx=wx-off,peakX=sx+step*(.34+hash(idx+40)*.32);
      const peakY=horizon-Math.max(h1,h2);
      ctx.fillStyle=colLight;ctx.beginPath();
      ctx.moveTo(sx,horizon+4);ctx.lineTo(peakX,peakY);ctx.lineTo(sx+step,horizon+4);
      ctx.closePath();ctx.fill();
      ctx.fillStyle=colDark;ctx.beginPath();
      ctx.moveTo(peakX,peakY);ctx.lineTo(sx+step,horizon+4);
      ctx.lineTo(peakX+step*.18,horizon+4);ctx.closePath();ctx.fill();
      ctx.fillStyle=capCol;ctx.beginPath();
      const cw=step*.13*(h1/amp);
      ctx.moveTo(peakX-cw,peakY+cw*1.15);ctx.lineTo(peakX,peakY);
      ctx.lineTo(peakX+cw,peakY+cw*1.15);ctx.lineTo(peakX,peakY+cw*.62);
      ctx.closePath();ctx.fill();
    }
  };
  ridge(H*.115,night?"#10325c":"#84b6da",night?"#0a2444":"#5d94c2",
        night?"rgba(230,245,255,.7)":"rgba(255,255,255,.88)",3,.42);
  ridge(H*.062,night?"#0a2a4c":"#4a84b4",night?"#061e38":"#336b9c",
        night?"rgba(200,228,255,.45)":"rgba(255,255,255,.7)",11,.62);
}

/* ---------------- track mesh ---------------- */
function samplePt(i,lat,z){
  const sm=track.samples,N=track.N,p=sm[((i%N)+N)%N];
  return[p.x+p.nx*lat,p.y+p.ny*lat,z||0];
}
function halfAt(i){
  const sm=track.samples,N=track.N;
  return sm[((i%N)+N)%N].half||ROAD_HALF;
}
/* Flat ribbon strip between lateral a..b over samples i..i+step. */
function ribbonQuad(i,step,a,b,color,opts){
  if(b<a){const t=a;a=b;b=t;}            // keep the normal pointing up
  addPoly([samplePt(i,a,0),samplePt(i+step,a,0),
           samplePt(i+step,b,0),samplePt(i,b,0)],color,
          Object.assign({double:true},opts));
}
function drawTrackMesh(def){
  const night=!!def.night,N=track.N;
  const roadCol=def.road,roadAlt=mixHex(def.road,"#ffffff",.035);
  const snowCol=night?"#33587f":"#e9f6ff";
  /* ice plain + infield rink markings */
  const b=track.bounds,pad=1100;
  addPoly([[b.minX-pad,b.minY-pad,0],[b.maxX+pad,b.minY-pad,0],
           [b.maxX+pad,b.maxY+pad,0],[b.minX-pad,b.maxY+pad,0]],
          snowCol,{double:true,bias:30});
  const line=(x0,y0,x1,y1,w,col)=>{
    const dx=x1-x0,dy=y1-y0,l=Math.hypot(dx,dy)||1,nx=-dy/l*w/2,ny=dx/l*w/2;
    addPoly([[x0+nx,y0+ny,.6],[x0-nx,y0-ny,.6],[x1-nx,y1-ny,.6],[x1+nx,y1+ny,.6]],
            col,{double:true,flat:true,alpha:.4,bias:24});
  };
  line(0,b.minY+60,0,b.maxY-60,15,"#d63031");
  line((b.maxX-b.minX)*-.33,b.minY+60,(b.maxX-b.minX)*-.33,b.maxY-60,15,"#1e5ac8");
  line((b.maxX-b.minX)*.33,b.minY+60,(b.maxX-b.minX)*.33,b.maxY-60,15,"#1e5ac8");
  const circle=(cx,cy,r,col)=>{
    const seg=28;
    for(let i=0;i<seg;i++){
      const a0=i/seg*TAU,a1=(i+1)/seg*TAU;
      addPoly([[cx+Math.cos(a0)*(r-4),cy+Math.sin(a0)*(r-4),.6],
               [cx+Math.cos(a1)*(r-4),cy+Math.sin(a1)*(r-4),.6],
               [cx+Math.cos(a1)*(r+4),cy+Math.sin(a1)*(r+4),.6],
               [cx+Math.cos(a0)*(r+4),cy+Math.sin(a0)*(r+4),.6]],
              col,{double:true,flat:true,alpha:.45,bias:24});
    }
  };
  circle(0,0,150,"#1e5ac8");
  [[-430,-330],[430,-330],[-430,330],[430,330]].forEach(([x,y])=>circle(x,y,86,"#d63031"));
  /* whole-circuit base mesh (visible across the infield).
     LOD: step grows and detail drops with distance from camera. */
  for(let i=0;i<N;){
    const sp=track.samples[i];
    const segDist=Math.hypot(sp.x-camPos[0],sp.y-camPos[1]);
    const step=segDist<780?(quality<.6?9:6):(segDist<1350?12:24);
    const far=segDist>=980;
    const h0=halfAt(i),h1=halfAt(i+step);
    const alt=Math.floor(i/step)%2===0;
    /* road surface, split at centre so camber shading reads */
    addPoly([samplePt(i,-h0,0),samplePt(i+step,-h1,0),samplePt(i+step,0,0),samplePt(i,0,0)],
            alt?roadCol:roadAlt,{double:true,bias:10});
    addPoly([samplePt(i,0,0),samplePt(i+step,0,0),samplePt(i+step,h1,0),samplePt(i,h0,0)],
            alt?roadAlt:roadCol,{double:true,bias:10});
    for(const side of[-1,1]){
      const hh=side<0?-1:1;
      /* red/white rumble strip */
      if(!far)ribbonQuad(i,step,hh*h0,hh*(h0+15),alt?"#d63031":"#ffffff",{bias:8});
      /* boards: inner wall (ad panels in blocks), top cap, outer wall */
      const wallIn=hh*(h0+16),wallOut=hh*(h0+31);
      const wallIn1=hh*(h1+16),wallOut1=hh*(h1+31);
      const panel=Math.floor(i/72)%4;
      const adCol=panel===0?(side<0?"#0f4a8f":"#8f1d14")
                 :panel===2?(side<0?"#123f74":"#0f4a8f"):"#f4fbff";
      const rev=pts=>side<0?[...pts].reverse():pts;
      addPoly(rev([samplePt(i,wallIn,0),samplePt(i+step,wallIn1,0),
               samplePt(i+step,wallIn1,30),samplePt(i,wallIn,30)]),adCol,{bias:6});
      /* red kick stripe low on the inner wall */
      if(!far)addPoly(rev([samplePt(i,wallIn,7),samplePt(i+step,wallIn1,7),
               samplePt(i+step,wallIn1,16),samplePt(i,wallIn,16)]),"#d63031",{bias:3});
      addPoly(rev([samplePt(i,wallIn,30),samplePt(i+step,wallIn1,30),
               samplePt(i+step,wallOut1,30),samplePt(i,wallOut,30)]),"#dfeefb",{bias:6});
      if(!far)addPoly(rev([samplePt(i,wallOut,30),samplePt(i+step,wallOut1,30),
               samplePt(i+step,wallOut1,0),samplePt(i,wallOut,0)]),
              night?"#274b73":"#bcd9ef",{bias:6});
      /* snow shoulder outside the boards */
      if(!far)ribbonQuad(i,step,wallOut,hh*(h0+120),snowCol,{bias:12});
    }
    i+=step;
  }
  /* near detail overlay ahead of the player, step 3 */
  const me=racers[0],dstep=3;
  for(let o=-36;o<=216;o+=dstep){
    const i=me.idx+o,h0=halfAt(i);
    /* polished racing line */
    ribbonQuad(i,dstep,-h0*.6,h0*.6,"#d2f0ff",
               {flat:true,alpha:night?.07:.09,bias:2});
    /* brake-zone warning band + chevrons (champions' brake markers) */
    if(track.brakeZone&&track.brakeZone[((i%N)+N)%N]){
      ribbonQuad(i,dstep,-h0,h0,"#ffc400",{flat:true,alpha:.16,bias:1});
      if(Math.floor(o/dstep)%6===0){
        const p=track.samples[((i%N)+N)%N];
        const chev=(lat0,lat1,along)=>{
          addPoly([[p.x+p.nx*lat0-p.tx*10,p.y+p.ny*lat0-p.ty*10,.8],
                   [p.x+p.nx*lat1+p.tx*along,p.y+p.ny*lat1+p.ty*along,.8],
                   [p.x+p.nx*lat0+p.tx*10,p.y+p.ny*lat0+p.ty*10,.8]],
                  "#7a4600",{double:true,flat:true,alpha:.4,bias:0});
        };
        chev(-h0*.36,0,16);chev(h0*.36,0,16);
      }
    }
    /* centre dashes */
    if(Math.floor(o/dstep)%4<2)
      ribbonQuad(i,dstep,-5,5,"#ffffff",{flat:true,alpha:.5,bias:1});
    /* start/finish checker */
    if(((i%N)+N)%N<dstep){
      for(let cI=0;cI<8;cI++){
        const f0=-1+cI/4,f1=f0+.25;
        ribbonQuad(i,dstep,h0*f0,h0*f1,cI%2?"#0d1520":"#ffffff",{bias:0});
      }
    }
  }
  drawGantry(def);
}
/* Start gantry: posts + truss beam + banner over the grid. */
function drawGantry(def){
  const p=track.samples[0],h=halfAt(0);
  const T=[p.tx,p.ty,0],Nr=[p.nx,p.ny,0],U=[0,0,1];
  const postLat=h+52,beamZ=128;
  for(const side of[-1,1]){
    const o=[p.x+Nr[0]*postLat*side,p.y+Nr[1]*postLat*side,beamZ/2];
    addBox(o,T,Nr,U,5,5,beamZ/2,side<0?"#0f4a8f":"#8f1d14");
    const cap=[o[0],o[1],beamZ+5];
    addBox(cap,T,Nr,U,11,11,5,"#ffd23e");
  }
  const beamO=[p.x,p.y,beamZ];
  addBox(beamO,T,Nr,U,8,postLat,13,{pz:"#123f74",nz:"#0a2c52",px:"#0f4a8f",
        nx:"#0f4a8f",py:"#123f74",ny:"#123f74"});
  /* banner face toward approaching karts (-tangent side) */
  const bw=postLat*.92;
  const corners=[
    vComb(beamO,T,Nr,U,-8.6,-bw,11),vComb(beamO,T,Nr,U,-8.6,bw,11),
    vComb(beamO,T,Nr,U,-8.6,bw,-11),vComb(beamO,T,Nr,U,-8.6,-bw,-11)];
  addSignText(corners,"SLAPSHOT KART GP","#ffe9a8",44);
}

/* ---------------- signs with perspective text ----------------
   Text is drawn into the projected sign quad with an affine map
   (3 corners), clipped to the quad, and scaled to fit — it can
   never overflow the board or float off it. Hidden when the face
   turns away or gets too small to read.                        */
function addSignText(corners,text,fg,minPx){
  /* corners: TL,TR,BR,BL in world space, on the sign face */
  const cam=corners.map(toCam);
  if(cam.some(c=>c[2]<NEAR))return;
  const scr=cam.map(projCam);
  const wPx=Math.hypot(scr[1][0]-scr[0][0],scr[1][1]-scr[0][1]);
  const hPx=Math.hypot(scr[3][0]-scr[0][0],scr[3][1]-scr[0][1]);
  if(wPx<(minPx||46)||hPx<12)return;
  /* face must point at the camera */
  const n=worldNormal([corners[0],corners[1],corners[3]]);
  const toCamV=[camPos[0]-corners[0][0],camPos[1]-corners[0][1],camPos[2]-corners[0][2]];
  if(n[0]*toCamV[0]+n[1]*toCamV[1]+n[2]*toCamV[2]<=0)return;
  let depth=0;for(const c of cam)depth+=c[2];depth=depth/4-2;
  addDraw(depth,()=>{
    ctx.save();
    ctx.beginPath();
    scr.forEach((s,i)=>i===0?ctx.moveTo(s[0],s[1]):ctx.lineTo(s[0],s[1]));
    ctx.closePath();ctx.clip();
    /* affine map with x measured in quad-heights, so glyphs keep
       their natural proportions on wide boards */
    const ax=(scr[1][0]-scr[0][0]),ay=(scr[1][1]-scr[0][1]);
    const bx=(scr[3][0]-scr[0][0]),by=(scr[3][1]-scr[0][1]);
    const aspect=Math.max(.4,wPx/Math.max(hPx,1));
    ctx.transform(ax/aspect,ay/aspect,bx,by,scr[0][0],scr[0][1]);
    ctx.fillStyle=fg;ctx.textAlign="center";ctx.textBaseline="middle";
    let fs=.58;
    ctx.font="1000 "+fs+"px 'Segoe UI',sans-serif";
    const tw=ctx.measureText(text).width;
    if(tw>aspect*.9)fs*=aspect*.9/tw;
    ctx.font="1000 "+fs+"px 'Segoe UI',sans-serif";
    ctx.fillText(text,aspect/2,.54);
    ctx.restore();
  });
}
/* Box sign on two posts, face toward `faceDir` (unit, ground plane). */
function drawSign(cx,cy,faceDir,w,h,postH,text,bg,fg){
  const F=[faceDir[0],faceDir[1],0];
  const R=[-faceDir[1],faceDir[0],0];
  const U=[0,0,1];
  const centre=[cx,cy,postH+h/2];
  addBox(centre,F,R,U,3.2,w/2,h/2,
         {px:bg,nx:shadeHex(bg,.55),py:shadeHex(bg,.7),ny:shadeHex(bg,.7),
          pz:shadeHex(bg,1.12),nz:shadeHex(bg,.5)});
  /* gold trim frame on the face */
  const faceOff=3.4;
  const fc=vComb(centre,F,R,U,faceOff,0,0);
  const trim=[[-w/2+3,h/2-3],[w/2-3,h/2-3],[w/2-3,-h/2+3],[-w/2+3,-h/2+3]]
    .map(([ry,rz])=>vComb(fc,F,R,U,0,ry,rz));
  const trimCam=trim.map(toCam);
  if(trimCam.every(c=>c[2]>=NEAR)){
    const scr=trimCam.map(projCam);
    let depth=0;for(const c of trimCam)depth+=c[2];depth=depth/4-1.5;
    addDraw(depth,()=>{
      ctx.strokeStyle="#ffd23e";ctx.lineWidth=2;ctx.beginPath();
      scr.forEach((s,i)=>i===0?ctx.moveTo(s[0],s[1]):ctx.lineTo(s[0],s[1]));
      ctx.closePath();ctx.stroke();
    });
  }
  /* TL is +R: R is the viewer's left when facing the sign */
  const corners=[[w/2-7,h/2-5],[-w/2+7,h/2-5],[-w/2+7,-h/2+5],[w/2-7,-h/2+5]]
    .map(([ry,rz])=>vComb(fc,F,R,U,.2,ry,rz));
  addSignText(corners,text,fg,40);
  for(const s of[-1,1]){
    const po=vComb([cx,cy,0],F,R,U,0,s*w*.32,postH/2);
    addBox(po,F,R,U,3,3,postH/2,"#33475e");
  }
  addDisc(cx,cy,.7,w*.42,10,"#0a1c30",{flat:true,alpha:.22,bias:9});
}
function drawSigns(def){
  const N=track.N,sm=track.samples;
  const names=["FACEOFF","RED LINE","BREAKAWAY","THE BOARDS",
               "POWER PLAY","OVERTIME","BLUE LINE","HAT TRICK"];
  names.forEach((nm,k)=>{
    const idx=Math.floor(N*(k+.06)/names.length),q=sm[idx];
    const lat=(q.half||ROAD_HALF)+152;
    const cx=q.x+q.nx*lat,cy=q.y+q.ny*lat;
    const sd=Math.hypot(cx-camPos[0],cy-camPos[1]);
    if(sd>1650||sd<(state==="countdown"?430:245))return;
    /* face the oncoming karts: toward track, tilted up-track */
    let fx=-q.nx-q.tx*.55,fy=-q.ny-q.ty*.55;
    const fl=Math.hypot(fx,fy)||1;fx/=fl;fy/=fl;
    drawSign(cx,cy,[fx,fy],134,38,50,nm,"#0f4a8f","#ffe9a8");
  });
  for(const idx of(track.brakeBoards||[])){
    const q=sm[idx],lat=(q.half||ROAD_HALF)+138;
    const cx=q.x-q.nx*lat,cy=q.y-q.ny*lat;
    const sd2=Math.hypot(cx-camPos[0],cy-camPos[1]);
    if(sd2>1400||sd2<(state==="countdown"?430:235))return;
    let fx=q.nx-q.tx*.55,fy=q.ny-q.ty*.55;
    const fl=Math.hypot(fx,fy)||1;fx/=fl;fy/=fl;
    drawSign(cx,cy,[fx,fy],106,36,44,"▼ BRAKE","#8a5a00","#fff3c4");
  }
}

/* ---------------- scenery objects (all polyhedra) ---------------- */
function drawPine(d,dist,night){
  const s=d.s;
  const sides=dist>620?5:(quality<1?6:7);
  const trunkH=16*s;
  addCylinder([d.x,d.y,trunkH/2],[0,0,1],4.2*s,trunkH,5,"#4a3220",null);
  const tiers=dist>620?[[26,46,8]]:[[28,42,10],[21,37,32],[13,32,53]];
  for(const[r,h,z0]of tiers)
    addCone([d.x,d.y,z0*s],r*s,h*s,sides,night?"#0d3527":"#175c36");
  /* snow cap: small pale cone near the tip */
  addCone([d.x,d.y,(tiers[tiers.length-1][2]+tiers[tiers.length-1][1]-13)*s],
          7.5*s,14*s,sides,night?"#b9d6ea":"#f2faff");
  addDisc(d.x+6*s,d.y+4*s,.7,30*s,9,"#0a1c30",{flat:true,alpha:.18,bias:9});
}
function drawFloodlight(d,dist,night){
  const s=d.s,poleH=150*s;
  addCylinder([d.x,d.y,poleH/2],[0,0,1],4*s,poleH,6,"#33475e",null);
  /* head box aimed at the circuit centre */
  let fx=-d.x,fy=-d.y;const fl=Math.hypot(fx,fy)||1;fx/=fl;fy/=fl;
  const F=[fx,fy,-.28],R=[-fy,fx,0];
  const fLen=Math.hypot(F[0],F[1],F[2]);F[0]/=fLen;F[1]/=fLen;F[2]/=fLen;
  const U=[F[1]*R[2]-F[2]*R[1],F[2]*R[0]-F[0]*R[2],F[0]*R[1]-F[1]*R[0]];
  const head=[d.x,d.y,poleH+8*s];
  addBox(head,F,R,U,5*s,18*s,8*s,
         {px:"#fff6cf",nx:"#33475e",py:"#42586e",ny:"#42586e",pz:"#546b84",nz:"#2b3c4e"},
         {emissive:false});
  if(night||quality>.5){
    const pr=projectPt(head);
    if(pr&&pr.z<1700){
      const rad=Math.min(190,150*s*pr.s);
      addDraw(pr.z+4,()=>{
        ctx.save();ctx.globalCompositeOperation="lighter";
        const g=ctx.createRadialGradient(pr.x,pr.y,2,pr.x,pr.y,rad);
        g.addColorStop(0,night?"rgba(255,240,185,.55)":"rgba(255,244,190,.28)");
        g.addColorStop(1,"rgba(255,244,190,0)");
        ctx.fillStyle=g;ctx.beginPath();ctx.arc(pr.x,pr.y,rad,0,TAU);ctx.fill();
        ctx.restore();
      });
    }
  }
}
function drawGrandstand(idx,side,night){
  const q=track.samples[idx],lat=side*((q.half||ROAD_HALF)+248);
  const cx=q.x+q.nx*lat,cy=q.y+q.ny*lat;
  if(Math.hypot(cx-camPos[0],cy-camPos[1])>1950)return;
  const T=[q.tx,q.ty,0],Nr=[q.nx*side,q.ny*side,0],U=[0,0,1];
  const base=[cx,cy,0];
  /* stepped tiers rising away from the track, crowd on each riser */
  for(let t=0;t<4;t++){
    const top=26+t*22;
    const o=vComb(base,T,Nr,U,0,t*30,top/2);
    addBox(o,T,Nr,U,132,16,top/2,
           {px:night?"#123a66":"#1d5c96",nx:night?"#0d2c52":"#174a7c",
            py:night?"#0d2c52":"#174a7c",ny:night?"#16406e":"#22639f",
            pz:night?"#1a4a7e":"#2a6ea8",nz:"#0a2c52"});
    const faceC=vComb(base,T,Nr,U,0,t*30-17,top-11);
    const corners=[vComb(faceC,T,Nr,U,130*side,0,10),vComb(faceC,T,Nr,U,-130*side,0,10),
                   vComb(faceC,T,Nr,U,-130*side,0,-10),vComb(faceC,T,Nr,U,130*side,0,-10)];
    const cam=corners.map(toCam);
    if(cam.every(c=>c[2]>=NEAR)){
      const scr=cam.map(projCam);
      const wPx=Math.hypot(scr[1][0]-scr[0][0],scr[1][1]-scr[0][1]);
      if(wPx>60){
        let depth=0;for(const c of cam)depth+=c[2];depth=depth/4-2;
        const seed=7+t*13;
        addDraw(depth,()=>{
          ctx.save();ctx.beginPath();
          scr.forEach((s2,i)=>i===0?ctx.moveTo(s2[0],s2[1]):ctx.lineTo(s2[0],s2[1]));
          ctx.closePath();ctx.clip();
          const ax=scr[1][0]-scr[0][0],ay=scr[1][1]-scr[0][1];
          const bx=scr[3][0]-scr[0][0],by=scr[3][1]-scr[0][1];
          ctx.transform(ax,ay,bx,by,scr[0][0],scr[0][1]);
          const cr=seededRand(seed),
                cols=["#ffd23e","#ff5fa2","#35c4ff","#ffffff","#37c978","#ff7a1a"];
          for(let i=0;i<Math.round(130*quality);i++){
            ctx.fillStyle=cols[Math.floor(cr()*cols.length)];
            ctx.globalAlpha=.55+cr()*.45;
            ctx.fillRect(cr()*.985,cr()*.8,.011,.16);
          }
          ctx.restore();ctx.globalAlpha=1;
        });
      }
    }
  }
  /* roof slab on rear posts + banner on its front edge */
  const roofO=vComb(base,T,Nr,U,0,52,128);
  addBox(roofO,T,Nr,U,146,62,5,{pz:"#8f1d14",nz:"#5e130c",px:"#a8261a",
         nx:"#a8261a",py:"#a8261a",ny:"#a8261a"});
  for(const s of[-1,1]){
    const po=vComb(base,T,Nr,U,s*134,104,64);
    addBox(po,T,Nr,U,5,5,64,"#33475e");
  }
  const banC=vComb(base,T,Nr,U,0,-12,114);
  const ban=[vComb(banC,T,Nr,U,132*side,0,12),vComb(banC,T,Nr,U,-132*side,0,12),
             vComb(banC,T,Nr,U,-132*side,0,-12),vComb(banC,T,Nr,U,132*side,0,-12)];
  addPoly(ban,"#0f4a8f",{double:true});
  addSignText(ban,"SLAPSHOT KART GP","#ffe9a8",70);
}
function drawScenery3D(def){
  const night=!!def.night;
  /* grandstands at three points, outside the circuit */
  const b=track.bounds,cx=(b.minX+b.maxX)/2,cy=(b.minY+b.maxY)/2;
  [.16,.5,.84].forEach(f=>{
    const idx=Math.floor(track.N*f),q=track.samples[idx];
    const side=((q.x-cx)*q.nx+(q.y-cy)*q.ny)>=0?1:-1;
    drawGrandstand(idx,side,night);
  });
  /* decor: nearest first, capped; nothing within 165 of the camera
     so a tree can never fill the frame or hide the road */
  const near=[];
  for(const d of decor){
    const dist=Math.hypot(d.x-camPos[0],d.y-camPos[1]);
    if(dist<(state==="countdown"?400:245)||dist>1750)continue;
    near.push([dist,d]);
  }
  near.sort((a,b2)=>a[0]-b2[0]);
  const cap=Math.round(58*quality)+18;
  for(let i=0;i<Math.min(near.length,cap);i++){
    const[dist,d]=near[i];
    if(d.k<.82)drawPine(d,dist,night);else drawFloodlight(d,dist,night);
  }
  drawSigns(def);
}

/* ---------------- kart model (polyhedron, ~90 faces) ----------------
   Local frame: x forward, y right, z up. Roll from steering and
   yaw from drifting rotate the whole model — no sprite tricks. */
function drawKart3D(r,night){
  const camDist=Math.hypot(r.x-camPos[0],r.y-camPos[1]);
  const detail=camDist<(quality<1?430:680);              // far karts skip small parts
  const yawVis=r.ang+(r.drifting?(r.driftDir||1)*.34:(r.steer||0)*.10);
  const roll=clamp((r.steer||0)*.13,-.16,.16)+(r.drifting?(r.driftDir||1)*.07:0);
  const pitchV=(r.boostT>0?-.035:0)+Math.sin(performance.now()/110+r.i*2)*
               clamp(Math.abs(r.speed)/430,0,1)*.008;
  const F=[Math.cos(yawVis),Math.sin(yawVis),0];
  const R0=[-Math.sin(yawVis),Math.cos(yawVis),0];
  const cr=Math.cos(roll),sr=Math.sin(roll);
  const R=[R0[0]*cr,R0[1]*cr,sr];
  const U=[-R0[0]*sr,-R0[1]*sr,cr];
  const cp=Math.cos(pitchV),sp=Math.sin(pitchV);
  const F2=[F[0]*cp+U[0]*sp,F[1]*cp+U[1]*sp,F[2]*cp+U[2]*sp];
  const U2=[-F[0]*sp+U[0]*cp,-F[1]*sp+U[1]*cp,-F[2]*sp+U[2]*cp];
  const O=[r.x,r.y,0];
  const L=(x,y,z)=>vComb(O,F2,R,U2,x,y,z);
  /* ground shadow (flat disc, offset from the light) */
  addDisc(r.x+7,r.y+5,.9,40,12,"#06182e",{flat:true,alpha:.34,bias:5});
  if(r.i===0&&state==="race")
    addDisc(r.x,r.y,1.1,47,20,"#ffb300",{flat:true,alpha:.20,bias:4});
  /* wheels: cylinders, rears bigger; fronts steer with the wheel */
  const wheelRot=(r.prog*8)/16;
  const wheel=(lx,ly,radius,width,steerA)=>{
    const c=L(lx,ly,radius);
    let axis=R;
    if(steerA){
      const ca=Math.cos(steerA),sa=Math.sin(steerA);
      axis=[R[0]*ca+F2[0]*sa,R[1]*ca+F2[1]*sa,R[2]*ca+F2[2]*sa];
    }
    addCylinder(c,axis,radius,width,detail?11:8,"#141c26","#232f3d");
    if(!detail)return;
    /* hub cap + spoke on the outer face, rotating with travel */
    const out=ly>0?1:-1;
    const hubC=vComb(c,axis,R,U2,out*(width/2+.6),0,0);
    addCylinder(hubC,axis,radius*.42,1.6,9,"#d7e9f7","#d7e9f7");
    const spokeO=vComb(c,axis,R,U2,out*(width/2+1.6),0,0);
    const a1=wheelRot+lx;
    const dir1=vComb([0,0,0],F2,R,U2,Math.cos(a1),0,Math.sin(a1));
    addBox(spokeO,dir1,axis,vComb([0,0,0],F2,R,U2,-Math.sin(a1),0,Math.cos(a1)),
           radius*.72,1.1,radius*.16,r.dark);
  };
  const steerA=clamp(r.steer||0,-1,1)*.42;
  wheel(27,-25,13.5,11,steerA);wheel(27,25,13.5,11,steerA);
  wheel(-26,-27,16.5,14,0);wheel(-26,27,16.5,14,0);
  /* chassis: tapered hull, nose wedge, side pods */
  addHull(O,F2,R,U2,[
    {x:-36,hw:24,z0:13,z1:29},{x:-14,hw:27,z0:11,z1:33},
    {x:12,hw:25,z0:11,z1:31},{x:30,hw:17,z0:13,z1:26},
    {x:40,hw:7,z0:15,z1:21}],r.color,{ambient:.78});
  addHull(O,F2,R,U2,[
    {x:14,hw:13,z0:30,z1:34},{x:32,hw:9,z0:25,z1:29},
    {x:41,hw:4,z0:20,z1:23}],"#f4fbff");            // nose stripe panel
  for(const s of[-1,1]){
    const pod=L(-4,s*29,20);
    addBox(pod,F2,R,U2,19,5.5,9,{pz:r.color,py:r.dark,ny:r.dark,
           px:r.dark,nx:r.dark,nz:r.dark});
  }
  /* rear number plate */
  const plate=L(-37.2,0,21);
  addBox(plate,F2,R,U2,1.2,13,10,"#f4fbff");
  const plateCorners=[L(-38.6,-11,29),L(-38.6,11,29),L(-38.6,11,13),L(-38.6,-11,13)];
  addSignText(plateCorners,String(r.i+1),"#0d2138",17);
  /* exhausts + boost flames (cones) */
  for(const s of[-1,1]){
    const ex=L(-38,s*13,15);
    addCylinder(ex,F2,4.6,9,8,"#39485c","#0a0f16");
    if(r.boostT>0){
      const fl=30+Math.sin(performance.now()/26+r.i*3+s)*9;
      const base=L(-42,s*13,15);
      const apex=L(-42-fl,s*13,15);
      const sides=7,ring=[];
      for(let i=0;i<sides;i++){
        const th=i/sides*TAU;
        ring.push(vComb(base,F2,R,U2,0,Math.cos(th)*6.5,Math.sin(th)*6.5));
      }
      for(let i=0;i<sides;i++){
        const j=(i+1)%sides;
        addPoly([ring[i],ring[j],apex],i%2?"#ffd23e":"#ff7a1a",
                {emissive:true,alpha:.88,bias:-3});
      }
    }
  }
  /* seat + driver torso + arms to the wheel */
  const seat=L(-17,0,32);
  addBox(seat,F2,R,U2,5,11.5,13,{pz:"#1d3550",px:"#2a4a6e",nx:"#16283e",
         py:"#1d3550",ny:"#1d3550",nz:"#16283e"});
  addHull(O,F2,R,U2,[
    {x:-15,hw:13,z0:30,z1:47},{x:-6,hw:12,z0:30,z1:50},
    {x:2,hw:9,z0:32,z1:44}],r.color,{ambient:.7});
  for(const s of(detail?[-1,1]:[])){
    const shoulder=L(-8,s*13,45),hand=L(9,s*8,40);
    const mid=[(shoulder[0]+hand[0])/2,(shoulder[1]+hand[1])/2,(shoulder[2]+hand[2])/2];
    const d=[hand[0]-shoulder[0],hand[1]-shoulder[1],hand[2]-shoulder[2]];
    const dl=Math.hypot(d[0],d[1],d[2])||1;
    addCylinder(mid,vScale(d,1/dl),4.4,dl,6,r.dark,r.dark);
  }
  /* steering wheel: torus approximated by a flat ring of boxes */
  const swC=L(11,0,41);
  for(let i=0;i<(detail?8:0);i++){
    const th=(i/8)*TAU+steerA*1.6;
    const p=vComb(swC,F2,R,U2,Math.sin(th)*2.5,Math.cos(th)*10.5,Math.sin(th)*10.5);
    addBox(p,F2,R,U2,1.8,4.4,1.8,"#141a22");
  }
  /* helmet: faceted sphere, white centre stripe, dark visor band */
  const hc=L(-7,0,60),hr=13,lon=detail?11:7,lat=detail?5:4;
  const sph=(la,lo)=>{
    const phi=la/lat*Math.PI,th=lo/lon*TAU;
    return vComb(hc,F2,R,U2,Math.sin(phi)*Math.cos(th)*hr,
                 Math.sin(phi)*Math.sin(th)*hr,Math.cos(phi)*hr);
  };
  for(let la=0;la<lat;la++)for(let lo=0;lo<lon;lo++){
    const phi=(la+.5)/lat*Math.PI,th=(lo+.5)/lon*TAU;
    const lx=Math.sin(phi)*Math.cos(th),ly=Math.sin(phi)*Math.sin(th);
    let col=r.color;
    if(Math.abs(ly)<.19&&lx<.55)col="#ffffff";          // centre stripe
    if(lx>.62&&phi>1.05&&phi<1.85)col="#0a1a2e";        // visor
    addPoly([sph(la,lo),sph(la+1,lo),sph(la+1,lo+1),sph(la,lo+1)],col,{ambient:.72});
  }
  /* hockey stick along the right flank */
  const stickA=L(-12,17,38),stickB=L(26,31,14);
  const sd=[stickB[0]-stickA[0],stickB[1]-stickA[1],stickB[2]-stickA[2]];
  const sdl=Math.hypot(sd[0],sd[1],sd[2])||1;
  addCylinder([(stickA[0]+stickB[0])/2,(stickA[1]+stickB[1])/2,(stickA[2]+stickB[2])/2],
              vScale(sd,1/sdl),2.2,sdl,5,"#a06a30","#a06a30");
  const blade=L(34,32,11);
  addBox(blade,F2,R,U2,11,2.6,4.6,"#141a22");
  /* rear wing: airfoil slab on two struts, endplates (no big text) */
  for(const s of[-1,1]){
    const strut=L(-31,s*14,40);
    addBox(strut,F2,R,U2,3,2.6,11,"#1b2c42");
    const end=L(-33,s*28,52);
    addBox(end,F2,R,U2,9,1.8,8,{py:r.dark,ny:r.dark,pz:r.color,
           px:r.dark,nx:r.dark,nz:r.dark});
  }
  const wing=L(-33,0,53);
  addBox(wing,F2,R,U2,7.5,28,2.2,{pz:r.color,nz:r.dark,px:r.color,
         nx:r.dark,py:r.dark,ny:r.dark},{ambient:.8});
  if(r.spinT>0){
    const pr=projectPt(L(0,0,86));
    if(pr)addDraw(pr.z-4,()=>{
      ctx.font="26px sans-serif";ctx.textAlign="center";
      ctx.fillText("💫",pr.x,pr.y);
    });
  }
  if(night){
    /* headlight pool on the ice ahead */
    const hp=[r.x+Math.cos(r.ang)*170,r.y+Math.sin(r.ang)*170,1.2];
    const pr=projectPt(hp);
    if(pr&&pr.z<1500){
      const rad=Math.min(230,120*pr.s);
      addDraw(pr.z+6,()=>{
        ctx.save();ctx.globalCompositeOperation="lighter";
        const g=ctx.createRadialGradient(pr.x,pr.y,2,pr.x,pr.y,rad);
        g.addColorStop(0,"rgba(255,246,200,.34)");g.addColorStop(1,"rgba(255,246,200,0)");
        ctx.fillStyle=g;ctx.beginPath();
        ctx.ellipse(pr.x,pr.y,rad,rad*.34,0,0,TAU);ctx.fill();ctx.restore();
      });
    }
  }
}

/* ---------------- items (pickups, pads, cracks, pucks) ---------------- */
function drawItems3D(def){
  const night=!!def.night,now=performance.now();
  for(const c of cracks){
    if(Math.hypot(c.x-camPos[0],c.y-camPos[1])>1300)continue;
    addDisc(c.x,c.y,1.0,c.r,10,"#d7f2ff",{flat:true,alpha:.32,bias:3});
    const r2=seededRand(Math.floor(c.seed*997));
    for(let i=0;i<6;i++){
      const a=r2()*TAU;
      const p0=projectPt([c.x,c.y,1.2]);
      const p1=projectPt([c.x+Math.cos(a)*c.r,c.y+Math.sin(a)*c.r,1.2]);
      if(p0&&p1)addDraw(Math.min(p0.z,p1.z)+2,()=>{
        ctx.strokeStyle="rgba(240,252,255,.8)";ctx.lineWidth=1.6;
        ctx.beginPath();ctx.moveTo(p0.x,p0.y);ctx.lineTo(p1.x,p1.y);ctx.stroke();
      });
    }
  }
  for(const pad of pads){
    const dist=Math.hypot(pad.x-camPos[0],pad.y-camPos[1]);
    if(dist>1500||dist<195)continue;      // never fill the frame
    const F=[Math.cos(pad.ang),Math.sin(pad.ang),0];
    const R=[-Math.sin(pad.ang),Math.cos(pad.ang),0];
    const U=[0,0,1],O=[pad.x,pad.y,0];
    const pulse=.8+.2*Math.sin(now/160);
    const quad=[[-34,-46],[34,-46],[34,46],[-34,46]]
      .map(([x,y])=>vComb(O,F,R,U,x,y,1.3));
    addPoly(quad,"#ff8a00",{double:true,emissive:true,alpha:.92*pulse,bias:1});
    const inner=[[-27,-38],[27,-38],[27,38],[-27,38]]
      .map(([x,y])=>vComb(O,F,R,U,x,y,1.7));
    addPoly(inner,"#ffb300",{double:true,emissive:true,alpha:.9*pulse,bias:0});
    for(let i=-1;i<=1;i++){
      const chev=[[i*19-11,-26],[i*19+9,0],[i*19-11,26],[i*19-3,0]]
        .map(([x,y])=>vComb(O,F,R,U,x,y,2.1));
      addPoly(chev,"#ffffff",{double:true,flat:true,alpha:.95,bias:-1});
    }
  }
  for(const pk of pickups){
    if(pk.taken>0)continue;
    const dist=Math.hypot(pk.x-camPos[0],pk.y-camPos[1]);
    if(dist>1500||dist<150)continue;      // near-size cap by culling
    const bob=15+Math.sin(now/280+pk.idx)*3.5;
    /* gold ring flat on the ice */
    const ringR=25+3*Math.sin(now/220+pk.idx),seg=16;
    for(let i=0;i<seg;i++){
      const a0=i/seg*TAU,a1=(i+1)/seg*TAU;
      addPoly([[pk.x+Math.cos(a0)*(ringR-2.6),pk.y+Math.sin(a0)*(ringR-2.6),1.4],
               [pk.x+Math.cos(a1)*(ringR-2.6),pk.y+Math.sin(a1)*(ringR-2.6),1.4],
               [pk.x+Math.cos(a1)*(ringR+2.6),pk.y+Math.sin(a1)*(ringR+2.6),1.4],
               [pk.x+Math.cos(a0)*(ringR+2.6),pk.y+Math.sin(a0)*(ringR+2.6),1.4]],
              "#ffd23e",{double:true,emissive:true,alpha:.95,bias:2});
    }
    addDisc(pk.x,pk.y,1.2,15,10,"#06182e",{flat:true,alpha:.3,bias:3});
    /* the puck itself: a real cylinder */
    addCylinder([pk.x,pk.y,bob],[0,0,1],13,8.5,12,"#232d38","#39485c");
    addCylinder([pk.x,pk.y,bob+4.6],[0,0,1],9,1.4,12,"#0b0f14","#0b0f14");
  }
  for(const p of pucks){
    if(p.trail.length>1){
      const pts=p.trail.map(t=>projectPt([t.x,t.y,20])).filter(Boolean);
      const head=projectPt([p.x,p.y,20]);
      if(head&&pts.length>1)addDraw(head.z+3,()=>{
        ctx.lineCap="round";ctx.lineJoin="round";
        for(let i=1;i<pts.length;i++){
          const t=i/pts.length;
          ctx.strokeStyle=`rgba(40,160,255,${.7*t})`;
          ctx.lineWidth=Math.max(1.2,(3+10*t)*pts[i].s);
          ctx.beginPath();ctx.moveTo(pts[i-1].x,pts[i-1].y);
          ctx.lineTo(pts[i].x,pts[i].y);ctx.stroke();
          ctx.strokeStyle=`rgba(255,255,255,${.85*t})`;
          ctx.lineWidth=Math.max(1,(1.2+3.4*t)*pts[i].s);
          ctx.beginPath();ctx.moveTo(pts[i-1].x,pts[i-1].y);
          ctx.lineTo(pts[i].x,pts[i].y);ctx.stroke();
        }
      });
    }
    addCylinder([p.x,p.y,20],[0,0,1],11,7,10,"#0b0f14","#232d38");
    addDisc(p.x,p.y,1.3,13,10,"#06182e",{flat:true,alpha:.3,bias:3});
  }
  for(const p of particles){
    const pr=projectPt([p.x,p.y,12]);
    if(!pr||pr.z>850||pr.z<80)continue;
    const rad=Math.min(4.6,Math.max(1.1,p.s*pr.s));
    addDraw(pr.z-2,()=>{
      ctx.globalAlpha=clamp(p.life*2.2,0,1);ctx.fillStyle=p.c;
      ctx.beginPath();ctx.arc(pr.x,pr.y,rad,0,TAU);ctx.fill();
      ctx.globalAlpha=1;
    });
  }
}

/* ---------------- chase camera + countdown close-up ---------------- */
function drawChase(dt){
  const def=TRACKS[trackIdx],night=!!def.night,me=racers[0];
  const portrait=H>W;
  const closeup=state==="countdown";
  const speedN=clamp(Math.abs(me.speed)/500,0,1);
  let yaw;
  if(closeup){
    /* Low side-front dolly across the whole grid: rows separate
       diagonally, nobody overlaps, names live in the caption only. */
    const p0=track.samples[0];
    const gridC=[p0.x-p0.tx*170,p0.y-p0.ty*170];
    const t=clamp((3.6-countT)/3.0,0,1),e=t*t*(3-2*t);
    const bb=track.bounds;
    const toCentre=((bb.minX+bb.maxX)/2-p0.x)*p0.nx+((bb.minY+bb.maxY)/2-p0.y)*p0.ny;
    const side=toCentre>=0?1:-1;                 // infield side: clear foreground
    const along=lerp(-170,-62,e)*(portrait?1.15:1);
    const out=lerp(420,472,e)*(portrait?1.28:1);
    const camX=gridC[0]+p0.tx*along+p0.nx*out*side;
    const camY=gridC[1]+p0.ty*along+p0.ny*out*side;
    const focal=portrait?H*.62:H*1.04;
    setCamera(camX,camY,portrait?205:152,gridC[0],gridC[1],16,focal);
    yaw=Math.atan2(gridC[1]-camY,gridC[0]-camX);
  }else{
    if(!cam3.init){cam3.ang=me.ang;cam3.init=true;}
    cam3.ang+=angDiff(me.ang+(me.steer||0)*.06,cam3.ang)*
              (1-Math.exp(-6.0*(dt||.016)));
    yaw=cam3.ang;
    const fx=Math.cos(yaw),fy=Math.sin(yaw);
    const back=(portrait?340:215)+speedN*34;
    const camH=portrait?150:105;
    const lat=(me.steer||0)*-14;
    const camX=me.x-fx*back-fy*lat, camY=me.y-fy*back+fx*lat;
    const look=portrait?210:265;
    const focal=(portrait?H*.66:H*.96)*(1-speedN*.10);  // FOV stretch
    setCamera(camX,camY,camH,me.x+fx*look,me.y+fy*look,portrait?12:20,focal);
  }
  fogColor=night?"#16345e":(condIdx===2?"#e8a37c":condIdx===1?"#dceef8":"#cfeaff");
  fogNear=night?520:700;fogFar=night?1750:2250;
  lightDir=night?[.25,-.2,.95]:[-.38,-.30,.87];
  polyCount=0;
  drawSky3D(def,yaw);
  const shx=(Math.random()-.5)*shake,shy=(Math.random()-.5)*shake;
  ctx.save();ctx.translate(shx,shy);
  drawTrackMesh(def);
  drawScenery3D(def);
  drawItems3D(def);
  for(const r of racers)drawKart3D(r,night);
  /* rival name pills: nearest few only, de-overlapped on screen */
  if(!closeup){
    const labels=[];
    for(const r of racers){
      if(r.i===0)continue;
      const pr=projectPt([r.x,r.y,88]);
      if(!pr||pr.z>820||pr.z<150)continue;
      if(pr.x<30||pr.x>W-30||pr.y<40||pr.y>H-40)continue;
      labels.push({r,pr});
    }
    labels.sort((a,b)=>a.pr.z-b.pr.z);
    const placed=[];
    for(const{r,pr}of labels.slice(0,4)){
      if(placed.some(q=>Math.abs(q.x-pr.x)<86&&Math.abs(q.y-pr.y)<24))continue;
      placed.push(pr);
      const label=r.name+(r.finished?" 🏁":"");
      addDraw(pr.z-6,()=>{
        ctx.font="800 12px 'Segoe UI',sans-serif";ctx.textAlign="center";
        const tw=ctx.measureText(label).width+16;
        ctx.fillStyle="rgba(6,32,60,.78)";
        roundRect(pr.x-tw/2,pr.y-11,tw,20,10);ctx.fill();
        ctx.fillStyle="#eaf6ff";ctx.fillText(label,pr.x,pr.y+3.5);
      });
    }
  }
  flushRender();
  ctx.restore();
  if(closeup){
    /* caption bar: the only place names appear in the close-up */
    ctx.save();
    const barH=portrait?64:58;
    ctx.fillStyle="rgba(4,20,40,.72)";
    ctx.fillRect(0,H-barH-(portrait?96:0),W,barH);
    ctx.textAlign="center";
    ctx.font="1000 "+Math.min(26,W*.05)+"px 'Segoe UI',sans-serif";
    ctx.fillStyle="#ffffff";
    ctx.fillText("YOU  #1   ·   "+racers[1].name+"  #2   ·   "+racers[2].name+"  #3",
                 W/2,H-barH-(portrait?96:0)+26);
    ctx.font="800 "+Math.min(14,W*.03)+"px 'Segoe UI',sans-serif";
    ctx.fillStyle="#ffe9a8";
    ctx.fillText(TRACKS[trackIdx].name+" — 3 LAPS · 8 RACERS · FRONT ROW",
                 W/2,H-barH-(portrait?96:0)+48);
    ctx.restore();
  }
  /* falling snow + speed streaks (screen space) */
  const snowN=Math.round((condIdx===1?170:(night?60:38))*quality);
  const sr=seededRand(Math.floor(performance.now()/50));
  ctx.fillStyle=night?"rgba(220,240,255,.8)":"rgba(255,255,255,.85)";
  for(let i=0;i<snowN;i++){
    const x=(sr()*W+performance.now()*(condIdx===1?.06:.012))%W,
          y=(sr()*H+performance.now()*(0.02+sr()*(condIdx===1?.11:.05)))%H;
    ctx.globalAlpha=.25+sr()*.6;
    ctx.beginPath();ctx.arc(x,y,1+sr()*2.2,0,TAU);ctx.fill();
  }
  ctx.globalAlpha=1;
  if(state==="race"&&speedN>.55){
    const inten=(speedN-.55)/.45,lr=seededRand(Math.floor(performance.now()/80));
    ctx.lineCap="round";
    for(let i=0;i<Math.round(18*quality);i++){
      const side=lr()<.5?0:1,yy=lr()*H,len=(60+lr()*150)*inten;
      const xx=side?W-lr()*W*.09:lr()*W*.09;
      ctx.strokeStyle=`rgba(255,255,255,${.10+.3*inten*lr()})`;
      ctx.lineWidth=2+lr()*3;
      ctx.beginPath();ctx.moveTo(xx,yy);
      ctx.lineTo(xx+(side?-len:len),yy+(yy-H/2)*.08);ctx.stroke();
    }
  }
  const vg=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*.46,W/2,H/2,Math.max(W,H)*.82);
  vg.addColorStop(0,"rgba(0,0,0,0)");
  vg.addColorStop(1,night?"rgba(1,5,18,.55)":"rgba(2,10,24,.34)");
  ctx.fillStyle=vg;ctx.fillRect(0,0,W,H);
}
/* Opening cinematic: whole-track overview -> dive to the grid.
   Countdown then plays in the 3D grid close-up (see drawChase). */
function drawIntro(){
  const def=TRACKS[trackIdx],b=track.bounds,me=racers[0];
  const fitZoom=Math.min(W/(b.maxX-b.minX+620),H/(b.maxY-b.minY+620));
  const cx=(b.minX+b.maxX)/2,cy=(b.minY+b.maxY)/2;
  const t=introT;
  let zoom,px,py;
  if(t<1.35){
    const k=t/1.35;zoom=fitZoom*(1+k*.16);px=cx;py=cy;
  }else{
    const k=clamp((t-1.35)/(INTRO_LEN-1.35),0,1),e=k*k*(3-2*k);
    zoom=lerp(fitZoom*1.16,baseZoom()*1.35,e);
    px=lerp(cx,me.x,e);py=lerp(cy,me.y,e);
  }
  cam.x=px;cam.y=py;cam.zoom=zoom;
  drawWorld();
  const sp=track.samples[0];
  const gx=W/2+(sp.x-px)*zoom,gy=H/2+(sp.y-py)*zoom;
  const pulse=1+Math.sin(performance.now()/180)*.18;
  ctx.strokeStyle="#ffd23e";ctx.lineWidth=3.4;
  ctx.shadowColor="rgba(255,190,0,.95)";ctx.shadowBlur=14;
  ctx.beginPath();ctx.arc(gx,gy,26*pulse,0,TAU);ctx.stroke();ctx.shadowBlur=0;
  ctx.fillStyle="#ffd23e";ctx.font="1000 15px 'Segoe UI',sans-serif";ctx.textAlign="center";
  ctx.fillText("🏁 GRID",gx,gy-38*pulse);
  /* title card on a backing band so track art never eats the text */
  const fade=t<.35?t/.35:(t>INTRO_LEN-.45?clamp((INTRO_LEN-t)/.45,0,1):1);
  ctx.save();ctx.globalAlpha=fade;
  ctx.fillStyle="rgba(4,20,40,.66)";
  ctx.fillRect(0,H-118,W,118);
  ctx.textAlign="center";
  ctx.font="1000 "+Math.min(52,W*.07)+"px 'Segoe UI',sans-serif";
  ctx.fillStyle="#ffffff";
  ctx.fillText(def.name,W/2,H-62);
  ctx.font="800 "+Math.min(16,W*.028)+"px 'Segoe UI',sans-serif";
  ctx.fillStyle="#ffe9a8";
  ctx.fillText("3 LAPS · 8 RACERS · "+def.meta,W/2,H-32);
  ctx.restore();
  if(t>INTRO_LEN-.55&&viewMode==="chase"){
    ctx.save();ctx.globalAlpha=clamp((t-(INTRO_LEN-.55))/.55,0,1);
    const keep=state;state="countdown";drawChase(.016);state=keep;
    ctx.restore();
  }
}
function drawScene(dt){
  if(state==="menu"||viewMode==="top"){drawWorld();return;}
  if(state==="intro"){drawIntro();return;}
  drawChase(dt);
}
