"use strict";
/* SLAPSHOT KART module: ai.js (classic script, shared global scope, load order matters) */
/* ---------------- AI ---------------- */
function aiControl(r,dt){
  const look=Math.round(26+Math.abs(r.speed)*.075);
  const ti=(r.idx+look)%track.N,p=track.samples[ti];
  r.lane=clamp(r.lane+(Math.random()-.5)*dt*.25,-.72,.72);
  /* aim for a puck pickup when empty-handed */
  let tx=p.x+p.nx*r.lane*Math.max(30,(p.half||ROAD_HALF)-48),
      ty=p.y+p.ny*r.lane*Math.max(30,(p.half||ROAD_HALF)-48);
  if(r.pucks===0){
    for(const pk of pickups){if(pk.taken>0)continue;
      const ahead=((pk.idx-r.idx)+track.N)%track.N;
      if(ahead>4&&ahead<look+30){tx=pk.x;ty=pk.y;break;}}
  }
  const want=Math.atan2(ty-r.y,tx-r.x),diff=angDiff(want,r.ang);
  const aheadCurve=track.samples[(r.idx+34)%track.N].curve;
  let target=446*r.skill*(1-clamp(aheadCurve*.86,0,.42));
  /* gentle rubber-banding keeps the pack — and the screenshot — close */
  const gap=racers[0].prog-r.prog;
  target*=clamp(1+gap/9000,.93,1.05);
  const ctl={gas:r.speed<target,brake:r.speed>target+95&&Math.abs(diff)>.5,brakeLevel:.8,
    steer:clamp(diff*2.4,-1,1),steerRate:7,
    drift:Math.abs(diff)>.4&&r.speed>285,fire:false};
  /* shoot when a rival is dead ahead */
  if(r.pucks>0&&r.fireCd<=0&&Math.random()<dt*.5){
    for(const o of racers){if(o===r||o.finished)continue;
      const dx=o.x-r.x,dy=o.y-r.y,d=Math.hypot(dx,dy);
      if(d>90&&d<400&&Math.abs(angDiff(Math.atan2(dy,dx),r.ang))<.11){ctl.fire=true;break;}}
  }
  return ctl;
}
function collideKarts(){
  for(let i=0;i<racers.length;i++)for(let j=i+1;j<racers.length;j++){
    const a=racers[i],b=racers[j];
    const dx=b.x-a.x,dy=b.y-a.y,d2=dx*dx+dy*dy;
    if(d2<46*46&&d2>.01){
      const d=Math.sqrt(d2),push=(46-d)/2,nx=dx/d,ny=dy/d;
      a.x-=nx*push;a.y-=ny*push;b.x+=nx*push;b.y+=ny*push;
      const rvx=b.vx-a.vx,rvy=b.vy-a.vy,vn=rvx*nx+rvy*ny;
      if(vn<0){a.vx+=vn*nx*.8;a.vy+=vn*ny*.8;b.vx-=vn*nx*.8;b.vy-=vn*ny*.8;
        if(a.i===0||b.i===0)shake=Math.max(shake,4);}
    }
  }
}
function updateItems(dt){
  for(const pk of pickups){if(pk.taken>0)pk.taken-=dt;}
  for(const pad of pads)if(pad.cool>0)pad.cool-=dt;
  for(const r of racers){
    for(const pk of pickups){
      if(pk.taken>0||r.pucks>=3)continue;
      if((pk.x-r.x)**2+(pk.y-r.y)**2<40*40){
        pk.taken=7;r.pucks++;
        if(r.i===0){beep(1320,.1,"square",.05);showMsg("+1 PUCK 🏒","");}
      }
    }
    for(const pad of pads){
      if(pad.cool>0)continue;
      if((pad.x-r.x)**2+(pad.y-r.y)**2<52*52){
        pad.cool=1.2;r.boostT=Math.max(r.boostT,.85);
        if(r.i===0)beep(660,.14,"sawtooth",.05);
      }
    }
  }
  for(let i=pucks.length-1;i>=0;i--){
    const p=pucks[i];p.life-=dt;p.spin+=dt*22;
    p.trail.push({x:p.x,y:p.y});
    while(p.trail.length>26||(p.trail.length&&(p.trail[0].x-p.x)**2+(p.trail[0].y-p.y)**2>230*230))p.trail.shift();
    p.x+=p.vx*dt;p.y+=p.vy*dt;
    const near=nearestIdx(track,p.x,p.y,p.idx);p.idx=near.idx;
    if(near.dist>(track.samples[near.idx].half||ROAD_HALF)+26){ // ricochet off the boards
      const c=track.samples[p.idx],dx=p.x-c.x,dy=p.y-c.y,d=Math.hypot(dx,dy)||1;
      const vn=(p.vx*dx+p.vy*dy)/d;
      if(vn>0){p.vx-=1.8*vn*dx/d;p.vy-=1.8*vn*dy/d;beep(1800,.05,"square",.025);}
    }
    let dead=p.life<=0;
    for(const r of racers){
      if(r.i===p.owner||r.spinT>0)continue;
      if((r.x-p.x)**2+(r.y-p.y)**2<36*36){
        r.spinT=1.1;r.drifting=false;r.driftCharge=0;dead=true;
        for(let k=0;k<22;k++)particles.push({x:r.x,y:r.y,
          vx:(Math.random()-.5)*420,vy:(Math.random()-.5)*420,life:.6,
          c:k%3?"#ffffff":"#ffd23e",s:3+Math.random()*6});
        if(p.owner===0){showMsg("DIRECT HIT! 🎯",r.name+" SPINS OUT");beep(520,.22,"square",.07);shake=Math.max(shake,6);}
        if(r.i===0){showMsg("YOU GOT HIT!","");shake=Math.max(shake,9);beep(160,.3,"sawtooth",.08);}
        break;
      }
    }
    if(dead)pucks.splice(i,1);
  }
  for(let i=particles.length-1;i>=0;i--){
    const p=particles[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;
    p.vx*=Math.exp(-2.4*dt);p.vy*=Math.exp(-2.4*dt);
    if(p.life<=0)particles.splice(i,1);
  }
}
function finishRace(){
  state="finished";
  const order=standings(),pos=myPos();
  if(!pointsAwarded){
    pointsAwarded=true;champRaces++;
    const PTS=[10,8,6,5,4,3,2,1];
    order.forEach((r,i)=>{champPoints[r.name]=(champPoints[r.name]||0)+PTS[i];});
    if(pos===1)medals.gold++;else if(pos<=3)medals.silver++;else if(pos<=5)medals.bronze++;
    try{localStorage.setItem('slapshot-medals',JSON.stringify(medals));}catch(e){}
  }
  document.getElementById('resTitle').textContent=
    pos===1?"🏆 YOU WIN THE CUP!":pos<=3?"PODIUM — P"+pos+"!":"P"+pos+" OF 8";
  const heights=[118,84,62],cols=["#ffd23e","#cfd8e3","#e09a5a"],medalIcons=["🥇","🥈","🥉"];
  document.getElementById('podium').innerHTML=[1,0,2].map(k=>{
    const r=order[k];if(!r)return"";
    return `<div class="pod"><div class="who">${medalIcons[k]} ${r.name}</div>
      <div class="block" style="height:${heights[k]}px;background:linear-gradient(180deg,${r.color},${cols[k]})">${k+1}</div></div>`;
  }).join("");
  const champOrder=[...ROSTER].sort((a,b)=>(champPoints[b.name]||0)-(champPoints[a.name]||0));
  document.getElementById('resTable').innerHTML=
    "<tr><th>POS</th><th>RACER</th><th>TIME</th><th>BEST LAP</th><th>PTS</th></tr>"+
    order.map((r,i)=>`<tr class="${r.i===0?'me':''}"><td>${i+1}</td>
      <td><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${r.color};margin-right:7px"></span>${r.name}</td>
      <td>${r.finishT!=null?fmtTime(r.finishT):"—"}</td><td>${fmtTime(r.bestLap)}</td>
      <td>${champPoints[r.name]||0}</td></tr>`).join("")+
    `<tr><td colspan="5" style="text-align:center;color:#ffe9a8;font-weight:900;letter-spacing:1px">
      🏆 CHAMPIONSHIP AFTER ${champRaces} RACE${champRaces>1?'S':''}: ${champOrder.slice(0,3).map(r=>r.name+" "+(champPoints[r.name]||0)).join(" · ")}
      &nbsp;|&nbsp; 🥇${medals.gold} 🥈${medals.silver} 🥉${medals.bronze}</td></tr>`;
  setTimeout(()=>{document.getElementById('results').style.display='flex';
    document.getElementById('hud').style.display='none';
    document.body.classList.remove('racing');},1400);
  showMsg(pos===1?"🏆 WINNER!":"FINISH — P"+pos,"");
  beep(784,.18,"square",.06);setTimeout(()=>beep(1046,.3,"square",.06),180);
}

