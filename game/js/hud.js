"use strict";
/* SLAPSHOT KART module: hud.js (classic script, shared global scope, load order matters) */
/* ---------------- HUD ---------------- */
const $=id=>document.getElementById(id);
function updateHUD(){
  const me=racers[0],pos=myPos(),order=standings();
  $("posNum").innerHTML=pos+"<small>/8</small>";
  $("lapLine").textContent="LAP "+clamp(me.lap,1,LAPS)+"/"+LAPS;
  $("raceTime").textContent=fmtTime(raceT);
  $("bestLab").textContent="BEST LAP "+fmtTime(me.bestLap);
  $("speedNum").textContent=Math.round(Math.abs(me.speed)*.36);
  $("pucks").textContent=me.pucks>0?"⚫".repeat(me.pucks)+"○".repeat(3-me.pucks):"○○○ — DRIFT OR GRAB ONE";
  $("driftBar").style.width=Math.round(me.driftCharge*100)+"%";
  $("driftLab").textContent=me.drifting
    ?(me.driftCharge>=.98?"FULL CHARGE — RELEASE FOR BOOST + PUCK!":"DRIFT-CHARGING… "+Math.round(me.driftCharge*100)+"%")
    :(me.boostT>0?"BOOST! 🔥":(isCoarse()?"HOLD A HARD TURN TO DRIFT-CHARGE":"HOLD SHIFT IN A CORNER TO DRIFT-CHARGE"));
  /* status feedback pill (borrowed from the #6 finisher's state lights)
     + brake cue when a sharp corner is coming up fast (#2/#3/#5) */
  const pill=$("statusPill");
  let pillTxt="";
  if(state==="race"){
    let maxCurve=0;
    for(let o=18;o<=52;o++)maxCurve=Math.max(maxCurve,track.samples[(me.idx+o)%track.N].curve);
    if(me.speed>330&&maxCurve>.52)pillTxt="▼ BRAKE ZONE ▼";
    else if(me.boostT>0)pillTxt="🔥 BOOST";
    else if(me.drifting)pillTxt="🌀 DRIFTING "+Math.round(me.driftCharge*100)+"%";
    else if(me.scrapeT>0)pillTxt="💥 SCRAPE";
    else if(me.offroad)pillTxt="❄ OFF TRACK";
  }
  pill.textContent=pillTxt;
  pill.style.display=pillTxt?"block":"none";
  const lead=order[0].prog;
  $("standList").innerHTML=order.map((r,i)=>{
    const gap=i===0?"LEADER":"+"+((lead-r.prog)/track.N*track.len/430).toFixed(1)+"s";
    return `<li class="${r.i===0?'me':''}"><span class="n">${i+1}</span>
      <span class="dot" style="background:${r.color}"></span>${r.name}
      <span class="gap">${r.finished?"🏁":gap}</span></li>`;
  }).join("");
  /* minimap */
  const b=track.bounds,mw=412,mh=276,sc=Math.min(mw/(b.maxX-b.minX+160),mh/(b.maxY-b.minY+160));
  const ox=mw/2-(b.minX+b.maxX)/2*sc,oy=mh/2-(b.minY+b.maxY)/2*sc;
  mctx.clearRect(0,0,mw,mh);
  mctx.beginPath();
  track.samples.forEach((p,i)=>{const x=p.x*sc+ox,y=p.y*sc+oy;
    i===0?mctx.moveTo(x,y):mctx.lineTo(x,y);});
  mctx.closePath();
  mctx.strokeStyle="rgba(140,210,255,.9)";mctx.lineWidth=13;mctx.lineJoin="round";mctx.stroke();
  mctx.strokeStyle="#123f74";mctx.lineWidth=8;mctx.stroke();
  for(const r of racers){
    mctx.fillStyle=r.color;mctx.strokeStyle="#fff";mctx.lineWidth=r.i===0?3.4:2;
    mctx.beginPath();mctx.arc(r.x*sc+ox,r.y*sc+oy,r.i===0?9:6.5,0,TAU);mctx.fill();mctx.stroke();
  }
}
