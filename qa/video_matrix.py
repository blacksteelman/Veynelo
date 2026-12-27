"""Measure actual negotiation; high profiles are ceilings, never guarantees."""
from video_clients import scenario
from pathlib import Path
import json,sys,os
def run(origin,folder):
    root=Path(folder)
    root.mkdir(parents=True,exist_ok=True)
    summary=[]
    cases=[(720,30,2,'auto'),(720,60,2,'auto'),(1080,30,1,'auto'),(1080,60,1,'auto'),(1440,60,1,'auto'),
           (720,30,1,'VP8'),(720,30,1,'VP9'),(720,30,1,'AV1'),(720,30,1,'H264')]
    for h,r,n,codec in cases:
        label=f'{h}p{r}-{codec}'
        print('>>',label,flush=True)
        path=root/(label+'.json')
        os.environ['QA_CHROMIUM_FPS']='60' if r==60 else '30'
        try:
            scenario(origin,path,h,r,seconds=8,viewers=n,codec=codec,evidence=True)
            data=json.loads(path.read_text())
            res={'test':label,'sender':data['sender'],'receivers':data['receivers'],
                 'inputWidth':data['sources'][0]['player']['sourceWidth'],'inputHeight':data['sources'][0]['player']['sourceHeight'],
                 'readyMs':data['viewersReadyMsIncludingSequentialClicks'],'status':'pass'}
        except Exception as error:
            import traceback
            traceback.print_exc()
            res={'test':label,'status':'error','exception':type(error).__name__}
        summary.append(res)
        (root/'matrix.json').write_text(json.dumps(summary,indent=2,ensure_ascii=False)+'\n')
    print([(r['test'],r['status']) for r in summary])
if __name__=='__main__':run(*sys.argv[1:])
