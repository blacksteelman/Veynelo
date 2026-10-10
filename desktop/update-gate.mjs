// 13.0: the update is obligatory. When the app starts and its server holds a newer version, the app updates before it
// lets the person in: a page with the progress, no «позже». What happens in the awkward cases is decided here (pure,
// unit-tested):
//   • no server / no internet / the built-in server / not Windows  → the person is let in, nothing to update from;
//   • the download breaks                                           → tried again, three times in a row;
//   • it still fails, or the installer was started twice for this version and the app is still old
//                                                                   → the reason is shown and the person is let in,
//                                                                     so that a broken update never leaves anyone
//                                                                     without the app; it is tried again next start;
//   • a damaged or wrong file is never installed (checked by the updater itself).
export const GATE_TRIES = 3;        // downloads in a row before giving up for this start
export const INSTALL_TRIES = 2;     // times the installer may be started for one version before the gate steps aside

// attempt: {version, count} — how many times the installer was started for that version (kept between starts)
export function gateDecision({platform = 'win32', origin = '', local = false, offline = false, manifest = null, attempt = null} = {}) {
  if (platform !== 'win32' || !origin || local || offline) return {gate: false, why: ''};
  if (!manifest?.version) return {gate: false, why: ''};
  if (attempt && attempt.version === manifest.version && Number(attempt.count) >= INSTALL_TRIES)
    return {gate: false, why: `Обновление ${manifest.version} не удалось установить ${INSTALL_TRIES} раза подряд. VEYNELO открыта как есть; попробую снова при следующем запуске.`};
  return {gate: true, why: ''};
}
export function nextAttempt(attempt, version) {
  return {version, count: attempt && attempt.version === version ? Number(attempt.count || 0) + 1 : 1};
}
// After a start: the record of attempts is dropped once the app is no older than the version it was trying to install,
// and it is given one more chance a day after the last try (the installer may have been blocked only for a while).
export function keepAttempt(attempt, {isNewer = () => false, now = Date.now()} = {}) {
  if (!attempt?.version) return null;
  if (!isNewer(attempt.version)) return null;
  if (attempt.at && now - Number(attempt.at) > 24 * 60 * 60 * 1000) return null;
  return attempt;
}
// What the page says for a state of the updater.
export function gateText(state = {}, {tries = 1} = {}) {
  const v = state.version ? ' ' + state.version : '';
  if (state.status === 'downloading') return {title: `Обновляю VEYNELO до${v}`, line: `Скачано ${Math.round((state.progress || 0) * 100)}%`, progress: state.progress || 0};
  if (state.status === 'ready' || state.status === 'installing') return {title: `Устанавливаю VEYNELO${v}`, line: 'Приложение перезапустится само через несколько секунд.', progress: 1};
  if (state.status === 'error') return {title: `Обновляю VEYNELO до${v}`, line: `Не получилось: ${state.error || 'ошибка загрузки'}. Пробую ещё раз (${Math.min(tries + 1, GATE_TRIES)} из ${GATE_TRIES})…`, progress: 0, bad: true};
  if (state.status === 'gate-failed') return {title: 'Обновить не удалось', line: `${state.error || 'Ошибка обновления'}. Открываю VEYNELO как есть — обновление поставится позже.`, progress: 0, bad: true};
  return {title: `Обновляю VEYNELO до${v}`, line: 'Проверяю файл обновления…', progress: 0};
}
