import {samplePeer,readVideo,playerDelay,cancelFrame} from './rtc-stats.js';
import {createBudget,programActive,updateBudget,videoCeilings} from './video-budget.js';
import {escapeText as esc} from './controls.js';
import {icon} from './icons.js';
import {trackVideo} from './video-history.js';
import {videoInspector} from './video-inspector.js';

const panels=new WeakMap();

const fmt = (number,unit = '',precision = 0) => Number.isFinite(number)
  ? number.toFixed(precision).replace('.',',') + unit : '—';
const rate = s => s.kbps >= 1000 ? fmt(s.kbps/1000,' Мбит/с',2) : fmt(s.kbps,' кбит/с');
const dimensions = s => s.width && s.height ? s.width+'×'+s.height : '—';
const codecName = s => ({H264:'H.264',H265:'HEVC'})[s.codec] || s.codec || '—';
const limitation = s => ({
  loss:'Потери', delay:'Задержка',cpu:'Процессор',bandwidth:'Сеть',other:'Другое',
})[s.adapted || s.limit] || '';
const text = (node,value) => { if (node && node.textContent !== value) node.textContent = value; };

export function bindVideoReport(slot) {
  const header = slot.querySelector('.screen-heading');
  const button = document.createElement('button');
  button.setAttribute('aria-label','Статистика трансляции');
  button.title='Статистика трансляции';
  button.type='button';
  button.className='vn-video-stats';
  button.setAttribute('aria-expanded','false');
  button.setAttribute('aria-controls','vnVideoReport');
  button.innerHTML = icon('pulse')+'<span>Статистика</span>';
  header.insertBefore(button,header.querySelector('[data-screen-watch]'));
  const report = document.createElement('section');
  report.id='vnVideoReport';
  report.setAttribute('aria-label','Статистика трансляции');
  report.tabIndex=-1;
  report.hidden=true;
  report.innerHTML = `<header><b>Поток видео</b><button type="button" aria-label="Закрыть статистику">${icon('close')}</button></header>
    <div data-vn-stats-body></div><small>Данные WebRTC. Прочерк означает «нет данных».</small>`;
  slot.append(report);
  const inspector=videoInspector(report,reportHtml);
  panels.set(report,inspector);
  function toggle(show) {
    button.setAttribute('aria-expanded',String(show));
    report.hidden=!show;
    if (show) {
      report.scrollTop=0;
      report.focus({preventScroll:true});
      slot.dispatchEvent(new Event('vn-report'));
    } else {inspector.clear();button.focus({preventScroll:true});}
  }
  button.onclick = () => toggle(report.hidden);
  report.querySelector('button').onclick=()=>toggle(false);
  report.addEventListener('keydown',event=>{
    if (event.key === 'Escape') { event.preventDefault();event.stopPropagation();toggle(false); }
  });
}

function reportHtml(s) {
  const sending = s.direction === 'send';
  const rows = [
    ['Размер',dimensions(s)],['Частота',fmt(s.fps,' кадр/с',1)],['Битрейт',rate(s)],
    ['RTT',fmt(s.rttMs,' мс')],['Потери',fmt(s.lossPct,' %',1)],['Джиттер',fmt(s.jitterMs,' мс',1)],
    [sending?'Кодирование':'Декодирование',fmt(s.codecMs,' мс',1)]
  ];
  if (sending) rows.push(['Лимит сети',fmt(s.availableKbps,' кбит/с')],['Вход',fmt(s.inputFps,' кадр/с',1)]);
  else rows.push(['Буфер',fmt(s.bufferMs,' мс',1)],['Пропуски декодера',fmt(s.totalDropped)],
    ['Пропуски плеера',fmt(s.playerDropped)],['Захват → показ',fmt(s.latencyMs,' мс')],
    ['Паузы WebRTC',[
      fmt(s.freezes),Number.isFinite(s.frozenMs)?fmt(s.frozenMs/1000,' с',2):''
    ].filter(Boolean).join(' · ')]);
  const efficient=s.powerEfficient===true?'Энергоэффективный режим':'';
  const info=[codecName(s),s.implementation,efficient,limitation(s)].filter(Boolean).join(' · ');
  return `<small data-report-codec>${esc(info)}</small>
    <dl>${rows.map(([title,value])=>`<div${title==='Паузы WebRTC'?' title="Длинные интервалы между кадрами. Счётчик браузера может расти и при показе неподвижного окна."':''}><dt>${title}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}

export function createVideoMonitor({state,stream,profile,paused,onBudget,onCpu}) {
  // No data leaves the client. One timer, no overlapping getStats calls and
  // bounded cursors per active link. RTP counter resets start a new interval.
  const uplink = new Map(), downlink = new Map();
  let player, sharing = false, timer = 0, epoch = 0, busy = false;
  let cpuSeconds = 0, clearSeconds = 0, lastStep = 0;
  const statsFor = () => {
    if (!player) return [];
    return player.isSelf ? [...uplink.entries()] : [[player.id,downlink.get(player.id)]];
  };
  function active() {
    return sharing || Boolean(player?.watch && !document.hidden && player.slot?.isConnected);
  }
  function schedule(ms=1200) {
    if (timer || !active() || busy) return;
    timer=setTimeout(sample,ms);
  }
  function resetTimer() {
    clearTimeout(timer); timer=0; epoch++;
  }
  function unlink(id) {
    uplink.delete(id);
    downlink.delete(id);
  }
  function present() {
    if (!player?.slot.isConnected || document.hidden) return;
    const {slot,isSelf} = player;
    const label=slot.querySelector('[data-screen-audio-status]');
    const selected=statsFor().filter(([,entry])=>entry?.stats);
    if (!label) return;
    let live=label.querySelector('[data-screen-live]');
    if (!live) { live=document.createElement('span'); live.dataset.screenLive='';label.append(live); }
    const active=selected.map(([,entry])=>entry.stats);
    // Keep observed RTP senders separate from negotiated player choices.
    // There is no viewer state from an original .41 client.
    const count=slot.querySelector('[data-sent-to]');
    if(count){
      const enabled=isSelf&&!paused()&&active.length>0;
      count.hidden=!enabled;
      if(enabled){
        text(count,String(active.length));
        count.title='Исходящие потоки WebRTC. Клиент получателя может скрыть видео.';
      }
    }
    const parts = [];
    if (active.length === 1) {
      const s=active[0];
      if (s.fps !== null) parts.push(fmt(s.fps,' кадр/с'));
      if (s.kbps !== null) parts.push(rate(s));
      if (s.codec) parts.push(codecName(s));
    } else if (active.length) {
      parts.push('Потоков '+active.length);
      const fps=active.map(s=>s.fps).filter(Number.isFinite);
      if (fps.length) parts.push('от '+fmt(Math.min(...fps),' кадр/с'));
      if (active.every(s=>s.kbps !== null)) parts.push('Σ '+rate({kbps:active.reduce((sum,s)=>sum+s.kbps,0)}));
    }
    text(live,parts.length?' · '+parts.join(' · '):'');
    const report=slot.querySelector('#vnVideoReport');
    if (report && !report.hidden) {
      const views=selected.map(([id,entry])=>({id,history:entry.history,stats:entry.stats,
        name:state.participants.get(id)?.name||(isSelf?'Передача':'Просмотр')}));
      const connected=[...state.peers.values()];
      const stopped=isSelf&&connected.length>0&&connected.every(e=>!e.screenSender?.track);
      panels.get(report)?.render(views,isSelf,isSelf&&!connected.length?
        'Нет подключённых участников':stopped?'Сейчас нет активных видеопотоков':'Ожидаем данные по видео…');
    }
  }
  async function sample() {
    timer=0;
    if (busy || !active()) return;
    const generation=epoch;
    busy=true;
    try {
      const sending=sharing && stream() && !paused();
      const receiving=player?.watch && !player.isSelf && !document.hidden && player.slot?.isConnected;
      const snapshot=player;
      const peers=[...state.peers];
      let cpu=false, elapsed=0;
      const pending=[];
      await Promise.allSettled(peers.map(async([id,link])=>{
        const send=sending && link.screenSender?.track?.readyState==='live';
        const receive=receiving && id===snapshot.id;
        if ((!send && !receive) || link.pc?.connectionState!=='connected') { unlink(id); return; }
        const report=await samplePeer(link.pc);
        if (generation !== epoch || state.peers.get(id) !== link) return;
        if (send&&link.screenSender?.track?.readyState==='live') {
          const old=uplink.get(id);
          const result=readVideo(report,true,old?.cursor);
          if (result) {
            const s=result.stats;
            const budget=link.videoBudget ||= createBudget();
            const ceiling=videoCeilings(profile(),budget,link.screenPrefer==='low',
              link.screenSender.track?.getSettings?.(),programActive(link.screenAudioSender));
            if (!link.previewOnly&&updateBudget(budget,s,ceiling)) pending.push(link);
            s.adapted=budget.reason;
            s.economy=link.screenPrefer==='low';
            uplink.set(id,trackVideo(old,result));
            if (!link.previewOnly && s.seconds && s.seconds<6) {
              // Only react to explicit encoder pressure. Few frames on a still
              // document or paused source are expected and must not trigger fallback.
              cpu ||= s.limit==='cpu';
              elapsed=Math.max(elapsed,Math.min(s.seconds,3));
            }
          } else uplink.delete(id);
        }
        if (receive && player?.id===id && !player?.isSelf) {
          const result=readVideo(report,false,downlink.get(id)?.cursor);
          if (!result) { downlink.delete(id); return; }
          const video=player.slot.querySelector('video');
          result.stats.latencyMs=playerDelay(video);
          result.stats.playerDropped=video?.getVideoPlaybackQuality?.()?.droppedVideoFrames ?? null;
          downlink.set(id,trackVideo(downlink.get(id),result));
        }
      }));
      if (generation !== epoch) return;
      if (sending && elapsed) {
        cpuSeconds=cpu ? cpuSeconds+elapsed : 0;
        clearSeconds=cpu ? 0 : clearSeconds+elapsed;
        const advanced = await onCpu({cpuSeconds,clearSeconds,sinceStep:(performance.now()-lastStep)/1000});
        if (generation !== epoch) return;
        if (advanced) {
          lastStep=performance.now();
          cpuSeconds=clearSeconds=0;
        } else {
          await Promise.allSettled(pending.map(link=>onBudget(link)));
        }
      }
      if (generation === epoch) present();
    } catch { /* transient stats reads should not interrupt media */ }
    finally {
      busy=false;
      if (active()) schedule(document.hidden ? 4400 : player?.slot.querySelector('#vnVideoReport:not([hidden])') ? 950 : 1500);
    }
  }
  function setPlayer(slot,id,isSelf,watch) {
    const changed=player?.slot !== slot || id !== player?.id || player?.watch !== watch;
    if (changed && player) {
      const inactive=player.slot?.querySelector('#vnVideoReport');
      if(inactive)panels.get(inactive)?.clear();
      cancelFrame(player.slot?.querySelector('video'));
      player.slot.removeEventListener('vn-report',present);
      if (id !== player.id || !watch) downlink.clear();
    }
    player=slot ? {slot,id,isSelf,watch} : null;
    if (changed) {
      resetTimer();
      slot?.addEventListener('vn-report',present);
    }
    if (player) present();
    schedule(250);
  }
  function start() {
    resetTimer();
    sharing=true;
    lastStep=performance.now();
    cpuSeconds=clearSeconds=0;
    uplink.clear();
    schedule(500);
  }
  function stop() {
    resetTimer();
    sharing=false;
    uplink.clear();
    for (const link of state.peers.values()) delete link.videoBudget;
    schedule();
  }
  document.addEventListener('visibilitychange',()=>{
    if (!player && !sharing) return;
    resetTimer();
    if (document.hidden) cancelFrame(player?.slot?.querySelector('video'));
    schedule(document.hidden?4000:300);
  });
  return {
    start,stop,unlink,setPlayer,off:id=>uplink.delete(id),
    inspect:()=>[...uplink.values(),...downlink.values()].map(entry=>({...entry.stats}))
  };
}
