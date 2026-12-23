
"use strict";
/* ================================================================
   SLAPSHOT KART — an original ice-rink kart racer.
   Core hook: drifting banks hockey pucks; pucks are ammunition.
   Single file, no network, no assets: everything is drawn in code.
   ================================================================ */
const cv=document.getElementById('game'),ctx=cv.getContext('2d');
const mini=document.getElementById('mini'),mctx=mini.getContext('2d');
let W=0,H=0,DPR=1;
function resize(){DPR=Math.min(devicePixelRatio||1,1.25);W=innerWidth;H=innerHeight;cv.width=W*DPR;cv.height=H*DPR;ctx.setTransform(DPR,0,0,DPR,0,0);}
addEventListener('resize',resize);resize();
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const TAU=Math.PI*2;
function angDiff(a,b){let d=(a-b)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d;}
function fmtTime(s){if(!isFinite(s)||s==null)return"--:--.-";const m=Math.floor(s/60),r=s-m*60;return m+":"+(r<10?"0":"")+r.toFixed(1);}

/* ---------------- Tracks (closed Catmull-Rom splines) ---------------- */
const TRACKS=[
 {name:"RINK ROYALE",meta:"SIGNATURE CIRCUIT · 8 CORNERS",
  desc:"A frozen championship rink: faceoff circles, red line start, boards all round. The full slapshot experience.",
  sky:["#0a2c52","#123f74"],ice:"#bfe3f7",road:"#3d6ea8",roadEdge:"#eaf6ff",
  pts:[[0,-620],[430,-600],[760,-430],[820,-60],[620,240],[700,560],[360,760],[-60,700],[-430,780],[-760,560],[-700,180],[-860,-160],[-700,-520],[-340,-700]]},
 {name:"FROZEN LAKE GP",meta:"FAST & FLOWING · LONG STRAIGHTS",
  desc:"A windswept lake circuit with a huge top-speed straight and cracked-ice patches on the racing line.",
  sky:["#07263f","#0f4a6e"],ice:"#a8d8f0",road:"#35648f",roadEdge:"#dff2ff",
  pts:[[0,-760],[560,-720],[980,-420],[900,60],[1080,470],[640,820],[60,720],[-420,880],[-920,640],[-820,120],[-1020,-330],[-620,-700]]},
 {name:"MIDNIGHT ARENA",meta:"TIGHT & TECHNICAL · NIGHT RACE",
  desc:"Floodlit night arena. Short, twisty, boards close in — drift-charge every corner or get buried.",
  sky:["#02081a","#081a3d"],ice:"#274b73",road:"#1d3a63",roadEdge:"#cfe9ff",night:true,
  pts:[[0,-520],[380,-560],[640,-330],[470,-40],[680,300],[430,600],[40,520],[-300,660],[-640,430],[-520,60],[-700,-280],[-380,-560]]},
];
const ROAD_HALF=140;               // nominal half width; actual width varies per sample (p.half)
function buildTrack(def){
  const P=reverseDir?[...def.pts].reverse():def.pts,n=P.length,samples=[];
  const per=48;
  for(let i=0;i<n;i++){
    const p0=P[(i-1+n)%n],p1=P[i],p2=P[(i+1)%n],p3=P[(i+2)%n];
    for(let j=0;j<per;j++){
      const t=j/per,t2=t*t,t3=t2*t;
      samples.push({
        x:.5*((2*p1[0])+(-p0[0]+p2[0])*t+(2*p0[0]-5*p1[0]+4*p2[0]-p3[0])*t2+(-p0[0]+3*p1[0]-3*p2[0]+p3[0])*t3),
        y:.5*((2*p1[1])+(-p0[1]+p2[1])*t+(2*p0[1]-5*p1[1]+4*p2[1]-p3[1])*t2+(-p0[1]+3*p1[1]-3*p2[1]+p3[1])*t3)});
    }
  }
  const N=samples.length;let len=0;
  for(let i=0;i<N;i++){const a=samples[i],b=samples[(i+1)%N];
    a.dx=b.x-a.x;a.dy=b.y-a.y;a.seg=Math.hypot(a.dx,a.dy)||1;len+=a.seg;
    a.tx=a.dx/a.seg;a.ty=a.dy/a.seg;a.nx=-a.ty;a.ny=a.tx;a.s=len;}
  for(let i=0;i<N;i++){const a=samples[i],b=samples[(i+14)%N];
    a.curve=Math.abs(angDiff(Math.atan2(b.ty,b.tx),Math.atan2(a.ty,a.tx)));}
  /* Variable width: wide on straights and corner entries (forgiving),
     gently pinched on a few flowing sections. Width anticipates the
     corner ahead so the entry is already wide when you arrive. */
  const rawHalf=new Array(N);
  for(let i=0;i<N;i++){
    let cf=0;
    for(let o=-6;o<=28;o++)cf=Math.max(cf,samples[(i+o+N)%N].curve);
    const wave=Math.sin(samples[i].s/len*TAU*3+1.3)*9;
    rawHalf[i]=clamp(120+54*clamp((cf-.18)/.52,0,1)+wave,112,182);
  }
  for(let i=0;i<N;i++){                       // smooth so edges never step
    let sum=0;for(let o=-14;o<=14;o++)sum+=rawHalf[(i+o+N)%N];
    samples[i].half=sum/29;
  }
  /* Brake zones (borrowed from the #2/#3/#5 finishers' brake markers):
     yellow warning bands on the ice before genuinely sharp corners. */
  const brakeZone=new Uint8Array(N),brakeBoards=[];
  for(let i=0;i<N;i++){
    const c=samples[i].curve;
    if(c>.5&&c>=samples[(i-8+N)%N].curve&&c>=samples[(i+8)%N].curve){
      for(let o=-46;o<=-14;o++)brakeZone[(i+o+N)%N]=1;
      const bb=(i-48+N)%N;
      if(!brakeBoards.some(x=>Math.min(Math.abs(x-bb),N-Math.abs(x-bb))<64))
        brakeBoards.push(bb);
    }
  }
  let minX=1e9,maxX=-1e9,minY=1e9,maxY=-1e9;
  samples.forEach(p=>{minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);minY=Math.min(minY,p.y);maxY=Math.max(maxY,p.y);});
  return{def,samples,N,len,bounds:{minX,maxX,minY,maxY},brakeZone,brakeBoards};
}
function nearestIdx(tr,x,y,hint){
  let best=hint,bd=1e18;const N=tr.N;
  for(let o=-46;o<=46;o++){const i=(hint+o+N)%N,p=tr.samples[i];
    const d=(p.x-x)*(p.x-x)+(p.y-y)*(p.y-y);if(d<bd){bd=d;best=i;}}
  return{idx:best,dist:Math.sqrt(bd)};
}

