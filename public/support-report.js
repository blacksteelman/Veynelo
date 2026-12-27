const kinds = {problem: 'Проблема', idea: 'Предложение'};
const areas = {voice: 'Голос', screen: 'Демонстрация экрана', install: 'Установка или обновление',
  account: 'Аккаунт', interface: 'Интерфейс', other: 'Другое'};
const serverCategory = {voice: 'voice', screen: 'bug', install: 'bug', account: 'bug', interface: 'ui', other: 'other'};

export function supportReport({kind, area, description}, context = {}) {
  const summary = typeof description === 'string' ? description.trim().slice(0, 1600) : '';
  if (!summary || !Object.hasOwn(kinds, kind) || !Object.hasOwn(areas, area)) return '';
  const version = value => typeof value === 'string' && /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(value) ? value : '';
  const environment = {desktop: 'Windows-приложение', browser: 'Браузер'};
  const layout = {classic: 'Классический'};
  const lines = ['VEYNELO · Обратная связь', `Тип: ${kinds[kind]}`, `Раздел: ${areas[area]}`];
  if (Object.hasOwn(environment, context.environment)) lines.push(`Среда: ${environment[context.environment]}`);
  if (Object.hasOwn(layout, context.layout)) lines.push(`Оформление: ${layout[context.layout]}`);
  if (version(context.clientVersion)) lines.push(`Версия клиента: ${version(context.clientVersion)}`);
  if (version(context.serverVersion)) lines.push(`Версия сервера: ${version(context.serverVersion)}`);
  return [...lines, '', summary].join('\n');
}

const options = values => Object.entries(values).map(([key, label]) => `<option value="${key}">${label}</option>`).join('');

export function mountSupportReport(container, getContext) {
  if (!container) return;
  container.innerHTML = `<form class="support-form">
    <div class="support-fields">
      <label>Тип<select name="kind">${options(kinds)}</select></label>
      <label>Раздел<select name="area">${options(areas)}</select></label>
    </div>
    <label>Описание<textarea name="description" rows="4" maxlength="1600" required
      placeholder="Что вы сделали и что произошло?"></textarea></label>
    <label>Контакт для ответа (необязательно)<input name="contact" type="text" maxlength="120"
      placeholder="Никнейм, Telegram или почта"></label>
    <small>Проверьте текст перед отправкой. Не вставляйте пароли, закрытые приглашения и адреса частных серверов.</small>
    <div class="support-actions"><button type="submit" class="secondary-button">Подготовить отчёт</button></div>
    <div data-support-result hidden>
      <label>Готовый отчёт<textarea name="preview" rows="7" readonly></textarea></label>
      <div class="support-actions">
        <button type="button" class="primary" data-support-send>Отправить разработчикам</button>
        <button type="button" class="secondary-button" data-support-copy>Скопировать</button>
        <button type="button" class="secondary-button" data-support-download>Скачать .txt</button>
      </div>
    </div>
    <p class="support-status" role="status"></p>
  </form>`;
  const form = container.querySelector('form');
  const result = form.querySelector('[data-support-result]');
  const preview = form.elements.preview;
  const sendButton = form.querySelector('[data-support-send]');
  const status = form.querySelector('[role=status]');
  form.addEventListener('input', event => {
    if (event.target === preview) return;
    result.hidden = true;
    preview.value = '';
    status.textContent = '';
    sendButton.disabled = false;
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const {kind, area, description} = form.elements;
    preview.value = supportReport({kind: kind.value, area: area.value, description: description.value}, getContext());
    result.hidden = !preview.value;
    sendButton.disabled = false;
    status.textContent = preview.value ? 'Отчёт готов. Вы можете отправить его на сервер, скопировать или скачать.' : 'Добавьте описание.';
  });
  sendButton.addEventListener('click', async () => {
    const {kind, area, description, contact} = form.elements;
    const text = description.value.trim();
    if (!text) {
      status.textContent = 'Добавьте описание.';
      return;
    }
    const ctx = getContext() || {};
    const category = kind.value === 'idea' ? 'idea' : (serverCategory[area.value] || 'bug');
    const summary = text.split(/\r?\n/)[0].slice(0, 180);
    sendButton.disabled = true;
    status.textContent = 'Отправляем…';
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          category,
          summary,
          details: preview.value || text,
          contact: (contact?.value || '').trim().slice(0, 120),
          version: typeof ctx.clientVersion === 'string' ? ctx.clientVersion.slice(0, 32) : '',
          clientType: ctx.environment === 'desktop' ? 'desktop' : 'browser',
          layout: ctx.layout === 'classic' ? ctx.layout : '',
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.error || 'Сервер отклонил отправку');
      status.textContent = 'Отправлено разработчикам. Спасибо!';
    } catch (error) {
      sendButton.disabled = false;
      status.textContent = error?.message || 'Не удалось отправить отчёт на сервер — скачайте .txt или скопируйте.';
    }
  });
  form.querySelector('[data-support-copy]').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(preview.value);
      status.textContent = 'Отчёт скопирован.';
    } catch {
      preview.focus();
      preview.select();
      status.textContent = 'Скопируйте выделенный текст или скачайте файл.';
    }
  });
  form.querySelector('[data-support-download]').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([preview.value], {type: 'text/plain;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'veynelo-report.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

if (typeof document !== 'undefined') {
  mountSupportReport(document.getElementById('support-report-page'), () => ({environment: 'browser'}));
}
