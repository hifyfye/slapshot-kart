"use strict";
/* SLAPSHOT KART module: physics.js (classic script, shared global scope, load order matters) */
/* ---------------- Audio (tiny synth, no assets) ---------------- */
let AC=null;
function beep(f,d,type,g){try{
  if(!AC)AC=new(window.AudioContext||window.webkitAudioContext)();
  if(AC.state==="suspended")AC.resume();
  const o=AC.createOscillator(),gn=AC.createGain();
  o.type=type||"square";o.frequency.value=f;
  gn.gain.setValueAtTime(g||.05,AC.currentTime);
  gn.gain.exponentialRampToValueAtTime(.0001,AC.currentTime+d);
  o.connect(gn).connect(AC.destination);o.start();o.stop(AC.currentTime+d);
}catch(e){}}

/* ---------------- Race setup ---------------- */
function placeOnGrid(){
  racers=ROSTER.map((r,i)=>{
    const row=Math.floor(i/2),col=i%2;
    const back=60+row*74,side=col?52:-52;
    const idx=((track.N-Math.round(back/track.len*track.N))%track.N+track.N)%track.N;
    const p=track.samples[idx];
    return{...r,i,x:p.x+p.nx*side,y:p.y+p.ny*side,ang:Math.atan2(p.ty,p.tx),
      vx:0,vy:0,speed:0,idx,prog:-back/track.len*track.N,lap:1,lapStart:0,bestLap:null,
      pucks:i===0?1:1,driftCharge:0,drifting:false,boostT:0,spinT:0,fireCd:0,
      steer:0,wallHits:0,wallCd:0,scrapeT:0,
      lane:(Math.random()*2-1)*.55,finished:false,finishT:null,offroad:false,wob:Math.random()*TAU};
  });
  pickups=[];pads=[];
  for(let k=0;k<26;k++){
    const idx=Math.floor(track.N*(k+.5)/26),p=track.samples[idx];
    const off=(k%3-1)*(p.half*.46);
    pickups.push({x:p.x+p.nx*off,y:p.y+p.ny*off,taken:0,idx});
  }
  for(let k=0;k<10;k++){
    const idx=Math.floor(track.N*(k+.22)/10),p=track.samples[idx];
    pads.push({x:p.x,y:p.y,ang:Math.atan2(p.ty,p.tx),idx,cool:0});
  }
  pucks=[];particles=[];
}
function startRace(){
  pointsAwarded=false;
  track=buildTrack(TRACKS[trackIdx]);buildDecor();placeOnGrid();
  state="intro";introT=0;countT=3.6;raceT=0;shake=0;countShown=4;cam3.init=false;
  document.getElementById('skipHint').style.display='block';
  document.body.classList.add('cinematic');
  document.getElementById('menu').style.display='none';
  document.getElementById('results').style.display='none';
  document.getElementById('hud').style.display='block';
  document.body.classList.add('racing');
  const me=racers[0];cam.x=me.x;cam.y=me.y;cam.zoom=1;
  showMsg("","");
}
function skipIntro(){
  if(state!=="intro"&&state!=="countdown")return;
  state="race";raceT=0;countShown=0;
  document.getElementById('skipHint').style.display='none';
  document.body.classList.remove('cinematic');
  racers.forEach(r=>r.lapStart=0);
  showMsg("GO! 🏁","");beep(990,.34,"square",.08);
}
function showMsg(m,sub){document.getElementById('msg').textContent=m;
  document.getElementById('submsg').textContent=sub||"";msgT=1.6;}
function resetKart(r){
  const p=track.samples[r.idx];
  r.x=p.x;r.y=p.y;r.ang=Math.atan2(p.ty,p.tx);r.vx=r.vy=0;r.speed=0;r.spinT=0;
  if(r.i===0)showMsg("BACK ON ICE","");
}
function standings(){return[...racers].sort((a,b)=>b.prog-a.prog);}
function myPos(){return standings().indexOf(racers[0])+1;}

/* ---------------- Driving model ----------------
   Velocity is split into forward / lateral parts; lateral grip is
   high normally and drops while drifting, which is what makes the
   kart slide. Drifting banks charge -> boost + a puck.          */
function driveKart(r,ctl,dt){
  const fx=Math.cos(r.ang),fy=Math.sin(r.ang);
  let fwd=r.vx*fx+r.vy*fy, lat=r.vx*-fy+r.vy*fx;
  const near=nearestIdx(track,r.x,r.y,r.idx);
  const dIdx=((near.idx-r.idx+track.N*1.5)%track.N)-track.N/2;
  r.prog+=clamp(dIdx,-60,60);r.idx=near.idx;
  const here=track.samples[r.idx],half=here.half||ROAD_HALF;
  r.offroad=near.dist>half-4;
  const maxSpd=(r.offroad?215:430)*r.skill*(r.boostT>0?1.42:1);
  /* analog steer, smoothed: keys ramp to full lock, wheel follows thumb */
  const steerTarget=clamp(ctl.steer||0,-1,1);
  const rate=ctl.steerRate||6;
  const maxStep=(Math.abs(steerTarget)>Math.abs(r.steer)?rate:rate*1.7)*dt;
  r.steer+=clamp(steerTarget-r.steer,-maxStep,maxStep);
  if(r.spinT>0){r.spinT-=dt;r.ang+=9*dt;fwd*=Math.pow(.12,dt);lat*=Math.pow(.12,dt);}
  else{
    if(ctl.cruise&&!ctl.brake&&fwd<ctl.cruise)
      fwd+=380*dt*(1-Math.max(0,fwd)/(ctl.cruise*1.35));       // auto-gas cruise
    if(ctl.gas)fwd+=(r.boostT>0?560:430)*dt*(1-Math.max(0,fwd)/(maxSpd*1.25));
    if(ctl.brake){
      const bl=ctl.brakeLevel==null?.85:ctl.brakeLevel;          // progressive brake
      fwd-=(fwd>8?lerp(320,820,bl):260)*dt;
    }
    /* Smart steering (borrowed from Mario Kart Tour): near the boards, a
       gentle pull toward the centreline ahead. Player input overrides it. */
    let steer=r.steer;
    if(ctl.assist&&near.dist>half*.5&&Math.abs(fwd)>60){
      const ahead=track.samples[(r.idx+30)%track.N];
      const want=Math.atan2(ahead.y-r.y,ahead.x-r.x);
      let assist=clamp(angDiff(want,r.ang)*1.1,-.6,.6)
        *clamp((near.dist/half-.5)*2,0,1)*(ctl.assist===2?.85:.45);
      if(Math.sign(steer)!==Math.sign(assist)&&Math.abs(steer)>.45)assist*=.2;
      steer=clamp(steer+assist,-1,1);
    }
    const wantDrift=(ctl.drift||(ctl.autoDrift&&Math.abs(steer)>.82))
      &&Math.abs(fwd)>205&&Math.abs(steer)>.3;
    if(wantDrift&&!r.drifting){r.drifting=true;r.driftDir=Math.sign(steer)||1;}
    if(r.drifting&&((!ctl.drift&&!(ctl.autoDrift&&Math.abs(steer)>.5))||Math.abs(fwd)<150)){
      r.drifting=false;
      if(r.driftCharge>=.98){r.boostT=Math.max(r.boostT,1.15);r.pucks=Math.min(3,r.pucks+1);
        if(r.i===0){showMsg("PUCK BANKED! 🏒","TAP SHOOT TO SLAPSHOT");beep(880,.16,"square",.06);}}
      else if(r.driftCharge>.45)r.boostT=Math.max(r.boostT,.45);
      r.driftCharge=0;
    }
    /* speed-sensitive steering: calm at pace, handy when slow;
       braking loads the nose and sharpens turn-in */
    const spd=Math.abs(fwd);
    const authority=.34+.66*clamp(spd/250,0,1);
    let maxRate=(r.drifting?2.0:1.62)*(1-.36*clamp((spd-260)/220,0,1));
    if(ctl.brake&&fwd>8)maxRate*=1.2;
    r.ang+=steer*maxRate*authority*(fwd<0?-1:1)*dt;
    if(r.drifting){
      r.driftCharge=clamp(r.driftCharge+dt/1.0,0,1);
      spawnSnow(r);spawnSnow(r);
      if(Math.random()<.55)particles.push({x:r.x-Math.cos(r.ang)*26,y:r.y-Math.sin(r.ang)*26,
        vx:-r.vx*.5+(Math.random()-.5)*220,vy:-r.vy*.5+(Math.random()-.5)*220,
        life:.32,c:Math.random()<.5?"#bfeaff":"#ffd23e",s:2+Math.random()*3});
    }
  }
  if(r.boostT>0){r.boostT-=dt;fwd+=520*dt;spawnFlame(r);}
  const wxGrip=condIdx===1?.78:1;                    // snowfall: less bite
  const grip=(r.drifting?2.7:(r.offroad?7:13))*wxGrip;
  lat*=Math.exp(-grip*dt);
  fwd*=Math.exp(-(r.offroad?.8:.16)*dt);
  fwd=clamp(fwd,-150,maxSpd*1.18);
  const nfx=Math.cos(r.ang),nfy=Math.sin(r.ang);
  r.vx=nfx*fwd-nfy*lat;r.vy=nfy*fwd+nfx*lat;
  r.x+=r.vx*dt;r.y+=r.vy*dt;r.speed=fwd;
  /* boards: scrape and slide along them, never bounce off */
  r.wallCd-=dt;if(r.scrapeT>0)r.scrapeT-=dt;
  const near2=nearestIdx(track,r.x,r.y,r.idx);
  const half2=track.samples[near2.idx].half||ROAD_HALF;
  if(near2.dist>half2+30){
    const p=track.samples[near2.idx];
    const dx=r.x-p.x,dy=r.y-p.y,d=Math.hypot(dx,dy)||1,nx=dx/d,ny=dy/d;
    r.x=p.x+nx*(half2+30);r.y=p.y+ny*(half2+30);
    const vn=r.vx*nx+r.vy*ny;
    if(vn>0){
      r.vx-=vn*nx;r.vy-=vn*ny;                       // kill outward velocity only
      const scrub=clamp(1-vn/900,.72,1);             // scraping costs a little speed
      r.vx*=scrub;r.vy*=scrub;
      if(vn>40)r.scrapeT=.9;
      if(vn>70&&r.wallCd<=0){r.wallHits++;r.wallCd=.5;
        if(r.i===0)shake=Math.max(shake,3);}
      /* gentle heading assist: ease the nose back along the boards */
      const tang=Math.atan2(p.ty,p.tx),hd=angDiff(tang,r.ang);
      if(Math.abs(hd)<1.25)r.ang+=clamp(hd,-1,1)*Math.min(1,2.2*dt)*.55;
    }
  }
  /* lap counting */
  const lapNow=Math.floor(r.prog/track.N)+1;
  if(lapNow>r.lap&&r.lap<=LAPS){
    const lt=raceT-r.lapStart;r.lapStart=raceT;
    if(r.lap>=1&&lt>5&&(r.bestLap==null||lt<r.bestLap))r.bestLap=lt;
    r.lap=lapNow;
    if(r.i===0&&state==="race"){
      if(r.lap===LAPS){showMsg("FINAL LAP!","");beep(990,.2,"square",.06);}
      else if(r.lap<=LAPS)showMsg("LAP "+r.lap,"");
    }
    if(r.lap>LAPS&&!r.finished){r.finished=true;r.finishT=raceT;
      if(r.i===0)finishRace();}
  }
  r.fireCd-=dt;
  if(ctl.fire&&r.fireCd<=0&&r.pucks>0&&r.spinT<=0)shootPuck(r);
}
function shootPuck(r){
  r.pucks--;r.fireCd=.55;
  const a=r.ang;
  pucks.push({x:r.x+Math.cos(a)*34,y:r.y+Math.sin(a)*34,
    vx:Math.cos(a)*980+r.vx*.5,vy:Math.sin(a)*980+r.vy*.5,
    owner:r.i,life:1.5,idx:r.idx,spin:0,trail:[]});
  if(r.i===0){beep(220,.12,"sawtooth",.07);shake=Math.max(shake,3);}
  for(let i=0;i<10;i++)particles.push({x:r.x+Math.cos(a)*30,y:r.y+Math.sin(a)*30,
    vx:(Math.random()-.5)*260,vy:(Math.random()-.5)*260,life:.35,c:"#ffffff",s:3+Math.random()*4});
}
function spawnSnow(r){
  const bx=r.x-Math.cos(r.ang)*22,by=r.y-Math.sin(r.ang)*22;
  particles.push({x:bx+(Math.random()-.5)*22,y:by+(Math.random()-.5)*22,
    vx:-r.vx*.25+(Math.random()-.5)*140,vy:-r.vy*.25+(Math.random()-.5)*140,
    life:.5+Math.random()*.3,c:"rgba(255,255,255,.9)",s:3+Math.random()*6});
}
function spawnFlame(r){
  const bx=r.x-Math.cos(r.ang)*30,by=r.y-Math.sin(r.ang)*30;
  particles.push({x:bx,y:by,vx:-Math.cos(r.ang)*240+(Math.random()-.5)*80,
    vy:-Math.sin(r.ang)*240+(Math.random()-.5)*80,life:.28,
    c:Math.random()<.5?"#ffd23e":"#ff7a1a",s:5+Math.random()*7});
}
