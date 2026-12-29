// Circular gain view. Shared coordinates are in CSS pixels. Distances depend
// on playback gain, never on the current speech envelope or the frame rate.
import {panFor} from '../voice-tune.js';

// Use azimuth alone. Changing the radial gain must not pull the same voice
// sideways. Leave some sound in the opposite ear, even at a horizontal seat.
export function seatBalance(angle){
  if(!Number.isFinite(angle))return null;
  const x=Math.cos(angle);
  return Math.abs(x)<.04?0:panFor(x,1,.62);
}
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
    // A wide name needs first choice of the space beside the centre
    // portrait. The very short self label can move to another side.
    const priority=s=>!compact&&seats.length>=7&&s.label>145?-s.label:
      s.self?-1:Math.min(s.x,width-s.x,s.y-inset,height-s.y);
    return priority(a)-priority(b);
  });
  for(const s of sorted){
    const {x,y,r}=s;
    const side=x<width/2?'left':'right',reverse=side==='left'?'right':'left';
    const edge=y<inset+(height-inset)/2?'up':'down';
    const dirs=(compact||seats.length>=7)&&!s.self?[side,edge,'down','up',reverse]:['down',side,'up',reverse];
    let choice;
    // Long names need the same space as the actual scaled font. On narrow
    // windows slide a label along a side, keeping its own seat above/below it.
    const wanted=clamp(Math.ceil(s.label),32,Math.min(312,Math.max(128,width*.5)));
    const stacked=s.wrapWidth>0&&s.wrapWidth<wanted;
    const widths=[wanted,...[190,145,108,90,74,63,55,47,40,34].filter(v=>v<wanted)];
    const distance=r+(compact?9:11);
    const options=[...new Set(dirs)];
    for(const details of [true,false]){
      for(const target of widths){
        // Prefer a natural break beside the outer edge over a long tag
        // pointing at the listener in the middle of the room.
        const candidates=target===wanted&&stacked?
          [[target,false,[side,edge]],[s.wrapWidth,true,[side,edge]],[target,false,options],[s.wrapWidth,true,options]]:
          [[target,false,options]];
        for(const [w,wrapped,edges] of candidates){
          const h=(details?s.height:s.line)+(wrapped?(s.extraLine||s.line):0);
          for(const dir of edges){
            const side=dir==='left'||dir==='right';
            const left=dir==='left'?x-distance-w:dir==='right'?x+distance:x-w*.5;
            const top=dir==='down'?y+distance:dir==='up'?y-distance-h:y-h*.5;
            const low=side?inset+2-top:2-left,high=side?height-2-top-h:width-2-left-w;
            // On a large ring a long name may fit in the gap just above
            // or below the centre portrait. Keep its near corner level with
            // the avatar so that the attachment stays visually unambiguous.
            const reach=!compact&&w>145?r+h*.5-4:Math.min(h*.48,r*.75);
            const span=side?reach:w*.5-4;
            if(low>span||high< -span||high<low)continue;
            const offset=clamp(0,low,high);
            // A touching edge is the nearest available gap after a collision.
            // Check it in both directions before falling back to an ellipsis.
            const variants=[offset];
            for(let i=0;i<variants.length;i++){
              const delta=variants[i],dx=side?0:delta,dy=side?delta:0;
              const box={left:left+dx,top:top+dy,right:left+dx+w,bottom:top+dy+h};
              if(box.left<1.9||box.top<inset+1.9||box.right>width-1.9||box.bottom>height-1.9)continue;
              const hit=taken.find(t=>intersects(box,t));
              if(!hit){choice={dir,w,box,details,dx,dy,wrapped};break;}
              if(i===0)for(const next of (side?[hit.top-top-h-2,hit.bottom-top+2]:[hit.left-left-w-2,hit.right-left+2])){
                if(Math.abs(next)<=span&&next>=low&&next<=high)variants.push(next);
              }
            }
            if(choice)break;
          }
          if(choice)break;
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

// Floating UI gives the preferred coordinates and applies viewport clipping.
// Place the tip in the closest empty gap if a neighbour would be obscured.
// Only a currently focused or hovered truncated name needs this calculation.
export function clearCaptionTip(x,y,w,h,width,height,blocked){
  const margin=6;
  const inside=(x,y)=>x>=margin&&y>=margin&&x+w<=width-margin&&y+h<=height-margin;
  const free=(x,y)=>inside(x,y)&&!blocked.some(rect=>intersects(rect,{left:x,top:y,right:x+w,bottom:y+h}));
  if(free(x,y))return {x,y};
  const xs=new Set([x,margin,width-margin-w]),ys=new Set([y,margin,height-margin-h]);
  for(const r of blocked){
    xs.add(r.left-margin-w);xs.add(r.right+margin);
    ys.add(r.top-margin-h);ys.add(r.bottom+margin);
  }
  let best={x,y},distance=Infinity;
  for(const a of xs)for(const b of ys){
    const d=(a-x)**2+(b-y)**2;
    if(d<distance&&free(a,b)){best={x:a,y:b};distance=d;}
  }
  return best;
}
