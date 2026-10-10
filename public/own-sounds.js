// «Свои звуки»: a person may put their own audio files in place of the interface sounds of a theme.
// The files never leave the device: they are kept in this browser's storage and are not part of the application.
export const OWN_SOUND_LIMIT = 400 * 1024;   // one file, bytes
export const OWN_SOUND_KEY = 'voxora-own-sounds-v1';
const AUDIO = /^data:audio\/(?:wav|x-wav|wave|mpeg|mp3|ogg|webm|flac|aac|mp4|x-m4a);base64,[A-Za-z0-9+/]+={0,2}$/;

// pure: the stored set → {kind: dataUrl}, dropping anything that is not a small audio file
export function readOwnSounds(raw) {
  let data = null; try { data = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch {}
  const out = {}; if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
  for (const [kind, url] of Object.entries(data)) if (/^[a-z][a-z-]{1,31}$/.test(kind) && typeof url === 'string' && url.length <= OWN_SOUND_LIMIT * 1.4 && AUDIO.test(url)) out[kind] = url;
  return out;
}
// pure: why a chosen file cannot be taken ('' — it can)
export function ownSoundProblem({type = '', size = 0, name = ''} = {}) {
  if (!/^audio\//.test(type) && !/\.(wav|mp3|ogg|flac|m4a|aac|webm)$/i.test(name)) return 'Это не звуковой файл — нужен WAV, MP3 или OGG';
  if (size > OWN_SOUND_LIMIT) return `Файл больше ${Math.round(OWN_SOUND_LIMIT / 1024)} КБ — для звука меню нужен короткий`;
  if (!size) return 'Файл пустой';
  return '';
}
export function createOwnSounds({storage = globalThis.localStorage} = {}) {
  let set = {}; const buffers = new Map();
  const load = () => { try { set = readOwnSounds(storage?.getItem(OWN_SOUND_KEY)); } catch { set = {}; } };
  const save = () => { try { storage?.setItem(OWN_SOUND_KEY, JSON.stringify(set)); return true; } catch { return false; } };
  load();
  return {
    has: kind => Boolean(set[kind]),
    kinds: () => Object.keys(set),
    remove(kind) { delete set[kind]; buffers.delete(kind); save(); },
    clear() { set = {}; buffers.clear(); save(); },
    // returns '' or the reason it was not taken
    async put(kind, file) {
      const problem = ownSoundProblem(file); if (problem) return problem;
      const url = await new Promise(done => { const r = new FileReader(); r.onload = () => done(String(r.result || '')); r.onerror = () => done(''); r.readAsDataURL(file); });
      const fixed = url.replace(/^data:[^;,]*/, m => /^data:audio\//.test(m) ? m : 'data:audio/' + (/\.mp3$/i.test(file.name) ? 'mpeg' : /\.ogg$/i.test(file.name) ? 'ogg' : 'wav'));
      if (!AUDIO.test(fixed)) return 'Не получилось прочитать файл';
      const before = set[kind]; set[kind] = fixed; buffers.delete(kind);
      if (!save()) { if (before) set[kind] = before; else delete set[kind]; return 'Не хватило места в хранилище — убери другой свой звук'; }
      return '';
    },
    // plays the person's own file for this kind; resolves to its length in seconds, or 0 when there is none (or it cannot be decoded)
    async play(ctx, out, kind) {
      const url = set[kind]; if (!url || !ctx) return 0;
      try {
        let buf = buffers.get(kind);
        if (!buf) { const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0)); buf = await ctx.decodeAudioData(bytes.buffer); buffers.set(kind, buf); }
        const src = ctx.createBufferSource(); src.buffer = buf; src.connect(out); src.start(); return Math.min(buf.duration, 6);
      } catch { return 0; }
    },
  };
}
