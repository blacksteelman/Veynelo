# Источники и решения для VEYNELO NEXT

Исследование выполнено на базе приложенной 17.0.41. Номера совпадают с заданием Complete Professional Interface Reconstruction. Ссылки ведут на контрольные ревизии, названия файлов под выводами ведут в этот репозиторий. Ревизии для чтения и версии опубликованных пакетов могут различаться. Состав сборки определяют lock-файлы и локальные ресурсы.

[Доска](design/REFERENCE_BOARD.html) · [Три интерактивных варианта](design/prototypes/README.md) · [Работа с SKILL.md](docs/SKILLS_APPLIED.md) · [Медиа и транспорт](docs/EXTERNAL_TOOLS.md) · [Карты шрифтов](qa/evidence/typography.json)

### Как читать отметки

* **Клиент** использует поставляемые модули или переработанную реализацию. Для адаптации React-компонента мы воспроизводили нужное поведение на DOM, с собственным оформлением, семантикой и проверкой клавиатуры.
* **Сборка** создаёт локальный ресурс. В приложение попадают файлы результата без второго движка анимации, сервиса или пакета разработки.
* **Испытание** запускает библиотеку только в отдельной модели, вкладке или проверке. Ни одного импорта оттуда в пользовательский интерфейс нет.
* **Метод** означает применение правила или приёма. **Сравнение** означает анализ и мотивированное исключение. Эти статусы не приписывают проекту включение чужого кода.

### Распространение

MIT и ISC допускают коммерческое применение с сохранением соответствующих уведомлений и условий. Apache 2.0 допускает его при выполнении условий лицензии, включая атрибуцию, NOTICE при наличии и отметку изменений. Для OFL 1.1 сохранены лицензии, учтены зарезервированные имена и запрет отдельной продажи шрифта. Включённые файлы WOFF2 из Fontsource копируются без редактирования. Commons Clause ограничивает продажу ПО в значении оговорки. AGPL и GPL предполагают дополнительные обязательства, в том числе по исходному коду. Их реализации не переносились. Публичный доступ к репозиторию сам по себе не даёт разрешения на повторное распространение. Отдельные логотипы, картинки из документации и проекты с неясной лицензией не включены в пакет клиента.

Уведомления и лицензии находятся в [public/vendor](public/vendor), [media/motion](media/motion), [media/reactions](media/reactions). В [github-sources.json](docs/github-sources.json), [github-visual.json](docs/github-visual.json), [github-technical.json](docs/github-technical.json) сохранены идентификаторы ревизий и Git blob для материалов разбора. Подбор иллюстраций к доске включает только доступные образцы. У библиотек без собственной галереи рассматривались примеры в документации, реализация и применимые контрольные сценарии. Чужие интерфейсы и деморолики не служат изображениями готового приложения.

## Движение и графика

### 1. AffectUI

[flohoeller/affectui](https://github.com/flohoeller/affectui/tree/64f1fbe481f0584f4844852c01b8ec84bfe54caa) · [README](https://github.com/flohoeller/affectui/blob/64f1fbe481f0584f4844852c01b8ec84bfe54caa/README.md) · [MIT](https://github.com/flohoeller/affectui/blob/64f1fbe481f0584f4844852c01b8ec84bfe54caa/LICENSE) · **Клиент**

В исходниках изучены [segmented-control-clean.tsx](https://github.com/flohoeller/affectui/blob/64f1fbe481f0584f4844852c01b8ec84bfe54caa/components/segmented-control-clean.tsx), [switch-clean.tsx](https://github.com/flohoeller/affectui/blob/64f1fbe481f0584f4844852c01b8ec84bfe54caa/components/switch-clean.tsx), [profile-menu-clean.tsx](https://github.com/flohoeller/affectui/blob/64f1fbe481f0584f4844852c01b8ec84bfe54caa/components/profile-menu-clean.tsx), [образец](https://github.com/flohoeller/affectui/blob/64f1fbe481f0584f4844852c01b8ec84bfe54caa/.github/assets/showcase/tool-call-card-dark.webp). Из радиогруппы взяты одна позиция Tab, стрелки и проведение указателем по вариантам. Ввели подтверждение при отпускании, выход за границу отменяет смену. Так промежуточное наведение не пересоздаёт голосовой вид. Переключатель приватности снабжён описанием и действующим состоянием.

В VEYNELO см. [segments.js](public/next/segments.js), [before-room.js](public/next/before-room.js), [first_room_clients.py](qa/first_room_clients.py).

### 2. Lottie Web

[airbnb/lottie-web](https://github.com/airbnb/lottie-web/tree/bede03d25d232826e0c9dca1733d542d8a7754fb) · [README](https://github.com/airbnb/lottie-web/blob/bede03d25d232826e0c9dca1733d542d8a7754fb/README.md) · [MIT](https://github.com/airbnb/lottie-web/blob/bede03d25d232826e0c9dca1733d542d8a7754fb/LICENSE.md) · **Сборка**

В исходниках изучены [AnimationItem.js](https://github.com/airbnb/lottie-web/blob/bede03d25d232826e0c9dca1733d542d8a7754fb/player/js/animation/AnimationItem.js), [AnimationManager.js](https://github.com/airbnb/lottie-web/blob/bede03d25d232826e0c9dca1733d542d8a7754fb/player/js/animation/AnimationManager.js), [образец](https://github.com/airbnb/lottie-web/blob/bede03d25d232826e0c9dca1733d542d8a7754fb/gifs/Community%202_3.gif). Взяли раздельное управление кадром и уничтожением экземпляра. Lottie 5.13.0 в подготовительной вкладке построил контуры от паузы до воспроизведения. Извлечены только данные собственной геометрии. Проигрыватель Lottie и разбор произвольного JSON в WebView не нужны.

В VEYNELO см. [prepare.py](media/motion/prepare.py), [transport-frames.js](public/next/transport-frames.js), [glyphs.js](public/next/glyphs.js).

### 3. Motion Canvas

[motion-canvas/motion-canvas](https://github.com/motion-canvas/motion-canvas/tree/7b91435c301d530351dcf5ebb91dd139c002e405) · [README](https://github.com/motion-canvas/motion-canvas/blob/7b91435c301d530351dcf5ebb91dd139c002e405/README.md) · [MIT](https://github.com/motion-canvas/motion-canvas/blob/7b91435c301d530351dcf5ebb91dd139c002e405/LICENSE) · **Испытание**

В исходниках изучены [timingFunctions.ts](https://github.com/motion-canvas/motion-canvas/blob/7b91435c301d530351dcf5ebb91dd139c002e405/packages/core/src/tweening/timingFunctions.ts), [tween.ts](https://github.com/motion-canvas/motion-canvas/blob/7b91435c301d530351dcf5ebb91dd139c002e405/packages/core/src/tweening/tween.ts), [tweening.mdx](https://github.com/motion-canvas/motion-canvas/blob/7b91435c301d530351dcf5ebb91dd139c002e405/packages/docs/docs/getting-started/tweening.mdx), [образец](https://github.com/motion-canvas/motion-canvas/blob/7b91435c301d530351dcf5ebb91dd139c002e405/packages/docs/static/img/media/editor-audio-track-delayed.png). Из опубликованного `core` 3.17.2 загружена функция `easeOutCubic`. Её 101 точка служит эталоном для ограниченного движения вкладки. Дополнительная сцена и шкала времени в клиенте не требуются.

В VEYNELO см. [check.mjs](media/calibration/check.mjs), [motion-curves.json](qa/evidence/motion-curves.json).

### 4. Anime.js

[juliangarnier/anime](https://github.com/juliangarnier/anime/tree/271ec6787976305647d63cb4d406a8b3ca4fe447) · [README](https://github.com/juliangarnier/anime/blob/271ec6787976305647d63cb4d406a8b3ca4fe447/README.md) · [MIT](https://github.com/juliangarnier/anime/blob/271ec6787976305647d63cb4d406a8b3ca4fe447/LICENSE.md) · **Сборка**

В исходниках изучены [index.js](https://github.com/juliangarnier/anime/blob/271ec6787976305647d63cb4d406a8b3ca4fe447/src/easings/spring/index.js), [stagger.js](https://github.com/juliangarnier/anime/blob/271ec6787976305647d63cb4d406a8b3ca4fe447/src/utils/stagger.js), [образец](https://github.com/juliangarnier/anime/blob/271ec6787976305647d63cb4d406a8b3ca4fe447/assets/images/usage-example-result.gif). Использованы `animate`, покадровый `seek` и `cancel` Anime.js для короткого сжатия и поворота двух штрихов. 19 положений проигрываются стандартным механизмом браузера. Пауза сохраняет кнопку, фокус и область нажатия.

В VEYNELO см. [author.mjs](media/motion/author.mjs), [glyphs.js](public/next/glyphs.js).

### 5. gifenc

[mattdesl/gifenc](https://github.com/mattdesl/gifenc/tree/27db5b982dba701ca440b55ea36fad3999040973) · [README](https://github.com/mattdesl/gifenc/blob/27db5b982dba701ca440b55ea36fad3999040973/README.md) · [MIT](https://github.com/mattdesl/gifenc/blob/27db5b982dba701ca440b55ea36fad3999040973/LICENSE.md) · **Испытание**

В исходниках изучены [index.js](https://github.com/mattdesl/gifenc/blob/27db5b982dba701ca440b55ea36fad3999040973/src/index.js), [palettize.js](https://github.com/mattdesl/gifenc/blob/27db5b982dba701ca440b55ea36fad3999040973/src/palettize.js), [образец](https://github.com/mattdesl/gifenc/blob/27db5b982dba701ca440b55ea36fad3999040973/test/fixtures/baboon-256.gif). В отдельном сравнении движения gifenc 1.0.3 записал 55 кадров графика с одной индексной палитрой. График позволяет проверить поведение на разворотах. Экспорта чатов и рекламных GIF нет.

В VEYNELO см. [check.mjs](media/calibration/check.mjs), [README.md](media/calibration/README.md).

### 6. Remotion Skills

[remotion-dev/skills](https://github.com/remotion-dev/skills/tree/2d814248b8204fd4ee081ec67a8d334f020a3b88) · [README](https://github.com/remotion-dev/skills/blob/2d814248b8204fd4ee081ec67a8d334f020a3b88/README.md) · Условия отдельно для продуктов Remotion · **Метод**

В исходниках изучены [timing.md](https://github.com/remotion-dev/skills/blob/2d814248b8204fd4ee081ec67a8d334f020a3b88/skills/remotion-markup/timing.md), [transitions.md](https://github.com/remotion-dev/skills/blob/2d814248b8204fd4ee081ec67a8d334f020a3b88/skills/remotion-markup/transitions.md), [SKILL.md](https://github.com/remotion-dev/skills/blob/2d814248b8204fd4ee081ec67a8d334f020a3b88/skills/remotion-license/SKILL.md). Правила покадрового времени и обрезки перехода применены к разбору контура и диагностической временной шкале. Исходники инструкций не копировались. Отдельного разрешения на распространение этого репозитория по корневому файлу подтвердить не удалось. У продуктов Remotion собственные условия для компаний. Рендерер и коммерческая служба не запускались.

В VEYNELO см. [author.mjs](media/motion/author.mjs), [check.mjs](media/calibration/check.mjs).

### 7. Konva

[konvajs/konva](https://github.com/konvajs/konva/tree/2e31c02b71ee76f034e808897e91cc85721aeaad) · [README](https://github.com/konvajs/konva/blob/2e31c02b71ee76f034e808897e91cc85721aeaad/README.md) · [MIT](https://github.com/konvajs/konva/blob/2e31c02b71ee76f034e808897e91cc85721aeaad/LICENSE) · **Испытание**

В исходниках изучены [Animation.ts](https://github.com/konvajs/konva/blob/2e31c02b71ee76f034e808897e91cc85721aeaad/src/Animation.ts), [образец](https://github.com/konvajs/konva/blob/2e31c02b71ee76f034e808897e91cc85721aeaad/test/assets/darth-vader.jpg). В тестовом источнике показа построены огибающая настоящего WAV и курсор. Обход слоёв и перерисовка изолированы от браузера зрителя. Для обычной голосовой дуги достаточно SVG и одной очереди кадров.

В VEYNELO см. [speech.js](media/inspection/speech.js), [multiview_clients.py](qa/multiview_clients.py).

### 8. Ola

[franciscop/ola](https://github.com/franciscop/ola/tree/b269059c570405421acfcc55c84b3347cbeb0674) · [README](https://github.com/franciscop/ola/blob/b269059c570405421acfcc55c84b3347cbeb0674/readme.md) · [MIT](https://github.com/franciscop/ola/blob/b269059c570405421acfcc55c84b3347cbeb0674/LICENSE) · **Испытание**

В исходниках изучены [ola.js](https://github.com/franciscop/ola/blob/b269059c570405421acfcc55c84b3347cbeb0674/ola.js), [образец](https://github.com/franciscop/ola/blob/b269059c570405421acfcc55c84b3347cbeb0674/docs/ball.gif). Сравнили непрерывное обновление цели объекта Ola 1.2.2 с пружиной и кубической кривой на восьми переназначениях. В сбалансированном режиме до попадания в допуск прошло 188 мс у Ola и 166 мс у выбранной кривой. Клиент берёт фактическое положение при повторном действии.

В VEYNELO см. [check.mjs](media/calibration/check.mjs), [interactions.js](public/next/interactions.js).

### 9. Motion

[motiondivision/motion](https://github.com/motiondivision/motion/tree/95c12c662dafdc03a923567d930a132b33e585f4) · [README](https://github.com/motiondivision/motion/blob/95c12c662dafdc03a923567d930a132b33e585f4/README.md) · [MIT](https://github.com/motiondivision/motion/blob/95c12c662dafdc03a923567d930a132b33e585f4/LICENSE.md) · **Сборка**

В исходниках изучены [NativeAnimation.ts](https://github.com/motiondivision/motion/blob/95c12c662dafdc03a923567d930a132b33e585f4/packages/motion-dom/src/animation/NativeAnimation.ts), [spring.ts](https://github.com/motiondivision/motion/blob/95c12c662dafdc03a923567d930a132b33e585f4/packages/motion-dom/src/animation/generators/spring.ts), [stagger.ts](https://github.com/motiondivision/motion/blob/95c12c662dafdc03a923567d930a132b33e585f4/packages/motion-dom/src/utils/stagger.ts), [образец](https://github.com/motiondivision/motion/blob/95c12c662dafdc03a923567d930a132b33e585f4/dev/html/public/photos/assets/bounceman.jpg). Основной источник движения. `motion-dom` 15.0.3 создаёт пружины с разными затуханиями и последовательность задержек. Встроенные Web Animations проигрывают таблицы `linear()`, с запасным вариантом Bezier. Есть FLIP, отмена по ключу, сворачивание и системное уменьшение движения. Постоянного цикла Motion в клиенте нет.

В VEYNELO см. [assets.mjs](tools/assets.mjs), [curves.js](public/next/curves.js), [move.js](public/next/move.js), [motion_clients.py](qa/motion_clients.py).

### 10. Two.js

[jonobr1/two.js](https://github.com/jonobr1/two.js/tree/da978f364b29db5c044fad88c57ef875ae4f84b6) · [README](https://github.com/jonobr1/two.js/blob/da978f364b29db5c044fad88c57ef875ae4f84b6/README.md) · [MIT](https://github.com/jonobr1/two.js/blob/da978f364b29db5c044fad88c57ef875ae4f84b6/LICENSE) · **Испытание**

В исходниках изучены [svg.js](https://github.com/jonobr1/two.js/blob/da978f364b29db5c044fad88c57ef875ae4f84b6/src/renderers/svg.js), [circle.js](https://github.com/jonobr1/two.js/blob/da978f364b29db5c044fad88c57ef875ae4f84b6/src/shapes/circle.js), [образец](https://github.com/jonobr1/two.js/blob/da978f364b29db5c044fad88c57ef875ae4f84b6/tests/images/canvas/radial-gradient%402x.png). Two.js 0.8.26 рисует рассчитанный спектр звука во второй изолированной вкладке. Показ этой вкладки проверяет мелкие изменяющиеся детали. В голосовом интерфейсе повторное дерево графики не создаётся.

В VEYNELO см. [speech.js](media/inspection/speech.js), [display_source.py](qa/display_source.py).

### 11. LUME

[lume/lume](https://github.com/lume/lume/tree/6336e365f1c02af6316017bcd6d7f79bd2efe13b) · [README](https://github.com/lume/lume/blob/6336e365f1c02af6316017bcd6d7f79bd2efe13b/README.md) · [MIT](https://github.com/lume/lume/blob/6336e365f1c02af6316017bcd6d7f79bd2efe13b/LICENSE) · **Испытание**

В исходниках изучены [WebglRendererThree.ts](https://github.com/lume/lume/blob/6336e365f1c02af6316017bcd6d7f79bd2efe13b/src/renderers/WebglRendererThree.ts), [образец](https://github.com/lume/lume/blob/6336e365f1c02af6316017bcd6d7f79bd2efe13b/examples/models/boombox/BoomBox_baseColor.png). Для вкладки с реальной моделью наушников использован `Motor.once`. Угол, изменение размера и сетка требуют одноразового кадра. В пульте тот же принцип использован с небольшим собственным отрисовщиком, без зависимости от LUME и его экосистемы компонентов.

В VEYNELO см. [model.js](media/inspection/model.js), [headset.js](public/next/headset.js).

### 12. Manim Community

[ManimCommunity/manim](https://github.com/ManimCommunity/manim/tree/7c11535be64c452971bb05706e64eaa3f23dde8f) · [README](https://github.com/ManimCommunity/manim/blob/7c11535be64c452971bb05706e64eaa3f23dde8f/README.md) · [MIT](https://github.com/ManimCommunity/manim/blob/7c11535be64c452971bb05706e64eaa3f23dde8f/LICENSE) · [ещё условия](https://github.com/ManimCommunity/manim/blob/7c11535be64c452971bb05706e64eaa3f23dde8f/LICENSE.community) · **Испытание**

В исходниках изучены [creation.py](https://github.com/ManimCommunity/manim/blob/7c11535be64c452971bb05706e64eaa3f23dde8f/manim/animation/creation.py), [transform.py](https://github.com/ManimCommunity/manim/blob/7c11535be64c452971bb05706e64eaa3f23dde8f/manim/animation/transform.py), [образец](https://github.com/ManimCommunity/manim/blob/7c11535be64c452971bb05706e64eaa3f23dde8f/docs/source/_static/transifex_explanation.png). `ApplyMethod` и `ValueTracker` Manim 0.22.1 использованы с `ease_out_cubic` для независимой проверки выборки. Геометрия шкалы проверяется численно в Python. Рендер видео отключён, системные зависимости Cairo и Pango требуются только этой лаборатории.

В VEYNELO см. [probe.py](media/calibration/probe.py), [motion-curves.json](qa/evidence/motion-curves.json).

### 13. CreateJS TweenJS

[CreateJS/TweenJS](https://github.com/CreateJS/TweenJS/tree/6df2b9ce7e68d3d824cc490b67cab2bc3204810a) · [README](https://github.com/CreateJS/TweenJS/blob/6df2b9ce7e68d3d824cc490b67cab2bc3204810a/README.md) · [MIT](https://github.com/CreateJS/TweenJS/blob/6df2b9ce7e68d3d824cc490b67cab2bc3204810a/LICENSE.txt) · **Испытание**

В исходниках изучены [Tween.js](https://github.com/CreateJS/TweenJS/blob/6df2b9ce7e68d3d824cc490b67cab2bc3204810a/src/tweenjs/Tween.js), [образец](https://github.com/CreateJS/TweenJS/blob/6df2b9ce7e68d3d824cc490b67cab2bc3204810a/build/createjsTheme/assets/docs-icon-TweenJS.png). В отдельном JS-контексте вызван `createjs.Ease.cubicOut` 1.0.2. Совпадение с эталоном проверяется при каждом запуске теста. Регистрация ещё одного глобального ticker в клиенте исключена.

В VEYNELO см. [check.mjs](media/calibration/check.mjs), [move.js](public/next/move.js).

### 14. Shifty

[jeremyckahn/shifty](https://github.com/jeremyckahn/shifty/tree/cfef1157a8f9278e7ca4d4e5723c53faad8ed31e) · [README](https://github.com/jeremyckahn/shifty/blob/cfef1157a8f9278e7ca4d4e5723c53faad8ed31e/README.md) · [MIT](https://github.com/jeremyckahn/shifty/blob/cfef1157a8f9278e7ca4d4e5723c53faad8ed31e/LICENSE-MIT) · **Испытание**

В исходниках изучены [interpolate.ts](https://github.com/jeremyckahn/shifty/blob/cfef1157a8f9278e7ca4d4e5723c53faad8ed31e/src/interpolate.ts), [tweenable.ts](https://github.com/jeremyckahn/shifty/blob/cfef1157a8f9278e7ca4d4e5723c53faad8ed31e/src/tweenable.ts). Воспроизведена интерполяция словаря числовых свойств в Shifty 3.0.9. Проверена кубическая траектория. Только для этой лаборатории закреплён Node 22.18.0 согласно engines пакета.

В VEYNELO см. [check.mjs](media/calibration/check.mjs), [motion-curves.json](qa/evidence/motion-curves.json).


## Интерфейс, типографика и материалы

### 15. UI Layouts

[ui-layouts/uilayouts](https://github.com/ui-layouts/uilayouts/tree/2da20b7a260daf700c2db4c1ea34b9e64a22825d) · [README](https://github.com/ui-layouts/uilayouts/blob/2da20b7a260daf700c2db4c1ea34b9e64a22825d/README.md) · [MIT](https://github.com/ui-layouts/uilayouts/blob/2da20b7a260daf700c2db4c1ea34b9e64a22825d/LICENSE) · **Клиент**

В исходниках изучены [animated-beam.tsx](https://github.com/ui-layouts/uilayouts/blob/2da20b7a260daf700c2db4c1ea34b9e64a22825d/apps/ui-layout/components/ui/animated-beam.tsx), [motion-drawer.tsx](https://github.com/ui-layouts/uilayouts/blob/2da20b7a260daf700c2db4c1ea34b9e64a22825d/apps/ui-layout/components/ui/motion-drawer.tsx), [motion-number-slider.tsx](https://github.com/ui-layouts/uilayouts/blob/2da20b7a260daf700c2db4c1ea34b9e64a22825d/apps/ui-layout/registry/components/motion-number/motion-number-slider.tsx), [образец](https://github.com/ui-layouts/uilayouts/blob/2da20b7a260daf700c2db4c1ea34b9e64a22825d/apps/ui-layout/assets/preview/mesh-gradient.png). У кривой связи взяли контрольную точку между концами. Соединение в Круге строится из тех же координат, что и регулятор громкости. Нет двух независимых измерений DOM в каждом кадре. Вместо анимации каждого промежуточного числа регулятор сразу сообщает итоговое значение.

В VEYNELO см. [interactions.js](public/next/interactions.js), [field.js](public/next/field.js), [dials.js](public/next/dials.js).

### 16. SmoothUI

[educlopez/smoothui](https://github.com/educlopez/smoothui/tree/e48999c62dca1dce4d41da4a8e0b5bde99a6c267) · [README](https://github.com/educlopez/smoothui/blob/e48999c62dca1dce4d41da4a8e0b5bde99a6c267/README.md) · [MIT](https://github.com/educlopez/smoothui/blob/e48999c62dca1dce4d41da4a8e0b5bde99a6c267/LICENSE) · **Клиент**

В исходниках изучены [index.tsx](https://github.com/educlopez/smoothui/blob/e48999c62dca1dce4d41da4a8e0b5bde99a6c267/packages/smoothui/components/studio-dial/index.tsx), [index.tsx](https://github.com/educlopez/smoothui/blob/e48999c62dca1dce4d41da4a8e0b5bde99a6c267/packages/smoothui/components/orbital-image-wheel/index.tsx), [use-active-tab-indicator.ts](https://github.com/educlopez/smoothui/blob/e48999c62dca1dce4d41da4a8e0b5bde99a6c267/packages/smoothui/components/tabs/use-active-tab-indicator.ts), [index.tsx](https://github.com/educlopez/smoothui/blob/e48999c62dca1dce4d41da4a8e0b5bde99a6c267/packages/smoothui/components/dock/index.tsx), [образец](https://github.com/educlopez/smoothui/blob/e48999c62dca1dce4d41da4a8e0b5bde99a6c267/apps/docs/components/gallery/covers/components/studio-dial.webp). Угол шкалы 270°, 31 отметка, короткий путь между углами, сохранение реального прямоугольника активного пункта и затухание реакции соседних кнопок. Внутри круглых ручек оставлен штатный range для клавиатуры. Отклик соседних кнопок работает только в полном режиме. React не требуется.

В VEYNELO см. [dials.js](public/next/dials.js), [orbit.js](public/next/orbit.js), [interactions.js](public/next/interactions.js), [dials.json](qa/evidence/dials.json).

### 17. Canvas UI

[DavidHDev/canvas-ui](https://github.com/DavidHDev/canvas-ui/tree/8d64e4f6bbf069d8b73a3c8a38a57d2568527ce9) · [README](https://github.com/DavidHDev/canvas-ui/blob/8d64e4f6bbf069d8b73a3c8a38a57d2568527ce9/README.md) · [MIT + Commons Clause](https://github.com/DavidHDev/canvas-ui/blob/8d64e4f6bbf069d8b73a3c8a38a57d2568527ce9/LICENSE.md) · **Сравнение**

В исходниках изучены [GridVanilla.ts](https://github.com/DavidHDev/canvas-ui/blob/8d64e4f6bbf069d8b73a3c8a38a57d2568527ce9/src/lib/Grid/GridVanilla.ts), [образец](https://github.com/DavidHDev/canvas-ui/blob/8d64e4f6bbf069d8b73a3c8a38a57d2568527ce9/public/og.png). Сопоставили хранение координат сетки отдельно от рисования. Для голосового поля геометрию можно пересчитать только при изменении состава и размеров. Перенос всей сетки в Canvas усложнил бы фокус и доступные имена. Код и художественные материалы не распространяются.

В VEYNELO см. [field.js](public/next/field.js), [move.js](public/next/move.js).

### 18. Motion Skills

[iart-ai/motion-skills](https://github.com/iart-ai/motion-skills/tree/eaa73411fc299ef205c89ada88f0d74f018378d1) · [README](https://github.com/iart-ai/motion-skills/blob/eaa73411fc299ef205c89ada88f0d74f018378d1/README.md) · [MIT](https://github.com/iart-ai/motion-skills/blob/eaa73411fc299ef205c89ada88f0d74f018378d1/LICENSE) · **Метод**

В исходниках изучены [twelve-principles.md](https://github.com/iart-ai/motion-skills/blob/eaa73411fc299ef205c89ada88f0d74f018378d1/skills/animation-principles/references/twelve-principles.md), [SKILL.md](https://github.com/iart-ai/motion-skills/blob/eaa73411fc299ef205c89ada88f0d74f018378d1/skills/javascript-animation/SKILL.md), [SKILL.md](https://github.com/iart-ai/motion-skills/blob/eaa73411fc299ef205c89ada88f0d74f018378d1/skills/chart-animation/SKILL.md), [образец](https://github.com/iart-ai/motion-skills/blob/eaa73411fc299ef205c89ada88f0d74f018378d1/iart-showcase.gif). Для смены вида и диалога сделаны разные времена и характер остановки. В графике сначала выделяется активный показатель. История не рисует выдуманное движение между отсчётами, пропуски остаются пропусками. Для скрытого окна предусмотрена отмена.

В VEYNELO см. [move.js](public/next/move.js), [video-history.js](public/next/video-history.js), [video-inspector.js](public/next/video-inspector.js).

### 19. Scroll Craft

[nateherkai/scroll-craft](https://github.com/nateherkai/scroll-craft/tree/75d81f74e83692add18cd7a8a8e078b8a887a579) · [README](https://github.com/nateherkai/scroll-craft/blob/75d81f74e83692add18cd7a8a8e078b8a887a579/README.md) · [MIT](https://github.com/nateherkai/scroll-craft/blob/75d81f74e83692add18cd7a8a8e078b8a887a579/LICENSE) · **Метод**

В исходниках изучены [scrollcraft.js](https://github.com/nateherkai/scroll-craft/blob/75d81f74e83692add18cd7a8a8e078b8a887a579/plugins/nateherk-design/skills/scroll-craft/engine/scrollcraft.js), [образец](https://github.com/nateherkai/scroll-craft/blob/75d81f74e83692add18cd7a8a8e078b8a887a579/media/ais.webp). Один отложенный пересчёт за кадр вместо работы на каждом событии прокрутки. В переписке сохраняется позиция строки. Привязанный к странице рассказ и захват пользовательской прокрутки для рабочего окна исключены.

В VEYNELO см. [reading.js](public/next/reading.js), [timeline.js](public/next/timeline.js), [quick.js](public/next/quick.js).

### 20. Animate

[cth9191/animate](https://github.com/cth9191/animate/tree/7e5eb56feb2dd573f890e1b7b34748af43d58263) · [README](https://github.com/cth9191/animate/blob/7e5eb56feb2dd573f890e1b7b34748af43d58263/README.md) · [MIT](https://github.com/cth9191/animate/blob/7e5eb56feb2dd573f890e1b7b34748af43d58263/LICENSE) · **Метод**

В исходниках изучены [morph.js](https://github.com/cth9191/animate/blob/7e5eb56feb2dd573f890e1b7b34748af43d58263/plugins/animate/skills/animate/kit/morph.js), [образец](https://github.com/cth9191/animate/blob/7e5eb56feb2dd573f890e1b7b34748af43d58263/plugins/animate/skills/animate/styles/crosshatch/sample.png). Для перехода pause/play у исходной и конечной формы одинаковый порядок вершин. Для микрофона меняется участок линии без подмены всей SVG. Библиотека и генератор сцен в сборку не входят.

В VEYNELO см. [author.mjs](media/motion/author.mjs), [glyphs.js](public/next/glyphs.js).

### 21. Maple Mono

[subframe7536/maple-font](https://github.com/subframe7536/maple-font/tree/f1cf0f4ad85072e3bbdb3279b3c2de5719fbf97b) · [README](https://github.com/subframe7536/maple-font/blob/f1cf0f4ad85072e3bbdb3279b3c2de5719fbf97b/README.md) · [OFL 1.1](https://github.com/subframe7536/maple-font/blob/f1cf0f4ad85072e3bbdb3279b3c2de5719fbf97b/OFL.txt) · **Клиент**

В исходниках изучены [google-fonts.md](https://github.com/subframe7536/maple-font/blob/f1cf0f4ad85072e3bbdb3279b3c2de5719fbf97b/documentation/google-fonts.md), [conversion.py](https://github.com/subframe7536/maple-font/blob/f1cf0f4ad85072e3bbdb3279b3c2de5719fbf97b/scripts/font_ops/conversion.py), [образец](https://github.com/subframe7536/maple-font/blob/f1cf0f4ad85072e3bbdb3279b3c2de5719fbf97b/resources/preview-nerd-fonts.webp). Два WOFF2 из `fontsource-variable/maple-mono` 6.0.0 покрывают русский алфавит и латиницу. Ширины всех десяти цифр совпали. Использование ограничено числами, статусами устройств, кодами, техническими данными и подсказками клавиш.

В VEYNELO см. [fonts.css](public/next/fonts.css), [system.css](public/next/system.css), [glyphs.py](qa/glyphs.py).

### 22. Mona Sans

[github/mona-sans](https://github.com/github/mona-sans/tree/4bc6ba8b354c36b4fb66d32cd67b4c1f2beb0a06) · [README](https://github.com/github/mona-sans/blob/4bc6ba8b354c36b4fb66d32cd67b4c1f2beb0a06/README.md) · [OFL 1.1](https://github.com/github/mona-sans/blob/4bc6ba8b354c36b4fb66d32cd67b4c1f2beb0a06/LICENSE) · [ещё условия](https://github.com/github/mona-sans/blob/4bc6ba8b354c36b4fb66d32cd67b4c1f2beb0a06/OFL.txt) · **Клиент**

В исходниках изучены [MonaSansVF[opsz,wght].woff2](https://github.com/github/mona-sans/blob/4bc6ba8b354c36b4fb66d32cd67b4c1f2beb0a06/fonts/webfonts/variable/MonaSansVF%5Bopsz%2Cwght%5D.woff2). Изучены таблицы шрифта, оси и лицензия. Проверенный GitHub WOFF2 не содержит ни одной из 66 букв русского алфавита. Для знака VEYNELO используется латинская версия Fontsource 6.0.1. Текст на русском и смешанные имена набраны основной гарнитурой Golos Text.

В VEYNELO см. [shell.css](public/next/shell.css), [assets.mjs](tools/assets.mjs), [typography.json](qa/evidence/typography.json).

### 23. Departure Mono

[rektdeckard/departure-mono](https://github.com/rektdeckard/departure-mono/tree/75152a3f1e6dacdd248a6c397c97dbf27e33eea0) · [README](https://github.com/rektdeckard/departure-mono/blob/75152a3f1e6dacdd248a6c397c97dbf27e33eea0/README.md) · [MIT для сайта](https://github.com/rektdeckard/departure-mono/blob/75152a3f1e6dacdd248a6c397c97dbf27e33eea0/LICENSE) · [ещё условия](https://github.com/rektdeckard/departure-mono/blob/75152a3f1e6dacdd248a6c397c97dbf27e33eea0/public/assets/LICENSE) · **Клиент**

В исходниках изучены [DepartureMono-Regular.woff2](https://github.com/rektdeckard/departure-mono/blob/75152a3f1e6dacdd248a6c397c97dbf27e33eea0/public/assets/DepartureMono-Regular.woff2), [LICENSE](https://github.com/rektdeckard/departure-mono/blob/75152a3f1e6dacdd248a6c397c97dbf27e33eea0/public/assets/LICENSE), [образец](https://github.com/rektdeckard/departure-mono/blob/75152a3f1e6dacdd248a6c397c97dbf27e33eea0/public/assets/departure-og.png). Моноширинная гарнитура с поддержкой русского алфавита для стилизации «Терминала» и отдельных надписей. Один вес. Соседние пояснения остаются на обычном шрифте. У кода сайта MIT, у файла шрифта собственная OFL.

В VEYNELO см. [heritage.css](public/next/heritage.css), [system.css](public/next/system.css), [glyphs.py](qa/glyphs.py).

### 24. Spectral.js

[rvanwijnen/spectral.js](https://github.com/rvanwijnen/spectral.js/tree/bb2b05c9d1e65ae824d47e3b1cc17ea32c8ee68f) · [README](https://github.com/rvanwijnen/spectral.js/blob/bb2b05c9d1e65ae824d47e3b1cc17ea32c8ee68f/README.md) · [MIT](https://github.com/rvanwijnen/spectral.js/blob/bb2b05c9d1e65ae824d47e3b1cc17ea32c8ee68f/LICENSE) · **Сборка**

В исходниках изучены [spectral.js](https://github.com/rvanwijnen/spectral.js/blob/bb2b05c9d1e65ae824d47e3b1cc17ea32c8ee68f/spectral.js), [образец](https://github.com/rvanwijnen/spectral.js/blob/bb2b05c9d1e65ae824d47e3b1cc17ea32c8ee68f/site/android-chrome-512x512.png). Функция `mix` версии 3.0.0 смешивает восемь чернил с базовыми тёмными и светлыми оттенками. Проверенные строки цветов входят в таблицу. На клиенте выполняется выбор из неё, без модели пигментов при каждом кадре.

В VEYNELO см. [ink.mjs](tools/ink.mjs), [inks.js](public/next/inks.js), [portrait.js](public/next/portrait.js).

### 25. Flexoki

[kepano/flexoki](https://github.com/kepano/flexoki/tree/8d723bac4a9ac46adfdf99d42155286977aac72a) · [README](https://github.com/kepano/flexoki/blob/8d723bac4a9ac46adfdf99d42155286977aac72a/README.md) · [MIT](https://github.com/kepano/flexoki/blob/8d723bac4a9ac46adfdf99d42155286977aac72a/LICENSE) · **Сборка**

В исходниках изучены [flexoki.css](https://github.com/kepano/flexoki/blob/8d723bac4a9ac46adfdf99d42155286977aac72a/css/flexoki.css), [palette.ts](https://github.com/kepano/flexoki/blob/8d723bac4a9ac46adfdf99d42155286977aac72a/_generators/src/palette.ts), [playground.js](https://github.com/kepano/flexoki/blob/8d723bac4a9ac46adfdf99d42155286977aac72a/_playground/playground.js), [образец](https://github.com/kepano/flexoki/blob/8d723bac4a9ac46adfdf99d42155286977aac72a/chrome/screenshot.png). Сборка выбирает восемь оттенков уровня 400 и нейтральные 900 и 50. Дополнительные оттенки применяются в портретах без фото. Активный вариант оформления и его параметры сохраняются.

В VEYNELO см. [flexoki.css](tools/source/flexoki.css), [ink.mjs](tools/ink.mjs), [portrait.js](public/next/portrait.js).

### 26. Pattern Craft

[megh-bari/pattern-craft](https://github.com/megh-bari/pattern-craft/tree/1550af7903f50b4f19a1b44786f27ca01f3ef6ab) · [README](https://github.com/megh-bari/pattern-craft/blob/1550af7903f50b4f19a1b44786f27ca01f3ef6ab/README.md) · [MIT](https://github.com/megh-bari/pattern-craft/blob/1550af7903f50b4f19a1b44786f27ca01f3ef6ab/LICENSE) · **Клиент**

В исходниках изучены [patterns.ts](https://github.com/megh-bari/pattern-craft/blob/1550af7903f50b4f19a1b44786f27ca01f3ef6ab/src/data/patterns.ts). Из dark-dot-matrix адаптирован фоновый узор на радиальных градиентах. Плотность и тон зависят от параметров поверхности. Фактура не заполняет текст сообщений и не запускает отрисовку JavaScript.

В VEYNELO см. [studio.css](public/next/studio.css), [design.js](public/design.js).

### 27. Fluent Emoji

[microsoft/fluentui-emoji](https://github.com/microsoft/fluentui-emoji/tree/1ffb34c752ecf5d402f04cfb4b392c77f57c54bc) · [README](https://github.com/microsoft/fluentui-emoji/blob/1ffb34c752ecf5d402f04cfb4b392c77f57c54bc/README.md) · [MIT](https://github.com/microsoft/fluentui-emoji/blob/1ffb34c752ecf5d402f04cfb4b392c77f57c54bc/LICENSE) · **Клиент**

В исходниках изучены [eyes_color.svg](https://github.com/microsoft/fluentui-emoji/blob/1ffb34c752ecf5d402f04cfb4b392c77f57c54bc/assets/Eyes/Color/eyes_color.svg), [fire_color.svg](https://github.com/microsoft/fluentui-emoji/blob/1ffb34c752ecf5d402f04cfb4b392c77f57c54bc/assets/Fire/Color/fire_color.svg), [thumbs_up_color_default.svg](https://github.com/microsoft/fluentui-emoji/blob/1ffb34c752ecf5d402f04cfb4b392c77f57c54bc/assets/Thumbs%20up/Default/Color/thumbs_up_color_default.svg). Восемь локальных SVG для частых реакций. Их ключом остаётся Unicode из имеющегося контракта. При копировании, отсутствии картинки и выборе других эмодзи сохраняется исходный символ. Отправляемый текст не содержит произвольного SVG.

В VEYNELO см. [emoji.js](public/next/emoji.js), [fluent](public/vendor/fluent), [reaction_clients.py](qa/reaction_clients.py).

### 28. Morphicons

[guillermolg00/morphicons](https://github.com/guillermolg00/morphicons/tree/8c3e3c7cd717b2381f8f35cf6c245afd80d8d7df) · [README](https://github.com/guillermolg00/morphicons/blob/8c3e3c7cd717b2381f8f35cf6c245afd80d8d7df/README.md) · [MIT](https://github.com/guillermolg00/morphicons/blob/8c3e3c7cd717b2381f8f35cf6c245afd80d8d7df/LICENSE) · **Сборка**

В исходниках изучены [spring.ts](https://github.com/guillermolg00/morphicons/blob/8c3e3c7cd717b2381f8f35cf6c245afd80d8d7df/src/core/spring.ts), [canvas.ts](https://github.com/guillermolg00/morphicons/blob/8c3e3c7cd717b2381f8f35cf6c245afd80d8d7df/src/adapters/canvas.ts), [образец](https://github.com/guillermolg00/morphicons/blob/8c3e3c7cd717b2381f8f35cf6c245afd80d8d7df/assets/morphicons-states.gif). Использован модуль Spring с пресетом snappy. Сборка делает 42 шага с интервалом 1/120 с. Полученная кривая управляет штрихом переключения микрофона и наушников. Для прерывания сохраняется текущая позиция без запуска отдельной физики в клиенте.

В VEYNELO см. [morphicons-spring.ts](tools/source/morphicons-spring.ts), [ink.mjs](tools/ink.mjs), [glyphs.js](public/next/glyphs.js).

### 29. ThreeUI

[MengTo/threeui](https://github.com/MengTo/threeui/tree/68802d5428071ada5c20db8094b1649e6bb770ed) · [README](https://github.com/MengTo/threeui/blob/68802d5428071ada5c20db8094b1649e6bb770ed/README.md) · [MIT](https://github.com/MengTo/threeui/blob/68802d5428071ada5c20db8094b1649e6bb770ed/LICENSE) · **Клиент**

В исходниках изучены [CircleButtons.tsx](https://github.com/MengTo/threeui/blob/68802d5428071ada5c20db8094b1649e6bb770ed/src/shaders/circle-buttons/CircleButtons.tsx), [circle-buttons.css](https://github.com/MengTo/threeui/blob/68802d5428071ada5c20db8094b1649e6bb770ed/src/shaders/circle-buttons/circle-buttons.css), [orbitalSphereRenderer.ts](https://github.com/MengTo/threeui/blob/68802d5428071ada5c20db8094b1649e6bb770ed/src/shaders/orbital-sphere/orbitalSphereRenderer.ts), [образец](https://github.com/MengTo/threeui/blob/68802d5428071ada5c20db8094b1649e6bb770ed/public/landing-pages/inner-green-assets/card-ecostove.jpg). Применены объёмный профиль кнопки микрофона и разделение загрузки, размера и освобождения рендера. В тесте стерео WebGL отрисовывает собственную модель по запросу. Существует вариант без графического контекста. В комнате остаются заранее рассчитанные поверхности.

В VEYNELO см. [studio.css](public/next/studio.css), [headset.js](public/next/headset.js), [stereo.js](public/next/stereo.js), [stereo_clients.py](qa/stereo_clients.py).

### 30. CozyClay

[HaD0Yun/CozyClay](https://github.com/HaD0Yun/CozyClay/tree/cbf2cafd7cea4b16f54b891c3df2ed750ae0d993) · [README](https://github.com/HaD0Yun/CozyClay/blob/cbf2cafd7cea4b16f54b891c3df2ed750ae0d993/README.md) · [AGPL 3.0 или более новая](https://github.com/HaD0Yun/CozyClay/blob/cbf2cafd7cea4b16f54b891c3df2ed750ae0d993/LICENSE) · **Сравнение**

В исходниках изучены [camera-optics.js](https://github.com/HaD0Yun/CozyClay/blob/cbf2cafd7cea4b16f54b891c3df2ed750ae0d993/src/camera-optics.js), [shot.js](https://github.com/HaD0Yun/CozyClay/blob/cbf2cafd7cea4b16f54b891c3df2ed750ae0d993/src/shot.js), [timeline-fps.js](https://github.com/HaD0Yun/CozyClay/blob/cbf2cafd7cea4b16f54b891c3df2ed750ae0d993/src/timeline-fps.js). Сравнивали перспективу камеры, положение объекта в кадре и одинаковый ракурс при смене освещения. В Blender используются собственные материалы и геометрия. Не перенесены ни редактор, ни сервер управления, ни сцены проекта.

В VEYNELO см. [studio_kit.py](media/model/studio_kit.py), [orbit.py](media/model/orbit.py).

### 31. 3dviz-pro-max

[viettranx/3dviz-pro-max](https://github.com/viettranx/3dviz-pro-max/tree/d077e0e68915c25be8e71d74684d3144fd1c2aca) · [README](https://github.com/viettranx/3dviz-pro-max/blob/d077e0e68915c25be8e71d74684d3144fd1c2aca/README.md) · [MIT](https://github.com/viettranx/3dviz-pro-max/blob/d077e0e68915c25be8e71d74684d3144fd1c2aca/LICENSE) · **Метод**

В исходниках изучены [lighting-direction-and-scale.md](https://github.com/viettranx/3dviz-pro-max/blob/d077e0e68915c25be8e71d74684d3144fd1c2aca/skills/3dviz-pro-max/references/lighting-direction-and-scale.md), [object-craft.md](https://github.com/viettranx/3dviz-pro-max/blob/d077e0e68915c25be8e71d74684d3144fd1c2aca/skills/3dviz-pro-max/references/object-craft.md), [object-reasoning.md](https://github.com/viettranx/3dviz-pro-max/blob/d077e0e68915c25be8e71d74684d3144fd1c2aca/skills/3dviz-pro-max/references/object-reasoning.md), [образец](https://github.com/viettranx/3dviz-pro-max/blob/d077e0e68915c25be8e71d74684d3144fd1c2aca/docs/demos/showcase/long-hall-porch-chimneys.jpg). Применили разбор объекта на несущие детали, проверку толщины и масштаба, направленный контровой свет и отдельную проверку силуэта на дневной поверхности. Изображение и геометрия связаны с конкретной проверкой устройства.

В VEYNELO см. [headset.py](media/model/headset.py), [microphone.py](media/model/microphone.py), [transducer.py](media/model/transducer.py).

### 32. Superdesign

[superdesigndev/superdesign](https://github.com/superdesigndev/superdesign/tree/49e2b9dd9615c6dae936b326b1ddb85d4f1d6f19) · [README](https://github.com/superdesigndev/superdesign/blob/49e2b9dd9615c6dae936b326b1ddb85d4f1d6f19/README.md) · [AGPL 3.0 и отдельные Enterprise-файлы](https://github.com/superdesigndev/superdesign/blob/49e2b9dd9615c6dae936b326b1ddb85d4f1d6f19/LICENSE) · **Сравнение**

В исходниках изучены [gridLayout.ts](https://github.com/superdesigndev/superdesign/blob/49e2b9dd9615c6dae936b326b1ddb85d4f1d6f19/src/webview/utils/gridLayout.ts), [themeParser.ts](https://github.com/superdesigndev/superdesign/blob/49e2b9dd9615c6dae936b326b1ddb85d4f1d6f19/src/webview/utils/themeParser.ts), [chatSidebarProvider.ts](https://github.com/superdesigndev/superdesign/blob/49e2b9dd9615c6dae936b326b1ddb85d4f1d6f19/src/providers/chatSidebarProvider.ts), [образец](https://github.com/superdesigndev/superdesign/blob/49e2b9dd9615c6dae936b326b1ddb85d4f1d6f19/cover.png). Усвоен принцип сравнения нескольких композиций на одном содержимом с общими токенами. Три отдельные локальные раскладки запущены на рабочих данных. Код расширения VS Code, агентный сервис и файлы Enterprise в приложение не включены.

В VEYNELO см. [prepare.py](design/prototypes/prepare.py), [concepts.js](design/prototypes/concepts.js), [concept_clients.py](qa/concept_clients.py).

### 33. App Store Screenshots

[ParthJadhav/app-store-screenshots](https://github.com/ParthJadhav/app-store-screenshots/tree/fb99fbe0b4ef7e7d207adc069a8c5997a413e848) · [README](https://github.com/ParthJadhav/app-store-screenshots/blob/fb99fbe0b4ef7e7d207adc069a8c5997a413e848/README.md) · [MIT](https://github.com/ParthJadhav/app-store-screenshots/blob/fb99fbe0b4ef7e7d207adc069a8c5997a413e848/LICENSE) · **Метод**

В исходниках изучены [style-prompts.md](https://github.com/ParthJadhav/app-store-screenshots/blob/fb99fbe0b4ef7e7d207adc069a8c5997a413e848/skills/app-store-screenshots/style-prompts.md), [SKILL.md](https://github.com/ParthJadhav/app-store-screenshots/blob/fb99fbe0b4ef7e7d207adc069a8c5997a413e848/skills/app-store-screenshots/SKILL.md), [образец](https://github.com/ParthJadhav/app-store-screenshots/blob/fb99fbe0b4ef7e7d207adc069a8c5997a413e848/skills/app-store-screenshots/template/public/frames/duo-inner-landscape.png). Для визуальной проверки сохранили одинаковые размеры окна, фокус на одной операции, согласованные имена и последовательность состояний. Использованы необработанные кадры Playwright. Макеты магазина и рекламные материалы исключены по уточнению задания.

В VEYNELO см. [stage_clients.py](qa/stage_clients.py), [theme_clients.py](qa/theme_clients.py), [first_room_clients.py](qa/first_room_clients.py).

### 34. Figma to Code

[bernaferrari/FigmaToCode](https://github.com/bernaferrari/FigmaToCode/tree/d279a7149cc305da2b8fad8072b7a230068a0395) · [README](https://github.com/bernaferrari/FigmaToCode/blob/d279a7149cc305da2b8fad8072b7a230068a0395/README.md) · [GPL 3.0](https://github.com/bernaferrari/FigmaToCode/blob/d279a7149cc305da2b8fad8072b7a230068a0395/LICENSE) · **Сравнение**

В исходниках изучены [autoLayoutLayers.ts](https://github.com/bernaferrari/FigmaToCode/blob/d279a7149cc305da2b8fad8072b7a230068a0395/packages/backend/src/common/autoLayoutLayers.ts), [color.ts](https://github.com/bernaferrari/FigmaToCode/blob/d279a7149cc305da2b8fad8072b7a230068a0395/packages/backend/src/common/color.ts), [codegen.ts](https://github.com/bernaferrari/FigmaToCode/blob/d279a7149cc305da2b8fad8072b7a230068a0395/apps/plugin/plugin-src/codegen.ts), [образец](https://github.com/bernaferrari/FigmaToCode/blob/d279a7149cc305da2b8fad8072b7a230068a0395/assets/git_preview.png). Сравнили преобразование вложенных Auto Layout и правила переноса цвета. Ширина рабочей области вычисляется из места, оставшегося после двух изменяемых панелей. Цели задаются CSS Grid и семантическими переменными. Генератор GPL и экспорт Figma не применялись.

В VEYNELO см. [system.css](public/next/system.css), [splitters.css](public/next/splitters.css), [workspace-layout.js](public/workspace-layout.js).


## Компоненты, навигация и доступность

### 35. UI Craft

[educlopez/ui-craft](https://github.com/educlopez/ui-craft/tree/7899ade2076bb3e2adbfc6be051f1f55c4ab6987) · [README](https://github.com/educlopez/ui-craft/blob/7899ade2076bb3e2adbfc6be051f1f55c4ab6987/README.md) · [MIT](https://github.com/educlopez/ui-craft/blob/7899ade2076bb3e2adbfc6be051f1f55c4ab6987/LICENSE) · **Метод**

В исходниках изучены [accessibility.md](https://github.com/educlopez/ui-craft/blob/7899ade2076bb3e2adbfc6be051f1f55c4ab6987/.agents/skills/ui-craft/references/accessibility.md), [typography.md](https://github.com/educlopez/ui-craft/blob/7899ade2076bb3e2adbfc6be051f1f55c4ab6987/.agents/skills/ui-craft/references/typography.md), [components.md](https://github.com/educlopez/ui-craft/blob/7899ade2076bb3e2adbfc6be051f1f55c4ab6987/.agents/skills/ui-craft/references/components.md), [образец](https://github.com/educlopez/ui-craft/blob/7899ade2076bb3e2adbfc6be051f1f55c4ab6987/assets/og.png). Использовали цикл от разбора задачи и трёх композиций до проверки длинных строк, ошибок, пустого состояния и плотности. У каждой панели своё дело. Кнопки и типографика опираются на общие роли. Быстрая проверка контраста повторена для всех семейств.

В VEYNELO см. [README.md](design/prototypes/README.md), [system.css](public/next/system.css), [theme_clients.py](qa/theme_clients.py).

### 36. Superdesign Skill

[superdesigndev/superdesign-skill](https://github.com/superdesigndev/superdesign-skill/tree/f9f05cd988c247dce6c072eaf9ac6b162f2ffc4b) · [README](https://github.com/superdesigndev/superdesign-skill/blob/f9f05cd988c247dce6c072eaf9ac6b162f2ffc4b/README.md) · [MIT](https://github.com/superdesigndev/superdesign-skill/blob/f9f05cd988c247dce6c072eaf9ac6b162f2ffc4b/LICENSE) · **Метод**

В исходниках изучены [design-with-your-model.md](https://github.com/superdesigndev/superdesign-skill/blob/f9f05cd988c247dce6c072eaf9ac6b162f2ffc4b/skills/superdesign/references/design-with-your-model.md), [COMPONENTS.md](https://github.com/superdesigndev/superdesign-skill/blob/f9f05cd988c247dce6c072eaf9ac6b162f2ffc4b/skills/superdesign/references/COMPONENTS.md), [образец](https://github.com/superdesigndev/superdesign-skill/blob/f9f05cd988c247dce6c072eaf9ac6b162f2ffc4b/assets/superdesign-icon.png). Применены локальный инвентарь компонентов, сравнение вариантов с одинаковыми исходными данными и перенос выбранного решения по частям. CLI, внешний аккаунт и отправка исходников во внешний сервис не требуются.

В VEYNELO см. [REFERENCE_BOARD.html](design/REFERENCE_BOARD.html), [concepts.json](qa/evidence/concepts.json).

### 37. React Bits

[DavidHDev/react-bits](https://github.com/DavidHDev/react-bits/tree/7b3b7c299dcb84a213443be19245cbdf9df617a4) · [README](https://github.com/DavidHDev/react-bits/blob/7b3b7c299dcb84a213443be19245cbdf9df617a4/README.md) · [MIT + Commons Clause](https://github.com/DavidHDev/react-bits/blob/7b3b7c299dcb84a213443be19245cbdf9df617a4/LICENSE.md) · **Сравнение**

В исходниках изучены [ElasticSlider.tsx](https://github.com/DavidHDev/react-bits/blob/7b3b7c299dcb84a213443be19245cbdf9df617a4/src/ts-default/Components/ElasticSlider/ElasticSlider.tsx), [Dock.tsx](https://github.com/DavidHDev/react-bits/blob/7b3b7c299dcb84a213443be19245cbdf9df617a4/src/ts-default/Components/Dock/Dock.tsx), [Aurora.tsx](https://github.com/DavidHDev/react-bits/blob/7b3b7c299dcb84a213443be19245cbdf9df617a4/src/ts-default/Backgrounds/Aurora/Aurora.tsx), [LiquidEther.tsx](https://github.com/DavidHDev/react-bits/blob/7b3b7c299dcb84a213443be19245cbdf9df617a4/src/ts-default/Backgrounds/LiquidEther/LiquidEther.tsx), [образец](https://github.com/DavidHDev/react-bits/blob/7b3b7c299dcb84a213443be19245cbdf9df617a4/public/assets/video/morphslider-light.mp4). Проверены варианты реакции соседних кнопок и эффекта за краем шкалы. Уровень звука строго ограничен, цель клика неподвижна. Визуальный рельеф создан локально в Blender без постоянно работающего шейдера. Компоненты React и исходники этих эффектов исключены.

В VEYNELO см. [interactions.js](public/next/interactions.js), [dials.js](public/next/dials.js), [grooves.py](media/model/grooves.py).

### 38. Fluent Emoji Animated

[microsoft/fluentui-emoji-animated](https://github.com/microsoft/fluentui-emoji-animated/tree/daa0365c09795789ed2bc6e8b228c97736cb6669) · [README](https://github.com/microsoft/fluentui-emoji-animated/blob/daa0365c09795789ed2bc6e8b228c97736cb6669/README.md) · [MIT](https://github.com/microsoft/fluentui-emoji-animated/blob/daa0365c09795789ed2bc6e8b228c97736cb6669/LICENSE) · **Сборка**

В исходниках изучены [metadata.json](https://github.com/microsoft/fluentui-emoji-animated/blob/daa0365c09795789ed2bc6e8b228c97736cb6669/assets/Red%20heart/metadata.json), [metadata.json](https://github.com/microsoft/fluentui-emoji-animated/blob/daa0365c09795789ed2bc6e8b228c97736cb6669/assets/Fire/metadata.json), [образец](https://github.com/microsoft/fluentui-emoji-animated/blob/daa0365c09795789ed2bc6e8b228c97736cb6669/assets/Clapping%20hands/Default/animated/clapping_hands_animated_default.png). Для восьми анимаций проверяются SHA-256 исходных изображений. По 20 фаз сведено в полосы WebP шириной 56 px. По действию пользователя клиент один раз проигрывает нужную полосу. Для сниженного движения есть статичные SVG.

В VEYNELO см. [animated.json](media/reactions/animated.json), [prepare.mjs](media/reactions/prepare.mjs), [reaction-motion.js](public/next/reaction-motion.js).

### 39. Radix Primitives

[radix-ui/primitives](https://github.com/radix-ui/primitives/tree/ec476796b2129e7f0de36c0cebcb8ca45b9c11f7) · [README](https://github.com/radix-ui/primitives/blob/ec476796b2129e7f0de36c0cebcb8ca45b9c11f7/README.md) · [MIT](https://github.com/radix-ui/primitives/blob/ec476796b2129e7f0de36c0cebcb8ca45b9c11f7/LICENSE) · **Метод**

В исходниках изучены [focus-scope.tsx](https://github.com/radix-ui/primitives/blob/ec476796b2129e7f0de36c0cebcb8ca45b9c11f7/packages/react/focus-scope/src/focus-scope.tsx), [dialog.tsx](https://github.com/radix-ui/primitives/blob/ec476796b2129e7f0de36c0cebcb8ca45b9c11f7/packages/react/dialog/src/dialog.tsx), [dropdown-menu.tsx](https://github.com/radix-ui/primitives/blob/ec476796b2129e7f0de36c0cebcb8ca45b9c11f7/packages/react/dropdown-menu/src/dropdown-menu.tsx), [popover.tsx](https://github.com/radix-ui/primitives/blob/ec476796b2129e7f0de36c0cebcb8ca45b9c11f7/packages/react/popover/src/popover.tsx), [образец](https://github.com/radix-ui/primitives/blob/ec476796b2129e7f0de36c0cebcb8ca45b9c11f7/primitives.png). Взята модель управления фокусом, выхода по Escape, набора начала названия и восстановления фокуса после закрытия. При отключении устройства из списка выбирается существующий пункт. Эти правила реализованы на элементах DOM.

В VEYNELO см. [menus.js](public/next/menus.js), [device-menu.js](public/next/device-menu.js), [motion_clients.py](qa/motion_clients.py).

### 40. shadcn/ui

[shadcn-ui/ui](https://github.com/shadcn-ui/ui/tree/7d685c2bd1f478c9227ccf762c5724d98d15bbcd) · [README](https://github.com/shadcn-ui/ui/blob/7d685c2bd1f478c9227ccf762c5724d98d15bbcd/README.md) · [MIT](https://github.com/shadcn-ui/ui/blob/7d685c2bd1f478c9227ccf762c5724d98d15bbcd/LICENSE.md) · **Метод**

В исходниках изучены [dialog.tsx](https://github.com/shadcn-ui/ui/blob/7d685c2bd1f478c9227ccf762c5724d98d15bbcd/apps/v4/registry/bases/radix/ui/dialog.tsx), [slider.tsx](https://github.com/shadcn-ui/ui/blob/7d685c2bd1f478c9227ccf762c5724d98d15bbcd/apps/v4/registry/bases/radix/ui/slider.tsx), [sheet.tsx](https://github.com/shadcn-ui/ui/blob/7d685c2bd1f478c9227ccf762c5724d98d15bbcd/apps/v4/registry/bases/radix/ui/sheet.tsx), [образец](https://github.com/shadcn-ui/ui/blob/7d685c2bd1f478c9227ccf762c5724d98d15bbcd/apps/v4/public/examples/cards-dark.png). Структурные именованные слоты отделяют подпись, выбор, пояснение и действие. В диалоге показа остаются закреплённые действия и одна область прокрутки. Цвета, шкалы, размеры и обработчики свои. Установка React, Radix и Tailwind не понадобилась.

В VEYNELO см. [projection.js](public/next/projection.js), [controls.js](public/next/controls.js), [preferences.css](public/next/preferences.css).

### 41. Floating UI

[floating-ui/floating-ui](https://github.com/floating-ui/floating-ui/tree/240605e515eaeb68a280ba6c945ee0c5abf35abf) · [README](https://github.com/floating-ui/floating-ui/blob/240605e515eaeb68a280ba6c945ee0c5abf35abf/README.md) · [MIT](https://github.com/floating-ui/floating-ui/blob/240605e515eaeb68a280ba6c945ee0c5abf35abf/LICENSE) · **Клиент**

В исходниках изучены [computePosition.ts](https://github.com/floating-ui/floating-ui/blob/240605e515eaeb68a280ba6c945ee0c5abf35abf/packages/core/src/computePosition.ts), [flip.ts](https://github.com/floating-ui/floating-ui/blob/240605e515eaeb68a280ba6c945ee0c5abf35abf/packages/core/src/middleware/flip.ts), [shift.ts](https://github.com/floating-ui/floating-ui/blob/240605e515eaeb68a280ba6c945ee0c5abf35abf/packages/core/src/middleware/shift.ts), [autoUpdate.ts](https://github.com/floating-ui/floating-ui/blob/240605e515eaeb68a280ba6c945ee0c5abf35abf/packages/dom/src/autoUpdate.ts), [образец](https://github.com/floating-ui/floating-ui/blob/240605e515eaeb68a280ba6c945ee0c5abf35abf/website/assets/floating-ui-banner.png). Повторно использованы уже поставленные в 17.0.41 модули. Позиция от указателя или элемента, переворот у края, сдвиг, ограничение высоты и завершение подписок после закрытия. Анимация не меняет точку привязки. Версия локальных файлов закреплена хешами.

В VEYNELO см. [anchor.js](public/next/anchor.js), [menus.js](public/next/menus.js), [live-field.js](public/live-field.js).

### 42. Lucide

[lucide-icons/lucide](https://github.com/lucide-icons/lucide/tree/d12716834ef2abe45c351e72f023ab69b6738fe2) · [README](https://github.com/lucide-icons/lucide/blob/d12716834ef2abe45c351e72f023ab69b6738fe2/README.md) · [ISC и MIT для указанных иконок](https://github.com/lucide-icons/lucide/blob/d12716834ef2abe45c351e72f023ab69b6738fe2/LICENSE) · **Сборка**

В исходниках изучены [mic-off.svg](https://github.com/lucide-icons/lucide/blob/d12716834ef2abe45c351e72f023ab69b6738fe2/icons/mic-off.svg), [mic.svg](https://github.com/lucide-icons/lucide/blob/d12716834ef2abe45c351e72f023ab69b6738fe2/icons/mic.svg), [screen-share.svg](https://github.com/lucide-icons/lucide/blob/d12716834ef2abe45c351e72f023ab69b6738fe2/icons/screen-share.svg), [video.svg](https://github.com/lucide-icons/lucide/blob/d12716834ef2abe45c351e72f023ab69b6738fe2/icons/video.svg), [образец](https://github.com/lucide-icons/lucide/blob/d12716834ef2abe45c351e72f023ab69b6738fe2/docs/images/version-1-docs-improvements.png). Единый набор на сетке 24 единицы. Добавлены только требуемые пути из версии 1.48.0 к значкам поставки. Для микрофона и наушников изменяется геометрия перечёркивания. Кнопки с одним значком получают доступные имена.

В VEYNELO см. [lucide.mjs](tools/lucide.mjs), [icons.js](public/next/icons.js), [glyphs.js](public/next/glyphs.js).

### 43. TanStack Virtual

[TanStack/virtual](https://github.com/TanStack/virtual/tree/98eb1a5f977892eaa388d1e63c1ce0c3c6ccbf5b) · [README](https://github.com/TanStack/virtual/blob/98eb1a5f977892eaa388d1e63c1ce0c3c6ccbf5b/README.md) · [MIT](https://github.com/TanStack/virtual/blob/98eb1a5f977892eaa388d1e63c1ce0c3c6ccbf5b/LICENSE) · **Клиент**

В исходниках изучены [index.ts](https://github.com/TanStack/virtual/blob/98eb1a5f977892eaa388d1e63c1ce0c3c6ccbf5b/packages/virtual-core/src/index.ts), [utils.ts](https://github.com/TanStack/virtual/blob/98eb1a5f977892eaa388d1e63c1ce0c3c6ccbf5b/packages/virtual-core/src/utils.ts), [virtualizer.md](https://github.com/TanStack/virtual/blob/98eb1a5f977892eaa388d1e63c1ce0c3c6ccbf5b/docs/api/virtualizer.md), [образец](https://github.com/TanStack/virtual/blob/98eb1a5f977892eaa388d1e63c1ce0c3c6ccbf5b/media/header.png). Независимый от React Virtualizer 3.22.2 загружается при большой переписке. Ключ сообщения, реальные высоты строк и запас по краям сохраняют позицию при догрузке. При сбое загрузки модуля список остаётся читаемым.

В VEYNELO см. [timeline.js](public/next/timeline.js), [long-history.json](qa/evidence/long-history.json).


### Гарнитура для русского интерфейса

За пределами списка выбран [Golos Text](https://github.com/googlefonts/golos-text), SIL OFL 1.1, Fontsource 6.0.0. У двух подключаемых подмножеств общий диапазон толщины 400–900. Проверены кириллица с Ё и ё, латиница, цифры. Правило «Олива» оставляет Tahoma первым вариантом на Windows. Реальные размеры текстовых блоков проверялись в Chromium. Подсказка контуров DirectWrite и экран физического Windows-компьютера требуют отдельной проверки. Идентификаторы и отсутствующие знаки перечислены в [типографическом протоколе](qa/evidence/typography.json).

## Интерфейсы для сравнения

Только разбор исходных решений и доступных демонстраций. Это не компоненты поставки. Публичная галерея приложения, версия его исходников и состояние на кадре могут отличаться.

### 44. FancyMumble

[Fancy-Mumble/FancyMumble](https://github.com/Fancy-Mumble/FancyMumble/tree/efa71528ab1c0883498842dbb418796f82c59bab) · [README](https://github.com/Fancy-Mumble/FancyMumble/blob/efa71528ab1c0883498842dbb418796f82c59bab/README.md) · [MIT](https://github.com/Fancy-Mumble/FancyMumble/blob/efa71528ab1c0883498842dbb418796f82c59bab/LICENSE) · **Сравнение**

В исходниках изучены [ClassicChannelList.tsx](https://github.com/Fancy-Mumble/FancyMumble/blob/efa71528ab1c0883498842dbb418796f82c59bab/crates/mumble-tauri/ui/src/components/sidebar/classic/ClassicChannelList.tsx), [ModernChannelList.tsx](https://github.com/Fancy-Mumble/FancyMumble/blob/efa71528ab1c0883498842dbb418796f82c59bab/crates/mumble-tauri/ui/src/components/sidebar/flat/ModernChannelList.tsx), [VoicePanel.tsx](https://github.com/Fancy-Mumble/FancyMumble/blob/efa71528ab1c0883498842dbb418796f82c59bab/crates/mumble-tauri/ui/src/pages/settings/VoicePanel.tsx), [образец](https://github.com/Fancy-Mumble/FancyMumble/blob/efa71528ab1c0883498842dbb418796f82c59bab/images/audiosettings.png). В классическом и плоском списках разная плотность. Для VEYNELO оставлено компактное дерево мест слева, звук участника регулируется в Круге и пульте. Подписи дополняют цветные состояния.

В VEYNELO см. [room.js](public/next/room.js), [console.js](public/next/console.js).

### 45. Cinny

[cinnyapp/cinny](https://github.com/cinnyapp/cinny/tree/dc2824c06a51862bf8f883293c1ed72396088e0f) · [README](https://github.com/cinnyapp/cinny/blob/dc2824c06a51862bf8f883293c1ed72396088e0f/README.md) · [AGPL 3.0](https://github.com/cinnyapp/cinny/blob/dc2824c06a51862bf8f883293c1ed72396088e0f/LICENSE) · **Сравнение**

В исходниках изучены [RoomTimeline.tsx](https://github.com/cinnyapp/cinny/blob/dc2824c06a51862bf8f883293c1ed72396088e0f/src/app/features/room/RoomTimeline.tsx), [CallChatView.tsx](https://github.com/cinnyapp/cinny/blob/dc2824c06a51862bf8f883293c1ed72396088e0f/src/app/features/room/CallChatView.tsx), [Toolbar.tsx](https://github.com/cinnyapp/cinny/blob/dc2824c06a51862bf8f883293c1ed72396088e0f/src/app/components/editor/Toolbar.tsx). Сопоставлены положение чтения и доступность чата рядом со звонком. Новая группа отделяется при смене дня, ответа, пересылки или длинной паузе, редактор сохраняет выделение при форматировании.

В VEYNELO см. [reading.js](public/next/reading.js), [composer.js](public/next/composer.js), [timeline.js](public/next/timeline.js).

### 46. Stoat

[stoatchat/for-web](https://github.com/stoatchat/for-web/tree/679627c824b780d4eabb2c76686b062d1af07875) · [README](https://github.com/stoatchat/for-web/blob/679627c824b780d4eabb2c76686b062d1af07875/README.md) · [AGPL 3.0](https://github.com/stoatchat/for-web/blob/679627c824b780d4eabb2c76686b062d1af07875/LICENSE) · **Сравнение**

В исходниках изучены [Layout.ts](https://github.com/stoatchat/for-web/blob/679627c824b780d4eabb2c76686b062d1af07875/packages/client/components/state/stores/Layout.ts), [MessageToolbar.tsx](https://github.com/stoatchat/for-web/blob/679627c824b780d4eabb2c76686b062d1af07875/packages/client/components/ui/components/features/messaging/elements/MessageToolbar.tsx), [ParticipantTile.tsx](https://github.com/stoatchat/for-web/blob/679627c824b780d4eabb2c76686b062d1af07875/packages/client/components/ui/components/features/voice/callCard/ParticipantTile.tsx). Исходники клиента Stoat и более раннее видео настроек Revolt рассмотрены отдельно. Применена идея восстановления раскладки и раскрытия действий в контексте сообщения без постоянных панелей поверх текста.

В VEYNELO см. [workspace-layout.js](public/workspace-layout.js), [menus.js](public/next/menus.js).

### 47. Kallisti

[kallisti-chat/kallisti](https://github.com/kallisti-chat/kallisti/tree/811bcafc49f379f5a19fd1d8e2dd5712e32ab37a) · [README](https://github.com/kallisti-chat/kallisti/blob/811bcafc49f379f5a19fd1d8e2dd5712e32ab37a/README.md) · [Unlicense](https://github.com/kallisti-chat/kallisti/blob/811bcafc49f379f5a19fd1d8e2dd5712e32ab37a/LICENSE) · **Сравнение**

В исходниках изучены [layout.ts](https://github.com/kallisti-chat/kallisti/blob/811bcafc49f379f5a19fd1d8e2dd5712e32ab37a/apps/web/src/lib/stream/layout.ts), [quality.ts](https://github.com/kallisti-chat/kallisti/blob/811bcafc49f379f5a19fd1d8e2dd5712e32ab37a/apps/web/src/lib/stream/quality.ts), [stats.ts](https://github.com/kallisti-chat/kallisti/blob/811bcafc49f379f5a19fd1d8e2dd5712e32ab37a/apps/web/src/lib/stream/stats.ts), [образец](https://github.com/kallisti-chat/kallisti/blob/811bcafc49f379f5a19fd1d8e2dd5712e32ab37a/docs/screenshot.png). Расположение видео, запрос качества и фактическая статистика разделены. Участники получают независимые ограничения. Число отправителей WebRTC не интерпретируется как число людей, которые точно открыли плеер.

В VEYNELO см. [views-plan.js](public/next/views-plan.js), [video-report.js](public/next/video-report.js), [multiview.js](public/next/multiview.js).

### 48. LiveKit Components

[livekit/components-js](https://github.com/livekit/components-js/tree/d388816498479cd8f532908f7f4415ec1c855949) · [README](https://github.com/livekit/components-js/blob/d388816498479cd8f532908f7f4415ec1c855949/README.md) · [Apache 2.0](https://github.com/livekit/components-js/blob/d388816498479cd8f532908f7f4415ec1c855949/LICENSE) · **Сравнение**

В исходниках изучены [FocusLayout.tsx](https://github.com/livekit/components-js/blob/d388816498479cd8f532908f7f4415ec1c855949/packages/react/src/components/layout/FocusLayout.tsx), [GridLayout.tsx](https://github.com/livekit/components-js/blob/d388816498479cd8f532908f7f4415ec1c855949/packages/react/src/components/layout/GridLayout.tsx), [CarouselLayout.tsx](https://github.com/livekit/components-js/blob/d388816498479cd8f532908f7f4415ec1c855949/packages/react/src/components/layout/CarouselLayout.tsx), [образец](https://github.com/livekit/components-js/blob/d388816498479cd8f532908f7f4415ec1c855949/.github/assets/components-preview-focus.png). Три способа просмотра трансляций с сохранением ведущего видео. В компактной раскладке размер определяется реальной областью просмотра. При скрытии миниатюр прекращается их локальное воспроизведение.

В VEYNELO см. [views-plan.js](public/next/views-plan.js), [multiview.js](public/next/multiview.js).

### 49. LiveKit Meet

[livekit-examples/meet](https://github.com/livekit-examples/meet/tree/489508e43b4a8fb6bce1137b48cd029e20d940b8) · [README](https://github.com/livekit-examples/meet/blob/489508e43b4a8fb6bce1137b48cd029e20d940b8/README.md) · [Apache 2.0](https://github.com/livekit-examples/meet/blob/489508e43b4a8fb6bce1137b48cd029e20d940b8/LICENSE) · **Сравнение**

В исходниках изучены [KeyboardShortcuts.tsx](https://github.com/livekit-examples/meet/blob/489508e43b4a8fb6bce1137b48cd029e20d940b8/lib/KeyboardShortcuts.tsx), [SettingsMenu.tsx](https://github.com/livekit-examples/meet/blob/489508e43b4a8fb6bce1137b48cd029e20d940b8/lib/SettingsMenu.tsx), [Debug.tsx](https://github.com/livekit-examples/meet/blob/489508e43b4a8fb6bce1137b48cd029e20d940b8/lib/Debug.tsx), [образец](https://github.com/livekit-examples/meet/blob/489508e43b4a8fb6bce1137b48cd029e20d940b8/.github/assets/livekit-meet.jpg). Клавиатурное управление и диагностика доступны внутри разговора. Для анализа отдельного получателя не нужно переключать весь звонок в технический режим. Пример не задаёт протокол VEYNELO.

В VEYNELO см. [quick.js](public/next/quick.js), [preferences.js](public/next/preferences.js), [video-inspector.js](public/next/video-inspector.js).

### 50. Element Call

[element-hq/element-call](https://github.com/element-hq/element-call/tree/24d6254aba97cc354b414d5f2ce59f2e609b8872) · [README](https://github.com/element-hq/element-call/blob/24d6254aba97cc354b414d5f2ce59f2e609b8872/README.md) · [AGPL 3.0 или коммерческая](https://github.com/element-hq/element-call/blob/24d6254aba97cc354b414d5f2ce59f2e609b8872/LICENSE-AGPL-3.0) · [ещё условия](https://github.com/element-hq/element-call/blob/24d6254aba97cc354b414d5f2ce59f2e609b8872/LICENSE-COMMERCIAL) · **Сравнение**

В исходниках изучены [SpotlightExpandedLayout.tsx](https://github.com/element-hq/element-call/blob/24d6254aba97cc354b414d5f2ce59f2e609b8872/src/grid/SpotlightExpandedLayout.tsx), [SpotlightLandscapeLayout.tsx](https://github.com/element-hq/element-call/blob/24d6254aba97cc354b414d5f2ce59f2e609b8872/src/grid/SpotlightLandscapeLayout.tsx), [OneOnOneDesktopLayout.tsx](https://github.com/element-hq/element-call/blob/24d6254aba97cc354b414d5f2ce59f2e609b8872/src/grid/OneOnOneDesktopLayout.tsx), [образец](https://github.com/element-hq/element-call/blob/24d6254aba97cc354b414d5f2ce59f2e609b8872/demo.gif). Сравнили раскладки для одного собеседника, узкого и широкого окон, увеличенного изображения. Реализовано измерение доступной области и сохранение фокуса на трансляции во время перестановки. Код Matrix и Element в поставку не входит.

В VEYNELO см. [views-plan.js](public/next/views-plan.js), [view-scale.js](public/next/view-scale.js), [multiview_clients.py](qa/multiview_clients.py).


### Практики настольных продуктов

* [Linear](https://linear.app/now/how-we-redesigned-the-linear-ui) помог определить границы рабочей области. Постоянный заголовок отвечает за текущее место, дополнительные действия открываются в контексте.
* [Raycast](https://manual.raycast.com/keyboard-shortcuts) использован для разбора клавиатурного выбора и возврата. В поиске Ctrl+K можно выбрать участника, комнату, канал, действие или настройку. Клавиша Escape возвращает исходный фокус.
* [Slack](https://slack.com/help/articles/115005265703-Keyboard-accessibility-in-Slack) и [сочетания клавиш](https://slack.com/help/articles/201374536-Slack-keyboard-shortcuts) помогли при проверке перехода к панели редактора и пропуска лишних остановок Tab.
* [Принципы Windows](https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/design-principles) и [эффективные размеры](https://learn.microsoft.com/en-us/windows/apps/design/layout/screen-sizes-and-breakpoints-for-responsive-design) использованы для сворачивания областей без потери доступа к командам. Кадры с повышенным DPR в Chromium не подтверждают переход между физическими мониторами.
* [OBS Audio Mixer](https://obsproject.com/kb/audio-mixer-guide) и [Ableton Live](https://www.ableton.com/en/live-manual/12/mixing/) использованы для разделения устанавливаемого усиления, реального уровня сигнала, локального отключения и сольного прослушивания. Нулевой уровень регулятора и тишина на входе означают разные вещи.

### Как проверить применение

В основной сборке нет сетевого загрузчика этих проектов. Команды `npm ci --ignore-scripts` и `npm run assets` в корне воспроизводят подготовку шрифтов, значков, чернил и движения из локального проекта и зафиксированных пакетов. Разовые этапы подготовки геометрии, фрагментов анимаций и испытательных вкладок отделены в `media/`. Подробности в [motion](media/motion/prepare.py), [inspection](media/inspection/README.md), [calibration](media/calibration/README.md), [reactions](media/reactions/prepare.mjs). Публичный сайт не включён в работу по редизайну.
