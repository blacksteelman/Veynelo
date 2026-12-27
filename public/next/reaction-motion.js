import {animationAsset} from './emoji.js';
import {modeFor,milliseconds,easing,move} from './move.js';

// A server snapshot on connect or a history render is deliberately silent.
// Only existing rows receiving a larger, confirmed count can trigger a take.
export function newReaction(previous,next){
  if(!previous||previous.id!==next?.id)return null;
  for(const value of next.reactions||[]){
    if(!Array.isArray(value?.peers)||!value.peers.length)continue;
    const before=previous.reactions?.find(row=>row.emoji===value.emoji);
    if(value.peers.length>(before?.peers?.length||0))return value.emoji;
  }
  return null;
}
const playing=new Map();
function visible(chip){
  if(!chip?.isConnected||!milliseconds('icon'))return false;
  const list=chip.closest('#voxChatList,.channel-list');
  if(!list||(list.id==='voxChatList'&&document.querySelector('.channel-sheet')))return false;
  const a=list.getBoundingClientRect(),b=chip.getBoundingClientRect();
  return Boolean(b.width&&b.height&&b.bottom>a.top&&b.top<a.bottom&&b.right>a.left&&b.left<a.right);
}
function cancel(chip){playing.get(chip)?.();}
const exposure=globalThis.IntersectionObserver?new IntersectionObserver(entries=>{
  for(const entry of entries)if(!entry.isIntersecting)cancel(entry.target);
}):null;

async function animateChip(chip,emoji){
  if(!visible(chip))return;
  cancel(chip);
  if(playing.size>=4)return;
  const icon=chip.querySelector('span'),url=animationAsset(emoji);
  const mode=modeFor();
  if(!icon)return;
  move(chip,'acknowledge',[{scale:'.91'},{scale:'1'}],{kind:'icon',curve:easing.tap});
  if(!url||!icon.querySelector('.vn-fluent'))return;
  const film=new Image(),clip=document.createElement('i');
  const duration=mode==='full'?1000:820;
  let run=null,zoom=null;
  const release=()=>{
    if(playing.get(chip)!==stop)return;
    playing.delete(chip);
    exposure?.unobserve(chip);
    clip.remove();
  };
  const stop=()=>{run?.cancel();zoom?.cancel();release();};
  exposure?.observe(chip);
  playing.set(chip,stop);
  clip.className='vn-film';
  clip.setAttribute('aria-hidden','true');
  film.alt='';film.draggable=false;film.decoding='async';
  film.src=url;
  try{await film.decode();}catch{release();return;}
  if(playing.get(chip)!==stop||!visible(chip)||film.naturalWidth!==56||film.naturalHeight!==1120){release();return;}
  clip.append(film);
  icon.append(clip);
  run=move(film,'reaction',[{transform:'translateY(0)'},{transform:'translateY(-100%)'}],
    {duration,curve:'steps(20, end)',done:release});
  if(!run)return;
  zoom=move(clip,'reaction-zoom',[
    {scale:'.68'}, {scale:mode==='full'?'1.18':'1.02',offset:.18},
    {scale:'1',offset:.52},{scale:'1',offset:.84},{scale:'.68'}
  ],{duration,curve:'ease'});
}
export function showReaction(list,before,after){
  if(!list||!milliseconds('icon'))return;
  const emoji=newReaction(before,after);
  if(!emoji||typeof emoji!=='string')return;
  const chip=list.querySelector(`.chat-reaction[data-chat-react="${CSS.escape(after.id)}"][data-emoji="${CSS.escape(emoji)}"]`);
  if(chip)void animateChip(chip,emoji);
}
