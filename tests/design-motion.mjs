import assert from 'node:assert/strict';
import {accentTextColor,normalizeDesign} from '../public/design.js';
import {motionAllowed,animateArrival,stopEntranceMotion} from '../public/motion.js';
assert.equal(accentTextColor('#000000'),'#ffffff');
assert.equal(accentTextColor('#ffffff'),'#000000');
assert.equal(accentTextColor('#05061f'),'#ffffff');
assert.equal(accentTextColor('invalid'),'#000000');
const luminance=color=>{const c=color.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722;};
for(let r=0;r<=255;r+=17)for(let g=0;g<=255;g+=17)for(let b=0;b<=255;b+=17){const c='#'+[r,g,b].map(x=>x.toString(16).padStart(2,'0')).join('');const a=luminance(c),t=luminance(accentTextColor(c));assert((Math.max(a,t)+.05)/(Math.min(a,t)+.05)>=4.5,`${c} contrast`);}
const root={dataset:{motion:'on',fx:'balanced'}};
const doc={hidden:false,documentElement:root,defaultView:{matchMedia:()=>({matches:false})}};
root.ownerDocument=doc;
assert.equal(motionAllowed(root),true);
for(const [key,value] of [['motion','off'],['fx','eco']]){const prev=root.dataset[key];root.dataset[key]=value;assert.equal(motionAllowed(root),false);root.dataset[key]=prev;}
doc.hidden=true;assert.equal(motionAllowed(root),false);doc.hidden=false;
doc.defaultView.matchMedia=()=>({matches:true});assert.equal(motionAllowed(root),false);
doc.defaultView.matchMedia=()=>({matches:false});
let calls=[];const anim={cancelled:false,cancel(){this.cancelled=true;}};
const element={ownerDocument:doc,animate(frames,options){calls.push({frames,options});return anim;}};
animateArrival(Array(20).fill(element));
assert.equal(calls.length,20);assert.equal(calls.at(-1).options.delay,175);assert.equal(anim.id,'voxora-entry');
let otherCancelled=false;doc.getAnimations=()=>[anim,{id:'unrelated',cancel(){otherCancelled=true;}}];
stopEntranceMotion(root);assert(anim.cancelled);assert.equal(otherCancelled,false);
root.dataset.motion='off';animateArrival([element]);assert.equal(calls.length,20);
assert.equal(normalizeDesign({motion:false}).motion,false);
console.log('PASS: 4096 accent contrast samples >= 4.5:1; motion preference, eco, hidden, reduced motion; bounded stagger and selective cancellation');
