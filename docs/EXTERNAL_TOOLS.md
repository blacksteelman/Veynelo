# Внешние проекты для WebRTC и нативной части

В таблице источников [github-technical.json](github-technical.json) перечислены проверенные пути и Git blob. Технические примеры ниже соответствуют запросу Full Technical & Visual Overhaul. Первые десять репозиториев рассмотрены независимо от [43 визуальных проектов](../DESIGN_RESOURCES.md).

В клиенте 17.0.41 браузер и WebView2 предоставляют RTCPeerConnection и устройства. Исходный Rust-хост отвечает за управление комнатой, маршруты и события. Ни один из рассмотренных примеров не даёт права незаметно поменять контракт комнаты. Подключение второго стека WebRTC, дублирование Opus и перенос обработки микрофона в поток интерфейса не требуются.

BSD-3-Clause разрешает коммерческое применение с сохранением уведомлений и запретом использования имён для продвижения без разрешения. MIT и ISC требуют сохранения условий. Apache 2.0 предусматривает условия атрибуции и лицензирования. GPL не запрещает продажу и влечёт обязательства для распространения производных произведений. Нативный код из OBS и плагина Werman не переносился. Выбор API аппаратного кодирования и права на распространение конкретных кодеков зависят от движка и поставщика платформы.

### 1. OBS Studio

[obsproject/obs-studio](https://github.com/obsproject/obs-studio/tree/1aa92f2402ef4ef79c867e412a57ddc2f344e276) · [README](https://github.com/obsproject/obs-studio/blob/1aa92f2402ef4ef79c867e412a57ddc2f344e276/README.rst) · [GPL 2.0, см. условия отдельных модулей](https://github.com/obsproject/obs-studio/blob/1aa92f2402ef4ef79c867e412a57ddc2f344e276/COPYING) · **Сравнение**

В исходниках изучены [winrt-capture.cpp](https://github.com/obsproject/obs-studio/blob/1aa92f2402ef4ef79c867e412a57ddc2f344e276/libobs-winrt/winrt-capture.cpp), [duplicator-monitor-capture.c](https://github.com/obsproject/obs-studio/blob/1aa92f2402ef4ef79c867e412a57ddc2f344e276/plugins/win-capture/duplicator-monitor-capture.c), [window-capture.c](https://github.com/obsproject/obs-studio/blob/1aa92f2402ef4ef79c867e412a57ddc2f344e276/plugins/win-capture/window-capture.c), [obs-nvenc.c](https://github.com/obsproject/obs-studio/blob/1aa92f2402ef4ef79c867e412a57ddc2f344e276/plugins/obs-nvenc/obs-nvenc.c), [obs-qsv11.c](https://github.com/obsproject/obs-studio/blob/1aa92f2402ef4ef79c867e412a57ddc2f344e276/plugins/obs-qsv11/obs-qsv11.c), [texture-amf.cpp](https://github.com/obsproject/obs-studio/blob/1aa92f2402ef4ef79c867e412a57ddc2f344e276/plugins/obs-ffmpeg/texture-amf.cpp). Рассмотрены Windows Graphics Capture с проверкой контракта Windows, Desktop Duplication для монитора, выбор окна и отдельные бэкенды NVENC, Quick Sync и AMF. В агенте захвата разделены разрешение ОС, локальный предпросмотр, использование точной дорожки, обработка чёрного кадра и её освобождение. Звук приложения привязан к конкретному окну. Для программного режима WebRTC выбирает доступный энкодер. Отсутствие доступа к исходному мосту .41 не позволяет заявить, что какой-либо новый код Windows Graphics Capture или код производителя был встроен в EXE.

В VEYNELO см. [collaboration.js](../public/collaboration.js), [capture-review.js](../public/next/capture-review.js), [encoder-guide.js](../public/next/encoder-guide.js).

### 2. WebRTC.rs

[webrtc-rs/webrtc](https://github.com/webrtc-rs/webrtc/tree/5c59549b4ba343480bc190bbc5a5effb871f1ba9) · [README](https://github.com/webrtc-rs/webrtc/blob/5c59549b4ba343480bc190bbc5a5effb871f1ba9/README.md) · [Apache 2.0 или MIT](https://github.com/webrtc-rs/webrtc/blob/5c59549b4ba343480bc190bbc5a5effb871f1ba9/LICENSE-APACHE) · [ещё условия](https://github.com/webrtc-rs/webrtc/blob/5c59549b4ba343480bc190bbc5a5effb871f1ba9/LICENSE-MIT) · **Метод**

В исходниках изучены [mod.rs](https://github.com/webrtc-rs/webrtc/blob/5c59549b4ba343480bc190bbc5a5effb871f1ba9/src/peer_connection/mod.rs), [track_events.rs](https://github.com/webrtc-rs/webrtc/blob/5c59549b4ba343480bc190bbc5a5effb871f1ba9/src/peer_connection/track_events.rs), [turn_stream.rs](https://github.com/webrtc-rs/webrtc/blob/5c59549b4ba343480bc190bbc5a5effb871f1ba9/src/peer_connection/transport/turn_stream.rs). Отдельно рассмотрены обработка события дорожки, слот отправителя и время жизни TURN-транспорта. Сторона ответа резервирует канал речи, даже когда не подключён микрофон. Это проверено по фактическому направлению трансивера и позднему двустороннему звуку. Дополнительный Rust-движок RTC в сервер не добавлялся.

В VEYNELO см. [app.js](../public/app.js), [collaboration.js](../public/collaboration.js), [listener_clients.py](../qa/listener_clients.py).

### 3. Pion WebRTC

[pion/webrtc](https://github.com/pion/webrtc/tree/a9a0c4e5dccf0d24010c4247bd5a052255f08426) · [README](https://github.com/pion/webrtc/blob/a9a0c4e5dccf0d24010c4247bd5a052255f08426/README.md) · [MIT](https://github.com/pion/webrtc/blob/a9a0c4e5dccf0d24010c4247bd5a052255f08426/LICENSE) · **Метод**

В исходниках изучены [main.go](https://github.com/pion/webrtc/blob/a9a0c4e5dccf0d24010c4247bd5a052255f08426/examples/ice-restart/main.go), [main.go](https://github.com/pion/webrtc/blob/a9a0c4e5dccf0d24010c4247bd5a052255f08426/examples/bandwidth-estimation-from-disk/main.go), [icetransport.go](https://github.com/pion/webrtc/blob/a9a0c4e5dccf0d24010c4247bd5a052255f08426/icetransport.go). Сравнили повтор ICE с перестроением соединения, отделили сетевое состояние от активности говорящего. Проверка с отключением локального TURN отслеживает возврат роста пакетов и работу плееров. Примеры на Go не переносятся.

В VEYNELO см. [app.js](../public/app.js), [voice-link.js](../public/next/voice-link.js), [voice_recovery.py](../qa/voice_recovery.py).

### 4. LiveKit Server

[livekit/livekit](https://github.com/livekit/livekit/tree/dc8dcc1492c2f2119b03fedb964a9cc3f4fcb974) · [README](https://github.com/livekit/livekit/blob/dc8dcc1492c2f2119b03fedb964a9cc3f4fcb974/README.md) · [Apache 2.0](https://github.com/livekit/livekit/blob/dc8dcc1492c2f2119b03fedb964a9cc3f4fcb974/LICENSE) · **Метод**

В исходниках изучены [connectionstats.go](https://github.com/livekit/livekit/blob/dc8dcc1492c2f2119b03fedb964a9cc3f4fcb974/pkg/sfu/connectionquality/connectionstats.go), [channel_observer.go](https://github.com/livekit/livekit/blob/dc8dcc1492c2f2119b03fedb964a9cc3f4fcb974/pkg/sfu/bwe/remotebwe/channel_observer.go), [streamallocator.go](https://github.com/livekit/livekit/blob/dc8dcc1492c2f2119b03fedb964a9cc3f4fcb974/pkg/sfu/streamallocator/streamallocator.go), [streamtracker.go](https://github.com/livekit/livekit/blob/dc8dcc1492c2f2119b03fedb964a9cc3f4fcb974/pkg/sfu/streamtracker/streamtracker.go). Отдельные статистика, ограничение качества и история каждого получателя. Ухудшение одного маршрута не уменьшает разрешение исходного захвата у остальных. SFU потребовал бы серверной авторизации дорожек, подписки, нового бюджета исходящего трафика и переговоров со старыми версиями. В этой поставке сохранена исходная сетка соединений.

В VEYNELO см. [video-budget.js](../public/next/video-budget.js), [video-history.js](../public/next/video-history.js), [video-inspector.js](../public/next/video-inspector.js).

### 5. mediasoup

[versatica/mediasoup](https://github.com/versatica/mediasoup/tree/7ac5d26a0f2b91900b60ac23f381454360048844) · [README](https://github.com/versatica/mediasoup/blob/7ac5d26a0f2b91900b60ac23f381454360048844/README.md) · [ISC](https://github.com/versatica/mediasoup/blob/7ac5d26a0f2b91900b60ac23f381454360048844/LICENSE) · **Метод**

В исходниках изучены [SenderTransportCongestionController.cpp](https://github.com/versatica/mediasoup/blob/7ac5d26a0f2b91900b60ac23f381454360048844/worker/src/RTC/BWE/SenderTransportCongestionController.cpp), [Consumer.cpp](https://github.com/versatica/mediasoup/blob/7ac5d26a0f2b91900b60ac23f381454360048844/worker/src/RTC/Consumer.cpp). Сопоставлены контроль нагрузки транспорта и параметры отдельного потребителя. В браузере алгоритмы оценки пропускной способности и повтор передачи оставлены WebRTC. Верхние пределы применяются к конкретному RTCRtpSender. В комнате нет скрытого сервера пересылки.

В VEYNELO см. [video-budget.js](../public/next/video-budget.js), [rtc-stats.js](../public/next/rtc-stats.js), [conditions_clients.py](../qa/conditions_clients.py).

### 6. coturn

[coturn/coturn](https://github.com/coturn/coturn/tree/6a498675a2e335296507602bb0c6d537f1a71e62) · [README](https://github.com/coturn/coturn/blob/6a498675a2e335296507602bb0c6d537f1a71e62/README.md) · [BSD-3-Clause](https://github.com/coturn/coturn/blob/6a498675a2e335296507602bb0c6d537f1a71e62/LICENSE) · **Испытание**

В исходниках изучены [netarch.md](https://github.com/coturn/coturn/blob/6a498675a2e335296507602bb0c6d537f1a71e62/docs/netarch.md), [turnserver.conf](https://github.com/coturn/coturn/blob/6a498675a2e335296507602bb0c6d537f1a71e62/examples/etc/turnserver.conf), [mainrelay.c](https://github.com/coturn/coturn/blob/6a498675a2e335296507602bb0c6d537f1a71e62/src/apps/relay/mainrelay.c), [ns_turn_server.c](https://github.com/coturn/coturn/blob/6a498675a2e335296507602bb0c6d537f1a71e62/src/server/ns_turn_server.c). Вспомогательный сервер в тестах работает на loopback, использует временную аутентификацию и TCP. Проверяется выбранный маршрут relay. Условия сети накладываются в лаборатории на полные кадры ChannelData. Начиная с `veynelo-lab 0.2.0` в тестовом Linux-комплекте есть отдельно собранный [coturn 4.19.2](https://github.com/coturn/coturn/tree/32d62f3be6180bd9e870e5d5bb4c047075b4627c) для режима `--media`. См. [сборку и лицензии](../tools/relay/README_RU.md), [проверку аварийного выхода](../qa/local_relay.py) и [запуск в Rust](../native/veynelo-lab/src/linux/relay.rs). Секрет создаётся на каждый запуск. Тесты не меняют производственную конфигурацию.

В VEYNELO см. [fixture.py](../qa/fixture.py), [relay_conditions.py](../qa/relay_conditions.py), [tab_capture.py](../qa/tab_capture.py).

### 7. Opus

[xiph/opus](https://github.com/xiph/opus/tree/02ba31e11009478dfde4a0604f2e56a8cefd7548) · [README](https://github.com/xiph/opus/blob/02ba31e11009478dfde4a0604f2e56a8cefd7548/README) · [BSD-3-Clause](https://github.com/xiph/opus/blob/02ba31e11009478dfde4a0604f2e56a8cefd7548/COPYING) · **Метод**

В исходниках изучены [opus_defines.h](https://github.com/xiph/opus/blob/02ba31e11009478dfde4a0604f2e56a8cefd7548/include/opus_defines.h), [opus_encoder.c](https://github.com/xiph/opus/blob/02ba31e11009478dfde4a0604f2e56a8cefd7548/src/opus_encoder.c), [opus_decoder.c](https://github.com/xiph/opus/blob/02ba31e11009478dfde4a0604f2e56a8cefd7548/src/opus_decoder.c). Рассмотрены FEC, пакетная длительность, DTX и сокрытие потерь. Используется встроенный WebRTC Opus. В общей группе BUNDLE голос и звук источника могут иметь один payload type. В этом случае исходные параметры кодека сохранены. Лимит задаётся отдельному отправителю. FEC в предложении не является доказательством восстановления каждого пакета. Для Opus опубликованы отдельные патентные условия.

В VEYNELO см. [voice-tune.js](../public/voice-tune.js), [voice-link.js](../public/next/voice-link.js), [voice_clients.py](../qa/voice_clients.py).

### 8. RNNoise

[xiph/rnnoise](https://github.com/xiph/rnnoise/tree/70f1d256acd4b34a572f999a05c87bf00b67730d) · [README](https://github.com/xiph/rnnoise/blob/70f1d256acd4b34a572f999a05c87bf00b67730d/README) · [BSD-3-Clause](https://github.com/xiph/rnnoise/blob/70f1d256acd4b34a572f999a05c87bf00b67730d/COPYING) · **Клиент**

В исходниках изучены [rnnoise.h](https://github.com/xiph/rnnoise/blob/70f1d256acd4b34a572f999a05c87bf00b67730d/include/rnnoise.h), [denoise.c](https://github.com/xiph/rnnoise/blob/70f1d256acd4b34a572f999a05c87bf00b67730d/src/denoise.c), [rnnoise_demo.c](https://github.com/xiph/rnnoise/blob/70f1d256acd4b34a572f999a05c87bf00b67730d/examples/rnnoise_demo.c). Проверены рабочая частота, блоки обработки и жизненный цикл. В 17.0.41 уже есть `sapphi-red/web-noise-suppressor 0.4.1 (MIT), `shiguredo/rnnoise-wasm 2022.2.0 (Apache 2.0) и RNNoise. Сохранены модули и уведомления поставки. Проверена работа 48 кГц AudioWorklet. Это не замена бинарной модели на новую ревизию из GitHub.

В VEYNELO см. [noise-processing.js](../public/noise-processing.js), [VOXORA-NOTICE.txt](../public/vendor/noise/VOXORA-NOTICE.txt), [voice-controls.json](../qa/evidence/voice-controls.json).

### 9. Noise Suppression for Voice

[werman/noise-suppression-for-voice](https://github.com/werman/noise-suppression-for-voice/tree/0b8c03b368ca609247a0cb65b0c8eb651759dd69) · [README](https://github.com/werman/noise-suppression-for-voice/blob/0b8c03b368ca609247a0cb65b0c8eb651759dd69/README.md) · [GPL 3.0](https://github.com/werman/noise-suppression-for-voice/blob/0b8c03b368ca609247a0cb65b0c8eb651759dd69/LICENSE) · **Сравнение**

В исходниках изучены [RnNoiseCommonPlugin.cpp](https://github.com/werman/noise-suppression-for-voice/blob/0b8c03b368ca609247a0cb65b0c8eb651759dd69/src/common/src/RnNoiseCommonPlugin.cpp), [tests.cpp](https://github.com/werman/noise-suppression-for-voice/blob/0b8c03b368ca609247a0cb65b0c8eb651759dd69/src/common/src/tests/tests.cpp). Сопоставили работу порога и сохранение коротких начальных и конечных звуков с огибающей речи. Оставили локальную проверку микрофона до и после обработки. Перенос стороннего аудиоплагина без его хоста и условий GPL не выполнялся.

В VEYNELO см. [noise-gate.js](../public/noise-gate.js), [mic-comparison.js](../public/mic-comparison.js), [audio-graph.json](../qa/evidence/audio-graph.json).

### 10. Mumble

[mumble-voip/mumble](https://github.com/mumble-voip/mumble/tree/445b97d26f64ef16ec36d3f298397d4eb1cc8e3b) · [README](https://github.com/mumble-voip/mumble/blob/445b97d26f64ef16ec36d3f298397d4eb1cc8e3b/README.md) · [BSD-3-Clause](https://github.com/mumble-voip/mumble/blob/445b97d26f64ef16ec36d3f298397d4eb1cc8e3b/LICENSE) · **Метод**

В исходниках изучены [AudioInput.cpp](https://github.com/mumble-voip/mumble/blob/445b97d26f64ef16ec36d3f298397d4eb1cc8e3b/src/mumble/AudioInput.cpp), [AudioOutputSpeech.cpp](https://github.com/mumble-voip/mumble/blob/445b97d26f64ef16ec36d3f298397d4eb1cc8e3b/src/mumble/AudioOutputSpeech.cpp), [AudioPreprocessor.cpp](https://github.com/mumble-voip/mumble/blob/445b97d26f64ef16ec36d3f298397d4eb1cc8e3b/src/mumble/AudioPreprocessor.cpp). Рассмотрены раздельные состояния ввода, передачи и вывода каждого участника. Проверяются не только принятые байты, но и пауза, сигнал до усиления и состояние проигрывания. Для проверки PTT предусмотрено отпускание после потери фокуса. Библиотека и протокол Mumble не встраивались.

В VEYNELO см. [voice-recovery.js](../public/next/voice-recovery.js), [voice-playback.js](../public/voice-playback.js), [gain_clients.py](../qa/gain_clients.py).


## Дополнительные ограничения

Актуальные источники Windows-клиента и Linux-сервера 17.0.41 не присутствуют в трёх приложенных файлах. В отдельном каталоге native находятся собственные вспомогательные программы на Rust и тесты. Эти программы не заменяют системный трей, Wry, Tao, WebView2, нативную проверку обновлений и захват отдельных процессов. Проверка в Chromium с программным кодированием не подтверждает работоспособность GPU на целевой машине. Испытания на нескольких получателях не подтверждают масштабы промышленного SFU. Лицензии Rust-зависимостей, сборка и условия распространения исходных бинарников рассматриваются отдельно.
