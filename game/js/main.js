"use strict";
/* SLAPSHOT KART module: main.js (classic script, shared global scope, load order matters) */
/* ---------------- Menu ---------------- */
function renderTrackCards(){
  $("trackRow").innerHTML=TRACKS.map((t,i)=>
    `<button class="trackBtn ${i===trackIdx?'sel':''}" data-i="${i}">
       <div class="tn">${["🏟️","🌊","🌙"][i]} ${t.name}</div>
       <div class="td">${t.desc}</div><div class="tm">${t.meta}</div></button>`).join("");
  document.querySelectorAll('.trackBtn').forEach(btn=>btn.onclick=()=>{
    trackIdx=+btn.dataset.i;renderTrackCards();previewTrack();beep(700,.07,"square",.04);});
}
function previewTrack(){
  track=buildTrack(TRACKS[trackIdx]);buildDecor();placeOnGrid();
  const b=track.bounds;
  cam.x=(b.minX+b.maxX)/2;cam.y=(b.minY+b.maxY)/2;
  cam.zoom=Math.min(W/(b.maxX-b.minX+520),H/(b.maxY-b.minY+520));
}
$("assistBtn").onclick=()=>{
  assistLevel=(assistLevel+1)%3;
  $("assistVal").textContent=["OFF","GENTLE","STRONG"][assistLevel];
  beep(700,.07,"square",.04);};
$("viewBtn").onclick=()=>toggleView();
$("dirBtn").onclick=()=>{reverseDir=!reverseDir;
  $("dirVal").textContent=reverseDir?"REVERSE":"FORWARD";
  previewTrack();beep(700,.07,"square",.04);};
$("wxBtn").onclick=()=>{condIdx=(condIdx+1)%CONDITIONS.length;
  $("wxVal").textContent=CONDITIONS[condIdx];
  beep(700,.07,"square",.04);};
$("startBtn").onclick=()=>{beep(880,.12,"square",.06);startRace();};
$("againBtn").onclick=()=>startRace();
$("menuBtn").onclick=()=>{state="menu";
  $("results").style.display='none';$("menu").style.display='flex';
  document.body.classList.remove('racing');previewTrack();};

function baseZoom(){   // phones see further: portrait/landscape both pull back
  return clamp(Math.min(W/1250,H/820),.48,1.12);
}
/* ---------------- Main loop ---------------- */
let lastT=performance.now(),countShown=4;
function frame(now){
  requestAnimationFrame(frame);
  const rawMs=now-lastT;
  let dt=Math.min(rawMs/1000,.05);lastT=now;
  frameMsEMA=lerp(frameMsEMA,Math.min(rawMs,100),.05);
  quality=frameMsEMA>26?.35:(frameMsEMA>19?.6:1);   // auto-degrade scenery
  if(particles.length>Math.round(420*quality))
    particles.splice(0,particles.length-Math.round(420*quality));
  updateWheelSpring(dt);
  if(frozen){drawScene(.016);if(state!=="menu")updateHUD();return;}
  shake*=Math.exp(-7*dt);if(shake<.05)shake=0;
  if(msgT>0){msgT-=dt;if(msgT<=0){$("msg").textContent="";$("submsg").textContent="";}}
  if(state==="menu"){
    cam.zoom*=1+Math.sin(now/2400)*.00006;
    drawWorld();return;
  }
  if(state==="intro"){
    introT+=dt;
    racers.forEach(r=>{if(Math.random()<.25)spawnSnow(r);});
    updateItems(dt);
    if(introT>=INTRO_LEN){state="countdown";countT=3.6;countShown=4;}
    drawScene(dt);updateHUD();return;
  }
  if(state==="countdown"){
    countT-=dt;
    const c=Math.ceil(countT-.6);
    if(c!==countShown&&c>=0){countShown=c;
      if(c>0){showMsg(String(c),"");beep(440,.16,"square",.07);}
      else{showMsg("GO! 🏁","");beep(990,.34,"square",.08);state="race";raceT=0;
        document.getElementById('skipHint').style.display='none';
        document.body.classList.remove('cinematic');
        racers.forEach(r=>r.lapStart=0);}}
    /* revving on the grid */
    racers.forEach(r=>{if(Math.random()<.3)spawnSnow(r);});
    updateItems(dt);
    const me=racers[0];
    cam.x=lerp(cam.x,me.x,.08);cam.y=lerp(cam.y,me.y,.08);
    cam.zoom=lerp(cam.zoom,baseZoom(),.05);
    drawScene(dt);updateHUD();return;
  }
  if(state==="race"||state==="finished"){
    if(state==="race")raceT+=dt;
    const steps=2,sdt=dt/steps;
    for(let s=0;s<steps;s++){
      for(const r of racers){
        if(r.finished&&r.i!==0){driveKart(r,aiControl(r,sdt),sdt);continue;}
        const ctl=r.i===0&&!demo?input():aiControl(r,sdt);
        driveKart(r,ctl,sdt);
        for(const c of cracks)
          if((r.x-c.x)**2+(r.y-c.y)**2<c.r*c.r){r.vx*=Math.exp(-.55*sdt);r.vy*=Math.exp(-.55*sdt);}
      }
      collideKarts();updateItems(sdt);
    }
    const me=racers[0];
    const vlen=Math.hypot(me.vx,me.vy)||1;
    const look=clamp(Math.abs(me.speed)*.52,0,215);
    cam.x=lerp(cam.x,me.x+me.vx/vlen*look,1-Math.exp(-5.2*dt));
    cam.y=lerp(cam.y,me.y+me.vy/vlen*look,1-Math.exp(-5.2*dt));
    const targetZoom=baseZoom()*(1-clamp(Math.abs(me.speed)/430,0,1)*.11);
    cam.zoom=lerp(cam.zoom,targetZoom,1-Math.exp(-2.4*dt));
    drawScene(dt);updateHUD();
  }
}
if(matchMedia('(pointer:coarse)').matches||new URLSearchParams(location.search).has('touch')){
  document.querySelector('#puckBox .lab').textContent='PUCKS IN THE BAG — TAP SHOOT';
  document.getElementById('driftLab').textContent='HOLD A HARD TURN TO DRIFT-CHARGE';
}

/* ---------------- Init / demo hooks ----------------
   ?demo=1  -> autopilot race (used for screenshots / attract mode)
   ?track=1 -> preselect a circuit                                */
const params=new URLSearchParams(location.search);
if(params.has('touch'))document.body.classList.add('force-touch');
if(params.get('view')==='top'){viewMode='top';
  document.getElementById('viewBtn').textContent='🗺 TOP CAM · C';}
if(params.has('track'))trackIdx=clamp(+params.get('track')||0,0,TRACKS.length-1);
renderTrackCards();previewTrack();
if(params.has('demo')){
  if(params.has('shot'))Math.random=seededRand(+params.get('seed')||7); // deterministic cover frame
  demo=true;startRace();
  state="race";raceT=0;countShown=0;showMsg("GO! 🏁","");
  /* fast-forward so the shot shows a developed race, pack still close */
  for(let t=0;t<(params.has('shot')?8:11);t+=1/30){
    raceT+=1/30;
    for(const r of racers)driveKart(r,aiControl(r,1/30),1/30);
    collideKarts();updateItems(1/30);
  }
  document.getElementById('skipHint').style.display='none';
  document.body.classList.remove('cinematic');
  const me=racers[0];
  if(params.has('shot')&&!params.has('intro')){
    /* cover frame: drop the player behind the pack so rivals fill the
       chase view ahead (a leader-only frame reads as an empty track) */
    const ref=standings()[3];
    const idx=((ref.idx-46)%track.N+track.N)%track.N,p=track.samples[idx];
    me.idx=idx;me.x=p.x+p.nx*30;me.y=p.y+p.ny*30;
    me.ang=Math.atan2(p.ty,p.tx);me.vx=p.tx*395;me.vy=p.ty*395;me.speed=395;
    me.prog=ref.prog-46;me.boostT=Math.max(me.boostT,.7);
  }
  /* stage the cover frame: a slapshot in flight, trail and ice spray visible */
  me.pucks=Math.max(me.pucks,2);
  { /* place the shot mid-flight so the trail reads in a still frame */
    const fx=Math.cos(me.ang),fy=Math.sin(me.ang),trail=[];
    for(let i=14;i>=1;i--)trail.push({x:me.x+fx*(150-i*13)-fy*Math.sin(i*.7)*7,
                                     y:me.y+fy*(150-i*13)+fx*Math.sin(i*.7)*7});
    pucks.push({x:me.x+fx*150,y:me.y+fy*150,vx:fx*980+me.vx*.5,vy:fy*980+me.vy*.5,
      owner:0,life:1.2,idx:me.idx,spin:2,trail});
  }
  if(params.has('shot'))frozen=true;
  const introShot=params.get('intro');
  if(introShot){
    startRace();demo=true;
    if(introShot==='overview'){state='intro';introT=.8;frozen=true;}
    else if(introShot==='dive'){state='intro';introT=2.0;frozen=true;}
    else if(introShot==='closeup'){state='countdown';countT=2.1;countShown=2;
      showMsg('2','');msgT=99;frozen=true;}
    document.getElementById('skipHint').style.display='block';
  }
  for(let i=0;i<14;i++)spawnSnow(me);
  cam.x=me.x;cam.y=me.y;
  cam.zoom=baseZoom();
  showMsg("","");msgT=0;$("msg").textContent="";$("submsg").textContent="";
  if(params.get('intro')==='closeup'){showMsg('2','');msgT=99;
    document.getElementById('skipHint').style.display='block';
    document.body.classList.add('cinematic');}
  if(params.get('intro')==='overview'||params.get('intro')==='dive'){
    document.getElementById('skipHint').style.display='block';
    document.body.classList.add('cinematic');}
}
if(params.has('bench')){
  const t0=performance.now();
  for(let i=0;i<30;i++)drawScene(.016);
  const ms=(performance.now()-t0)/30;
  document.title='BENCH_MS_PER_FRAME='+ms.toFixed(2)+' POLYS='+(window.__polyCount||0);
  showMsg('BENCH '+ms.toFixed(2)+' MS/FRAME · '+(window.__polyCount||0)+' POLYS','');msgT=99;
}
requestAnimationFrame(frame);
