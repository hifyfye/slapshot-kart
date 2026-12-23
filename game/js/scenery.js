"use strict";
/* SLAPSHOT KART module: scenery.js (classic script, shared global scope, load order matters) */
/* ---------------- Scenery ---------------- */
let decor=[],cracks=[];
function seededRand(seed){let s=seed;return()=>{s=(s*16807)%2147483647;return(s-1)/2147483646;};}
function buildDecor(){
  decor=[];cracks=[];
  const rnd=seededRand(1234+trackIdx*777),b=track.bounds;
  for(let i=0;i<340;i++){
    const x=lerp(b.minX-520,b.maxX+520,rnd()),y=lerp(b.minY-520,b.maxY+520,rnd());
    const k=rnd(),clear=k<.82?218:165;   // pines well back from the boards
    let ok=true;
    for(let j=0;j<track.N;j+=10){const p=track.samples[j];
      if((p.x-x)**2+(p.y-y)**2<((p.half||ROAD_HALF)+clear)**2){ok=false;break;}}
    if(ok)decor.push({x,y,s:.65+rnd()*.8,k});
  }
  for(let i=0;i<9;i++){
    const idx=Math.floor(track.N*(i+.37)/9),p=track.samples[idx];
    const off=(rnd()*2-1)*(p.half*.4);
    cracks.push({x:p.x+p.nx*off,y:p.y+p.ny*off,r:44+rnd()*30,seed:rnd()*100});
  }
}
function drawWorld(){
  const def=TRACKS[trackIdx];
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,def.sky[1]);g.addColorStop(1,def.sky[0]);
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
  ctx.save();
  const shx=(Math.random()-.5)*shake,shy=(Math.random()-.5)*shake;
  ctx.translate(W/2+shx,H/2+shy);ctx.scale(cam.zoom,cam.zoom);ctx.translate(-cam.x,-cam.y);
  const b=track.bounds,pad=560;
  /* ice sheet */
  const night=!!def.night;
  const ig=ctx.createRadialGradient(0,0,200,0,0,1500);
  if(night){ig.addColorStop(0,"#33587f");ig.addColorStop(.55,def.ice);ig.addColorStop(1,"#0a1f3d");}
  else{ig.addColorStop(0,"#e6f5ff");ig.addColorStop(.6,def.ice);ig.addColorStop(1,"#7fb6dd");}
  ctx.fillStyle=ig;
  roundRect(b.minX-pad,b.minY-pad,(b.maxX-b.minX)+pad*2,(b.maxY-b.minY)+pad*2,90);ctx.fill();
  /* hockey rink markings in the infield */
  ctx.strokeStyle="rgba(214,48,49,.5)";ctx.lineWidth=14;
  ctx.beginPath();ctx.moveTo(0,b.minY+40);ctx.lineTo(0,b.maxY-40);ctx.stroke();
  ctx.strokeStyle="rgba(30,90,200,.45)";
  [-.33,.33].forEach(f=>{const x=(b.maxX-b.minX)*f;
    ctx.beginPath();ctx.moveTo(x,b.minY+40);ctx.lineTo(x,b.maxY-40);ctx.stroke();});
  ctx.strokeStyle="rgba(30,90,200,.55)";ctx.lineWidth=7;
  ctx.beginPath();ctx.arc(0,0,150,0,TAU);ctx.stroke();
  ctx.fillStyle="rgba(214,48,49,.55)";ctx.beginPath();ctx.arc(0,0,20,0,TAU);ctx.fill();
  ctx.font="1000 64px 'Segoe UI',sans-serif";ctx.textAlign="center";
  ctx.fillStyle=night?"rgba(160,210,255,.20)":"rgba(11,77,143,.30)";
  ctx.fillText("SLAPSHOT",0,-24);ctx.fillText("KART GP",0,44);
  [[-430,-330],[430,-330],[-430,330],[430,330]].forEach(([x,y])=>{
    ctx.strokeStyle="rgba(214,48,49,.45)";ctx.lineWidth=6;
    ctx.beginPath();ctx.arc(x,y,86,0,TAU);ctx.stroke();
    ctx.fillStyle="rgba(214,48,49,.5)";ctx.beginPath();ctx.arc(x,y,13,0,TAU);ctx.fill();});
  /* snow sparkle */
  ctx.fillStyle=night?"rgba(200,230,255,.5)":"rgba(255,255,255,.75)";
  const rnd=seededRand(42);
  for(let i=0;i<420;i++){
    const x=lerp(b.minX-pad,b.maxX+pad,rnd()),y=lerp(b.minY-pad,b.maxY+pad,rnd());
    ctx.fillRect(x,y,3,3);
  }
  /* pine trees + floodlights */
  for(const d of decor){
    if(d.k<.82){ /* pine */
      ctx.fillStyle="rgba(0,0,0,.18)";ellipse(d.x+10*d.s,d.y+16*d.s,30*d.s,11*d.s);
      ctx.fillStyle=night?"#0a2c20":"#14532d";
      for(let t=0;t<3;t++){const w=(44-t*11)*d.s,yy=d.y+(16-t*24)*d.s;
        ctx.beginPath();ctx.moveTo(d.x-w/2,yy);ctx.lineTo(d.x+w/2,yy);ctx.lineTo(d.x,yy-40*d.s);ctx.closePath();ctx.fill();}
      ctx.fillStyle=night?"rgba(190,220,245,.55)":"rgba(255,255,255,.85)";
      ctx.beginPath();ctx.moveTo(d.x-9*d.s,d.y-58*d.s);ctx.lineTo(d.x+9*d.s,d.y-58*d.s);ctx.lineTo(d.x,d.y-78*d.s);ctx.closePath();ctx.fill();
    }else{ /* floodlight */
      const lr=(night?300:150)*d.s;
      const lg=ctx.createRadialGradient(d.x,d.y-70*d.s,4,d.x,d.y-70*d.s,lr);
      lg.addColorStop(0,night?"rgba(255,240,185,.85)":"rgba(255,244,190,.5)");
      lg.addColorStop(.45,night?"rgba(255,236,170,.32)":"rgba(255,244,190,.16)");
      lg.addColorStop(1,"rgba(255,244,190,0)");
      ctx.fillStyle=lg;ctx.beginPath();ctx.arc(d.x,d.y-70*d.s,lr,0,TAU);ctx.fill();
      ctx.strokeStyle="#33475e";ctx.lineWidth=7*d.s;
      ctx.beginPath();ctx.moveTo(d.x,d.y+24*d.s);ctx.lineTo(d.x,d.y-64*d.s);ctx.stroke();
      ctx.fillStyle="#fff6cf";roundRect(d.x-24*d.s,d.y-86*d.s,48*d.s,26*d.s,6);ctx.fill();
    }
  }
  drawRoad(def);
  /* cracked ice */
  for(const c of cracks){
    ctx.fillStyle="rgba(210,240,255,.35)";ctx.beginPath();ctx.arc(c.x,c.y,c.r,0,TAU);ctx.fill();
    ctx.strokeStyle="rgba(240,252,255,.85)";ctx.lineWidth=2.4;
    const r2=seededRand(Math.floor(c.seed*997));
    for(let i=0;i<7;i++){const a=r2()*TAU;
      ctx.beginPath();ctx.moveTo(c.x,c.y);
      ctx.lineTo(c.x+Math.cos(a)*c.r*.55,c.y+Math.sin(a)*c.r*.55);
      ctx.lineTo(c.x+Math.cos(a+.5)*c.r,c.y+Math.sin(a+.5)*c.r);ctx.stroke();}
  }
  /* boost pads */
  for(const pad of pads){
    ctx.save();ctx.translate(pad.x,pad.y);ctx.rotate(pad.ang);
    const pulse=.82+.18*Math.sin(performance.now()/160);
    ctx.shadowColor="rgba(255,150,0,.9)";ctx.shadowBlur=18*pulse;
    const pg=ctx.createLinearGradient(-34,0,34,0);
    pg.addColorStop(0,"#ff5f00");pg.addColorStop(.5,"#ffb300");pg.addColorStop(1,"#ff5f00");
    ctx.fillStyle=pg;ctx.globalAlpha=pulse;
    roundRect(-36,-48,72,96,13);ctx.fill();
    ctx.globalAlpha=1;ctx.shadowBlur=0;
    ctx.strokeStyle="#fff7d6";ctx.lineWidth=4;roundRect(-36,-48,72,96,13);ctx.stroke();
    ctx.lineCap="round";ctx.lineJoin="round";
    for(let i=-1;i<=1;i++){
      ctx.strokeStyle="rgba(90,40,0,.85)";ctx.lineWidth=11;ctx.beginPath();
      ctx.moveTo(-15+i*17,-28);ctx.lineTo(3+i*17,0);ctx.lineTo(-15+i*17,28);ctx.stroke();
      ctx.strokeStyle="#ffffff";ctx.lineWidth=7;ctx.beginPath();
      ctx.moveTo(-15+i*17,-28);ctx.lineTo(3+i*17,0);ctx.lineTo(-15+i*17,28);ctx.stroke();}
    ctx.fillStyle="#5a2800";ctx.font="1000 12px 'Segoe UI',sans-serif";ctx.textAlign="center";
    ctx.fillText("BOOST",0,43);
    ctx.restore();
  }
  /* puck pickups */
  for(const pk of pickups){
    if(pk.taken>0)continue;
    const bob=Math.sin(performance.now()/280+pk.idx)*4;
    const ring=26+4*Math.sin(performance.now()/220+pk.idx);
    ctx.strokeStyle="rgba(255,210,62,.95)";ctx.lineWidth=4;
    ctx.shadowColor="rgba(255,190,0,.95)";ctx.shadowBlur=14;
    ctx.beginPath();ctx.arc(pk.x,pk.y+bob,ring,0,TAU);ctx.stroke();
    ctx.shadowBlur=0;
    ctx.fillStyle="rgba(0,0,0,.35)";ellipse(pk.x,pk.y+18,21,7);
    /* puck body: black cylinder with a lit top face */
    ctx.fillStyle="#05080c";ctx.beginPath();ctx.arc(pk.x,pk.y+bob+4,19,0,TAU);ctx.fill();
    ctx.fillStyle="#232d38";ctx.beginPath();ctx.arc(pk.x,pk.y+bob,19,0,TAU);ctx.fill();
    ctx.strokeStyle="#e8f4ff";ctx.lineWidth=2.6;ctx.stroke();
    ctx.fillStyle="#0b0f14";ctx.beginPath();ctx.arc(pk.x,pk.y+bob,13.5,0,TAU);ctx.fill();
    ctx.strokeStyle="rgba(255,255,255,.9)";ctx.lineWidth=3;ctx.lineCap="round";
    ctx.beginPath();ctx.arc(pk.x,pk.y+bob,9,-2.4,-1.2);ctx.stroke();
  }
  /* particles under karts */
  for(const p of particles){ctx.globalAlpha=clamp(p.life*2.2,0,1);
    ctx.fillStyle=p.c;ctx.beginPath();ctx.arc(p.x,p.y,p.s,0,TAU);ctx.fill();}
  ctx.globalAlpha=1;
  /* flying pucks */
  for(const p of pucks){
    if(p.trail.length>1){ctx.lineCap="round";ctx.lineJoin="round";
      for(let i=1;i<p.trail.length;i++){const t=i/p.trail.length;
        ctx.strokeStyle=`rgba(40,160,255,${.75*t})`;ctx.lineWidth=4+13*t;
        ctx.beginPath();ctx.moveTo(p.trail[i-1].x,p.trail[i-1].y);
        ctx.lineTo(p.trail[i].x,p.trail[i].y);ctx.stroke();}
      for(let i=1;i<p.trail.length;i++){const t=i/p.trail.length;
        ctx.strokeStyle=`rgba(255,255,255,${.85*t})`;ctx.lineWidth=1.5+4*t;
        ctx.beginPath();ctx.moveTo(p.trail[i-1].x,p.trail[i-1].y);
        ctx.lineTo(p.trail[i].x,p.trail[i].y);ctx.stroke();}}
    ctx.fillStyle="rgba(0,0,0,.3)";ellipse(p.x+4,p.y+9,15,6);
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.spin);
    ctx.fillStyle="#0b0f14";ctx.beginPath();ctx.arc(0,0,14,0,TAU);ctx.fill();
    ctx.strokeStyle="#ffd23e";ctx.lineWidth=3.4;ctx.stroke();
    ctx.strokeStyle="#fff";ctx.lineWidth=3;
    ctx.beginPath();ctx.moveTo(-9,0);ctx.lineTo(9,0);ctx.stroke();ctx.restore();
  }
  /* karts, player last (on top) */
  const drawOrder=[...racers].sort((a,b)=>(a.i===0)-(b.i===0));
  for(const r of drawOrder)drawKart(r);
  ctx.restore();
  /* speed lines at the frame edges, scaled by player speed */
  const spd=racers.length?Math.abs(racers[0].speed):0;
  if(state!=="menu"&&spd>250){
    const inten=clamp((spd-250)/260,0,1),srnd=seededRand(Math.floor(performance.now()/90));
    ctx.lineCap="round";
    for(let i=0;i<22;i++){
      const side=srnd()<.5?0:1,yy=srnd()*H,len=(50+srnd()*120)*inten;
      const xx=side?W-srnd()*W*.10:srnd()*W*.10;
      const a=.12+.26*inten*srnd();
      ctx.strokeStyle=`rgba(18,84,160,${a})`;ctx.lineWidth=3.5+srnd()*3;
      ctx.beginPath();ctx.moveTo(xx,yy);
      ctx.lineTo(xx+(side?-len:len),yy+(yy-H/2)*.06);ctx.stroke();
      ctx.strokeStyle=`rgba(255,255,255,${a})`;ctx.lineWidth=1.6;
      ctx.beginPath();ctx.moveTo(xx,yy-3);
      ctx.lineTo(xx+(side?-len:len),yy-3+(yy-H/2)*.06);ctx.stroke();}
  }
  /* vignette (deeper at night) */
  const vg=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*.42,W/2,H/2,Math.max(W,H)*.78);
  vg.addColorStop(0,"rgba(0,0,0,0)");
  vg.addColorStop(1,night?"rgba(1,5,18,.62)":"rgba(2,10,24,.42)");
  ctx.fillStyle=vg;ctx.fillRect(0,0,W,H);
}
function roundRect(x,y,w,h,r){ctx.beginPath();
  ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
function ellipse(x,y,rx,ry){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);ctx.fill();}
function ribbonPath(extra){
  const sm=track.samples,N=track.N;
  ctx.beginPath();
  for(let i=0;i<N;i+=2){const p=sm[i],w=(p.half||ROAD_HALF)+extra;
    const x=p.x+p.nx*w,y=p.y+p.ny*w;i===0?ctx.moveTo(x,y):ctx.lineTo(x,y);}
  for(let i=N-2;i>=0;i-=2){const p=sm[i],w=(p.half||ROAD_HALF)+extra;
    ctx.lineTo(p.x-p.nx*w,p.y-p.ny*w);}
  ctx.closePath();
}
function drawRoad(def){
  ctx.lineJoin="round";ctx.lineCap="round";
  ribbonPath(30);ctx.fillStyle="rgba(6,30,56,.35)";ctx.fill();
  ribbonPath(19);ctx.fillStyle="#f4fbff";ctx.fill();          // boards
  ribbonPath(12);ctx.fillStyle="#d63031";ctx.fill();          // red stripe
  ribbonPath(6);ctx.fillStyle="#f4fbff";ctx.fill();
  ribbonPath(0);ctx.fillStyle=def.road;ctx.fill();            // ice asphalt
  ribbonPath(-34);ctx.fillStyle="rgba(190,228,255,.30)";ctx.fill(); // polished line
  ctx.beginPath();
  const sm=track.samples;
  ctx.moveTo(sm[0].x,sm[0].y);
  for(let i=2;i<track.N;i+=2)ctx.lineTo(sm[i].x,sm[i].y);
  ctx.closePath();
  ctx.strokeStyle="rgba(255,255,255,.55)";ctx.lineWidth=5;
  ctx.setLineDash([34,40]);ctx.stroke();ctx.setLineDash([]);
  /* start / finish checker + gantry line */
  const p=track.samples[0],a=Math.atan2(p.ty,p.tx),half0=p.half||ROAD_HALF;
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(a);
  const sq=half0*2/8;
  for(let rI=0;rI<2;rI++)for(let cI=0;cI<8;cI++){
    ctx.fillStyle=(rI+cI)%2?"#0d1520":"#ffffff";
    ctx.fillRect(-sq/2+rI*sq/1.6,-half0+cI*sq,sq/1.6,sq);}
  ctx.restore();
  /* corner name boards */
  ctx.font="900 21px 'Segoe UI',sans-serif";ctx.textAlign="center";
  const names=["FACEOFF","RED LINE","BREAKAWAY","THE BOARDS","POWER PLAY","OVERTIME","BLUE LINE","HAT TRICK"];
  names.forEach((nm,k)=>{
    const idx=Math.floor(track.N*(k+.06)/names.length),q=track.samples[idx];
    const bx=q.x+q.nx*((q.half||ROAD_HALF)+64),by=q.y+q.ny*((q.half||ROAD_HALF)+64);
    ctx.save();ctx.translate(bx,by);
    ctx.fillStyle="rgba(6,32,60,.92)";roundRect(-86,-19,172,38,9);ctx.fill();
    ctx.strokeStyle="#ffd23e";ctx.lineWidth=2.4;ctx.stroke();
    ctx.fillStyle="#ffe9a8";ctx.fillText(nm,0,7);ctx.restore();
  });
}
function drawKart(r){
  ctx.save();ctx.translate(r.x,r.y);
  ctx.fillStyle="rgba(0,0,0,.30)";ellipse(5,13,38,16);
  if(r.i===0){const pr=46+4*Math.sin(performance.now()/180);
    ctx.strokeStyle="rgba(255,190,0,.95)";ctx.lineWidth=4;
    ctx.shadowColor="rgba(255,176,0,.9)";ctx.shadowBlur=12;
    ctx.beginPath();ctx.arc(0,2,pr,0,TAU);ctx.stroke();ctx.shadowBlur=0;}
  if(r.i===0){ /* player marker */
    const bob=Math.sin(performance.now()/200)*4;
    ctx.fillStyle="#ffd23e";ctx.strokeStyle="#7a4d00";ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(0,-58+bob);ctx.lineTo(-13,-80+bob);ctx.lineTo(13,-80+bob);ctx.closePath();
    ctx.fill();ctx.stroke();
  }
  ctx.rotate(r.ang);
  const lean=r.drifting?.16:0;ctx.rotate(lean*(r.driftDir||1)*.4);
  if(TRACKS[trackIdx].night){ /* headlight cone on the ice */
    ctx.save();ctx.globalCompositeOperation="lighter";
    const hg=ctx.createLinearGradient(30,0,230,0);
    hg.addColorStop(0,"rgba(255,246,200,.55)");hg.addColorStop(1,"rgba(255,246,200,0)");
    ctx.fillStyle=hg;ctx.beginPath();
    ctx.moveTo(32,-12);ctx.lineTo(235,-62);ctx.lineTo(235,62);ctx.lineTo(32,12);
    ctx.closePath();ctx.fill();ctx.restore();}
  /* wheels: chunky tyres with pale hubs, rears bigger */
  [[21,-26,24,15],[21,18,24,15],[-25,-29,28,17],[-25,20,28,17]].forEach(([x,y,w,h])=>{
    ctx.fillStyle="#0d1218";roundRect(x-w/2,y-h/2,w,h,6);ctx.fill();
    ctx.strokeStyle="rgba(255,255,255,.5)";ctx.lineWidth=1.6;ctx.stroke();
    ctx.fillStyle="#cfe2f2";ctx.beginPath();ctx.arc(x,y,4.8,0,TAU);ctx.fill();
    ctx.fillStyle="#33475e";ctx.beginPath();ctx.arc(x,y,2.2,0,TAU);ctx.fill();});
  /* body */
  const bg=ctx.createLinearGradient(0,-26,0,26);
  bg.addColorStop(0,r.color);bg.addColorStop(1,r.dark);
  ctx.fillStyle=bg;
  ctx.beginPath();
  ctx.moveTo(38,0);ctx.quadraticCurveTo(36,-19,14,-22);ctx.lineTo(-16,-23);
  ctx.quadraticCurveTo(-34,-20,-35,0);ctx.quadraticCurveTo(-34,20,-16,23);
  ctx.lineTo(14,22);ctx.quadraticCurveTo(36,19,38,0);ctx.closePath();ctx.fill();
  ctx.strokeStyle="rgba(6,24,44,.9)";ctx.lineWidth=4.4;ctx.stroke();
  ctx.strokeStyle="rgba(255,255,255,.85)";ctx.lineWidth=2;ctx.stroke();
  /* side pods */
  ctx.fillStyle=r.dark;
  roundRect(-14,-30,34,9,4);ctx.fill();roundRect(-14,21,34,9,4);ctx.fill();
  /* nose stripe + number roundel */
  ctx.fillStyle="rgba(255,255,255,.92)";
  ctx.beginPath();ctx.moveTo(38,0);ctx.quadraticCurveTo(30,-11,16,-13);ctx.lineTo(16,13);
  ctx.quadraticCurveTo(30,11,38,0);ctx.closePath();ctx.fill();
  /* nose chevron pointing the way the kart faces */
  ctx.strokeStyle=r.dark;ctx.lineWidth=5;ctx.lineCap="round";ctx.lineJoin="round";
  ctx.beginPath();ctx.moveTo(20,-9);ctx.lineTo(31,0);ctx.lineTo(20,9);ctx.stroke();
  ctx.fillStyle="#0d2138";ctx.font="1000 15px 'Segoe UI',sans-serif";ctx.textAlign="center";
  ctx.fillText(String(r.i+1),13,5.5);
  /* seat + driver helmet */
  ctx.fillStyle="#16283e";roundRect(-24,-15,26,30,9);ctx.fill();
  ctx.fillStyle=r.color;ctx.beginPath();ctx.arc(-8,0,12.5,0,TAU);ctx.fill();
  ctx.strokeStyle="#fff";ctx.lineWidth=2.6;ctx.stroke();
  ctx.fillStyle="rgba(10,30,55,.92)";
  ctx.beginPath();ctx.arc(-4,0,8,-1.15,1.15);ctx.closePath();ctx.fill();   // visor
  ctx.strokeStyle="#ffffff";ctx.lineWidth=4;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(-19,0);ctx.lineTo(3,0);ctx.stroke();          // helmet stripe
  /* rear wing with endplates */
  ctx.fillStyle=r.dark;roundRect(-43,-31,12,62,4);ctx.fill();
  ctx.strokeStyle="rgba(255,255,255,.75)";ctx.lineWidth=2;ctx.stroke();
  ctx.fillStyle=r.color;roundRect(-45,-34,16,8,3);ctx.fill();roundRect(-45,26,16,8,3);ctx.fill();
  ctx.strokeStyle="rgba(6,24,44,.8)";ctx.lineWidth=1.6;
  roundRect(-45,-34,16,8,3);ctx.stroke();roundRect(-45,26,16,8,3);ctx.stroke();
  /* hockey stick on the right flank */
  ctx.strokeStyle="#a06a30";ctx.lineWidth=6;ctx.lineCap="round";
  ctx.beginPath();ctx.moveTo(-4,15);ctx.lineTo(27,36);ctx.lineTo(44,35);ctx.stroke();
  ctx.strokeStyle="#141a22";ctx.lineWidth=7.4;
  ctx.beginPath();ctx.moveTo(31,35.6);ctx.lineTo(46,34.4);ctx.stroke();
  ctx.strokeStyle="rgba(255,255,255,.85)";ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(34,33.4);ctx.lineTo(44,32.6);ctx.stroke();
  if(r.spinT>0){ctx.font="26px sans-serif";ctx.fillText("💫",0,-34);}
  ctx.restore();
  /* name tag */
  ctx.font="800 14px 'Segoe UI',sans-serif";ctx.textAlign="center";
  const label=r.name+(r.finished?" 🏁":"");
  const wdt=ctx.measureText(label).width+16;
  ctx.fillStyle=r.i===0?"rgba(255,176,0,.95)":"rgba(6,32,60,.78)";
  roundRect(r.x-wdt/2,r.y-52,wdt,21,10);ctx.fill();
  ctx.fillStyle=r.i===0?"#201200":"#eaf6ff";ctx.fillText(label,r.x,r.y-37);
}

