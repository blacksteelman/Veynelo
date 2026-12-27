// Maximise usable picture area, including partial final rows. Prefer
// symmetry when two arrangements fit similarly on a panoramic display.
export function displayPlan(count,width,height){
  const n=Math.max(1,Math.round(count)||1);
  if(n<2||width<=0||height<=0)return {columns:1,rows:1,strip:'bottom'};
  let best=0,plan;
  const gap=6;
  for(let columns=1;columns<=n;columns++){
    const rows=Math.ceil(n/columns);
    const w=Math.max(1,(width-(columns-1)*gap)/columns);
    const h=Math.max(1,(height-(rows-1)*gap)/rows);
    const footprint=Math.min(w,h*16/9);
    const fairness=Math.min(1,h/96,w/150);
    const excess=(rows*columns-n)/n;
    const sideBySide=n===2&&columns===2&&width>642&&width/height>=1.46;
    const score=footprint*(.83+.17*fairness)*(sideBySide?1.22:1)/(1+excess*.21);
    if(score>best){best=score;plan={columns,rows};}
  }
  // Reserve a horizontal strip on taller stages; on wide stages use the
  // extra width for a side strip without squeezing the main desktop.
  const railCost=Math.min(width*.24,242),bottomCost=Math.min(height*.28,126);
  const fit=(w,h)=>Math.min(w,h*16/9);
  const right=width>=285&&(height<=230||width>=534)&&(width/height>=1.48||fit(width-railCost,height)>fit(width,height-bottomCost)*.97);
  return {...plan,strip:right?'right':'bottom'};
}

// Disallow panning into the bars already produced by object-fit: contain.
export function panLimits(w,h,vw,vh,fill,level){
  if(!vw||!vh||!h||!w||level<=1)return {x:0,y:0};
  const fit=(fill?Math.max:Math.min)(w/vw,h/vh);
  return {x:Math.max(0,(fit*vw*level-w)*.5),y:Math.max(0,(fit*vh*level-h)*.5)};
}
export function nextMode(value){
  return ['focus','rail','grid'].includes(value)?value:'focus';
}

// Size the card to its pixels. A mixed landscape/portrait pair keeps a
// common track so a portrait source never loses its usable height.
export function contactSize(w,h,columns,rows,ratios) {
  const width=Math.max(1,(w-12-Math.max(0,columns-1)*6)/columns);
  const height=Math.max(1,(h-12-Math.max(0,rows-1)*6)/rows);
  const valid=ratios.filter(n=>Number.isFinite(n)&&n>0);
  if(!valid.length)valid.push(16/9);
  return {
    width:Math.floor(Math.min(width,Math.max(...valid)*height+2)),
    height:Math.floor(Math.min(height,width/Math.min(...valid)+2))
  };
}
