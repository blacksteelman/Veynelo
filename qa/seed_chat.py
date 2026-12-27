"""Opt-in local fixture. Create a new history file in a fresh test data directory only."""
from argparse import ArgumentParser
from pathlib import Path
import json
import time
import uuid
def populate(path, size=5000):
    if not 1<=size<=20000: raise ValueError("Choose a test size in 1…20000")
    if path.exists(): raise FileExistsError(path)
    path.mkdir(parents=True, mode=0o700)
    start=int(time.time()*1000)-size*24000
    members=['Андрей','Настя','Саша','Алиса']
    messages=[]
    for i in range(size):
        person=(i//3)%len(members)
        author='m-'+uuid.uuid5(uuid.NAMESPACE_DNS,'qa.invalid.'+str(person)).hex[:24]
        item=dict(id=str(uuid.uuid4()), peerId=author, memberId=author, name=members[person], editedAt=0,
            at=start+i*24000, text=f'История {i+1:05} · ' + ('Проверка длинного сообщения с переносом строки. '*6 if i%9==0 else 'Встречаемся в студии.'),
            files=[],forwardFrom='',image=None,reactions=[],replyTo=None)
        if i>0 and i%5==1:
            item['replyTo']={k:messages[-1][k] for k in ('id','name','text')}
        messages.append(item)
    channels=path/'channels'
    channels.mkdir(mode=0o700)
    with (channels/'general.json').open('x') as f:json.dump(messages,f,ensure_ascii=False)
if __name__=='__main__':
    parser=ArgumentParser()
    parser.add_argument('new_directory',type=Path)
    parser.add_argument('--size',default=5000,type=int)
    args=parser.parse_args()
    populate(args.new_directory,args.size)
