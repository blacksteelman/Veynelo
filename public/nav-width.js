// This is the shared catalogue / call preference written by the 14.x client.
// 208 was the old "auto" sentinel. A separate saved value is in logical pixels.
export const NAV_DEFAULT=208, NAV_MIN=176, NAV_MAX=360, NAV_FOLDED=64, NAV_KEY='voxora-nav-width';
export const navLimit=(viewport=1280)=>Math.min(NAV_MAX,Math.max(NAV_MIN,Math.round(viewport*.3)));
export function clampNav(px,viewport=1280) {
  const v=Math.round(Number(px));
  if(!Number.isFinite(v))return NAV_DEFAULT;
  if(v<130)return NAV_FOLDED;
  return Math.max(NAV_MIN,Math.min(v,navLimit(viewport)));
}
export function savedNavigation(storage){
  try{
    const raw=storage.getItem(NAV_KEY),n=Number(raw);
    return !raw||!Number.isFinite(n)||n<=0||n===NAV_DEFAULT?null:clampNav(n);
  }catch{return null;}
}
export function setNavigation(html,width,viewport){
  const size=viewport<=900||width==null?null:clampNav(width,viewport);
  for(const key of ['--desk-nav','--vn-nav-user']){
    if(size==null)html.style.removeProperty(key);
    else if(html.style.getPropertyValue(key)!==size+'px')html.style.setProperty(key,size+'px');
  }
  html.classList.toggle('vx-nav-folded',size===NAV_FOLDED);
}
// Paint saved navigation even before the first workspace attaches.
export function installNavWidth({doc=document,win=window,storage=localStorage}={}){
  setNavigation(doc.documentElement,savedNavigation(storage),win.innerWidth);
}
export function nearEdge(x,rect,slack=5){return Boolean(rect)&&rect.width>40&&Math.abs(x-rect.right)<=slack;}
