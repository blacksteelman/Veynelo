# Voxora — передача разработки (актуально на 8.3.0, 28.09.2026)

Этот файл — точка входа для следующего разработчика или агента. Код важнее документа: если они расходятся, прав код.

## Где что лежит

- Рабочий исходник: `work/Voxora-v5.5` (название папки историческое, версия внутри — `VERSION`).
- Выпуски складываются в `outputs/` как `Voxora-Linux-vX.Y`, `Voxora-Windows-vX.Y`, ZIP и EXE. Их не редактируют — это снимки.
- Git нет. Предыдущие версии можно сравнить с распакованными папками в `outputs/`.

## Архитектура

- `server.mjs` — весь сервер без npm-зависимостей: статика, API, SSE-сигналинг (`/api/events`), комнаты, чат, присутствие, встроенный STUN (UDP 3478), выдача ICE/TURN.
  TURN: REST-учётные данные HMAC-SHA1 от `TURN_SECRET`, срок `TURN_TTL_SECONDS` (по умолчанию 3600).
  `/api/join` и `/api/resume` возвращают `iceServers` и `iceTtlSeconds`; `/api/ice` выдаёт свежие данные (с сессией — полный срок, без сессии — 5 минут и лимит частоты, для теста сети).
- `desktop/main.mjs` — Electron-оболочка, встроенное «локальное ядро» (тот же server.mjs), трей, нативный помощник Windows для игр.
- `public/app.js` — основной клиент (монолит, ~4.5 тыс. строк). Новый UI-код выносится в отдельные модули:
  - `ice-config.js` — правила срока жизни TURN, типы кандидатов;
  - `voice-meter.js` — уровень голоса каждого участника по реально принятому звуку (AnalyserNode, не влияет на воспроизведение);
  - `voice-activity.js` — детектор речи (общий для своего микрофона и принятых потоков);
  - `avatar-visuals.js` + `avatar.css` — единый компонент аватара (рамка = кольцо в покое, индикатор голоса при речи);
  - `live-field.js` + `live-field.css` — вид комнаты «Поле» (расстояние от центра = громкость 0–200%);
  - `appearance-studio.js` + `studio.css` — редактор профиля и оформления;
  - `design.js` + `ambient.css` — схема оформления, атмосфера; `SCHEMES` — пары тёмная/светлая для каждой палитры («Очаг» по умолчанию);
  - `tokens.css` — единственное место, где `--shell-*` берутся из `--design-*`, «огни голосов» `--voice-*`, шрифты;
  - `hearth.css` — визуальный язык «Очаг» для всего приложения (лобби, навигация, шапка, док, чат, диалоги);
  - `voice-visual.js` — перцептивная (дБ) шкала уровня и детектор «слогов» для волн;
  - `room-events-line.js` — строка событий комнаты вместо стопки тостов;
  - `collaboration.js` — экран, каталог, активность игр; `audio-devices.js` — смена устройств; `noise-processing.js` — RNNoise.
- CSS наслаивался много версий подряд (`styles.css` → … → `desk.css`, `cinema.css`) с большим количеством `!important`.
  Новые файлы (`ambient.css`, `studio.css`, `avatar.css`, `live-field.css`) подключены последними и **владеют** своими компонентами;
  где старые правила используют `#app`, новые поднимают специфичность через `:not(#v)`. Не добавляйте новые правила в старые файлы.

## Голосовой тракт

Микрофон → (RNNoise + подавление тихого фона) → `RTCRtpSender` Opus → P2P mesh. Приём: `ontrack` → `voice-playback.js` (Web Audio, усиление до 200% через GainNode + лимитер) → `<audio>` с выбранным выходом.
Параллельно принятый поток анализирует `voice-meter.js` — отсюда «говорит» и уровень у аватара и волны в «Поле».
Флаг `speaking` от отправителя (через `/api/state` → SSE) остаётся запасным источником.

Восстановление: ICE restart (до 5 попыток) → пересборка соединения (до 2 раз) → ручное «Восстановить связь».
Перед рестартом и пересборкой TURN-данные обновляются, если им больше 80% срока. Плановое обновление — на 55% срока.
Если соединение «connected», но исходящие байты аудио не растут 3 замера подряд (~21 с), соединение пересобирается.

Диагностика: «Скопировать диагностику» (или `voxoraDiagnostics()` в консоли) — по каждому участнику: состояние ICE, типы собранных кандидатов (host/srflx/relay и транспорт relay), идёт ли аудио туда/обратно, уровень принятого голоса, последняя ошибка STUN/TURN (только URL и код, без учётных данных).

## Что добавлено в 7.4

- `public/room-social.js` — рука, статусы, приветствие; идут через `/api/signal` (только своя комната), сервер ничего не хранит.
- `public/ui-sounds.js` — сигналы интерфейса и шина саундборда (нормализация, затухание, лимитер).
- `public/chat-extras.js/.css` — реакции (сервер: `POST /api/chat/react`, событие `chat-reacted`, `reactionMap` в сообщении) и @упоминания.
- `public/lobby-preview.js` — превью комнаты (каталог отдаёт `speaking` и `people[].speaking`) и карточка создания.
- `public/ui-hints.js`, `public/interactions.css` — подсказки клавиш и зоны перетаскивания.
- `public/motion.js` — `installExitMotion` (все `.modal-bg` закрываются одной анимацией через «замороженную» копию без хуков), `fadeOutClone` для поповеров.

## Тесты

**Внимание:** в `tests/` лежат не только тесты. `bump-*.mjs`, `release-*.mjs`, `workspace-migrate.mjs`, `workspace-polish.mjs`, `icon-polish.mjs`, `seed-directory.mjs`, `repair-release-lock.mjs`, `media-720.mjs` переписывают файлы проекта; `package-release.mjs` создаёт архивы выпуска; `browser-server.mjs` и `browser-ui-server.mjs` — долгоживущие помощники. Не запускайте `tests/*.mjs` подряд.
`desktop-activity` и `desktop-audio` запускайте из корня проекта (они ищут `tests/*.exe` по относительному пути).

- Серверные/модульные: `node self-test.mjs`, `node tests/<имя>.mjs` (ice-refresh, live-field, presence, community, voice-activity, avatar-race, profile-save-race, join-attempt, workspace-layout, conversation, activity, audio-devices, design-motion).
- Electron-сценарии: `node_modules\electron\dist\electron.exe tests\desktop-<имя>.mjs`. Старые сценарии написаны для вида «Разговор» и явно его выставляют; «Поле» проверяют `desktop-voice-visual` (два настоящих WebRTC-клиента) и `desktop-studio`.
  Скриншоты новых тестов пишутся в `VOXORA_QA_OUT` (или временную папку). Старые тесты пишут в `../../outputs` относительно текущей папки — запускайте их не из `work/Voxora-v5.5`, если не хотите перезаписать снимки релизов.
  Скрытые окна Electron на Windows не получают кадров (rAF) — новые тесты делают окно прозрачным и показывают без фокуса.

## Сборка EXE

`npm run dist:win`. В сети автора `release-assets.githubusercontent.com` не отвечает, и electron-builder не может скачать NSIS/rcedit.
Рабочий вариант: перед сборкой `$env:ELECTRON_BUILDER_BINARIES_MIRROR='https://npmmirror.com/mirrors/electron-builder-binaries/'`.
После сборки: `node tests/verify-package.mjs`, `tests/smoke-packaged.ps1`.

## Не проверено на реальном оборудовании

Внешний coturn/TURN через интернет, реальные микрофоны и игры пользователя, Linux systemd-развёртывание 7.3, установщик NSIS интерактивно. См. `QA_V15_1_RU.md`.

## Что стоит сделать дальше

См. раздел «Рекомендуемые шаги» в `QA_V15_1_RU.md`.
