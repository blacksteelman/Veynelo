"""Check archived tab runs and generate the complete per-window comparison.
Only Python's standard library is needed to review completed measurements.
"""
import argparse,csv,hashlib,json,statistics,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
STAGES=['document','scroll','limited','sustained','clear','rest']
LABELED={'document':'Документ','scroll':'Прокрутка','limited':'Включение лимита',
         'sustained':'Стабильный лимит','clear':'Восстановление','rest':'Остановка прокрутки'}
def median(xs):
    vs=[i for i in xs if i is not None]
    return round(statistics.median(vs),2) if vs else None
def pc(n,d):
    return round(n*100/d,2) if d and n is not None else None
def signal(v):
    tap=v['playback']
    return tap['signal']>0 and tap['rms']>.0001 and not tap['muted'] and not tap['paused'] and not tap['missing']
def read_trials(folder):
    reference=[hashlib.sha256((ROOT/'qa/fixtures/tab'/n).read_bytes()).hexdigest() for n in ('orbit-voice.png','chat-room-reaction.png')]
    rows=[]
    for path in sorted(folder.glob('*.json')):
        run,ver,*codec=path.stem.split('-')
        if not re.fullmatch(r'(tight|base)\d+',run):continue
        data=json.loads(path.read_text())
        assert data['sourceHashes']==reference and data['profile']=='720p30',path
        assert data['codec']==(codec[0] if codec else 'auto'),path
        assert data['updated']==(ver!='old') and data['stopped'] and not data['errors'],path
        assert data['program']['incoming'][0]['energy']>0 and data['sync']['pairs']>=4,path
        assert [s['step'] for s in data['steps']]==STAGES,path
        assert data['source']['displaySurface']=='browser' and data['source']['audioTracks']==1,path
        policy='tight' if run.startswith('tight') else 'base'
        for s in data['steps']:
            stage=s['step']
            cost=s['browserGroup']
            r=s['receiver']
            p=s['policy']
            if stage in ('limited','sustained'):
                expect=(750,114,41,16,115) if policy=='tight' else (1450,76,24,44,95)
                assert tuple(p[key] for key in ('rate_kbps','delay_ms','jitter_ms','drop_every','queue_ms'))==expect,path
            else:assert p['rate_kbps']==0 and p['delay_ms']==0 and p['drop_every']==0,path
            assert r['fps']>0,path
            if codec:assert r['codec'].upper()=='VIDEO/'+codec[0],path
            a=s['voice']
            assert len(a)==2,path
            if data['updated']:assert all(signal(v) and v.get('route')=='relay' for v in a),path
            timing=s['timing']
            channels=s['forwarder']
            loss=sum(v['packetsLost'] for v in a)
            rec=sum(v['packetsReceived'] for v in a)
            frames=s['videoConfig']
            # Spacing covers n−1 successful requestVideoFrameCallback events.
            # Window boundaries differ slightly from getStats; label this as
            # a rate of callbacks, never as ground truth display scan-out.
            spacing=s['rvfcSpacingMs']['n']
            callbacks=round((spacing+1)/r['seconds'],2) if spacing else None
            rows.append(dict(id=path.stem,variant=ver+('-'+codec[0] if codec else ''),policy=policy,
              step=stage,stack=data['browser'],requested=data['codec'],codec=r['codec'],viewerReadyWithUI=data['viewerReadyMsIncludingControls'],
              seconds=r['seconds'],width=r['width'],height=r['height'],fps=r['fps'],callbacks=callbacks,mbps=r['mbps'],
              rtt=r['rttMs'],received=r['packets'],lost=r['lost'],lossPercent=pc(r['lost'],r['lost']+r['packets']),
              decoderDropped=r['droppedFrames'],playerDropped=r['renderDropped'],frozenMs=r.get('freezeMs'),
              medianMs=r.get('captureToPresentationMsMedian'),p95Ms=r.get('captureToPresentationMsP95'),
              timedFrames=r['timedFrames'],frameSpacingP95=s['rvfcSpacingMs'].get('p95'),
              jitterBufferMs=r['jitterBufferMs'],decodeMs=r['codecMs'],encodeMs=s['sender']['codecMs'],
              txCeiling=frames.get('bitrate'),txScale=frames.get('scale'),txReason=frames.get('reason'),
              overflow=channels['overflow'],discard=channels['discard'],
              contrast1=s['lineModulationPct']['1'].get('median'),contrast2=s['lineModulationPct']['2'].get('median'),
              contrast4=s['lineModulationPct']['4'].get('median'),cues=timing['source'],paired=len(timing['pairs']),
              estimatedOffsetMs=timing['estimatedVideoMinusAudioMs'].get('median'),
              absoluteOffsetMs=median([abs(x[2]) for x in timing['pairs']]),
              voiceLossPercent=pc(loss,rec+loss),voiceLost=loss,voiceReceived=rec,voiceSignals=sum(map(signal,a)),
              concealedPercent=pc(sum(x['concealed'] for x in a),sum(x['samples'] for x in a)),
              voiceBufferMs=median([v.get('jitterBufferMs') for v in a]),
              cpu=cost['cpu'],gpuProcessCpu=cost['gpuCpu'],pssMiB=cost['pssMiB']))
    return rows
PRESETS=['old','prev','post','guarded']
def aggregate(rows,policy,variant,step):
    items=[x for x in rows if x['policy']==policy and x['variant']==variant and x['step']==step]
    if not items:return None
    rec={'n':len(items),'policy':policy,'variant':variant,'step':step}
    for k in ('fps','callbacks','mbps','lossPercent','rtt','medianMs','p95Ms','frameSpacingP95','frozenMs','estimatedOffsetMs',
          'absoluteOffsetMs','contrast1','contrast2','contrast4','voiceLossPercent','concealedPercent','voiceBufferMs',
          'decoderDropped','playerDropped','cpu','pssMiB','gpuProcessCpu','jitterBufferMs','overflow','viewerReadyWithUI'):
        rec[k]=median(x[k] for x in items)
    rec['heights']=', '.join(map(str,sorted(set(x['height'] for x in items if x['height']))))
    for k in ('paired','cues','timedFrames','voiceSignals'):rec[k]=sum(x[k] for x in items)
    rec['codec']=', '.join(sorted(set(x['codec'].split('/')[-1] for x in items)))
    rec['minFps']=min(x['fps'] for x in items)
    rec['maxFps']=max(x['fps'] for x in items)
    return rec
def write_csv(path,data):
    with path.open('w',newline='') as csv_file:
        writer=csv.DictWriter(csv_file,fieldnames=list(data[0]),lineterminator='\n')
        writer.writeheader()
        writer.writerows(data)
def show(value):
    if value is None:return '—'
    if isinstance(value,float):return f'{value:.2f}'.rstrip('0').rstrip('.').replace('.',',')
    return str(value)
def table(lines,items,keys,head):
    lines.extend(['','| '+' | '.join(head)+' |','| '+' | '.join(['---']+['---:']*(len(keys)-1))+' |'])
    for item in items:
        parts=[]
        for key in keys:
            value=item.get(key)
            if key=='step':value=LABELED[value]
            if key=='coverage':value=f"{item['paired']}/{item['cues']}"
            if key=='voice':value=f"{item['voiceSignals']}/{item['n']*2}"
            if key=='range':value=show(item['minFps'])+'–'+show(item['maxFps'])
            parts.append(show(value))
        lines.append('| '+' | '.join(parts)+' |')
    lines.append('')
def render(rows,summary):
    doc=['# Передача вкладки в Chromium', '',
        'Полная выгрузка каждого интервала хранится в [tab-windows.csv](../qa/evidence/tab-windows.csv). '
        'Медианы по группам находятся в [tab-medians.csv](../qa/evidence/tab-medians.csv). '
        'Записи с отдельными окнами RTCP и тройками временных меток находятся в [qa/evidence/tab](../qa/evidence/tab).',
        '',f"Проверено {len(rows)//6} прогонов по шесть участков. Chromium {', '.join(sorted(set(r['stack'] for r in rows)))}. "
        'Каждый прогон использует два клиента, исходный сервер 17.0.41 и локальный TURN. '
        'Объяснение контрольных точек, условий, выводов и пределов точности приведено в [отчёте](TAB_TRIALS.md).',
        '','В таблицах приведены медианы показателей за отдельные участки равного типа. '
        'P95 обозначает медиану 95-х процентилей интервалов, рассчитанных для доступных браузеру кадров. '
        'Размеры перечислены по последнему кадру каждого интервала. '
        'Сигнал означает число голосовых дорожек с измеренным звуком на клиенте из числа проверенных. '
        'rVFC/с оценивает частоту вызовов requestVideoFrameCallback на плеере. Границы этого интервала и getStats немного различаются. '
        'Это наблюдение в браузере, без проверки физического дисплея. Прочерк означает отсутствие измерения.']
    for network,desc in [('tight','750 кбит/с'),('base','1450 кбит/с')]:
        doc.extend(['',f'## Канал с ограничением {desc}'])
        items=[x for x in summary if x['policy']==network and x['variant'] in PRESETS and x['step'] in STAGES[1:5]]
        items.sort(key=lambda x:(STAGES.index(x['step']),PRESETS.index(x['variant'])))
        table(doc,items,['step','variant','n','heights','fps','range','callbacks','mbps','rtt','lossPercent','medianMs','p95Ms','frozenMs'],
              ['Участок','Версия','N','Высота','Декодер, кадр/с','Разброс','rVFC/с','Мбит/с','RTT, мс','Потери, %','Кадр, мс','P95, мс','Пауза, мс'])
        table(doc,items,['step','variant','frameSpacingP95','decoderDropped','playerDropped','absoluteOffsetMs','coverage','voiceLossPercent','concealedPercent','voiceBufferMs','voice'],
              ['Участок','Версия','Интервал p95, мс','Пропуски декодера','Пропуски плеера','Сдвиг A/V, мс','Пары','Потери голоса, %','Маскирование, %','Буфер голоса, мс','Сигнал'])
        doc.append('### Сопоставление режимов на десятисекундном участке')
        cases=[x for x in summary if x['step']=='sustained' and x['policy']==network]
        table(doc,cases,['variant','codec','n','heights','fps','p95Ms','frozenMs','contrast2','contrast4','cpu','pssMiB'],
              ['Вариант','Кодек','N','Высота','Кадр/с','P95, мс','Пауза, мс','2 px, %','4 px, %','CPU, %','PSS, МиБ'])
    return '\n'.join(doc).strip()+'\n'
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--out',type=Path,default=ROOT)
    parser.add_argument('--in-progress',action='store_true')
    opts=parser.parse_args()
    raw=read_trials(ROOT/'qa/evidence/tab')
    groups=PRESETS+sorted(set(x['variant'] for x in raw)-set(PRESETS))
    if not opts.in_progress:
        for key in PRESETS:
            for style,minimum in [('base',2),('tight',4)]:
                count=sum(r['step']=='sustained' and r['policy']==style and r['variant']==key for r in raw)
                assert count>=minimum,(key,style,count)
    summary=[y for style in ['base','tight'] for key in groups for stage in STAGES if (y:=aggregate(raw,style,key,stage))]
    out=opts.out/'qa/evidence'
    out.mkdir(exist_ok=True,parents=True)
    doc=opts.out/'docs'
    doc.mkdir(exist_ok=True,parents=True)
    write_csv(out/'tab-windows.csv',raw)
    write_csv(out/'tab-medians.csv',summary)
    (doc/'TAB_RESULTS.md').write_text(render(raw,summary))
    print('Runs',len(raw)//6,'windows',len(raw),'matched',sum(x['paired'] for x in raw),'/',sum(x['cues'] for x in raw))
