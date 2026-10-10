// Few, honest options. Older profile values map to the nearest current one so
// participants on earlier clients still render sensibly.
// 12.0: four more frames and three more voice styles. Their ids are old ones the server has always accepted, so an
// older server stores them and an older client shows the nearest plain look.
export const AVATAR_FRAMES=['none','line','soft','gold','crystal','cyber','royal'];
export const VOICE_STYLES=['reactive','quiet','off','wave','scan','particles'];
export function avatarFrame(value){return AVATAR_FRAMES.includes(value)?value:({signature:'soft',obsidian:'none',neon:'line'})[value]||'line';}
export function voiceStyle(value){return VOICE_STYLES.includes(value)?value:({pulse:'reactive'})[value]||'reactive';}
// A person's voice light. The stored default ('violet') means "Авто": a stable
// colour derived from the name, so a room of people who never chose one is
// still a room of different people. An explicit choice always wins.
export const VOICE_LIGHTS=['violet','blue','cyan','green','amber','rose'];
export function effectiveAccent(accent,name=''){
  if(accent&&accent!=='violet'&&VOICE_LIGHTS.includes(accent))return accent;
  let hash=2166136261;for(const ch of String(name).trim().toLocaleLowerCase('ru-RU'))hash=Math.imul(hash^ch.codePointAt(0),16777619);
  return VOICE_LIGHTS[(hash>>>0)%VOICE_LIGHTS.length];
}
// Frame-rate-independent attack/release, driven only by measured audio levels.
export function smoothVoice(previous,target,elapsed){
  const clean=v=>Math.max(0,Math.min(1,Number(v)||0));const from=clean(previous),to=clean(target);
  return from+(to-from)*(1-Math.exp(-Math.max(0,Math.min(1000,Number(elapsed)||0))/(to>from?45:180)));
}
