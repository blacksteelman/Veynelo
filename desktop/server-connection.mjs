export function normalizeRemoteOrigin(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  let url;
  try { url = new URL(raw.includes('://') ? raw : `https://${raw}`); }
  catch { throw new Error('Проверь адрес сервера: например my-voxora.duckdns.org'); }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) throw new Error('Для подключения через интернет нужен HTTPS. Настрой сертификат на сервере и используй https://');
  if (url.username || url.password) throw new Error('Адрес сервера не должен содержать логин или пароль');
  return url.origin;
}

export async function verifyVoxoraServer(origin, timeoutMs = 10_000, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`${origin}/api/ready`, {cache:'no-store', redirect:'error', signal:controller.signal});
    if (!response.ok) throw new Error(`Сервер ответил HTTP ${response.status}. Проверь, запущена ли VEYNELO и настроен ли адрес сайта.`);
    let data;
    try { data = await response.json(); }
    catch { throw new Error('По этому адресу открывается другой сайт. Укажи адрес сервера VEYNELO.'); }
    if (!data?.ready) throw new Error('Сервер пока не готов к подключению. Попробуй ещё раз после его запуска.');
    if (!/^(7\.([3-9]|[1-9][0-9]+)|([89]|[1-9][0-9]+)\.\d+)\.\d+$/.test(String(data.version || ''))) throw new Error('Версия сервера несовместима. Для этого приложения нужен сервер VEYNELO 7.3.x–16.0.x.');
    return {version:String(data.version), preferredOrigin:String(data.preferredOrigin || '')};   // 13.0: the server may say where it lives now
  } catch (error) {
    if (controller.signal.aborted) throw new Error('Сервер не ответил вовремя. Проверь, включён ли он и открыт ли порт 443 на роутере.');
    const code = error?.cause?.code || error?.code || '';
    if (['ENOTFOUND','EAI_AGAIN'].includes(code)) throw new Error('Не удалось найти домен. Проверь написание адреса и настройки DuckDNS/DNS.');
    if (code === 'ECONNREFUSED') throw new Error('Сервер отклонил подключение. Проверь службу HTTPS и проброс порта 443.');
    if (/CERT|TLS|SSL/.test(code)) throw new Error('Не удалось проверить HTTPS-сертификат. Проверь сертификат сервера и дату на компьютере.');
    if (error instanceof TypeError) throw new Error('Не удалось связаться с сервером. Проверь интернет и открой этот адрес в браузере.');
    throw error;
  } finally { clearTimeout(timer); }
}
