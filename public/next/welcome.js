import {icon} from './icons.js';
import {escapeText as esc} from './controls.js';
import {markSvg,wordmarkSvg} from '../brand.js';
import {DESIGN_PRESETS,palettes} from '../design.js';
import {portrait} from './portrait.js';

const steps=['Профиль','Звук','Начало работы'];
const quick=['glass','midnight','oled','aurora'];
const guide=[
  ['headphones','Комнаты','Создай комнату для разговора и скопируй приглашение.'],
  ['hash','Каналы','В каналах остаётся история. Введи @ перед именем, чтобы упомянуть собеседника.'],
  ['users','Друзья','Войди в аккаунт для личной переписки и звонков.']
];
function user({name,design}) {
  const palette=quick.map(id=>{
    const {surface,accent,label}=DESIGN_PRESETS[id];
    const selected=surface===design.surface&&accent===design.accent;
    return `<button type="button" data-first-preset="${id}" aria-pressed="${selected}" class="preset-card${selected?' selected':''}">
      <i style="--p-accent:${accent};--p-base:${palettes[surface][1]}"></i>${esc(label)}</button>`;
  }).join('');
  return `<h2>Как тебя называть?</h2>
    <p>Это имя увидят участники комнаты. Его можно изменить в любой момент.</p>
    <label class="field first-run-name"><span>Имя в комнате</span>
      <input id="firstRunName" maxlength="28" value="${esc(name)}" placeholder="Например, Саша" autocomplete="nickname">
    </label>
    <div class="vn-quick-themes"><b>Оформление</b>
      <div class="first-run-presets" role="group" aria-label="Быстрый выбор темы">${palette}</div>
      <small>Все палитры доступны в настройках.</small>
    </div>`;
}
function audio(){
  return `<h2>Проверка звука</h2><p>Скажи пару слов во время проверки. Через три секунды микрофон отключится.</p>
  <div class="first-run-audio-grid">
    <div class="first-run-audio-card">
      <span>${icon('mic')}</span><div><b>Микрофон</b><small id="firstRunMicCopy" role="status">Готов к проверке</small></div>
      <button id="firstRunMic" type="button" class="secondary-button">Проверить</button>
      <div class="first-run-meter" role="meter" aria-label="Уровень входного сигнала" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i id="firstRunMeter"></i></div>
    </div>
    <div class="first-run-audio-card">
      <span>${icon('headphones')}</span><div><b>Наушники или колонки</b><small>Прозвучит короткий сигнал</small></div>
      <button id="firstRunOutput" type="button" class="secondary-button">Послушать</button>
    </div>
  </div>`;
}
function finish({name,avatarData,design}) {
  const chosen=Object.values(DESIGN_PRESETS).find(p=>p.surface===design.surface);
  return `<h2>Можно начинать</h2>
    <div class="first-run-summary">${portrait(name||'Гость',avatarData,'',48)}
      <div><b dir="auto">${esc(name||'Гость')}</b><small>${esc(chosen?.label||'Своя тема')}</small></div>${icon('checkCircle')}</div>
    <div class="first-run-guide">${guide.map(([glyph,label,hint])=>`<div>${icon(glyph)}
      <div><b>${label}</b><small>${hint}</small></div></div>`).join('')}</div>`;
}
export function welcomeStep(step,state) {
  const body=[user,audio,finish][step](state);
  const progress=steps.map((label,i)=>`<li${step===i?' aria-current="step"':''}>
    <i>${i<step?icon('check'):'0'+(i+1)}</i><span>${label}</span></li>`).join('');
  const art=step===1?'microphone':'headset';
  const actions=step===2?
    `<button id="firstRunProfile" class="secondary-button">Настроить аватар</button>
    <button id="firstRunFinish" class="primary">Открыть VEYNELO ${icon('arrow')}</button>`:
    `${step===1?' <button id="firstRunBack" class="secondary-button">Назад</button>':''}
    <button id="firstRunNext" class="primary">Дальше ${icon('arrow')}</button>`;
  return `<section class="modal first-run-modal" role="dialog" aria-modal="true" aria-label="Первый запуск, шаг ${step+1} из 3" data-step="${step}">
    <aside class="vn-welcome-side">
      <div class="vn-welcome-word">${markSvg({size:26})}${wordmarkSvg()}</div>
      <div class="vn-welcome-render" aria-hidden="true"><img src="/next/${art}.webp" decoding="async" alt=""></div>
      <ol aria-label="Настройка">${progress}</ol>
    </aside>
    <section class="first-run-step">
      <div class="vn-step-header"><span>Настройка · ${step+1} из 3</span>
        <button id="skipFirstRun" type="button">${step===2?'Закрыть':'Пропустить'}</button></div>
      ${body}
      <footer class="first-run-actions">${actions}</footer>
    </section>
  </section>`;
}
