// An original two-contour transport glyph in a 24-unit icon grid.
// Frame data is authored here. Bodymovin renders and interpolates the contours,
// Anime.js times the small compression as the two stems meet.
import {animate} from 'animejs';

const hold=k=>({a:0,k});
const zero=[0,0,0];
const transform={p:hold(zero),a:hold(zero),r:hold(0),s:hold([100,100,100]),o:hold(100)};
const points=v=>({c:true,v,i:v.map(()=>[0,0]),o:v.map(()=>[0,0])});
const N=18;
const stem=(index,start,end)=>({
  ind:index,ty:4,nm:'Stem '+index,ip:0,op:N+1,st:0,sr:1,
  ks:transform,ao:0,
  shapes:[
    {ty:'sh',nm:'Stem outline',ks:{a:1,k:[
      {t:0,s:[points(start)],e:[points(end)],o:{x:.23,y:.14},i:{x:.17,y:1}},
      {t:N,s:[points(end)]}
    ]}},
    {ty:'fl',nm:'Foreground',c:hold([1,1,1,1]),o:hold(100),r:1},
  ]
});
const glyph={v:'5.13.0',nm:'VEYNELO pause / resume',w:24,h:24,ip:0,op:N+1,fr:108,ddd:0,assets:[],layers:[
  stem(1,[[5,4],[9.5,4],[9.5,20],[5,20]],[[6,4],[13,7.83],[13,16.17],[6,20]]),
  stem(2,[[14.5,4],[19,4],[19,20],[14.5,20]],[[13,7.83],[20.5,11.94],[20.5,12.06],[13,16.17]])
]};
const response={scale:1,angle:0};
const shoulder=animate(response,{
  scale:[{to:.878,duration:50,ease:'out(2)'},{to:1.031,duration:68,ease:'inOut(2)'},{to:1,duration:62,ease:'inOut(2)'}],
  angle:[{to:-5,duration:40,ease:'out(2)'},{to:1,duration:65,ease:'inOut(2)'},{to:0,duration:75,ease:'out(2)'}],
  autoplay:false
});
const snap=Array.from({length:N+1},(_,i)=>{
  shoulder.seek(i*10);
  return [+response.scale.toFixed(4),+response.angle.toFixed(2)];
});
shoulder.cancel();
process.stdout.write(JSON.stringify({glyph,snap}));
