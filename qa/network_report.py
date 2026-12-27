"""Rebuild the video transport experiment tables from the original evidence."""
from collections import defaultdict
from pathlib import Path
from statistics import median
import json
import re

ROOT=Path(__file__).resolve().parents[1]
EV=ROOT/'qa/evidence/network'
def load(path):
    run=json.loads(path.read_text())
    assert run['stopped'] and not run['errors'] and run['browser']=='156.0.8078.79',path
    assert [s['step'] for s in run['steps']][:4]==['clean','limited','sustained','cleared']
    assert run['steps'][2]['forwarder']['discard']>0
    return run

def rows(group):
    for key,runs in group.items():
        def collect(phase,read):
            vals=[read(run['steps'][phase]) for run in runs]
            return median(vals) if all(v is not None for v in vals) else None
        def receiver(attr):return collect(2,lambda s:s['receiver'].get(attr))
        voice=collect(2,lambda s:100*sum(v.get('concealed',0)-v.get('silentConcealed',0)
                                        for v in s['voice'])/sum(v['samples'] for v in s['voice']))
        values=[key,len(runs),receiver('fps'),receiver('height'),receiver('mbps'),
                receiver('captureToPresentationMsMedian'),receiver('captureToPresentationMsP95'),
                receiver('freezeMs'),voice]
        at_end=collect(2,lambda s:s['videoConfig']['bitrate']/1000)
        yield [*values,at_end]

def table(head,values):
    def fmt(value):
        if value is None:return '—'
        return str(value) if not isinstance(value,float) else f'{value:.2f}'.rstrip('0').rstrip('.').replace('.',',')
    def row(fields):return '| '+' | '.join(map(fmt,fields))+' |\n'
    return row(head)+row(['---']+['---:']*(len(head)-1))+''.join(row(r) for r in values)

def build():
    dev=defaultdict(list)
    codecs=defaultdict(list)
    total=0
    failed=[]
    for path in sorted(EV.glob('*.json')):
        run=load(path)
        total+=1
        batch,key=path.stem.split('-',1)
        policy=run['steps'][2]['policy']
        if batch=='sweep':
            kind,codec=key.split('-')
            assert run['requestedCodec']==codec
            assert all(s['receiver']['codec'].upper()=='VIDEO/'+codec for s in run['steps'])
            high=kind.startswith('tight')
            assert policy['rate_kbps']==(470 if high else 750) and run['expectReduction']==high
            if high:assert run['videoReduced'] and run['videoReasons']
            codecs[str(policy['rate_kbps'])+' · '+codec].append(run)
        else:
            name=re.sub(r'\d+(?=$|-)','',key,count=1)
            assert policy['rate_kbps']==750
            if batch=='limits' and not any(s['videoConfig'].get('reason') for s in run['steps'][1:4]):
                failed.append(path.stem)
            dev[name].append(run)
    assert failed==['limits-ref1-AV1','limits-ref2-AV1'] and total==42
    assert len(codecs)==8 and all(len(runs)==2 for runs in codecs.values())
    assert len(dev['old'])==len(dev['ref'])==4
    codec_cost=[]
    for key,runs in sorted(codecs.items(),reverse=True):
        def mid(i,read):return median(read(r['steps'][i]) for r in runs)
        def cpu(i):return mid(i,lambda s:s['browserGroup']['cpu'])
        codec_cost.append([key,cpu(0),cpu(2),mid(2,lambda s:s['browserGroup']['pssMiB']),
                           mid(0,lambda s:s['sender']['codecMs']),
                           mid(2,lambda s:s['sender']['codecMs']),
                           mid(0,lambda s:s['receiver']['mbps']),
                           sum(r['videoReduced'] for r in runs)])
    labels=['Вариант','n','FPS','Строки','Мбит/с','p50 мс','p95 мс','Паузы мс','PLC %','Лимит кбит/с']
    development=table(labels,rows({key:dev[key] for key in (
        'old','ref','hint','floor','path','held','tempo','ref-VP8','ref-VP9','ref-AV1')}))
    sweep=table(['Канал · кодек',*labels[1:]],rows(dict(sorted(codecs.items(),reverse=True))))
    cost=table(['Канал · кодек','CPU 1','CPU 3','PSS 3 МиБ','Код. 1 мс','Код. 3 мс','Мбит/с 1','Снижений / 2'],codec_cost)
    return f"""# Испытания видео при задержке и потерях

Промежуточное исследование ветки NEXT на локальном сервере 17.0.41. 42 прогона в [исходных данных](../qa/evidence/network/). Точка отсчёта NEXT `d6a8d2b`. Более поздние изменения интерфейса, выбора кодека, статистики и сборки в это сравнение не входят. Финальные замеры выполняются отдельно.

## Методика

Два контекста Chromium 156.0.8078.79 в Linux, родной протокол 17.0.41, реальный coturn по TCP на loopback, виртуальный микрофон WAV, программный захват тестового видео 720p30. Отключено автоматическое выравнивание громкости собеседников, чтобы приостановка плеера в исходном коде не исказила сравнение. Автоматическая адаптация микрофона включена. Клиент использует mesh. Ни один пакет этой пробы не идёт на рабочий сервер.

[Посредник](../qa/relay_conditions.py) меняет время доставки целых кадров TURN ChannelData в направлении к каждому браузеру. На каждое соединение действует один из двух профилей. В первом это 114 ± 41 мс, пропуск каждого 16-го кадра, полоса 750 кбит/с, предел очереди 115 мс. Во втором 122 ± 38 мс, пропуск каждого 10-го, 470 кбит/с и 130 мс. При переполнении происходят дополнительные сбросы. Подтверждения TCP и служебные данные TURN не имитируют реальный беспроводной канал. Результат для видео измеряется независимо через WebRTC.

[Сценарий](../qa/conditions_clients.py) включает 6 с обычной передачи (1), 7 с изменения условий (2), 10 с продолжения воздействия (3), 11 с без воздействия (4). Серия `finaldelay` дополнительно содержит 14 и 10 с для возврата лимита. Две более ранние пробные записи `conditions-before.json` и `conditions_clients.json` ограничены первой сотней меток на интервал и в таблицы не включены.

Все числа в таблицах — медианы **по прогонам**. Если не указано иначе, приведён этап 3. Для p50 и p95 сначала считаются квантили внутри каждого прогона по имеющимся меткам видео `captureTime → presentationTime`. Это оценка браузера на принятых кадрах, без проверки задержки матрицы монитора. Нет данных обозначено прочерком. Частота рассчитана за интервал. Высота взята в конце интервала. Паузы отражают приращение счётчика `totalFreezesDuration`. PLC — доля замещённых аудиоотсчётов за вычетом отмеченных тихими по обоим направлениям, не субъективная оценка голоса. Лимит — максимальный битрейт отправителя в конце интервала. Реальный поток и лимит могут сильно различаться.

## Варианты адаптации

[Описание вариантов и патчи](../qa/experiments/video/README.md). У всех 750 кбит/с. Профиль `old` использует поставленный клиент. `ref` соответствует рабочей ветке. Варианты с отдельным кодеком включены для полноты. Остальные выбирают кодек автоматически.

{development}
В двух запусках `limits-ref1-AV1` и `limits-ref2-AV1` не выполнилось прежнее условие `any(videoConfig.reason)` в конце этапов 2–4. Оба прогона сохранены со статусом **не пройдены**. В обоих лимит оставался 5 Мбит/с. Показания относятся только к моментам опроса. Эти файлы не содержат полного ряда RTCP, поэтому по ним одним нельзя утверждать, что порог достигался. Пропуска измерений в таблице из-за ошибки проверки нет.

## Отдельная проверка кодеков

Для новой серии `sweep` заранее разделены наблюдение при 750 кбит/с и обязательная проверка реакции при 470 кбит/с. В каждом случае выбран конкретный кодек и проверены реальный формат, передача голоса, наличие входящих кадров, ограничение голоса и остановка трансляции. Промежуточные окна RTCP сохранены. Все восемь запусков при 470 кбит/с подтвердили изменение лимита на отправителе. При 750 кбит/с проверка заданного снижения отключена флагом `--observe-only`, эти восемь запусков проверяют работу кодека.

{sweep}
Загрузка CPU суммируется по процессам Chromium, 100% равны одному ядру. PSS измеряется в конце этапа. Время кодирования рассчитано из изменения `totalEncodeTime` и счётчика кадров. Последняя колонка считает запуски, в которых менялся предел отправителя, включая этап 4.

{cost}
## Решения

* В NEXT на этапе 3 больше декодированных кадров за секунду, чаще с понижением разрешения. У задержки и пауз нет гарантированного выигрыша. Показатели обоих клиентов приведены для оценки этого обмена.
* Нулевой целевой буфер, уменьшение минимума SDP и более резкие ограничения размера или FPS не включены в рабочий код. В части попыток увеличилась задержка или снижалась читаемость картинки.
* Низкий трафик AV1 на движущемся тестовом рисунке не достаточен для смены кодека на всех компьютерах. На Windows потребуется измерить игру, экран с мелким текстом и реальные аппаратные энкодеры. Оставлены ручной выбор, согласование WebRTC и подсказка по возможностям кодирования конкретного профиля.
* Для повторения отдельного измерения после настройки окружения запустите `python3 qa/conditions_clients.py /tmp/veynelo-vp9.json --limited --stress --codec VP9`. Для перестроения таблиц из сохранённых данных запустите `python3 qa/network_report.py`.
"""

if __name__=='__main__':
    (ROOT/'docs/NETWORK_TRIALS.md').write_text(build())
