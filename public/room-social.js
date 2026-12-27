import {quietHoursNow} from './quiet-hours.js';
// The social layer of a call: raised hand, personal status, greetings.
// It travels peer-to-peer through the existing signalling relay (same room only,
// rate-limited by the server); the server stores nothing and nothing is recorded.
export const STATUSES=Object.freeze({
  online:{label:'В разговоре',short:'',icon:''},
  busy:{label:'Занят',short:'занят',icon:'⏳'},
  dnd:{label:'Не беспокоить',short:'не беспокоить',icon:'🌙'},
  away:{label:'Нет на месте',short:'нет на месте',icon:'💤'}
});
// Sounds a "Не беспокоить" user does not want to hear from other people's actions.
export const DND_QUIET=new Set(['join','leave','message','reaction','greet','hand','mention','status']);
const AUTO_AWAY_MS=5*60*1000;
export function createRoomSocial({state,sendSignal,onChange,onRaisedHand,storage=globalThis.localStorage}){
  const stored=(()=>{try{return storage.getItem('voxora-status');}catch{return null;}})();
  const mine={hand:false,handAt:0,status:STATUSES[stored]&&stored!=='away'?stored:'online',auto:false};
  let hiddenTimer=0;const heard=new Map();
  const payload=()=>({hand:mine.hand,handAt:mine.handAt,status:mine.status});
  const selfPeer=()=>state.participants.get(state.selfId);
  function applySelf(){const p=selfPeer();if(p)p.social=payload();onChange(state.selfId);}
  // hello:true asks the receiver to answer with its own state (sent on (re)connect).
  function send(peerId,hello=false){if(peerId&&peerId!==state.selfId)sendSignal(peerId,hello?{social:payload(),hello:true}:{social:payload()}).catch(()=>{});}
  function broadcast(){for(const p of state.participants.values())send(p.id);}
  function setStatus(status,{auto=false}={}){
    if(!STATUSES[status]||status===mine.status)return;
    mine.status=status;mine.auto=auto;
    if(!auto){try{storage.setItem('voxora-status',status==='away'?'online':status);}catch{}}
    applySelf();broadcast();
  }
  return {
    mine:()=>({...mine}),
    dnd:()=>mine.status==='dnd'||quietHoursNow(storage),   // 14.0: and during the quiet hours
    setHand(value){const next=Boolean(value);if(next===mine.hand)return;mine.hand=next;mine.handAt=next?Date.now():0;applySelf();broadcast();},
    toggleHand(){this.setHand(!mine.hand);},
    setStatus,
    // Newcomers learn the current state of everyone who already is in the room.
    introduce(peerId){applySelf();send(peerId);},
    joined(){applySelf();for(const p of state.participants.values())send(p.id,true);},
    receive(fromId,value){
      const p=state.participants.get(fromId);if(!p||!value||typeof value!=='object')return;
      const status=STATUSES[value.status]?String(value.status):'online';
      // The first state we learn about someone is not news (a newcomer is not told "X raised a hand").
      // Remembered here, not on the participant object: a roster refresh replaces that object and used to swallow the cue.
      const known=heard.has(fromId),had=Boolean(heard.get(fromId));heard.set(fromId,Boolean(value.hand));
      p.social={hand:Boolean(value.hand),handAt:Number(value.handAt)||0,status};
      onChange(fromId);
      if(known&&!had&&p.social.hand)onRaisedHand(fromId);
    },
    // No automatic "Нет на месте" during a call: a minimised VEYNELO while gaming is normal use, not being away.
    // A leftover automatic status from older versions is undone as soon as the window is seen again.
    visibility(hidden){
      clearTimeout(hiddenTimer);
      if(!hidden&&mine.auto&&mine.status==='away')setStatus('online');
    },
    reset(){mine.hand=false;mine.handAt=0;clearTimeout(hiddenTimer);if(mine.auto){mine.status='online';mine.auto=false;}}
  };
}
// Order of raised hands, first raised first.
export function handQueue(participants){
  return [...participants].filter(p=>p.social?.hand).sort((a,b)=>(a.social.handAt||0)-(b.social.handAt||0)).map(p=>p.id);
}
