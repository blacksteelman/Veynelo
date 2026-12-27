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
