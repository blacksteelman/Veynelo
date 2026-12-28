import {normalizeDesign} from './design.js';
import {validAvatarSource} from './avatar-storage.js';

const MAX_SETTINGS_BYTES = 2 * 1024 * 1024;
const MAX_FILE_BYTES = MAX_SETTINGS_BYTES + 28_000_000 + 1024;
const MAX_VALUE_LENGTH = 200_000;
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export async function portableAvatar(source, fetchAvatar = fetch) {
  if (!validAvatarSource(source) || !source.startsWith('/api/avatars/')) return source;
  const response = await fetchAvatar(source, {redirect: 'error', signal: AbortSignal.timeout(10000)});
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (!response.ok || !IMAGE_TYPES.has(type) || !response.body) throw new Error('Не удалось загрузить аватар');
  const reader = response.body.getReader();
  const chunks = [];
  const prefix = `data:${type};base64,`;
  const limit = Math.floor((28_000_000 - prefix.length) / 4) * 3;
  let length = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      length += value.length;
      if (length > limit) throw new Error('Аватар слишком большой для переноса');
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  if (!length) throw new Error('Файл аватара пуст');
  return new Promise((resolve, reject) => {
    const encoder = new FileReader();
    encoder.onload = () => resolve(encoder.result);
    encoder.onerror = () => reject(encoder.error);
    encoder.readAsDataURL(new Blob(chunks, {type}));
  });
}

// A file can move between servers. Only transferable preferences belong in it.
const portable = new Set([
  'voxora-people-open','voxora-voice-input','voxora-voice-output',
  'voxora-name', 'voxora-design-v1', 'voxora-style', 'voxora-ui-theme', 'voxora-ui-accent',
  'voxora-avatar-frame', 'voxora-avatar-motion', 'voxora-glow', 'voxora-performance-mode',
  'voxora-olive-motion', 'voxora-olive-scene', 'voxora-pace', 'voxora-text-scale',
  'voxora-nav-collapsed', 'voxora-nav-width', 'voxora-workspace-v1', 'voxora-room-view',
  'voxora-room-views', 'voxora-compact-room', 'voxora-room-scene', 'voxora-focus-speaker',
  'voxora-audio-profile', 'voxora-audio-quality', 'voxora-auto-sensitivity', 'voxora-click-guard',
  'voxora-echo', 'voxora-fec', 'voxora-gain', 'voxora-level-peers','veynelo-circle-stereo', 'voxora-noise', 'voxora-noise-gate',
  'veynelo-listen-first', 'voxora-ptt', 'voxora-process-audio', 'voxora-sensitivity',
  'voxora-enter-send', 'voxora-keys', 'voxora-overlay', 'voxora-overlay-corner', 'voxora-overlay-speakers',
  'voxora-quiet-from', 'voxora-quiet-on', 'voxora-quiet-to', 'voxora-screen-options',
  'voxora-screen-view-low', 'voxora-screen-volume', 'voxora-screen-layout', 'voxora-screen-position', 'voxora-autojoin',
  'voxora-event-sounds', 'voxora-notify-prefs', 'voxora-notify-sound-volume', 'voxora-ui-sound-volume',
  'voxora-start-sound', 'voxora-theme-sounds', 'voxora-tones-off', 'voxora-term-clicks', 'voxora-wrist-bright',
  'voxora-soundboard-duck-voice', 'voxora-soundboard-enabled', 'voxora-soundboard-favorites',
  'voxora-soundboard-volume', 'voxora-lobby-sort', 'voxora-fav-rooms', 'voxora-room-folders',
  'voxora-channel-drafts', 'voxora-room-drafts', 'voxora-emoji-recent'
]);

function transferable(key, value) {
  if (typeof value !== 'string' || value.length >= MAX_VALUE_LENGTH) return false;
  if(['/','__proto__','constructor','prototype'].includes(key))return false;
  if(/^veynelo-fold-(recent|rooms|channels|friends|events|schedule|servers|voice)$/.test(key))return ['open','closed'].includes(value);
  if(['voxora-people-open','veynelo-mix-home','veynelo-mix-call','veynelo-mix-linear','voxora-ptt','voxora-noise','voxora-gain','voxora-echo','voxora-click-guard','voxora-level-peers','veynelo-circle-stereo','voxora-auto-sensitivity'].includes(key))return value==='1'||value==='0';
  if(/^voxora-voice-(input|output)$/.test(key))return /^\d{1,3}$/.test(value)&&Number(value)>=1&&Number(value)<=100;
  if(key==='veynelo-listen-first')return value==='1'; // importing other settings must not re-enable capture
  if(key==='voxora-latency-mode')return ['low','balanced','stable'].includes(value);
  if(key==='voxora-connection-mode')return ['auto','direct-prefer','relay'].includes(value);
  if(key==='voxora-performance-mode')return ['auto','full','balanced','eco'].includes(value);
  if(key==='voxora-text-scale')return ['1','1.15','1.3'].includes(value);
  if(key==='voxora-design-v1'){
    try{const parsed=JSON.parse(value);return parsed&&typeof parsed==='object'&&!Array.isArray(parsed);}
    catch{return false;}
  }
  if (portable.has(key)) return true;
  return /^voxora-volume:[A-Za-z0-9%.!~*'():_-]{1,768}$/.test(key)
    && /^(?:0|[1-9]\d{0,2})$/.test(value) && Number(value) <= 200;
}

function checkBudget(data) {
  if (new TextEncoder().encode(JSON.stringify(data)).length > MAX_SETTINGS_BYTES) {
    throw new Error('Настройки превышают допустимый размер файла');
  }
}

const clean=(key,value)=>key==='voxora-design-v1'?JSON.stringify(normalizeDesign(JSON.parse(value))):value;
const drafts=new Set(['voxora-room-drafts','voxora-channel-drafts']);
export function createSettingsBackup(storage, version, avatar, {includeDrafts=false,draftStorage=storage}={}) {
  const data = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (drafts.has(key)||key?.startsWith('veynelo-mail:'))continue;
    const value = storage.getItem(key);
    if(transferable(key,value))data[key]=clean(key,value);
  }
  if(includeDrafts)for(const key of drafts){
    const value=draftStorage.getItem(key);
    if(transferable(key,value))data[key]=value;
  }
  checkBudget(data);
  const backup = {voxoraSettings: 1, version, savedAt: new Date().toISOString(), data};
  if (validAvatarSource(avatar)) backup.avatar = avatar;
  return backup;
}

export function parseSettingsBackup(raw) {
  let backup;
  try { backup = JSON.parse(raw); }
  catch { throw new Error('Это не файл настроек VEYNELO'); }
  if (backup?.voxoraSettings !== 1 || !backup.data || typeof backup.data !== 'object' || Array.isArray(backup.data)) {
    throw new Error('Это не файл настроек VEYNELO');
  }
  const data = Object.fromEntries(Object.entries(backup.data).filter(([key,value])=>transferable(key,value)).map(([key,value])=>[key,clean(key,value)]));
  checkBudget(data);
  const avatar = backup.avatar ?? backup.data['voxora-avatar-data'];
  return {data, avatar: validAvatarSource(avatar) ? avatar : undefined};
}

export async function applySettingsBackup(storage, {data, avatar}, saveAvatar, resolveAvatar = portableAvatar, ready=()=>true) {
  let avatarSkipped = false;
  // Old backups can contain a path from the previous server instead of the image.
  if (avatar?.startsWith('/api/avatars/')) {
    try {
      avatar = await resolveAvatar(avatar);
    } catch (error) {
      if (!Object.keys(data).length) throw error;
      avatar = undefined;
      avatarSkipped = true;
    }
  }
  if(!ready())throw new Error('Импорт остановлен. Заверши звонок или проверку микрофона.');
  const pending = {...data};
  // Preserve the imported look on first load of the other origin.
  if (Object.hasOwn(data, 'voxora-design-v1')) pending['voxora-glass-intro'] = '1';
  if (Object.hasOwn(data, 'voxora-room-view')) pending['voxora-field-intro'] = '1';
  const written = [];
  try {
    for (const [key, value] of Object.entries(pending)) {
      const previous = storage.getItem(key);
      if (previous === value) continue;
      storage.setItem(key, value);
      written.push({key, value, previous});
    }
    if (avatar !== undefined) await saveAvatar(avatar);
  } catch (error) {
    for (const {key, value, previous} of written.reverse()) {
      if (storage.getItem(key) !== value) continue;
      if (previous === null) storage.removeItem(key);
      else storage.setItem(key, previous);
    }
    throw error;
  }
  return {avatarSkipped};
}

export function createSettingsTransfer({mailbox,version, currentAvatar, saveAvatar, toast, blocked=()=>false}) {
  async function exportSettings(options={}) {
    try {
      const owner=mailbox?.current;
      const photo=await portableAvatar(currentAvatar());
      if(owner!==mailbox?.current)throw new Error('Аккаунт изменился. Повтори экспорт.');
      if(options.includeDrafts&&owner&&!owner.verified)throw new Error('Дождись ответа сервера перед переносом черновиков.');
      const backup = createSettingsBackup(localStorage, version, photo,{...options,draftStorage:owner});
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], {type: 'application/json'}));
      const link = document.createElement('a');
      link.href = url;
      link.download = `veynelo-настройки-${backup.savedAt.slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast(`Сохранено настроек: ${Object.keys(backup.data).length}`, 'good');
      return backup.data;
    } catch (error) {
      toast(error.message || 'Не удалось сохранить настройки', 'warn');
      return {};
    }
  }

  let importing = false;
  async function importSettings(file, {ask = true} = {}) {
    if (importing) return 0;
    importing = true;
    const owner=mailbox?.current;
    try {
      if(blocked())throw new Error('Сначала заверши разговор или проверку микрофона.');
      if (file.size > MAX_FILE_BYTES) throw new Error('Файл слишком большой');
      const backup = parseSettingsBackup(await file.text());
      const count = Object.keys(backup.data).length;
      if (!count && backup.avatar === undefined) throw new Error('В файле нет настроек для переноса');
      const avatarNote = backup.avatar === undefined ? '' : ' Аватар тоже будет загружен.';
      const privacy=Object.keys(backup.data).some(key=>drafts.has(key))?' В файле есть черновики сообщений. Они заменят местные.':'';
      if(blocked())throw new Error('Импорт отложен до завершения разговора.');
      if(privacy&&owner&&!owner.verified)throw new Error('Дождись ответа сервера перед переносом черновиков.');
      if(owner!==mailbox?.current)throw new Error('Аккаунт изменился. Повтори импорт.');
      if (ask && !confirm(`Загрузить настройки из файла (${count})?${avatarNote}${privacy} Приложение перезагрузится.`)) return 0;
      const {avatarSkipped} = await applySettingsBackup(owner||localStorage,backup,saveAvatar,portableAvatar,()=>!blocked()&&owner===mailbox?.current);
      if (ask && avatarSkipped) {
        toast('Настройки загружены. Прежний аватар сохранён. Чтобы применить настройки, перезагрузите страницу.', 'warn');
      } else if(ask&&blocked())toast('Настройки сохранены. Применим их при следующем запуске.','good');
      else if(ask)location.reload();
      return count;
    } catch (error) {
      toast(error.message || 'Не удалось загрузить настройки', 'warn');
      return -1;
    } finally {
      importing = false;
    }
  }
  return {exportSettings, importSettings};
}
