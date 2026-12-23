"use strict";
/* SLAPSHOT KART module: input.js (classic script, shared global scope, load order matters) */
/* ---------------- Racers ---------------- */
const ROSTER=[
 {name:"YOU",      color:"#ffb300",dark:"#b25e00",skill:1.00},
 {name:"BLAZE",    color:"#e63b2e",dark:"#8f1d14",skill:.986},
 {name:"FROSTY",   color:"#35c4ff",dark:"#0f6f9e",skill:.979},
 {name:"VIPER",    color:"#37c978",dark:"#14663a",skill:.972},
 {name:"QUEEN B",  color:"#ff5fa2",dark:"#9e2455",skill:.965},
 {name:"TANK",     color:"#8b5cf6",dark:"#4c2a8f",skill:.957},
 {name:"DASH",     color:"#ff7a1a",dark:"#9e4403",skill:.950},
 {name:"PENGU",    color:"#e8f4ff",dark:"#5b7d99",skill:.943},
];
const LAPS=3;
let track=null,trackIdx=0,racers=[],pickups=[],pads=[],pucks=[],particles=[];
let state="menu";           // menu | intro | countdown | race | finished
let raceT=0,countT=0,shake=0,msgT=0,demo=false,frozen=false;
let viewMode="chase";       // chase (default, v5) | top (v4 fallback)
let introT=0;const INTRO_LEN=2.8;
const cam3={x:0,y:0,ang:0,init:false};
let quality=1,frameMsEMA=16; // auto-degrade particles/scenery on slow devices
let mouseHeld=false,mouseX=0;
/* Content depth (champions stack real content): 3 circuits x 2 directions
   = 6 layouts, 3 race conditions, championship points, medal cabinet. */
let reverseDir=false;
const CONDITIONS=["CLEAR","SNOWFALL","DUSK"];
let condIdx=0;
const champPoints={},medals={gold:0,silver:0,bronze:0};
let champRaces=0,pointsAwarded=false;
try{const m=JSON.parse(localStorage.getItem('slapshot-medals')||'null');
  if(m)Object.assign(medals,m);}catch(e){}
const cam={x:0,y:0,zoom:1,ang:0};
const keys={};
addEventListener('keydown',e=>{keys[e.code]=true;
  if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"].includes(e.code))e.preventDefault();
  if((state==="intro"||state==="countdown")&&!demo){skipIntro();return;}
  if(e.code==="KeyR"&&state==="race")resetKart(racers[0]);
  if(e.code==="KeyC"&&(state==="race"||state==="countdown"||state==="finished"))toggleView();
  if(e.code==="Enter"&&state==="menu")startRace();
});
addEventListener('pointerdown',e=>{
  if((state==="intro"||state==="countdown")&&!demo&&e.target===cv){skipIntro();return;}
  if(state==="race"&&e.target===cv&&!isCoarse()){mouseHeld=true;mouseX=e.clientX;}
});
addEventListener('pointermove',e=>{if(mouseHeld)mouseX=e.clientX;});
addEventListener('pointerup',()=>mouseHeld=false);
addEventListener('pointercancel',()=>mouseHeld=false);
function toggleView(){
  viewMode=viewMode==="chase"?"top":"chase";
  const b=document.getElementById('viewBtn');
  if(b)b.textContent=viewMode==="chase"?"📷 CHASE CAM · C":"🗺 TOP CAM · C";
  beep(760,.06,"square",.04);
}
addEventListener('keyup',e=>keys[e.code]=false);
const touch={};
document.querySelectorAll('.tBtn').forEach(b=>{
  const k=b.dataset.k;
  const on=e=>{e.preventDefault();touch[k]=true;b.classList.add('on');};
  const off=e=>{e.preventDefault();touch[k]=false;b.classList.remove('on');};
  b.addEventListener('pointerdown',on);b.addEventListener('pointerup',off);
  b.addEventListener('pointerleave',off);b.addEventListener('pointercancel',off);
});
/* Steering wheel: slide-to-steer (borrowed from Mario Kart Tour's control
   scheme). Drag distance maps to steer with a deadzone and an expo curve —
   small drags are fine corrections, only a big drag reaches full lock.
   Release and the wheel springs back to centre. */
const wheelEl=document.getElementById('wheel');
const wheelRotor=document.getElementById('wheelRotor');
let wheelSteer=0,wheelHeld=false,wheelStartX=0,wheelPointer=null;
function setWheel(v){
  wheelSteer=clamp(v,-1,1);
  wheelRotor.style.transform=`rotate(${(wheelSteer*115).toFixed(1)}deg)`;
  wheelEl.dataset.steer=wheelSteer.toFixed(3);
}
if(wheelEl){
  wheelEl.addEventListener('pointerdown',e=>{
    e.preventDefault();wheelHeld=true;wheelPointer=e.pointerId;
    wheelStartX=e.clientX-wheelSteer*72;
    wheelEl.classList.add('on');
    try{wheelEl.setPointerCapture(e.pointerId);}catch(err){}
  });
  wheelEl.addEventListener('pointermove',e=>{
    if(!wheelHeld||e.pointerId!==wheelPointer)return;
    e.preventDefault();
    let v=(e.clientX-wheelStartX)/72;
    if(Math.abs(v)<.05)v=0;                              // deadzone
    else v=Math.sign(v)*Math.pow(clamp(Math.abs(v),0,1),1.35); // expo: fine centre
    setWheel(v);
  });
  const release=e=>{
    if(e.pointerId!==wheelPointer)return;
    wheelHeld=false;wheelPointer=null;wheelEl.classList.remove('on');
  };
  wheelEl.addEventListener('pointerup',release);
  wheelEl.addEventListener('pointercancel',release);
}
function updateWheelSpring(dt){                            // spring return to centre
  if(!wheelHeld&&wheelSteer!==0){
    const decay=Math.exp(-7*dt);
    setWheel(Math.abs(wheelSteer*decay)<.004?0:wheelSteer*decay);
  }
}
/* Smart steering assist strength: 0 off, 1 gentle, 2 strong (menu toggle,
   Horizon-Chase style option). Default strong — the boards are the enemy. */
let assistLevel=2;
const isCoarse=()=>matchMedia('(pointer:coarse)').matches||document.body.classList.contains('force-touch');
let brakeSince=0;
function input(){
  const brakeOn=!!(keys.KeyS||keys.ArrowDown||touch.brake);
  if(brakeOn&&!brakeSince)brakeSince=performance.now();
  if(!brakeOn)brakeSince=0;
  /* progressive brake: a tap scrubs speed, holding it bites hard */
  const brakeLevel=brakeOn?clamp(.45+(performance.now()-brakeSince)/450*.55,0,1):0;
  const keySteer=((keys.KeyD||keys.ArrowRight)?1:0)-((keys.KeyA||keys.ArrowLeft)?1:0);
  const coarse=isCoarse();
  return{
    gas:!!(keys.KeyW||keys.ArrowUp||touch.gas),
    /* mobile auto-gas: cruise on its own, GAS pedal = extra boost push */
    cruise:coarse&&!brakeOn?388:0,
    brake:brakeOn,brakeLevel,
    /* desktop mouse steering (borrowed from the #2 finisher): hold the
       mouse and steer by pointer position — proportional, like the wheel */
    steer:coarse?wheelSteer:(mouseHeld?clamp((mouseX-W/2)/(W*.30),-1,1):keySteer),
    steerRate:coarse||mouseHeld?11:3.4,
    drift:!!(keys.ShiftLeft||keys.ShiftRight||touch.drift),
    autoDrift:coarse,                 // holding a hard turn drifts (Tour style)
    fire:!!(keys.Space||touch.fire),
    assist:assistLevel,
  };
}
