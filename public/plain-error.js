// 13.0 part Г5: no bare engine errors on screen. A message that is plainly not written for a person ("TypeError:
// Cannot read properties of undefined", "Failed to fetch") is replaced by a sentence that says what to do; the
// original goes to the console and to the copyable report. Messages written by the app itself (they are in Russian)
// pass untouched.
const RULES = [
  [/failed to fetch|networkerror|load failed|err_network|err_internet|socket hang up|econn/i, 'Нет связи с сервером. Проверь интернет — VEYNELO попробует снова сама.'],
  [/notallowederror|permission denied|permission dismissed|not allowed by the user agent/i, 'Нет разрешения. Проверь, разрешён ли микрофон или показ экрана в системе и в браузере.'],
  [/notfounderror|requested device not found|devicesnotfound/i, 'Устройство не найдено. Проверь, подключено ли оно, и выбери его в настройках звука.'],
  [/notreadableerror|could not start (audio|video) source|device in use/i, 'Устройство занято другой программой. Закрой её или выбери другое устройство.'],
  [/quotaexceeded|quota/i, 'На этом устройстве кончилось место для данных VEYNELO. Удали старые звуки или картинки в настройках.'],
  [/aborterror|the operation was aborted|aborted/i, 'Действие отменено.'],
  [/timeout|timed out/i, 'Сервер отвечает слишком долго. Попробуй ещё раз.'],
];
export const FALLBACK = 'Что-то пошло не так. Попробуй ещё раз; если повторится — перезапусти VEYNELO.';
// Is this text an engine message rather than something the app wrote for a person?
export function looksTechnical(text) {
  const s = String(text ?? '').trim(); if (!s || /[а-яё]/i.test(s)) return false;
  if (/^(Uncaught )?(Type|Reference|Range|Syntax|Eval|URI|Aggregate)?Error\b|DOMException|\bis not a function\b|\bCannot (read|set)\b|\bundefined\b|\bnull\b|^\[object /i.test(s)) return true;
  if (RULES.some(([re]) => re.test(s))) return true;
  return s.length >= 18 && /\s/.test(s) && /^[\x20-\x7E]+$/.test(s);   // a whole English sentence
}
export function plainMessage(text) {
  if (typeof text !== 'string' || !looksTechnical(text)) return text;
  const rule = RULES.find(([re]) => re.test(text)); return rule ? rule[1] : FALLBACK;
}
