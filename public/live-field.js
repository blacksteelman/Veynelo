import {move} from './next/move.js';
import {connectBeam,showContour,clearContour,engrave,backingScale,fieldColors} from './next/field.js';
import {seatBalance,volumeFromRadius,radiusFromVolume,fieldGeometry,orbitMetrics,distributeAngles,nearAngle,captionPlan,clearCaptionTip,touches,ringMarkup} from './next/orbit.js';
export {volumeFromRadius,radiusFromVolume,fieldGeometry};
import {paintSlider} from './next/controls.js';
import {emojiArt} from './next/emoji.js';
import {musicService} from './music.js';
import {createOnsetTracker} from './voice-visual.js';
import {frameGap} from './frame-pace.js';
import {LUCIDE} from './vendor/icons/lucide.js';
const SCREEN_ICON=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LUCIDE['monitor-up']}</svg>`;
import {effectiveAccent} from './avatar-visuals.js';
import {STATUSES,handQueue} from './room-social.js';
import {fadeOutClone} from './motion.js';
import {openEmojiPicker} from './emoji-picker.js';
import {computePosition, autoUpdate, offset, flip, shift} from './vendor/floating-ui/floating-ui.dom.browser.min.mjs';
// Live room field. People sit around you on a quiet dot field:
// distance from the centre IS the playback volume (the same 0–200% value as the
// slider): inside the inner ring you boost, on it 100%, at the outer ring silence.
// Waves are emitted only from each avatar's measured voice level (--voice-level),
// never from timers, and are skipped entirely for reduced motion / eco mode.
const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
export const REACTIONS=['👋','👏','😂','❤️','🔥'];
// Magnetic detent: near 100% the value settles on 100%, so "back to normal" is easy by hand.
export function detentVolume(volume){const v=Math.round(clamp(volume,0,200));return Math.abs(v-100)<=7?100:v;}
export function createLiveField({state,esc,avatarMarkup,speakingNow,setVolume,toggleMute,inspect,onBalance=()=>{},activityMarkup=()=>'',onDetent=()=>{},react=()=>{},greet=()=>{},linkState=()=>'good',linkStats=()=>'',selfActions={},moderation={},storage=globalThis.localStorage}){
  let host=null,root=null,canvas=null,ctx=null,layer=null,peopleEl=null,pop=null,hint=null,resizeObserver=null,themeObserver=null,barObserver=null,frame=0,idle=0,last=0;
  let W=0,H=0,dpr=1,inset=0,geo=null,dots=[],rings=[],colors={glow:1,voices:{}},dirty=true,lit=false,ready=false,adjusting=false;
  let beams=null,ink=null;
  const asleep=()=>document.hidden||state.backgroundVisualsPaused||document.documentElement.dataset.background==='1';
  const deferred=new Set();
  function later(callback,delay) {
    const task=setTimeout(()=>{deferred.delete(task);if(root?.isConnected&&!asleep())callback();},delay);
    deferred.add(task);
  }
  const eco=()=>['eco','off'].includes(document.documentElement.dataset.fx);
  const onsets=createOnsetTracker();
  const sparks=[];const fullFx=()=>document.documentElement.dataset.fx==='full'&&(!document.documentElement.dataset.motionMode||document.documentElement.dataset.motionMode==='full');
  const nodes=new Map(),emit=new Map();let popFor='',popCleanup=null,focusId='',focusSaved=new Map(),focusBar=null;const flights=[];
  let surfaceKey='',fontSize=14,finishFit=0,captionTip=null;
  const roomKey=()=>encodeURIComponent(String(state.roomId||'').toLowerCase());
  const angleKey=p=>`voxora-field-angle:${roomKey()}:${encodeURIComponent(String(p.name||'').trim().toLocaleLowerCase('ru-RU'))}`;
  const readAngle=p=>{try{const v=Number(storage?.getItem(angleKey(p)));return Number.isFinite(v)&&storage.getItem(angleKey(p))!==null?v:null;}catch{return null;}};
  const saveAngle=(p,a)=>{try{storage?.setItem(angleKey(p),String(Math.round(a*1000)/1000));}catch{}};
  const motionAllowed=()=>!asleep()&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&document.documentElement.dataset.motion!=='off'&&!['minimal','disabled'].includes(document.documentElement.dataset.motionMode)&&!eco();
  const list=()=>[...state.participants.values()];
  const others=()=>list().filter(p=>p.id!==state.selfId).sort((a,b)=>String(a.name).localeCompare(String(b.name),'ru'));
  const voiceOf=p=>colors.voices[effectiveAccent(p?.profile?.accent,p?.name)]||'170 160 232';
  const volumeOf=p=>clamp(Number(p?.volume??100),0,200);
  // Profile edits can replace a portrait without remounting the field.
  function portrait(node){
    if(node&&!node.avatar?.isConnected)node.avatar=node.el.querySelector('.avatar-stage');
    return node?.avatar;
  }
  const TAU=Math.PI*2,norm=a=>((a%TAU)+TAU)%TAU,labelsDirty=()=>{dirty=true;};
  // Middle of the widest free sector, so newcomers never land on someone.
  function freeAngle(except=''){
    const taken=[...nodes.entries()].filter(([id,n])=>id!==except&&id!==state.selfId&&n.angle!=null).map(([,n])=>norm(n.angle)).sort((x,y)=>x-y);
    if(!taken.length)return -Math.PI*.75;
    let best=-1,at=0;for(let i=0;i<taken.length;i++){const from=taken[i],to=i+1<taken.length?taken[i+1]:taken[0]+TAU,gap=to-from;if(gap>best){best=gap;at=from+gap/2;}}
    return at;
  }
  function angleOf(p){
    const node=nodes.get(p.id);if(node?.angle!=null)return node.angle;
    const stored=readAngle(p);
    // A remembered place wins unless someone already sits there.
    if(stored!=null)return stored;
    return freeAngle(p.id);
  }
  // Collision resolution is angular. Never change the chosen distance
  // (audio gain) to make room for another person. No layout reads on drag.
  const discAt=(id,x,y)=>({x,y,r:nodes.get(id)?.radius||28});
  function separated(id,angle,r,orNull=false){
    if(!geo)return angle;
    const discs=[];
    for(const [oid,n] of nodes){
      if(oid===id)continue;const op=state.participants.get(oid);if(!op)continue;
      if(oid===state.selfId){discs.push(discAt(oid,geo.cx,geo.cy));continue;}
      if(n.angle==null)continue;const or=n.dragRadius??radiusFromVolume(volumeOf(op),geo);
      discs.push(discAt(oid,geo.cx+Math.cos(n.angle)*or,geo.cy+Math.sin(n.angle)*or));
    }
    const clash=ang=>{const d=discAt(id,geo.cx+Math.cos(ang)*r,geo.cy+Math.sin(ang)*r);return discs.some(o=>touches(d,o));};
    if(!clash(angle))return angle;
    const step=Math.min(.12,6/Math.max(r,1));
    for(let k=1;k*step<=Math.PI;k++)for(const dir of [1,-1]){const c=angle+dir*k*step;if(!clash(c))return c;}
    return orNull?null:angle;
  }
  // In a big room (up to 12), if two portraits overlap, everyone keeps their order around
  // you but is spread evenly over the circle. The remembered places are not overwritten: a smaller room uses them again.
  function spreadEvenly(balance=false){
    if(!geo)return false;
    const others=[...nodes.entries()].filter(([id,n])=>id!==state.selfId&&n.angle!=null&&n.dragRadius==null&&state.participants.get(id));
    if(others.length<2)return false;
    const free=balance&&others.every(([id])=>readAngle(state.participants.get(id))==null);
    if([...nodes.values()].some(n=>n.dragRadius!=null))return false;
    const discs=others.map(([id,n])=>{const r=radiusFromVolume(volumeOf(state.participants.get(id)),geo);return discAt(id,geo.cx+Math.cos(n.angle)*r,geo.cy+Math.sin(n.angle)*r);});
    const clash=discs.some((disc,i)=>discs.slice(0,i).some(other=>touches(disc,other)));
    if(!clash&&!free)return false;
    const result=distributeAngles(others.map(([,n])=>n.angle));
    if(others.every(([,n],i)=>Math.abs(n.angle-result[i])<.0001))return false;
    others.forEach(([,n],i)=>{n.angle=result[i];});
    labelsDirty();return true;
  }
  function positionOf(p){
    if(p.id===state.selfId)return [geo.cx,geo.cy];
    const node=nodes.get(p.id),r=node?.dragRadius??radiusFromVolume(volumeOf(p),geo);
    return [geo.cx+Math.cos(node.angle)*r,geo.cy+Math.sin(node.angle)*r];
  }
  const volumeLabel=v=>v===0?'тишина':`${Math.round(v)}%`;
  const flash=(el,cls,ms)=>{el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls);setTimeout(()=>el.classList.remove(cls),ms);};
  // The room's light follows the loudest voice you hear (read by the ambient in CSS as --room-voice / --room-voice-rgb).
  let roomGlow=0,roomGlowRgb='';
  function setRoomGlow(level,rgb){
    if(!['zone','terminal'].includes(document.documentElement.dataset.design))return;
    const targets=[document.getElementById('vxWrist'),document.getElementById('vxPdaLeds')].filter(Boolean);
    if(Math.abs(level-roomGlow)>.04||(level===0&&roomGlow!==0)){roomGlow=level;targets.forEach(t=>t.style.setProperty('--room-voice',level.toFixed(2)));}
    if(rgb&&rgb!==roomGlowRgb){roomGlowRgb=rgb;targets.forEach(t=>t.style.setProperty('--room-voice-rgb',rgb));}
  }
  function personMarkup(p){
    const self=p.id===state.selfId,avatar=avatarMarkup(p,'field-avatar-media');
    const game=gameSatellite(p),badges=badgesFor(p),status=STATUSES[p.social?.status]&&p.social.status!=='online'?STATUSES[p.social.status].label:'';
    const listening = Object.hasOwn(musicService,p.music?.service) && p.music.title
      ? ['♫ ' + p.music.title, p.music.artist, musicService[p.music.service]].filter(Boolean).join(' · ') : '';
    const music = listening ? `<small class="field-music" title="${esc(listening)}">${esc(listening)}</small>` : '';
    const said=[p.deafened?'звук выключен':p.muted?'микрофон выключен':'',status,listening,p.social?.hand?'хочет сказать':'',p.screenSharing?'в эфире':''].filter(Boolean).join(', ');
    const name=self?'Ты':p.name;
    const action=self?'Enter — твои быстрые действия':'↑ и ↓ — громкость, Shift — точно, Ctrl + ← и → — место, Home — 100%, Enter — действия';
    const caption=self?name:`${name}: ${volumeLabel(volumeOf(p))}`;
    const label=`${caption}${said?', '+said:''}. ${action}`;
    return `<button type="button" class="field-avatar${self?' field-self':''}" title="${esc(name)} · ${action}" aria-label="${esc(label)}" aria-haspopup="dialog">${avatar}${ringMarkup}${game}${badges}</button>
      <span class="field-caption"><b class="field-name"><span>${esc(name)}</span></b>${self?'':'<small class="field-volume">'+volumeLabel(volumeOf(p))+'</small>'}${music}</span>`;
  }
  const MIC_OFF_ICON=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LUCIDE['mic-off']||''}</svg>`;
  const DEAF_ICON=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LUCIDE['volume-x']||''}</svg>`;
  function badgesFor(p){
    const queue=handQueue(list()),place=queue.indexOf(p.id)+1,status=STATUSES[p.social?.status];
    const audioState=p.deafened?`<span class="field-audio-state is-deaf" title="Звук выключен" aria-label="Звук выключен">${DEAF_ICON}</span>`:p.muted?`<span class="field-audio-state is-muted" title="Микрофон выключен" aria-label="Микрофон выключен">${MIC_OFF_ICON}</span>`:'';
    return audioState
      +(p.social?.hand?`<span class="field-hand" title="Хочет сказать${queue.length>1?' · '+place+'-й в очереди':''}">✋${queue.length>1?`<small>${place}</small>`:''}</span>`:'')
      +(status?.icon?`<span class="field-status" data-status="${esc(p.social.status)}" title="${esc(status.label)}">${status.icon}</span>`:'')
      +(p.screenSharing?`<span class="field-screen" title="В эфире">${SCREEN_ICON}</span>`:'');
  }
  function gameSatellite(p){
    if(!p.activity?.enabled&&!p.activity?.name)return '';
    const holder=document.createElement('div');holder.innerHTML=activityMarkup(p);
    const icon=holder.querySelector('.game-icon,svg')?.outerHTML||'';const time=holder.querySelector('[data-game-start]')?.outerHTML||'';
    return `<span class="field-game" title="${esc(p.activity.name)}"><span class="field-game-icon">${icon}</span><span class="field-game-text"><b>${esc(p.activity.name)}</b>${time?`<small>${time}</small>`:''}</span></span>`;
  }
  const signature=p=>JSON.stringify([p.name,p.profile?.frame,p.profile?.accent,p.profile?.motion,p.profile?.avatarData?.length,p.profile?.avatarData?.slice?.(-24),p.muted,p.deafened,p.id===state.selfId,p.activity?.name,p.activity?.startedAt,p.activity?.icon?.length,p.activity?.enabled,p.music?.trackId,p.music?.title,p.music?.artist,p.social?.hand,p.social?.handAt,p.social?.status,p.screenSharing,handQueue(list()).join()]);
  function sync(){
    if(!root||!geo)return;
    const people=list(),wanted=new Set(people.map(p=>p.id));
    fitOrbit(people.length);
    const changed=nodes.size!==wanted.size||people.some(p=>!nodes.has(p.id));
    for(const [id,node] of nodes)if(!wanted.has(id)){
      // Leaving: the person dims out where they sat; the field keeps no gap.
      if(ready&&motionAllowed()){node.el.inert=true;node.el.classList.add('is-leaving');node.el.setAttribute('aria-hidden','true');setTimeout(()=>node.el.remove(),165);}else node.el.remove();
      hideCaption(id);
      node.beam?.remove();node.trace?.remove();nodes.delete(id);emit.delete(id);onsets.forget(id);labelsDirty();if(popFor===id)closePop();
    }
    root.classList.toggle('is-packed',people.length>8);
    root.classList.toggle('has-stereo',Boolean(state.circleStereo));
    root.classList.toggle('is-crowded',people.length>4);
    for(const p of people){
      let node=nodes.get(p.id);
      if(!node){const el=document.createElement('div');el.className='field-person';el.setAttribute('role','listitem');el.dataset.fieldPeer=p.id;node={el,angle:null,sig:'',lv:0,arriving:ready};nodes.set(p.id,node);peopleEl.append(el);bindPerson(p.id,el);}
      if(node.angle==null&&p.id!==state.selfId){node.angle=geo?separated(p.id,angleOf(p),radiusFromVolume(volumeOf(p),geo)):angleOf(p);labelsDirty();}
      // Re-render around the greet chip without detaching it: a node removed mid-press loses its click.
      const sig=signature(p);if(sig!==node.sig){hideCaption(p.id);const focused=document.activeElement===node.el.querySelector('.field-avatar');node.sig=sig;node.accessibleVolume=volumeOf(p);for(const child of [...node.el.children])if(!child.classList.contains('field-wave'))child.remove();node.el.insertAdjacentHTML('afterbegin',personMarkup(p));node.el.classList.toggle('is-self',p.id===state.selfId);
        node.avatar=node.el.querySelector('.avatar-stage');node.link=null;
        node.levelArc=node.el.querySelector('.vn-orbit-level');
        node.halo=node.el.querySelector('.vn-orbit-halo');
        node.lv=-1;
        if(focused)node.el.querySelector('.field-avatar').focus({preventScroll:true});
        if(popFor===p.id)positionPop();
      }
      if(node.arriving){node.arriving=false;if(motionAllowed()){node.el.classList.add('is-arriving');setTimeout(()=>node.el.classList.remove('is-arriving'),230);}}
    }
    // Batch the layout reads. Changing one participant's label must not force
    // the browser to lay the entire field out again before measuring the next.
    for (const node of nodes.values()) node.radius=portrait(node)?.offsetHeight/2||38;
    if(changed||people.length>6||dirty)spreadEvenly(changed);
    arrangeCaptions(people);
    for(const p of people)place(p);
    ready=true;
    root.classList.toggle('is-alone',people.length<=1);
    // Alone: a small card with the one useful action, instead of a grey caption.
    let invite=root.querySelector('.field-invite');
    if(people.length<=1&&!invite){invite=document.createElement('div');invite.className='field-invite';
      invite.innerHTML='<b>В комнате только ты</b><span>Позови друзей — они появятся вокруг тебя</span><button type="button">Пригласить друзей</button>';
      invite.querySelector('button').addEventListener('click',()=>document.querySelector('#copy.invite-button,#copy')?.click());
      root.append(invite);}
    else if(people.length>1&&invite)invite.remove();root.classList.toggle('is-deafened',Boolean(state.deafened));
    if(popFor)syncPop();
  }
  // Fit a caption to a free side of its portrait, without changing gain or
  // reading layout during animation. On short screens use the free horizontal space.
  function arrangeCaptions(people){
    if(!W||!H||!geo||!people.length)return;
    const compact=H-inset<440||W<520;
    const first=nodes.get(people[0].id).el.querySelector('.field-name');
    const style=getComputedStyle(first),size=parseFloat(style.fontSize)||fontSize;
    const line=Math.ceil(parseFloat(style.lineHeight)||size*1.35)+Math.ceil(parseFloat(style.paddingTop)+parseFloat(style.paddingBottom))+1;
    const padding=Math.ceil(parseFloat(style.paddingLeft)+parseFloat(style.paddingRight))+3;
    const crowded=people.length>4;
    const measure=layer.getContext('2d');
    measure.font=`${style.fontWeight} ${size}px ${style.fontFamily}`;
    const seats=people.map(p=>{
      const node=nodes.get(p.id),[x,y]=positionOf(p),self=p.id===state.selfId;
      const music=!!p.music?.title;
      const gain=!self&&(!crowded&&!compact||volumeOf(p)!==100||node.dragRadius!=null);
      const minimum=music?124:gain?58:32;
      const label=Math.max(minimum,measure.measureText(self?'Ты':p.name).width+padding);
      let wrapWidth=0;
      if(!self&&!compact&&label>145&&p.name.includes(' ')){
        let best=Infinity;
        for(let i=1;i<p.name.length-1;i++){
          if(p.name[i]!==' ')continue;
          const left=measure.measureText(p.name.slice(0,i)).width;
          const right=measure.measureText(p.name.slice(i+1)).width;
          best=Math.min(best,Math.max(left,right));
        }
        if(Number.isFinite(best))wrapWidth=Math.max(minimum,Math.ceil(best+padding+2));
      }
      return {x,y,r:node.radius,node,self,line,label,wrapWidth,extraLine:Math.ceil(size*1.3),height:line+(music?Math.max(line,22):0)+(gain?Math.max(line,21):0)};
    });
    const avoid=[];
    if(hint&&people.length>1&&!crowded&&!compact)avoid.push({left:W/2-280,right:W/2+280,top:H-72,bottom:H});
    if(focusBar)avoid.push({left:W/2-154,right:W/2+154,top:inset,bottom:inset+50});
    const plan=captionPlan(seats,W,H,{inset,avoid});
    for(const [i,seat] of seats.entries()){
      const {node}=seat,{dir,w,details,focusOnly=false}=plan[i];
      if(node.el.dataset.caption!==dir)node.el.dataset.caption=dir;
      const offset=`${plan[i].dx||0}px ${plan[i].dy||0}px`;
      if(node.offset!==offset){
        node.el.style.setProperty('--field-dx',(plan[i].dx||0)+'px');
        node.el.style.setProperty('--field-dy',(plan[i].dy||0)+'px');
        node.offset=offset;
      }
      if(node.labelLimit!==w){
        node.el.style.setProperty('--field-name-limit',w+'px');
        node.labelLimit=w;
      }
      node.el.classList.toggle('vn-two-lines',Boolean(plan[i].wrapped));
      node.condensed=focusOnly||(!plan[i].wrapped&&w<seat.label);
      if(!node.condensed&&captionTip?.node===node)hideCaption();
      node.el.classList.toggle('vn-label-on-focus',focusOnly);
      node.el.classList.toggle('vn-name-only',!details);
    }
  }
  function place(p){
    const node=nodes.get(p.id);if(!node||!geo)return;
    const [x,y]=positionOf(p),v=volumeOf(p);
    const half=node.radius||38;
    if(p.id!==state.selfId){
      const pan=state.circleStereo?seatBalance(node.angle):null;
      if(node.pan!==pan){
        const changed=node.pan!=null||pan!=null;
        node.pan=pan;
        if(changed)onBalance(p.id);
      }
    }
    node.el.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,${(-half).toFixed(1)}px)`;
    node.el.classList.toggle('is-silenced',p.id!==state.selfId&&v===0);
    const link=p.id===state.selfId?'good':linkState(p.id);node.el.classList.toggle('is-weak',link==='poor');if(node.el.dataset.link!==link)node.el.dataset.link=link;node.el.classList.toggle('is-reconnecting',link==='reconnecting');const status=p.social?.status||'online';if(node.el.dataset.status!==status)node.el.dataset.status=status;
    const muted=Boolean(p.muted||p.deafened);
    // Mic switched: a short squeeze (off) or a bounce with a ring (on), so the change is noticed around the room.
    if(node.muted!==undefined&&node.muted!==muted&&ready&&motionAllowed()){flash(node.el,muted?'is-muting':'is-unmuting',560);if(!muted&&fullFx()){rings.push({x,y,r:(node.el.querySelector('.avatar-stage')?.offsetWidth||76)/2,a:.7,rgb:voiceOf(p),speed:130,line:true});restart();}}
    node.muted=muted;const rgb=voiceOf(p);if(node.rgb!==rgb){node.rgb=rgb;node.el.style.setProperty('--speaker-rgb',rgb);}
    if(p.id!==state.selfId)connectBeam(beams,node,x,y,geo,muted||v===0||state.deafened||link==='reconnecting',nodes.get(state.selfId)?.radius);
    node.el.classList.toggle('is-muted',muted);node.el.classList.toggle('is-custom-volume',p.id!==state.selfId&&v!==100);
    const label=node.el.querySelector('.field-volume');if(label&&label.textContent!==volumeLabel(v))label.textContent=volumeLabel(v);
    const button=node.el.querySelector('.field-avatar');
    if(button && p.id!==state.selfId && node.link!==link){
      node.link=link;
      button.setAttribute('aria-description',({good:'Связь установлена',connecting:'Подключается',poor:'Слабая связь',fair:'Средняя связь',reconnecting:'Восстанавливаем связь'})[link]||'');
    }
    if(button && p.id!==state.selfId && node.accessibleVolume!==v){
      const previous=`${p.name}: ${volumeLabel(node.accessibleVolume)}`;
      const label=button.getAttribute('aria-label')||'';
      if(label.startsWith(previous))button.setAttribute('aria-label',`${p.name}: ${volumeLabel(v)}${label.slice(previous.length)}`);
      node.accessibleVolume=v;
    }
  }
  function applyVolume(id,volume){
    const p=state.participants.get(id);if(!p)return;
    setVolume(id,Math.round(clamp(volume,0,200)),null);
    // A new distance may land on a neighbour: slide aside along the ring (not while dragging — the drag does it itself).
    const node=nodes.get(id),now=state.participants.get(id)||p;if(node&&node.dragRadius==null&&node.angle!=null&&geo){const next=separated(id,node.angle,radiusFromVolume(volumeOf(now),geo));if(next!==node.angle){node.angle=next;saveAngle(now,next);labelsDirty();arrangeCaptions(list());}}
    place(now);if(adjusting)restart();else arrangeCaptions(list());if(popFor===id)syncPop();
  }
  // Show a full name only when its caption had to yield to another seat.
  // The accessible name always contains the unabridged participant name.
  function hideCaption(id){
    const tip=captionTip;
    if(!tip||(id!=null&&id!==tip.id))return;
    captionTip=null;
    tip.disconnect?.();
    tip.el.remove();
    if(tip.title)tip.anchor.title=tip.title;
  }
  function showCaption(id){
    const node=nodes.get(id);
    if(!node?.condensed||popFor||adjusting||asleep()||id===captionTip?.id)return;
    const name=state.participants.get(id)?.name,anchor=node.el.querySelector('.field-avatar');
    if(!name||!anchor)return;
    hideCaption();
    const el=document.createElement('div');
    const tip=captionTip={el,id,node,anchor,title:anchor.title};
    anchor.removeAttribute('title');
    el.setAttribute('aria-hidden','true');
    el.className='vn-orbit-name';
    el.textContent=name;
    root.append(el);
    tip.disconnect=autoUpdate(anchor,el,()=>{
      if(tip!==captionTip)return;
      const limits={boundary:root,padding:6};
      computePosition(anchor,el,{strategy:'absolute',placement:'top',
        middleware:[offset(12),flip(limits),shift(limits)]}).then(({x,y})=>{
          if(tip!==captionTip)return;
          const base=root.getBoundingClientRect(),avoid=[];
          for(const part of root.querySelectorAll('.field-avatar,.field-caption,.field-hint,.field-wave,.vx-pipbar')){
            const box=part.getBoundingClientRect();
            if(box.width&&box.height)avoid.push({left:box.left-base.left-2,right:box.right-base.left+2,
              top:box.top-base.top-2,bottom:box.bottom-base.top+2});
          }
          const at=clearCaptionTip(x,y,el.offsetWidth,el.offsetHeight,W,H,avoid);
          el.style.transform=`translate(${Math.round(at.x)}px,${Math.round(at.y)}px)`;
          el.style.visibility='visible';
      }).catch(()=>{if(captionTip===tip)hideCaption();});
    });
  }
  function bindPerson(id,el){
    let drag=null,pending=0;
    el.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')showCaption(id);});
    el.addEventListener('pointerleave',()=>{if(!el.matches(':focus-within'))hideCaption(id);});
    el.addEventListener('focusin',event=>{if(event.target.matches('.field-avatar:focus-visible'))showCaption(id);});
    el.addEventListener('focusout',()=>hideCaption(id));
    el.addEventListener('pointerdown',event=>{
      if(!event.target.closest('.field-avatar')||event.button>0)return;
      hideCaption();
      if(id===state.selfId){drag={x:event.clientX,y:event.clientY,moved:false,self:true,offX:0,offY:0};return;}
      const rect=root.getBoundingClientRect(),p=state.participants.get(id),[nx,ny]=p?positionOf(p):[geo.cx,geo.cy];
      drag={x:event.clientX,y:event.clientY,moved:false,offX:event.clientX-rect.left-nx,offY:event.clientY-rect.top-ny,okAngle:nodes.get(id)?.angle,okRadius:p?radiusFromVolume(volumeOf(p),geo):null};try{el.setPointerCapture?.(event.pointerId);}catch{}
    });
    el.addEventListener('pointermove',event=>{
      if(!drag||!geo||!root||!nodes.has(id))return;
      if(drag.self||!drag.moved&&Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<5)return;
      if(!drag.moved){drag.moved=true;el.classList.add('is-dragging');root.classList.add('vn-tuning');adjusting=true;labelsDirty();restart();closePop();dismissHint();}
      const rect=root.getBoundingClientRect(),dx=event.clientX-rect.left-drag.offX-geo.cx,dy=event.clientY-rect.top-drag.offY-geo.cy;
      const node=nodes.get(id);let radius=clamp(Math.hypot(dx,dy),geo.near,geo.reach);
      // 13.0: the 100% ring also catches by distance (10 px), so the magnet is as easy to hit on a small field as on a large one
      const snap=Math.min(10,(geo.inner-geo.near)*.35,(geo.outer-geo.inner)*.35);
      const volume=Math.abs(radius-geo.inner)<=snap?100:detentVolume(volumeFromRadius(radius,geo));
      if(volume===100)radius=radiusFromVolume(100,geo);
      // No free place on that ring: this step is refused, the person stays at the last spot that fitted.
      const free=separated(id,Math.atan2(dy,dx),radius,true);
      if(free==null){if(drag.okAngle!=null&&drag.okRadius!=null){node.angle=drag.okAngle;node.dragRadius=drag.okRadius;place(state.participants.get(id));}return;}
      node.angle=free;node.dragRadius=radius;drag.okAngle=free;drag.okRadius=radius;
      const previous=node.dragVolume??volumeOf(state.participants.get(id));node.dragVolume=volume;
      for(const [mark,kind] of [[0,'low'],[100,'mid'],[200,'high']])if(previous!==volume&&(previous-mark)*(volume-mark)<=0&&previous!==mark)onDetent(kind);
      if(!pending)pending=requestAnimationFrame(()=>{
        pending=0;if(node.dragVolume!=null&&nodes.get(id)===node)applyVolume(id,node.dragVolume);
      });
      place(state.participants.get(id));restart();
    });
    const end=()=>{
      if(!drag)return;const moved=drag.moved;drag=null;el.classList.remove('is-dragging');root?.classList.remove('vn-tuning');
      const node=nodes.get(id),p=state.participants.get(id);
      if(pending){cancelAnimationFrame(pending);pending=0;}
      if(moved){adjusting=false;labelsDirty();restart();
        if(node&&p&&node.dragVolume!=null&&node.dragVolume!==volumeOf(p))applyVolume(id,node.dragVolume);
        if(node)node.dragVolume=null;
      }
      if(moved&&node&&p){node.dragRadius=null;saveAngle(p,node.angle);sync();labelsDirty();}
      else if(!moved)togglePop(id);
    };
    el.addEventListener('pointerup',end);el.addEventListener('pointercancel',()=>{if(drag?.moved)end();else drag=null;});
    el.addEventListener('contextmenu',event=>{if(!event.target.closest('.field-avatar'))return;event.preventDefault();if(drag?.moved)end();else drag=null;if(popFor!==id)togglePop(id);});
    el.addEventListener('keydown',event=>{
      if(!event.target.closest('.field-avatar'))return;
      if(id===state.selfId){if(event.key==='Enter'||event.key===' '){event.preventDefault();togglePop(id);}return;}
      const p=state.participants.get(id);if(!p)return;const v=volumeOf(p);
      if((event.ctrlKey||event.metaKey)&&(event.key==='ArrowRight'||event.key==='ArrowLeft')){
        event.preventDefault();event.stopPropagation();
        const node=nodes.get(id);
        if(!node||!geo||node.dragRadius!=null)return;
        const sign=event.key==='ArrowRight'?1:-1;
        // Advance until we find free space. Never adjust another user's gain.
        for(let k=1;k<=24;k++){
          const angle=node.angle+sign*k*Math.PI/12;
          const safe=separated(id,angle,radiusFromVolume(v,geo),true);
          if(safe==null||Math.abs(nearAngle(angle,safe)-angle)>.07)continue;
          node.angle=nearAngle(node.angle,safe);
          saveAngle(p,node.angle);labelsDirty();sync();restart();break;
        }
        return;
      }
      const unit=event.shiftKey?1:10;
      const step={ArrowUp:unit,ArrowRight:unit,ArrowDown:-unit,ArrowLeft:-unit}[event.key];
      if(step){event.preventDefault();applyVolume(id,v+step);dismissHint();}
      else if(event.key==='Home'){event.preventDefault();applyVolume(id,100);}
      else if(event.key==='Enter'||event.key===' '){event.preventDefault();togglePop(id);}
    });
    el.addEventListener('click',event=>{if(event.detail===0&&event.target.closest('.field-avatar')){event.preventDefault();togglePop(id);}});
  }
  // Popover: the precise controls for the same value the distance expresses.
  const menuPaths={
    hand:'<path d="M7 12V5a1.5 1.5 0 0 1 3 0v5M10 5V3a1.5 1.5 0 0 1 3 0v7M13 5a1.5 1.5 0 0 1 3 0v6M16 8a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-12.7 4L2 13a1.7 1.7 0 0 1 2.6-2.1L7 13"/>',
    close:'<path d="M6 6l12 12M18 6 6 18"/>',
    profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/>'
  };
  const menuIcon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LUCIDE[name]||menuPaths[name]}</svg>`;
  function togglePop(id){
    hideCaption();
    if(popFor===id)return closePop();
    if(!pop||!state.participants.has(id))return;
    if(popFor)closePop(false);
    popFor=id;pop.hidden=false;pop.scrollTop=0;
    document.body.toggleAttribute('data-vn-field-menu',true);
    const self=id===state.selfId;
    const name=state.participants.get(id).name;
    pop.setAttribute('aria-label',self?'Микрофон и статус':`Настройки участника ${name}`);
    pop.innerHTML=`<header>
        <b>${esc(name)}</b>
        <button type="button" data-menu-close aria-label="Закрыть" title="Закрыть (Esc)">${menuIcon('close')}</button>
      </header>`;
    pop.querySelector('[data-menu-close]').addEventListener('click',()=>closePop());
    if(self)openSelfPop();else openPop(id);
  }
  function reactionRow(self){
    const target=self?'self-cheer':'pop-react',scope=self?'Реакция для всех':'Личная реакция';
    return `<div class="orbit-reactions" role="group" aria-label="${scope}">
      <span aria-hidden="true">${scope}</span>
      ${(self?['👏','🔥','😂','❤️','🎉']:REACTIONS).map(e=>`<button type="button" data-${target}="${e}" aria-label="Отправить ${e}">${emojiArt(e,esc)}</button>`).join('')}
      <button type="button" data-${target}-more aria-label="Все эмодзи" title="Все эмодзи">${menuIcon('plus')}</button>
    </div>`;
  }
  function openSelfPop(){
    const a=selfActions;
    pop.insertAdjacentHTML('beforeend',`<div role="group" aria-label="Быстрые действия">
        <button type="button" data-self-mic></button>
        <button type="button" data-self-hand></button>
      </div>
      <veynelo-profile-music></veynelo-profile-music>
      <div class="orbit-status" role="radiogroup" aria-label="Статус">
        <span aria-hidden="true">Статус</span>
        ${Object.entries(STATUSES).map(([id,s])=>`<button type="button" role="radio" data-self-status="${id}">${menuIcon({online:'headphones',busy:'clock',dnd:'moon',away:'coffee'}[id])}${esc(s.label)}</button>`).join('')}
      </div>
      ${reactionRow(true)}
      <div class="orbit-profile">
        <button type="button" data-self-profile>${menuIcon('profile')}Профиль</button>
        <button type="button" data-self-photo>${menuIcon('camera')}Сменить фото</button>
      </div>`);
    pop.querySelector('[data-self-hand]').addEventListener('click',()=>{a.toggleHand?.();syncPop();});
    const cheerMore=pop.querySelector('[data-self-cheer-more]');
    cheerMore.addEventListener('click',()=>openEmojiPicker(cheerMore,{title:'Всей комнате',onPick:emoji=>{a.cheer?.(emoji);cheerMore.focus();}}));
    pop.querySelectorAll('[data-self-cheer]').forEach(b=>b.addEventListener('click',()=>{if(a.cheer?.(b.dataset.selfCheer)===false&&motionAllowed())b.animate?.([{transform:'translateX(-3px)'},{transform:'translateX(3px)'},{transform:'none'}],{duration:180});}));
    pop.querySelector('[data-self-mic]').addEventListener('click',()=>{a.toggleMute?.();syncPop();});
    const radios=[...pop.querySelectorAll('[data-self-status]')];
    radios.forEach(b=>b.addEventListener('click',()=>{a.setStatus?.(b.dataset.selfStatus);syncPop();}));
    pop.querySelector('.orbit-status').addEventListener('keydown',event=>{
      const i=radios.indexOf(event.target);
      const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-2,ArrowDown:2,Home:-i,End:radios.length-1-i}[event.key];
      if(i<0||step==null)return;
      event.preventDefault();event.stopPropagation();
      const target=radios[(i+step+radios.length)%radios.length];
      target.click();target.focus();
    });
    pop.querySelector('[data-self-photo]').addEventListener('click',()=>{closePop();a.openProfile?.('avatar');});
    pop.querySelector('[data-self-profile]').addEventListener('click',()=>{closePop();a.openProfile?.('profile');});
    syncPop();positionPop();pop.querySelector('[data-self-mic]').focus({preventScroll:true});
  }
  function openPop(id){
    const p=state.participants.get(id);
    pop.insertAdjacentHTML('beforeend',`<div class="orbit-connection" data-pop-state></div>
      <div class="orbit-volume">
        <div>Громкость у тебя <output data-pop-value></output>
          <button type="button" data-pop-reset title="Сбросить громкость и позицию на круге">${menuIcon('refresh-cw')}Сброс</button>
        </div>
        <input type="range" min="0" max="200" step="1" data-pop-range aria-label="Громкость ${esc(p.name)}">
        <div class="field-pop-scale" aria-hidden="true"><span>0%</span><span>100%</span><span>200%</span></div>
      </div>
      <div class="vn-circle-balance" hidden>
        <div><span>В наушниках</span><span data-pop-position></span></div>
        <div class="vn-pan-scale" aria-hidden="true"><b>Л</b><i></i><b>П</b></div>
      </div>
      <button type="button" data-pop-mute></button>
      <button type="button" data-pop-focus></button>
      ${reactionRow(false)}
      <veynelo-profile-music peer="${esc(id)}"></veynelo-profile-music><div class="field-pop-game" data-pop-game hidden></div>
      ${p.social?.hand&&moderation.canLowerHands?.()?`<button type="button" data-pop-lower>${menuIcon('hand')}Опустить руку</button>`:''}
      ${moderation.canGiveWord?.()?`<button type="button" data-pop-word="${p.canSpeak===false?'1':'0'}">${p.canSpeak===false?menuIcon('mic')+'Дать слово':menuIcon('mic-off')+'Забрать слово'}</button>`:''}
      ${moderation.openProfile?`<button type="button" data-pop-profile>${menuIcon('profile')}Профиль, заметка, блокировка</button>`:''}
      <button type="button" data-pop-more>${menuIcon('settings')}Настройки участника</button>
      <details class="orbit-stats">
        <summary>${menuIcon('globe')}Качество связи${menuIcon('chevron-down')}</summary>
        <p data-pop-link></p>
      </details>`);
    pop.querySelector('[data-pop-profile]')?.addEventListener('click',()=>{closePop();moderation.openProfile(id);});
    pop.querySelector('[data-pop-word]')?.addEventListener('click',e=>{moderation.giveWord?.(id,e.currentTarget.dataset.popWord==='1');closePop();});
    pop.querySelector('[data-pop-lower]')?.addEventListener('click',()=>{moderation.lowerHand?.(id);closePop();});
    pop.querySelector('[data-pop-range]').addEventListener('input',e=>applyVolume(id,Number(e.target.value)));
    pop.querySelector('[data-pop-range]').addEventListener('dblclick',()=>applyVolume(id,100));
    pop.querySelector('[data-pop-reset]')?.addEventListener('click',()=>{
      const p=state.participants.get(id),node=nodes.get(id);
      if(p){try{storage?.removeItem(angleKey(p));}catch{}if(node){node.angle=null;node.dragRadius=null;}}
      pop.querySelector('[data-pop-range]').focus({preventScroll:true});
      applyVolume(id,100);sync();syncPop();
    });
    pop.querySelector('[data-pop-mute]').addEventListener('click',()=>{toggleMute(id);place(state.participants.get(id));syncPop();});
    pop.querySelector('[data-pop-focus]').addEventListener('click',()=>{toggleFocus(id);syncPop();});
    const linkEl=pop.querySelector('[data-pop-link]'),stats=linkEl.parentElement;
    const paintLink=()=>{linkEl.textContent=linkStats(id)||'Проверяем связь…';};
    stats.addEventListener('toggle',()=>{
      if(!stats.isConnected||popFor!==id)return;
      clearInterval(pop._linkTimer);
      if(!stats.open)return;
      paintLink();pop._linkTimer=setInterval(paintLink,1500);
      pop.scrollTop=pop.scrollHeight;
    });
    pop.querySelectorAll('[data-pop-react]').forEach(b=>b.addEventListener('click',()=>{const emoji=b.dataset.popReact;const wave=emoji==='👋'&&nodes.get(id)?.el.querySelector('.field-greet');
      if(wave)wave.click();else if(react(id,emoji)!==false)reaction(state.selfId,id,emoji);}));
    const more=pop.querySelector('[data-pop-react-more]');more?.addEventListener('click',()=>openEmojiPicker(more,{title:'Реакция лично',onPick:emoji=>{more.focus();const wave=emoji==='👋'&&nodes.get(id)?.el.querySelector('.field-greet');
      if(wave)wave.click();else if(react(id,emoji)!==false)reaction(state.selfId,id,emoji);}}));
    pop.querySelector('[data-pop-more]').addEventListener('click',()=>{const anchor=nodes.get(id)?.el.querySelector('.field-avatar');closePop(false);inspect(id,anchor);});
    syncPop();positionPop();pop.querySelector('[data-pop-range]').focus({preventScroll:true});
  }
  function setMenuAction(selector,pressed,icon,text){
    const button=pop.querySelector(selector);
    if(button.getAttribute('aria-pressed')===String(pressed))return;
    button.setAttribute('aria-pressed',String(pressed));
    button.innerHTML=menuIcon(icon)+text;
  }
  function syncPop(){
    if(!popFor||!pop||pop.hidden)return;
    if(popFor===state.selfId){
      const muted=!!selfActions.muted?.(),mine=selfActions.mine?.()||{status:'online',hand:false};
      setMenuAction('[data-self-mic]',muted,muted?'mic-off':'mic',muted?'Включить микрофон':'Выключить микрофон');
      setMenuAction('[data-self-hand]',mine.hand,'hand',mine.hand?'Опустить руку':'Поднять руку');
      for(const button of pop.querySelectorAll('[data-self-status]')){
        const checked=button.dataset.selfStatus===mine.status;
        button.setAttribute('aria-checked',String(checked));
        button.tabIndex=checked?0:-1;
      }
      return;
    }
    const p=state.participants.get(popFor);if(!p||!pop||pop.hidden)return;const v=volumeOf(p);
    const st=STATUSES[p.social?.status],link=linkState(popFor);
    pop.querySelector('[data-pop-state]').textContent=[p.deafened?'Звук выключен':p.muted?'Микрофон выключен':speakingNow(p)?'Говорит сейчас':'Слушает',st&&p.social.status!=='online'?st.label:'',p.social?.hand?'хочет сказать':'',link==='poor'?'слабая связь':link==='fair'?'связь средняя':link==='reconnecting'?'переподключается':link==='connecting'?'подключается':''].filter(Boolean).join(' · ');
    const range=pop.querySelector('[data-pop-range]');if(Number(range.value)!==v)range.value=String(v);paintSlider(range);
    pop.querySelector('[data-pop-value]').textContent=volumeLabel(v);
    const position=pop.querySelector('.vn-circle-balance');
    if(position){
      const pan=nodes.get(popFor)?.pan;
      position.hidden=!Number.isFinite(pan);
      if(!position.hidden){
        const where=pan===0?'По центру':pan<0?'Слева':'Справа';
        const info=position.querySelector('[data-pop-position]');
        if(info.textContent!==where)info.textContent=where;
        position.style.setProperty('--vn-position',50+pan*50+'%');
      }
    }
    const resetBtn=pop.querySelector('[data-pop-reset]');if(resetBtn)resetBtn.disabled=v===100&&storage?.getItem?.(angleKey(p))===null;
    range.setAttribute('aria-valuetext',volumeLabel(v));
    setMenuAction('[data-pop-mute]',v===0,v===0?'volume-x':'volume-2',v===0?'Вернуть звук':'Заглушить у себя');
    const focused=focusId===popFor;
    setMenuAction('[data-pop-focus]',focused,'headphones',focused?'Слушать всех':'Приглушить остальных');
    pop.querySelector('[data-pop-focus]').title=focused?'Восстановить громкость остальных':'У остальных останется не больше 25% громкости';
    const game=pop.querySelector('[data-pop-game]');const sat=nodes.get(popFor)?.el.querySelector('.field-game-text');
    game.hidden=!sat;if(sat)game.innerHTML=`<span>Играет в</span> ${sat.innerHTML}`;
  }
  function positionPop(){
    popCleanup?.();popCleanup=null;
    const p=state.participants.get(popFor);if(!p||!pop||!geo)return;
    nodes.get(popFor)?.el.querySelector('.field-avatar')?.setAttribute('aria-expanded','true');
    // Phones: a bottom sheet under the thumb instead of a floating card.
    pop.classList.toggle('is-sheet',W<560);if(W<560){pop.style.transform='';return;}
    const anchorEl=nodes.get(popFor)?.el.querySelector('.field-avatar')||nodes.get(popFor)?.el;
    if(!anchorEl)return;
    const [x]=positionOf(p);
    const update=()=>{
      if(!pop||pop.hidden||!anchorEl.isConnected||!root)return;
      computePosition(anchorEl,pop,{
        strategy:'absolute',
        placement:x>=geo.cx?'right':'left',
        middleware:[offset(14),flip({boundary:root,padding:12}),shift({boundary:root,padding:12,crossAxis:true})]
      }).then(({x:px,y:py})=>{
        if(!pop||pop.hidden||!anchorEl.isConnected||popFor!==p.id||pop.classList.contains('is-sheet'))return;
        pop.style.transform=`translate(${Math.round(px)}px,${Math.round(py)}px)`;
      }).catch(()=>{});
    };
    popCleanup=autoUpdate(anchorEl,pop,update);
    update();
  }
  function closePop(focus=true){
    popCleanup?.();popCleanup=null;
    if(!pop||pop.hidden)return;
    clearInterval(pop._linkTimer);fadeOutClone(pop);
    const anchor=nodes.get(popFor)?.el.querySelector('.field-avatar');
    popFor='';pop.hidden=true;pop.innerHTML='';
    document.body.removeAttribute('data-vn-field-menu');
    anchor?.setAttribute('aria-expanded','false');
    if(focus)anchor?.focus({preventScroll:true});
  }
  // "Слушать только": everyone else drifts outward to 25% (visible and audible), restored on release.
  function toggleFocus(id){
    if(focusId===id){releaseFocus();return;}
    releaseFocus(false);focusId=id;
    for(const p of list()){if(p.id===state.selfId||p.id===id)continue;const v=volumeOf(p);focusSaved.set(p.id,v);if(v>25)applyVolume(p.id,25);}
    const target=state.participants.get(id);if(target&&volumeOf(target)<100)applyVolume(id,100);
    renderFocusBar();
  }
  function releaseFocus(render=true){
    if(!focusId)return;focusId='';
    for(const [pid,v] of focusSaved)if(state.participants.has(pid))applyVolume(pid,v);
    focusSaved.clear();if(render)renderFocusBar();
  }
  function renderFocusBar(){
    focusBar?.remove();focusBar=null;if(!focusId||!root)return;
    const p=state.participants.get(focusId);
    focusBar=document.createElement('div');focusBar.className='field-focus-bar';focusBar.setAttribute('role','status');
    focusBar.innerHTML=`<span>Слушаешь только <b>${esc(p?.name||'')}</b></span><button type="button">Вернуть всех</button>`;
    focusBar.querySelector('button').addEventListener('click',()=>releaseFocus());root.append(focusBar);
  }
  // A reaction travels as a small light from sender to receiver, then blooms by the receiver.
  function reaction(fromId,toId,emoji){
    if(!root||!geo)return;const from=state.participants.get(fromId),to=state.participants.get(toId);if(!from||!to||!nodes.get(fromId)||!nodes.get(toId))return;
    const [x1,y1]=positionOf(from),[x2,y2]=positionOf(to);
    if(motionAllowed())flights.push({x1,y1,x2,y2,t:0,rgb:voiceOf(from)});
    const bubble=document.createElement('span');bubble.className='field-reaction';bubble.textContent=emoji;bubble.setAttribute('aria-hidden','true');
    bubble.style.transform=`translate(${x2.toFixed(0)}px,${(y2-(nodes.get(toId).el.querySelector('.avatar-stage')?.offsetWidth||70)/2-8).toFixed(0)}px)`;
    root.append(bubble);setTimeout(()=>bubble.remove(),motionAllowed()?1900:1200);
    if(motionAllowed()){
      // 12.0: the reaction lands with a small burst and the receiver's portrait answers it (no new sounds).
      const top=y2-(nodes.get(toId).el.querySelector('.avatar-stage')?.offsetWidth||70)/2-8;
      for(let i=0;i<7;i++){const s=document.createElement('span');s.className='field-reaction-spark';s.textContent=emoji;s.setAttribute('aria-hidden','true');const a=-Math.PI/2+(i-3)*.42+(Math.random()-.5)*.2,d=34+Math.random()*30;
        s.style.cssText=`left:${x2.toFixed(0)}px;top:${top.toFixed(0)}px;--sx:${(Math.cos(a)*d).toFixed(0)}px;--sy:${(Math.sin(a)*d).toFixed(0)}px;--sr:${((Math.random()-.5)*70).toFixed(0)}deg;animation-delay:${(260+i*28)}ms`;root.append(s);setTimeout(()=>s.remove(),1500);}
      const target=nodes.get(toId).el;target.classList.remove('is-reacted');void target.offsetWidth;target.classList.add('is-reacted');setTimeout(()=>target.classList.remove('is-reacted'),700);
    }
    restart();
  }
  // Soundboard attribution: the sound visibly comes FROM a person, for ~2.6 s.
  function soundEvent(id,emoji,title){
    const node=nodes.get(id),p=state.participants.get(id);if(!root||!geo||!node||!p)return false;
    const [x,y]=positionOf(p),half=(node.el.querySelector('.avatar-stage')?.offsetWidth||76)/2;
    node.el.querySelector('.field-sound')?.remove();
    const bubble=document.createElement('span');bubble.className='field-sound';bubble.setAttribute('aria-hidden','true');
    bubble.innerHTML=`<i>${esc(emoji)}</i><span>${esc(title)}</span>`;
    bubble.style.transform=`translate(${x.toFixed(0)}px,${(y-half-10).toFixed(0)}px)`;root.append(bubble);setTimeout(()=>bubble.remove(),2600);
    if(motionAllowed()&&fullFx()){const rgb=voiceOf(p);for(let i=0;i<3;i++)later(()=>{rings.push({x,y,r:half+2,a:.75-i*.15,rgb,speed:150,line:true});restart();},i*140);}
    return true;
  }
  function burst(id,emoji){
    const node=nodes.get(id),p=state.participants.get(id);if(!root||!geo||!node||!p)return false;
    const [x,y]=positionOf(p);
    if(!motionAllowed()){reaction(id,id,emoji);return true;}
    for(let i=0;i<9;i++){
      const s=document.createElement('span');s.className='field-burst';s.textContent=emoji;s.setAttribute('aria-hidden','true');
      const angle=-Math.PI/2+(i-4)*0.24+(Math.random()-.5)*0.18,dist=90+Math.random()*70;
      s.style.cssText=`left:${x.toFixed(0)}px;top:${y.toFixed(0)}px;--bx:${(Math.cos(angle)*dist).toFixed(0)}px;--by:${(Math.sin(angle)*dist).toFixed(0)}px;--br:${((Math.random()-.5)*50).toFixed(0)}deg;--bd:${(i*40)}ms;--bs:${(.8+Math.random()*.6).toFixed(2)}`;
      root.append(s);setTimeout(()=>s.remove(),1900+i*40);
    }
    const rgb=voiceOf(p),half=(node.el.querySelector('.avatar-stage')?.offsetWidth||76)/2;
    if(fullFx())for(let i=0;i<2;i++)later(()=>{rings.push({x,y,r:half+2,a:.8-i*.2,rgb,speed:170,line:true});restart();},i*120);
    return true;
  }
  function offerGreeting(id){
    const node=nodes.get(id);if(!node||id===state.selfId)return;
    node.el.querySelector('.field-wave')?.remove();
    const b=document.createElement('button');b.type='button';b.className='field-greet';b.innerHTML='👋 <span>Привет</span>';b.setAttribute('aria-label',`Поприветствовать: ${state.participants.get(id)?.name||'участник'}`);b.title='Поприветствовать';
    b.addEventListener('pointerdown',e=>e.stopPropagation());
    b.addEventListener('click',e=>{e.stopPropagation();wave.remove();if(greet(id)!==false)reaction(state.selfId,id,'👋');});
    const wave=document.createElement('span');wave.className='field-wave';
    wave.append(b);node.el.append(wave);
    setTimeout(()=>wave.remove(),12000);
  }
  function dismissHint(){if(!hint)return;hint.remove();hint=null;if(root&&geo)arrangeCaptions(list());try{storage?.setItem('voxora-field-hint','1');}catch{}}
  // Canvas: cached static layer (dots + zones) + wave-lit dots while someone speaks.
  function readColors(){
    const cs=getComputedStyle(root);
    const voices={};for(const name of ['violet','blue','cyan','green','amber','rose']){const value=cs.getPropertyValue('--voice-'+name).trim();if(value)voices[name]=value;}
    colors={glow:parseFloat(cs.getPropertyValue('--voice-glow'))||1,voices};
    ink=fieldColors(cs);fontSize=Math.max(13,Math.min(24,parseFloat(cs.fontSize)||14));
    dirty=true;
  }
  function fitOrbit(count){
    const key=[W,H,inset,count].join('/');
    if(key===surfaceKey&&geo)return;
    surfaceKey=key;
    const sizing=orbitMetrics(W,H,inset,count);
    geo=sizing.geo;
    // Only the rim depends on the absolute centre. Panning the grid
    // shouldn't invalidate inherited variables on every person's portrait.
    const rim=root.querySelector('.vn-acoustic-rim');
    function sizeAt(element,key,value){
      const name='--orbit-'+key,css=value.toFixed(2)+'px';
      if(element.style.getPropertyValue(name)!==css)element.style.setProperty(name,css);
    }
    sizeAt(peopleEl,'self-size',sizing.self);
    sizeAt(peopleEl,'peer-size',sizing.peer);
    sizeAt(rim,'cx',geo.cx);sizeAt(rim,'cy',geo.cy);sizeAt(rim,'basin',Math.min(W,H-inset)*.969);
    root.classList.toggle('is-compact',H-inset<440||W<520);
    root.classList.toggle('is-tight',geo.outer<205);
    dirty=true;
  }
  function resize(){
    if(!root)return;// Layout size, not the painted box: a theme "power on" animation (scaleY) must not squash the field.
    const rect={width:root.offsetWidth,height:root.offsetHeight};if(!rect.width||!rect.height)return;
    // Pixel coordinates from the old canvas no longer match after a resize.
    if (W!==rect.width||H!==rect.height){
      rings=[];sparks.length=0;flights.length=0;
      // Rebase in a single frame. Interpolating old absolute coordinates
      // while the target sizes have already changed makes seats intersect.
      // Gain changes and arrivals still animate in the new coordinate space.
      if(ready){
        root.classList.add('vn-fit-orbit');
        cancelAnimationFrame(finishFit);
        finishFit=requestAnimationFrame(()=>{
          root?.classList.remove('vn-fit-orbit');
          finishFit=0;
        });
      }
    }
    W=rect.width;H=rect.height;
    dpr=backingScale(W,H,globalThis.devicePixelRatio,eco());
    if(layer.width!==Math.round(W*dpr))layer.width=Math.round(W*dpr);
    if(layer.height!==Math.round(H*dpr))layer.height=Math.round(H*dpr);
    if(!lit&&canvas.width>1){canvas.width=1;canvas.height=1;}
    beams.setAttribute('viewBox',`0 0 ${W} ${H}`);
    const bar=root.querySelector('.vx-pipbar');inset=bar&&bar.offsetHeight?bar.offsetTop+bar.offsetHeight+18:0;
    // A low field (small window, theme bar): smaller portraits so the rings still have room.
    root.classList.toggle('is-low',H<470);   /* by the field height alone (not by the bar: the bar's own height depends on this class) */
    fitOrbit(state.participants.size);
    dots=[];const gap=28;for(let y=gap/2;y<H+gap;y+=gap)for(let x=gap/2;x<W+gap;x+=gap)dots.push([x,y]);
    readColors();sync();if(popFor)positionPop();
  }
  function drawStatic(){
    const c=layer.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
    engrave(c,{width:W,height:H,geo,colors:ink,eco:eco(),adjusting,angle:adjusting?freeAngle():0,dots});
    dirty=false;
  }
  function tick(now){
    frame=0;if(!root?.isConnected||!geo||asleep())return;
    const dt=Math.min(.05,(now-(last||now))/1000);last=now;
    const motion=motionAllowed(),extended=motion&&fullFx();let loudest=0,loudRgb='';const auras=[];
    for(const p of list()){
      const node=nodes.get(p.id),avatar=portrait(node);if(!avatar)continue;
      // Already on the perceptual scale and smoothed (attack/release) by the avatar animator.
      const level=node.muted?0:Math.max(0,Math.min(1,Number(avatar._voiceLevel??avatar.style.getPropertyValue('--voice-level'))||0));
      const flicker=node.link==='poor'?.6:node.link==='reconnecting'?.25:1;
      const heard=(p.id===state.selfId?1:state.deafened?0:volumeOf(p)===0?0:.3+.7*Math.min(1,volumeOf(p)/100))*flicker;
      if(Math.abs(level-node.lv)>.008){
        node.lv=level;
        const amount=level.toFixed(3);
        node.levelArc?.style.setProperty('--lv',amount);
        if(motion)node.halo?.style.setProperty('--lv',amount);
      }
      // The visible arc measures the voice envelope. It does not run at idle.
      const talking=level>.06&&heard>0;
      if(node.talking!==talking){node.talking=talking;node.el.classList.toggle('is-talking',talking);}
      if(node.beam){
        const alpha=talking?Math.round((.38+level*.62)*heard*16)/16:0;
        if(node.alpha!==alpha){node.alpha=alpha;node.beam.style.opacity=alpha?String(alpha):'';}
        const contour=motion&&nodes.size<=6&&!adjusting&&!state.deafened&&node.link!=='reconnecting';
        showContour(node,contour&&talking?level:0,now);
      }
      if(p.id!==state.selfId&&level*heard>loudest){loudest=level*heard;loudRgb=voiceOf(p);}
      if(!extended||level<.02||heard===0)continue;
      const [x,y]=positionOf(p),r0=node.radius||38,rgb=voiceOf(p);
      const voice={x,y,r0,level,heard,rgb,self:p.id===state.selfId};
      auras.push(voice);
      // A wave is born on each syllable; sustained loud speech adds softer echoes.
      const onset=onsets.sample(p.id,level,now);
      voice.attack=onset;
      if(onset){rings.push({x,y,r:r0+2,a:Math.min(1,.35+onset*.75)*heard,rgb,speed:70+130*onset,line:onset>.45});emit.set(p.id,0);}
      else if(level>.45){const acc=(emit.get(p.id)||0)+dt;if(acc>.34){emit.set(p.id,0);rings.push({x,y,r:r0+2,a:level*.55*heard,rgb,speed:60+90*level,line:false});}else emit.set(p.id,acc);}
    }
    // Speakers stand out: everyone else steps back a little while someone talks.
    root.classList.toggle('has-voice',loudest>.08);
    setRoomGlow(motion?Math.min(1,loudest*1.6):0,loudRgb);
    if(!motion){rings=[];sparks.length=0;flights.length=0;}
    if(rings.length>70)rings.splice(0,rings.length-70);
    for(const r of rings){r.r+=r.speed*dt;r.a*=Math.exp(-dt*2.1);}   // 14.0: a wave is gone after ~1.5 s — before it crosses the neighbours
    rings=rings.filter(r=>r.a>.025&&r.r<Math.max(W,H));
    if(dirty)drawStatic();
    for(const f of flights)f.t+=dt/.7;
    for(let i=flights.length-1;i>=0;i--)if(flights[i].t>=1){const f=flights[i];rings.push({x:f.x2,y:f.y2,r:24,a:.8,rgb:f.rgb,speed:120,line:true});flights.splice(i,1);}
    const dragging=adjusting&&[...nodes.entries()].find(([,n])=>n.dragRadius!=null);
    if(rings.length||auras.length||flights.length||sparks.length||dragging){
      const scale=Math.min(1.3,dpr);
      if(canvas.width!==Math.round(W*scale))canvas.width=Math.round(W*scale);
      if(canvas.height!==Math.round(H*scale))canvas.height=Math.round(H*scale);
      canvas.hidden=false;
      ctx.setTransform(scale,0,0,scale,0,0);
      lit=true;ctx.clearRect(0,0,W,H);
      const glow=colors.glow;
      for(const a of auras){
        const reach=a.r0+12+a.level*Math.max(70,geo.inner*.62);
        const g=ctx.createRadialGradient(a.x,a.y,a.r0*.55,a.x,a.y,reach);
        g.addColorStop(0,`rgb(${a.rgb} / ${((.08+.38*a.level)*a.heard*glow).toFixed(3)})`);
        g.addColorStop(.5,`rgb(${a.rgb} / ${((.03+.14*a.level)*a.heard*glow).toFixed(3)})`);
        g.addColorStop(1,`rgb(${a.rgb} / 0)`);
        ctx.fillStyle=g;ctx.beginPath();ctx.arc(a.x,a.y,reach,0,Math.PI*2);ctx.fill();
      }
      // Sound beams: light flows from each voice you hear to you, thicker and brighter when louder.
      for(const a of auras){ if(nodes.size<=6||a.self||a.level<.05)continue;
        const dx=geo.cx-a.x,dy=geo.cy-a.y,len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len;
        const hub=nodes.get(state.selfId)?.radius||44;
        const sx=a.x+ux*a.r0,sy=a.y+uy*a.r0,ex=geo.cx-ux*hub,ey=geo.cy-uy*hub,mx=(sx+ex)/2-uy*len*.12,my=(sy+ey)/2+ux*len*.12;
        const g=ctx.createLinearGradient(sx,sy,ex,ey);g.addColorStop(0,`rgb(${a.rgb} / ${Math.min(.95,(.35+.9*a.level)*a.heard*glow).toFixed(3)})`);g.addColorStop(1,`rgb(${a.rgb} / 0)`);
        ctx.strokeStyle=g;ctx.lineWidth=1.2+a.level*3.5;ctx.lineCap='round';ctx.setLineDash([2,9]);ctx.lineDashOffset=-now/28;
        ctx.beginPath();ctx.moveTo(sx,sy);ctx.quadraticCurveTo(mx,my,ex,ey);ctx.stroke();ctx.setLineDash([]);ctx.lineDashOffset=0;
        // One transient per detected onset. A held note has no random peaks.
        if(a.attack&&sparks.length<32)sparks.push({sx,sy,mx,my,ex,ey,t:0,speed:1.4+a.attack,rgb:a.rgb,size:1+2*a.attack*a.heard});}
      for(let i=sparks.length-1;i>=0;i--){const s=sparks[i];s.t+=dt*s.speed;if(s.t>=1){sparks.splice(i,1);continue;}
        const u=1-s.t,x=u*u*s.sx+2*u*s.t*s.mx+s.t*s.t*s.ex,y=u*u*s.sy+2*u*s.t*s.my+s.t*s.t*s.ey,al=Math.sin(Math.PI*s.t),rad=s.size*4;
        const sg=ctx.createRadialGradient(x,y,0,x,y,rad);sg.addColorStop(0,`rgb(255 255 255 / ${(.9*al).toFixed(3)})`);sg.addColorStop(.3,`rgb(${s.rgb} / ${(.8*al).toFixed(3)})`);sg.addColorStop(1,`rgb(${s.rgb} / 0)`);
        ctx.fillStyle=sg;ctx.beginPath();ctx.arc(x,y,rad,0,Math.PI*2);ctx.fill();}
      for(const r of rings)if(r.line&&r.a>.12){ctx.strokeStyle=`rgb(${r.rgb} / ${(r.a*.2*glow).toFixed(3)})`;ctx.lineWidth=1;ctx.beginPath();ctx.arc(r.x,r.y,r.r,0,Math.PI*2);ctx.stroke();}
      // Sound line: its thickness is the volume you give this person.
      if(dragging){const p=state.participants.get(dragging[0]);if(p){const [x,y]=positionOf(p),v=dragging[1].dragVolume??volumeOf(p),rgb=voiceOf(p);
        ctx.strokeStyle=`rgb(${rgb} / ${v===0?.18:.5})`;ctx.lineWidth=v===0?1:1+v/200*7;ctx.lineCap='round';ctx.setLineDash(v===0?[3,6]:[]);ctx.beginPath();ctx.moveTo(geo.cx,geo.cy);ctx.lineTo(x,y);ctx.stroke();ctx.setLineDash([]);}}
      for(const f of flights){const e=1-Math.pow(1-f.t,3),x=f.x1+(f.x2-f.x1)*e,y=f.y1+(f.y2-f.y1)*e-Math.sin(Math.PI*f.t)*40;
        const g=ctx.createRadialGradient(x,y,0,x,y,14);g.addColorStop(0,`rgb(${f.rgb} / .95)`);g.addColorStop(1,`rgb(${f.rgb} / 0)`);ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,14,0,Math.PI*2);ctx.fill();}
      if(rings.length)for(const [x0,y0] of dots){
        let e=0,rgb='',best=0,ox=0,oy=0;
        for(const r of rings){const dx=x0-r.x,dy=y0-r.y,bound=r.r+36;if(Math.abs(dx)>bound||Math.abs(dy)>bound)continue;const d=Math.sqrt(dx*dx+dy*dy),diff=d-r.r;if(diff>36||diff<-36)continue;const g=Math.exp(-(diff*diff)/(2*11*11))*r.a*Math.max(0,1-r.r/260);if(g<.02)continue;e+=g;if(g>best){best=g;rgb=r.rgb;}if(d>0){ox+=dx/d*g*6;oy+=dy/d*g*6;}}
        if(e<.05)continue;e=Math.min(1,e);ctx.fillStyle=`rgb(${rgb} / ${(.14+e*.46).toFixed(3)})`;ctx.beginPath();ctx.arc(x0+ox,y0+oy,.8+e*1.3,0,Math.PI*2);ctx.fill();
      }
    }else if(lit){
      canvas.hidden=true;canvas.width=1;canvas.height=1;lit=false;
    }
    // The VAD animation calls levels() with each smoothed sample. A quiet field
    // owns no timer. Only in-flight gestures/brief particles can request another tick.
    if(!asleep()&&(rings.length||dirty||flights.length||sparks.length)){
      const gap=dragging?0:frameGap(now);
      if(gap>3)idle=setTimeout(()=>{idle=0;frame=requestAnimationFrame(tick);},gap);
      else frame=requestAnimationFrame(tick);
    }
  }
  function restart(){if(!frame&&!idle&&root?.isConnected&&!asleep()){last=0;frame=requestAnimationFrame(tick);}}
  const onVisible=()=>{
    if(!asleep())return restart();
    hideCaption();
    cancelAnimationFrame(frame);clearTimeout(idle);frame=idle=last=0;
    rings=[];sparks.length=flights.length=0;
    for(const node of nodes.values())clearContour(node);
    for(const id of deferred)clearTimeout(id);
    deferred.clear();
    if(lit){canvas.hidden=true;canvas.width=1;canvas.height=1;lit=false;}
  };
  const onKey=event=>{
    if(event.key!=='Escape')return;
    if(popFor){event.stopPropagation();closePop();}
    else if(captionTip){event.stopPropagation();hideCaption();}
  };
  const onDown=event=>{if(popFor&&!event.target.closest('.field-pop,.field-person,.emoji-picker'))closePop(false);};
  return {
    balance(id){return root?.isConnected?nodes.get(id)?.pan??null:null;},
    mount(container){
      this.destroy();host=container;if(!host)return;
      root=document.createElement('section');root.className='live-field';root.setAttribute('aria-label','Люди в комнате. Расстояние от центра — громкость');
      root.innerHTML=`<div class="vn-acoustic-rim" aria-hidden="true"></div><canvas class="vn-dial-surface" aria-hidden="true"></canvas><svg class="vn-beams" aria-hidden="true" preserveAspectRatio="none"></svg><canvas class="vn-dial-fx" width="1" height="1" hidden aria-hidden="true"></canvas><div class="field-people" role="list"></div><div class="field-pop" role="dialog" aria-label="Громкость участника" hidden></div>`;
      let seen=false;try{seen=storage?.getItem('voxora-field-hint')==='1';}catch{}
      if(!seen){root.insertAdjacentHTML('beforeend','<div class="field-hint" role="note"><span>Перетащи друга ближе, чтобы слышать громче. Дальше — тише.</span><button type="button">Понятно</button></div>');}
      host.append(root);
      canvas=root.querySelector('.vn-dial-fx');ctx=canvas.getContext('2d');
      beams=root.querySelector('.vn-beams');layer=root.querySelector('.vn-dial-surface');
      peopleEl=root.querySelector('.field-people');pop=root.querySelector('.field-pop');hint=root.querySelector('.field-hint');
      pop.addEventListener('focusout',event=>{
        const next=event.relatedTarget;
        if(next&&!pop.contains(next)&&!next.closest?.('.emoji-picker,.field-avatar'))closePop(false);
      });
      hint?.querySelector('button').addEventListener('click',dismissHint);
      resizeObserver=new ResizeObserver(()=>{resize();restart();});resizeObserver.observe(root);
      // The bar grows when its status line wraps to a second row (about 1366 px wide): people must move down with it.
      const watchBar=()=>{const bar=root.querySelector('.vx-pipbar');if(bar)resizeObserver.observe(bar);};watchBar();
      // A theme bar appearing or leaving the field (device tabs) changes where people may stand.
      barObserver=new MutationObserver(records=>{if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.classList?.contains('vx-pipbar')))){watchBar();resize();restart();}});barObserver.observe(root,{childList:true});
      themeObserver=new MutationObserver(()=>{if(root){resize();restart();}});themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-color-scheme','data-design','data-density','data-motion','data-motion-mode','data-fx']});
      window.addEventListener('veynelo-background',onVisible);
      document.addEventListener('visibilitychange',onVisible);root.addEventListener('keydown',onKey);document.addEventListener('pointerdown',onDown,true);
      resize();restart();
      // The first meter frame comes from audio. There is no synthetic onset on join.
    },
    levels(){
      if(!root||frame||idle||asleep())return;
      if(!fullFx())tick(performance.now());
      else restart();
    },
    refresh(){if(!root)return;if(focusId&&!state.participants.has(focusId))releaseFocus();sync();restart();},
    reaction(fromId,toId,emoji){reaction(fromId,toId,emoji);},
    soundEvent(id,emoji,title){return soundEvent(id,emoji,title);},
    showBroadcast(id){
      // The stage heading already names the presenter. A second floating
      // text bubble obscures a compact seat. Animate the actual status icon.
      const badge=nodes.get(id)?.el.querySelector('.field-screen');
      if(!badge)return;
      move(badge,'broadcast',[
        {opacity:.4,scale:'.78'},{opacity:1,scale:'1.13',offset:.62},{opacity:1,scale:'1'}
      ],{kind:'panel'});
    },
    offerGreeting(id){offerGreeting(id);},
    burst(id,emoji){return burst(id,emoji);},
    highlight(id,ms=2400){const n=nodes.get(id);if(!n)return false;n.el.classList.remove('is-mentioned');void n.el.offsetWidth;n.el.classList.add('is-mentioned');setTimeout(()=>n.el.classList.remove('is-mentioned'),ms);return true;},
    active(){return Boolean(root?.isConnected);},
    destroy(){
      hideCaption();
      cancelAnimationFrame(finishFit);finishFit=0;
      if(frame)cancelAnimationFrame(frame);frame=0;if(idle)clearTimeout(idle);idle=0;resizeObserver?.disconnect();themeObserver?.disconnect();barObserver?.disconnect();resizeObserver=themeObserver=barObserver=null;
      window.removeEventListener('veynelo-background',onVisible);
      document.removeEventListener('visibilitychange',onVisible);document.removeEventListener('pointerdown',onDown,true);
      focusId='';focusSaved.clear();focusBar=null;flights.length=0;sparks.length=0;setRoomGlow(0,'');
      popCleanup?.();popCleanup=null;clearInterval(pop?._linkTimer);
      for(const task of deferred)clearTimeout(task);
      deferred.clear();
      for(const c of [layer,canvas])if(c){c.width=0;c.height=0;}
      surfaceKey='';dots=[];adjusting=lit=false;dirty=true;
      if(popFor)document.body.removeAttribute('data-vn-field-menu');
      root?.remove();root=beams=canvas=ctx=layer=peopleEl=pop=hint=null;nodes.clear();emit.clear();rings=[];popFor='';geo=null;ready=false;
    }
  };
}
