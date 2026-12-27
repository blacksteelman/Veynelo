// Original local profile pictures for upload and visual QA. This script isn't
// part of the application and does not simulate peer data, signal or activity.
(index) => {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=300;
  const g=canvas.getContext('2d');
  const circle=(x,y,r,c)=>{g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=c;g.fill();};
  const line=(d,c,w)=>{g.lineCap='round';g.strokeStyle=c;g.lineWidth=w;g.stroke(new Path2D(d))};
  const path=(d,c)=>{g.fillStyle=c;g.fill(new Path2D(d));};
  const ramp=(a,b,x=0,y=0,h=300)=>{
    const f=g.createLinearGradient(x,y,x,y+h);
    f.addColorStop(0,a);f.addColorStop(1,b);return f;
  };
  const night=index===3;
  g.fillStyle=[ramp('#ff6867','#fcbe6e'),ramp('#5c68ea','#9cdaff'),ramp('#83fcdd','#0ca4ad'),ramp('#211953','#e56782')][index];
  g.fillRect(0,0,300,300);
  if(index===0||night){
    for(let k=1;k<42;k++)circle((k*241)%300,(k*k*89)%110,night?k%2+1:1,'#fff8deab');
    const sun=night?195:107;
    circle(sun,105,74,'#ffdd9d24');circle(sun,105,60,'#ffdd9d44');circle(sun,105,46,'#fff9cf');
    path('M-5 156L44 104L68 142L96 121L102 121L125 156L138 147L164 154L209 98L222 94L247 137L262 121L305 159V300H-5Z',night?'#784781':'#bf475f');
    path('M-5 113L39 148L64 154L75 175L119 190L155 181L207 143L220 144L263 109L305 103V300H-5Z',night?'#443775':'#873357');
    path('M-4 188Q88 160 207 193L305 210V300H-4Z',night?'#363d88':'#632f50');
    path('M0 197L300 195V294H0Z',ramp(night?'#ba6eaa':'#ff956a',night?'#463576':'#7c2e55',0,199,90));
    for(let i=0;i<7;i++)line(`M${sun-i*4+Math.sin(i)*18} ${200+i*8}h${12+i*6}`,'#fff7baae',3);
    const ink=night?'#0d0d30':'#201d38';
    path('M-5 188L67 216L138 255L180 245L240 208L305 185V305H-5Z',ink);
    for(let i=0;i<11;i++){
      const x=13+27*i,y=264-Math.abs(150-x)*.44;
      const h=27+(i*15%27)+Math.abs(x-150)*.2;
      path(`M${x} ${y-h}l-13 38h6l-12 24h8l-16 32h54l-16-32h8l-12-24h6Z`,ink);
    }
    if(!night)for(let i=0;i<3;i++)line(`M${149+i*19} ${83-i*9}q6 -3 9 3q2 -6 8 -7`,ink,3);
  } else if(index===1){
    const ink='#111835',light='#fcdda5';
    circle(150,155,118,'#e0faff44');
    line('M43 161C38 17 263 17 257 161',ink,22);
    line('M43 161C39 17 263 17 257 161','#a0c8ff',5);
    path('M58 143 Q50 66 78 53 Q90 51 121 90 Q149 83 181 91 Q205 57 225 55 Q250 80 242 141 Q284 234 155 255 Q20 245 58 143Z',ink);
    path('M76 113L81 76L106 99 M200 101L220 77L228 112','#f796a9');
    for(let x of [105,195]){
      circle(x,155,26,light);
      circle(x+3,154,15,ink);
      circle(x+7,149,6,'#fffff9');
      line(`M${x-21} 197h16`,'#f3949d',9);
    }
    path('M139 184Q150 177 161 184 Q151 205 139 184Z','#fca9a5');
    line('M150 191Q139 210 124 199M150 191Q161 210 176 199',light,5);
    for (const x of [39,261]) {
      g.beginPath();g.roundRect(x-18,134,36,77,17);g.fillStyle=ramp('#ffefd0','#f07c49',0,134,70);g.fill();
      line(`M${x-4} 156v20`,ink,6);
    }
  } else {
    circle(147,150,119,'#ddffff66');
    line('M0 190L78 105M199 133L297 25M165 298L289 175','#f0ffff6b',6);
    g.translate(152,150);g.rotate(-.28);g.translate(-152,-150);
    const ink='#153348',edge='#d1f2ff';
    circle(147,324,109,ink);circle(144,324,94,edge);
    circle(144,136,111,ink);circle(144,134,101,'#eaffff');
    path('M88 146 Q82 68 180 70 Q251 68 250 142 Q251 205 161 204 Q91 204 88 146Z',ramp('#192844','#045476',0,80,107));
    line('M113 119Q135 88 193 95','#62ecea',9);circle(211,98,5,'#fff');
    line('M157 142v17M200 142v17','#fff',10);
    circle(57,152,33,ink);circle(57,152,25,'#c3e7fc');circle(57,152,11,'#f88455');
  }
  return canvas.toDataURL('image/webp',.94);
}
