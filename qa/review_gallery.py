"""Build an offline QA viewer. Only original Playwright PNG bytes are copied.

Accepts the control capture, any number of working captures (last wins) and
a fresh output folder. The preview is self-contained. The full version loads
just the requested pictures and ships an independent SHA-256 manifest.
"""
from pathlib import Path
import argparse
import base64
import hashlib
import json
import re
import shutil
import struct

HERE=Path(__file__).resolve().parent
FONTS=HERE.parent/'public/vendor/fonts'
SHORT={'circle','home','login','grid','message','profile','devices','camera','stereo','upgrade','release'}
THEMES={
  'glass':'VEYNELO','hearth':'Очаг','midnight':'Полночь','graphite':'Графит',
  'ink':'Чернила','oled':'OLED','aurora':'Аврора','slate':'Мох','warm':'Угли',
  'neon':'Неон','terminal':'Терминал','zone':'Зона','olive':'Олива'
}

def scenes():
    # Titles describe only what the client displays or an exercise verified
    # by the corresponding Playwright test, including the kind of media.
    groups=[]
    def section(name):
        groups.append((name,[]))
    def scene(code,title,was,now,note):
        groups[-1][1].append(dict(id=code,title=title,was=was,now=now,note=note))
    section('Разговор')
    scene('circle','Круг','27-voice-field','orbit-voice',
          'Три клиента в одной комнате. Говорящих подсвечивают кольца и короткие линии звука. Уровни поступают с виртуальных микрофонов через WebRTC.')
    scene('mix','Пульт участника','28-participant-menu','spatial-person',
          'В режиме стерео направление меняется вместе с углом портрета. Громкость зависит от расстояния до центра. Стерео включается по желанию.')
    scene('drag','Громкость в Круге','','orbit-drag',
          'Во время перетаскивания показан уровень у слушателя. Стрелки меняют его с клавиатуры. Home возвращает 100 процентов.')
    scene('large','12 мест','','orbit-twelve-1920',
          'Проверка размещения в 1920 × 1080. Три медиаклиента и девять записей, созданных через API. Это проверка плотности интерфейса.')
    scene('names','Подписи при масштабе','','circle-labels-960-1.5',
          'Chromium, масштаб 1,5. Проверка расстояний между аватарами, увеличенных подписей и фокуса.')
    scene('wrap','Длинные имена','','circle-labels-1366-1',
          'В комнате 12 тестовых участников. Фамилия и имя переносятся и в Круге, и на пульте звука.')
    scene('grid','Плитки','24-voice-grid','02-grid',
          'Медиауправление вынесено в пульт. Размер портретов зависит от числа участников и доступного места. Состав тестовых комнат различается.')
    scene('stage','Сцена','25-voice-stage','03-stage',
          'Один участник в центре внимания. Остальные доступны в нижней ленте, уровень голоса регулируется отдельно.')
    scene('compact','Список','26-voice-compact','05-compact',
          'Компактная раскладка оставляет видимыми состояние микрофона, громкость и связь.')
    scene('inspect','Участник','29-participant','23-participant',
          'Проверены права владельца, временное выделение голоса, громкость и живые данные соединения.')
    scene('tools','Контекстное меню','28-self-menu','07-person-menu',
          'Действия в голосовой комнате. Состав команд зависит от выбранного участника.')
    section('Комнаты и профиль')
    scene('home','Голосовые комнаты','21-home','themes/glass-dark',
          'Каталог группирует свободные и занятые комнаты. В пульте справа можно настроить звук до входа.')
    scene('empty','До первого звонка','01-home-empty','lobby-before-room',
          'Пустой сервер. Можно выбрать вид комнаты и войти слушателем, оставив микрофон выключенным.')
    scene('directory','Поиск комнаты','22-room-menu','37-directory',
          'Поиск, доступ, избранное и переключение между разговорами. Кадры показывают разные шаги работы с каталогом.')
    scene('connect','Подключение','23-connect','27-connection',
          'Форма входа и ход подключения. Для снимка NEXT задержан ответ локального /api/join. Искусственной задержки в клиенте нет.')
    scene('join','Микрофон перед входом','','26-microphone',
          'Проверка звука перед подключением. Вход слушателем проверяется отдельно от передачи голоса.')
    scene('login','Авторизация','02-account','17-sign-in',
          'Вход по имени и паролю, регистрация или привязка устройства. Адрес действующего сервера показан над формой.')
    scene('profile','Студия аватара','14-voice-profile','21-studio',
          'Выбор фотографии, рамки и реакции на голос. Отмена возвращает прежнее оформление.')
    scene('account','Профиль аккаунта','15-account-profile','18-profile',
          'Карточка участника, отображаемое имя и статусы в аккаунте на этом сервере.')
    scene('friends','Контакты','16-friends','contacts-requests',
          'Заявки между отдельными тестовыми аккаунтами. Обе стороны подключены к одному локальному серверу.')
    scene('friend','Карточка друга','17-friend-profile','19-contact',
          'Быстрые действия из списка друзей. Для проверки созданы отдельные локальные аккаунты.')
    scene('group','Группа','','20-group','Группа с тремя тестовыми профилями.')
    scene('invite','Приглашение','','35-invitation',
          'Настройки временного приглашения до создания ссылки. Локальный сервер уже остановлен.')
    scene('permission','Права комнаты','','36-permissions',
          'Настройки комнаты проверены от владельца и от обычного участника.')
    scene('retry','Восстановление','','address-retry',
          'Проверка неудавшейся смены прежнего адреса. Ответы нативного моста воспроизведены на локальном стенде, без обращения к рабочему серверу.')
    section('Переписка')
    scene('message','Чат комнаты','30-room-chat','chat-room-reaction',
          'Голос остаётся в центре. В боковой панели видны ответы, группировка по автору и реакция собеседника.')
    scene('composer','Редактор','18-channel','composer-channel',
          'Ввод сообщения в канале и предпросмотр форматирования. Ширина панели сохраняется.')
    scene('attachments','Вложения','','composer-preview',
          'Предпросмотр на тестовых данных перед отправкой.')
    scene('search','Поиск в истории','','chat-room-search','Переход из найденной реплики к соседним сообщениям.')
    scene('unread','Новые сообщения','','channel-first-unread-1480',
          'Граница непрочитанного в длинной истории канала. Сообщения с номерами созданы для измерения прокрутки.')
    scene('dm','Личная переписка','','dm-first-unread',
          'Персональная отметка чтения и возврат в диалог после получения сообщений.')
    scene('conflict','Конфликт правок','','chat-conflict-1440',
          'Два устройства редактируют одну реплику. Клиент показывает расхождение с версией сервера.')
    scene('reactions','Реакции','31-room-reaction','reaction-fire',
          'Реакции получены от отдельного локального клиента. Движение изображения в PNG не передаётся.')
    scene('emoji','Выбор эмодзи','','30-emoji','Локальная панель эмодзи и быстрый выбор реакции.')
    scene('poll','Опрос','','29-poll','Опрос между реальными тестовыми аккаунтами на сервере 17.0.41.')
    scene('inbox','Уведомления','','activity-inbox','События, сообщения и переход к источнику.')
    section('Камера и экран')
    scene('source','Выбор источника','32-share-options','source-options',
          'Выбор качества и звука до вызова системного окна захвата. Доступные параметры зависят от браузера.')
    scene('review','Проверка камеры','','camera-preview','До выхода в эфир. Виртуальная камера получает тестовую сцену с собственной моделью наушников.')
    scene('camera','Просмотр трансляции','33-stream','camera-viewer',
          'Разные тестовые источники. Слева штатный виртуальный экран Chromium. Справа приём WebRTC от клиента с виртуальной камерой и 3D-моделью.')
    scene('focus','Главная трансляция','34-stream-full','broadcast-focus',
          'Видео в центре и участники внизу. В NEXT показана передача тестового окна с собственной 3D-сценой.')
    scene('multiview','Два источника','','broadcast-grid',
          'Две одновременные трансляции от разных клиентов. В оба источника подана графика испытательного стенда.')
    scene('mini','Мини-плеер','','broadcast-mini','Трансляция в компактном окне поверх рабочего пространства.')
    scene('audience','Режим зрителя','','video-audience-preview',
          'Превью, полное качество или остановка для конкретного зрителя. Снижение нагрузки требует поддержки отправителем.')
    scene('diagnose','Телеметрия видео','','video-telemetry-full',
          'Частота кадров и статистика получены через WebRTC. Локальный трафик не характеризует домашнюю сеть.')
    scene('tab','Текст при передаче','','tab-video-document',
          'Захват вкладки через getDisplayMedia. Полосы вверху используются для оценки сохранения контраста и времени кадров.')
    section('Настройки')
    scene('devices','Устройства','03-settings-audio','08-devices',
          'Раздельно показаны вход, выход, уровни и действия для их проверки.')
    scene('stereo','Проверка стерео','','stereo',
          'Интерактивная модель наушников открывается по запросу. Режим экономии использует статичный кадр.')
    scene('test','Тест микрофона','','09-test-input',
          'Проверка уровня тестового микрофона перед подключением. Физические аудиоустройства здесь недоступны.')
    scene('find','Поиск','13-settings-search','11-search',
          'Поиск ведёт к конкретному полю, включая скрытые подробные настройки.')
    scene('performance','Производительность','10-settings-app','12-performance',
          'Режим движения, экономия ресурсов и ограничения фоновой работы.')
    scene('light','Светлая тема','09-settings-look','13-light-settings',
          'Варианты активного оформления. Выбор меняет палитру и интерактивные состояния элементов.')
    scene('updates','Обновления','','version-installed',
          'Версии клиента, протокола и сервера показаны отдельно. Проверка проводилась с локальным сервером.')
    scene('postpone','Обновление при вводе','','update-editor',
          'Воспроизведено предложение обновиться во время ввода текста. Установка Windows на реальном ПК здесь не проводилась.')
    section('Переход с 17.0.41')
    scene('upgrade','После установки','systemd/original-room','systemd/next-room',
          'Два тестовых клиента и Linux-сервер в изолированной машине с systemd. Снимки до переключения и после повторного входа.')
    scene('undo','Откат','systemd/original-room','systemd/restored-room',
          'Для возврата использован тот же файл с параметром --rollback. В кадре «До» исходная комната, в кадре «После» результат восстановления.')
    scene('restart','Повторный запуск','relaunch-original-direct','relaunch-updated',
          'Chromium запущен с сохранённым профилем после замены интерфейса. Действующей учётной записи не потребовалась повторная регистрация.')
    scene('offline','Запуск без сети','','relaunch-offline',
          'Локальная оболочка открывается из проверенного кэша. Для разговора и обмена сообщениями нужен доступ к серверу.')
    scene('versions','Проверка ревизии','','version-changed',
          'Приложение отличает другое содержимое под тем же номером. Это проверка обработки состояния в лаборатории.')
    scene('restored','Возвращена 17.0.41','','version-restored',
          'Сервер вернул прежнюю версию. Участник видит различие и может обновить окно, когда это удобно.')
    scene('about','О программе','12-settings-about','about',
          'Базовый выпуск и ревизия интерфейса отображаются отдельно.')
    scene('release','Что нового','','release-notes',
          'Краткое описание изменений NEXT. В истории сохранены предыдущие заметки 17.0.41.')
    scene('licenses','Компоненты','','licenses','Для просмотра лицензий не нужен доступ к сети.')
    section('Малые окна')
    scene('phone','Круг на узком экране','','orbit-twelve-390','Три медиаклиента и девять дополнительных мест через API. Узкий режим Chromium.')
    scene('smalllabel','Полное имя','','circle-name-focus','Имя участника доступно при фокусе в тесной раскладке.')
    scene('smallmix','Пульт звука','','spatial-320','Проверка доступа к стерео и прокрутки в окне 320 × 568.')
    scene('smallvoice','Профиль','sizes/profile-compact','22-studio-compact',
          'Меню студии и редактирование внешности в узких окнах. Размеры двух окон отличаются.')
    scene('smallsettings','Настройки','sizes/settings-compact','15-compact-settings',
          'Узкое окно. Навигация по настройкам освобождает место для содержимого.')
    scene('smallrevision','Обновления на узком экране','','version-compact','Проверка версии и кнопок в узком окне.')
    scene('smallmessage','История','','channel-range-390','Старая переписка и возврат к последним сообщениям на узком экране.')
    scene('smallvideo','Два видео','','broadcast-grid-390','Два источника при ширине окна 390 CSS-пикселей.')
    for name,mode in [('Тёмные темы','dark'),('Светлые темы','light')]:
        section(name)
        for key,title in THEMES.items():
            note='Один и тот же набор цветов в лобби и в Круге. «Другой экран» переключает их.'
            if key in ('zone','olive'):
                note+=' В 17.0.41 тёмный и светлый варианты этой палитры совпадают.'
            scene(key+'-'+mode,title,'themes/'+key+'-'+mode,'themes/'+key+'-'+mode,note)
            groups[-1][1][-1]['alt']='circles/'+key+'-'+mode
    return [dict(item,group=group) for group,items in groups for item in items]


def embed(path):
    return base64.b64encode(path.read_bytes()).decode('ascii')


def generate(control,sources,dest):
    template=(HERE/'gallery.html').read_text()
    script=(HERE/'gallery.js').read_text()
    css=(HERE/'gallery.css').read_text()
    license=(FONTS/'LICENSE-golos-text.txt').read_text()
    assert '-->' not in license
    for region in ('cyrillic','latin'):
        css=css.replace('@@'+region+'@@',embed(FONTS/f'golos-text-{region}-wght-normal.woff2'))
    html=template.replace('@@SCRIPT@@',script).replace('@@CSS@@',css).replace('@@LICENSE@@',license)
    script_hash=base64.b64encode(hashlib.sha256(script.encode('utf8')).digest()).decode('ascii')
    html=html.replace('@@HASH@@',script_hash)
    items=scenes()
    assert len({it['id'] for it in items})==len(items)
    catalog={}
    for item in items:
        for field in ('now','was','alt'):
            path=item.get(field)
            if not path:continue
            if not re.fullmatch('[a-zA-Z0-9.\\-_/]+',path) or '..' in path:
                raise ValueError(path)
            where=[control] if field=='was' else sources
            actual=next((root/(path+'.png') for root in reversed(where) if (root/(path+'.png')).is_file()),None)
            if not actual:
                raise FileNotFoundError(path)
            key=('before/' if field=='was' else 'next/')+path+'.png'
            raw=actual.read_bytes()
            if raw[:8]!=b'\x89PNG\r\n\x1a\n':raise ValueError(key)
            w,h=struct.unpack('>II',raw[16:24])
            catalog[key]=(actual,dict(w=w,h=h,sha256=hashlib.sha256(raw).hexdigest()))
            item[field]=key
    dest.mkdir(exist_ok=False,parents=True)
    for key,(path,meta) in catalog.items():
        output=dest/key
        output.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(path,output)
        assert hashlib.sha256(output.read_bytes()).hexdigest()==meta['sha256']

    full=dict(scenes=items,images={k:v[1] for k,v in catalog.items()})
    (dest/'manifest.json').write_text(json.dumps(full,indent=2,ensure_ascii=False)+'\n')
    for name in ('index','preview'):
        data=full
        if name=='preview':
            selected=[s for s in items if s['id'] in SHORT]
            pictures={s[field] for s in selected for field in ('now','was','alt') if s.get(field)}
            data=dict(scenes=selected,images={key:dict(catalog[key][1],src='data:image/png;base64,'+embed(dest/key))
                           for key in sorted(pictures)})
        body=json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
        (dest/(name+'.html')).write_text(html.replace('@@CATALOG@@',body))
    print('gallery',len(items),'scenes',len(catalog),'PNGs',len(selected),'in preview')

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('control',type=Path)
    p.add_argument('dest',type=Path)
    p.add_argument('sources',type=Path,nargs='+')
    args=p.parse_args()
    generate(args.control,args.sources,args.dest)
