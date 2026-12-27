// Circular gain view. Shared coordinates are in CSS pixels. Distances depend
// on playback gain, never on the current speech envelope or the frame rate.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const tau=Math.PI*2;

export const volumeFromRadius=(r,{near,inner,outer})=>r<=inner?
  Math.round(200-100*clamp((r-near)/Math.max(1,inner-near),0,1)):
  Math.round(100*(1-clamp((r-inner)/Math.max(1,outer-inner),0,1)));
export const radiusFromVolume=(volume,{near,inner,outer})=>{
  const v=clamp(Number(volume)||0,0,200);
  return v>=100?inner-(v-100)/100*(inner-near):outer-v/100*(outer-inner);
};

export function fieldGeometry(width,height,selfSize=88,topInset=0){
  const usable=Math.max(100,height-topInset);
  const short=Math.min(width,usable),cx=width*.5,cy=topInset+usable*.5;
  const margin=clamp(short*.085,25,72);
  // Leave room for the head at zero gain. On short windows move its
  // caption to a free side rather than pushing the slider off the stage.
  const outer=Math.max(38,short*.5-margin);
  const near=Math.min(outer*.735,Math.max(selfSize*.5+52,short*.194));
  const inner=near+(outer-near)*.47;
  return {cx,cy,near,inner,outer,reach:outer};
}

export function orbitMetrics(width,height,inset,count){
  const size=Math.max(110,Math.min(width,height-inset));
  const n=Math.max(1,count-1);
  const self=Math.round(clamp(size*(count>8?.132:count>4?.155:.179),38,count>8?140:160));
  const geo=fieldGeometry(width,height,self,inset);
  const minChord=n<2?Infinity:2*geo.near*Math.sin(Math.PI/n);
  const maxAtEdge=Math.max(20,(size*.5-geo.outer)*2-12);
  const maxAtCentre=2*geo.near-self-20;
  const base=Math.max(42,size*(count>8?.108:count>5?.129:.149));
  const peer=Math.max(20,Math.floor(Math.min(116,self,base,maxAtEdge,maxAtCentre,minChord-8)));
  return {self:Math.max(24,Math.min(self,Math.floor(geo.near*2-peer-16))),peer,geo};
}

// SmoothUI Orbital Image Wheel uses the shortest angular delta. A rotation
// through 359° → 0° is one step. A participant should never orbit the room to
// cross the seam. There is no inertia or automatic rotation in this view.
export function nearAngle(from,to){
  return from+Math.atan2(Math.sin(to-from),Math.cos(to-from));
}
export function distributeAngles(angles){
  if(angles.length<=1)return [...angles];
  const count=angles.length;
  const base=-Math.PI/2+(count%2?0:Math.PI/count);
  const norm=a=>((a%tau)+tau)%tau;
  const sorted=angles.map((angle,index)=>({angle,index,at:norm(angle-base)})).sort((a,b)=>a.at-b.at);
  // Rotational matching preserves order but minimises total angular travel
  // on join/leave. For 11 guests the full search costs just 121 deltas.
  let best,score=Infinity;
  for(let offset=0;offset<count;offset++){
    const candidate=[];
    let work=0;
    for(let i=0;i<count;i++){
      const {angle,index}=sorted[i];
      const target=nearAngle(angle,base+(i+offset)*tau/count);
      work+=(angle-target)**2;
      candidate[index]=target;
    }
    if(work<score){score=work;best=candidate;}
  }
  return best;
}

// Keep the big orbit sparse enough to expose both keyboard rings. This
// uses true circular distance, so two diagonal neighbours can still fit.
export const touches=(a,b,gap=8)=>(a.x-b.x)**2+(a.y-b.y)**2<(a.r+b.r+gap)**2;

export const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;

// Allocate a measured name line, optional volume and music. Try the nearest
// side first, drop optional detail last, never cover the portrait or a button.
export function captionPlan(seats,width,height,{inset=0,avoid=[]}={}){
  const taken=seats.map(({x,y,r})=>({left:x-r-4,right:x+r+4,top:y-r-4,bottom:y+r+4})).concat(avoid);
  const result=[];
  const compact=height-inset<440||width<520;
  const sorted=seats.map((s,i)=>({...s,i})).sort((a,b)=>{
    // Positions near a corner have fewer usable options.
    const priority=s=>s.self?-Infinity:Math.min(s.x,width-s.x,s.y-inset,height-s.y);
    return priority(a)-priority(b);
  });
  for(const s of sorted){
    const {x,y,r}=s;
    const side=x<width/2?'left':'right',reverse=side==='left'?'right':'left';
    const edge=y<inset+(height-inset)/2?'up':'down';
    const dirs=(compact||seats.length>=7)&&!s.self?[side,edge,'down','up',reverse]:['down',side,'up',reverse];
    let choice;
    const wanted=clamp(Math.ceil(s.label),38,Math.min(208,Math.max(114,width*.44)));
    const widths=[...new Set([wanted,Math.min(wanted,160),Math.min(wanted,110),Math.min(wanted,78),Math.min(wanted,56),38])];
    const distance=r+(compact?9:11);
    for(const details of [true,false]){
      const h=details?s.height:s.line;
      for(const w of widths){
        for(const dir of new Set(dirs)){
          const left=dir==='left'?x-distance-w:dir==='right'?x+distance:x-w*.5;
          const top=dir==='down'?y+distance:dir==='up'?y-distance-h:y-h*.5;
          const box={left,top,right:left+w,bottom:top+h};
          if(left<2||top<inset+2||box.right>width-2||box.bottom>height-2||taken.some(t=>intersects(box,t)))continue;
          choice={dir,w,box,details};break;
        }
        if(choice)break;
      }
      if(choice)break;
    }
    if(choice)taken.push(choice.box);
    // Very tight screens keep the complete name in the button, tooltip and
    // context sheet. The label appears on hover or focus, clamped to the field.
    result[s.i]=choice||{dir:y>height*.5?'up':'down',w:Math.min(88,Math.floor(2*Math.min(x,width-x)-4)),details:false,focusOnly:true};
  }
  return result;
}

export const ringMarkup=`<span class="vn-orbit-halo" aria-hidden="true"></span><svg viewBox="0 0 100 100" class="vn-orbit-envelope" fill="none" aria-hidden="true">
  <circle class="vn-orbit-rail" pathLength="100" cx="50" cy="50" r="46"/>
  <circle class="vn-orbit-level" pathLength="100" cx="50" cy="50" r="46"/>
</svg>`;
