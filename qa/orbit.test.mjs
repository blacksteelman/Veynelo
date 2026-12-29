import test from 'node:test';
import assert from 'node:assert/strict';
import {
  nearAngle,distributeAngles,touches,intersects,orbitMetrics,
  radiusFromVolume,volumeFromRadius,captionPlan
} from '../public/next/orbit.js';
const tau=Math.PI*2;
const samples=[[310,240,12],[340,380,0],[492,480,64],[1024,536,78],[1278,706,0],[3950,2050,130]];

test('gain is the reversible coordinate, including centre and silence',()=>{
  for(const [w,h,i] of samples)for(let n=2;n<=12;n++){
    const {geo}=orbitMetrics(w,h,i,n);
    assert(geo.near<geo.inner&&geo.inner<geo.outer);
    for(let v=0;v<=200;v++)assert.equal(volumeFromRadius(radiusFromVolume(v,geo),geo),v);
    assert.equal(volumeFromRadius(0,geo),200);
    assert.equal(volumeFromRadius(Math.max(w,h),geo),0);
  }
});
test('angular redistribution does not orbit a full turn or change order',()=>{
  assert(Math.abs(nearAngle(tau-.01,.01)-tau-.01)<.000001);
  for(let n=2;n<12;n++){
    const angles=Array.from({length:n},(_,i)=>i*.456-.37);
    const coords=distributeAngles(angles);
    coords.forEach((a,i)=>{
      assert(Math.abs(a-angles[i])<=Math.PI);
      assert(Math.abs(((coords[(i+1)%n]-a+tau*3)%tau)-tau/n)<1e-5);
    });
    const cost=offset=>coords.reduce((sum,a,i)=>sum+(nearAngle(angles[i],a+offset)-angles[i])**2,0);
    for(let i=1;i<n;i++)assert(cost(0)<=cost(i*tau/n)+1e-5);
  }
});
test('all 12 seats remain reachable even if everyone is at 200%',()=>{
  for(const [w,h,i] of samples)for(let n=2;n<=12;n++){
    const {geo:g,self,peer}=orbitMetrics(w,h,i,n);
    assert(peer>=24,'min hit size '+peer);
    assert(self>=peer,JSON.stringify({w,h,i,self,peer}));
    const center={x:g.cx,y:g.cy,r:self/2};
    for(const r of [g.near,g.inner,g.outer]){
      const people=[center];
      for(let k=0;k<n-1;k++){
        const a=k*tau/(n-1)-Math.PI/2;
        const d={x:g.cx+Math.cos(a)*r,y:g.cy+Math.sin(a)*r,r:peer/2};
        for(const p of people)assert(!touches(d,p,7.99),JSON.stringify({w,h,n,i,p,d}));
        assert(d.x-d.r>=0&&d.x+d.r<=w&&d.y-d.r>=i&&d.y+d.r<=h);
        people.push(d);
      }
    }
  }
});
test('name placement observes portraits, theme bar, focus and hint without moving seats',()=>{
  for(const [w,h,i] of samples){
    const {geo:g,self,peer}=orbitMetrics(w,h,i,12);
    const seats=[{self:true,x:g.cx,y:g.cy,r:self/2,label:44,line:24,height:24}];
    for(let k=0;k<11;k++){
      const a=k*tau/11-Math.PI/2;
      seats.push({x:g.cx+Math.cos(a)*g.inner,y:g.cy+Math.sin(a)*g.inner,r:peer/2,label:k===5?250:68,line:24,height:45});
    }
    const avoid=[{left:w/2-111,top:i,right:w/2+111,bottom:i+36}];
    const plan=captionPlan(seats,w,h,{inset:i,avoid});
    const taken=seats.map(s=>({left:s.x-s.r,top:s.y-s.r,right:s.x+s.r,bottom:s.y+s.r})).concat(avoid);
    assert.equal(seats.length,plan.length);
    for(const item of plan){
      if(item.focusOnly){assert(w<800||h-i<500);continue;}
      const b=item.box;
      assert(b.left>=0&&b.right<=w&&b.top>=i&&b.bottom<=h);
      assert(!taken.some(a=>intersects(a,b)));
      taken.push(b);
    }
  }
});

import {levelContour,recordContour,showContour,clearContour} from '../public/next/field.js';

test('the incoming envelope contains at most one second of measured values and no interpolated silence',()=>{
  const s=levelContour(0,0,215,0,0);
  assert.equal(s.bins.length,16);
  assert.equal(recordContour(s,0,0),'');
  assert.equal(recordContour(s,.5,31),undefined);
  assert.equal(recordContour(s,.3,45),undefined);
  assert.equal(s.bins[0],8);
  const path=recordContour(s,.75,251);
  assert.deepEqual([...s.bins.slice(0,5)],[12,0,0,0,8]);
  assert.equal(path.split('M').length,3);
  assert.equal(recordContour(s,0,1252),'');
  assert.equal(levelContour(0,0,33,0,0),null);
  assert.equal(levelContour(0,0,NaN,0,0),null);
});

test('repeated samples do not rewrite the same path and hidden contours retain no geometry or peak data',()=>{
  let paints=0,commands='';
  const node={samples:levelContour(50,31,125,290,28),trace:{
    setAttribute(key,d){assert.equal(key,'d');commands=d;paints++;},
    removeAttribute(){commands='';}
  }};
  showContour(node,.8,126);
  showContour(node,.8,152);
  assert.equal(paints,1);
  assert.equal(commands.includes('NaN'),false);
  showContour(node,.7,198);
  assert.equal(paints,2);
  showContour(node,0,199);
  assert.equal(commands,'');
  assert.equal(node.samples.bins.some(Boolean),false);
  showContour(node,.5,200);
  assert.equal(commands.split('M').length-1,1);
  clearContour(node);
  assert.equal(commands,'');
  assert.equal(node.samples.last,-1);
});

import {clearCaptionTip} from '../public/next/orbit.js';
test('a focused full name can move out of a neighbour’s seat without crossing the room edge',()=>{
  const covered={left:120,top:120,right:157,bottom:157};
  const free=clearCaptionTip(26,128,220,34,320,500,[covered]);
  assert.ok(free.x>=6&&free.x+220<=314&&free.y+34<=494);
  assert.ok(!intersects({left:free.x,top:free.y,right:free.x+220,bottom:free.y+34},covered));
  assert.deepEqual(clearCaptionTip(20,25,120,34,320,280,[covered]),{x:20,y:25});
});

test('a long Cyrillic label fits at every guest position on the 1366 × 768 ring at type 18',()=>{
  for(const [w,h] of [[709,583],[774,461],[849,661],[1030,510],[1196,870]]){
    const {geo:g,self,peer}=orbitMetrics(w,h,0,12);
    for(let offset=0;offset<11;offset++){
      const sizes=[70,86,66,210,70,85,58,94,108,102,80];
      const seats=[{self:true,x:g.cx,y:g.cy,r:self/2,label:48,line:30,height:30}];
      sizes.forEach((label,k)=>{
        const a=-Math.PI/2+tau*(offset+k)/11;
        seats.push({x:g.cx+Math.cos(a)*g.inner,y:g.cy+Math.sin(a)*g.inner,r:peer/2,line:30,label,height:30});
      });
      const plan=captionPlan(seats,w,h);
      const taken=seats.map(({x,y,r})=>({left:x-r,top:y-r,right:x+r,bottom:y+r}));
      for(const [i,{box:b,w:width,focusOnly}] of plan.entries()){
        assert(!focusOnly&&width>=seats[i].label,[w,h,offset,i].join('/'));
        assert(b.left>=0&&b.right<=w&&b.top>=0&&b.bottom<=h);
        assert(!taken.some(a=>intersects(a,b)));
        taken.push(b);
      }
    }
  }
});

test('a two-word name takes the nearby outer side before it can sit under the listener',()=>{
  const {geo:g,self,peer}=orbitMetrics(709,583,0,12);
  const seats=[{self:true,x:g.cx,y:g.cy,r:self/2,label:48,line:30,height:30}];
  for(let i=0;i<11;i++){
    const angle=-Math.PI/2+i*tau/11;
    seats.push({x:g.cx+Math.cos(angle)*g.inner,y:g.cy+Math.sin(angle)*g.inner,r:peer/2,
      line:30,label:i===3?210:80,height:30,wrapWidth:i===3?124:0,extraLine:24});
  }
  const plan=captionPlan(seats,709,583);
  assert.equal(plan[4].dir,'right');
  assert.equal(plan[4].wrapped,true);
  assert.equal(plan[4].w,124);
  assert(plan[4].box.left>seats[4].x+peer/2);
  assert.equal(plan[0].dir,'down');
  for(const [i,entry] of plan.entries())assert(!plan.some((other,j)=>i!==j&&intersects(entry.box,other.box)));
});
