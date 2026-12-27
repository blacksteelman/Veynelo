"""Read/write API acceptance tests on throwaway loopback instances only."""
from pathlib import Path
from chat_clients import accounts
from http_api import Client,secrets,quote
from hashlib import sha256
import sys,json,os
from time import perf_counter
from contextlib import contextmanager

def shape(data):
    return sorted(data.keys()) if isinstance(data,dict) else type(data).__name__

def run(origin, destination):
    output={'routes':{},'permissions':{},'capabilities':{},'checks':{}}
    a,b,c=accounts(origin)
    outsider=Client(origin,'Юра')
    tag=secrets.token_hex(3)
    def check(name,value):
        assert value,name
        output['checks'][name]=True
    def observe(name,response,required):
        assert set(required)<=set(response.keys()),name
        output['routes'][name]=shape(response)
        return response
    def denied(test,actor,path,data,method='POST'):
        r=actor.post(path,data,ok=(400,401,403,404,409)) if method=='POST' else actor.get(path,ok=(400,401,403,404,409))
        output['permissions'][test]=actor.calls[-1][2]
        assert actor.calls[-1][2]>=400
    ready=observe('GET /api/ready',a.get('/api/ready'),['version','ready'])
    output['version']=ready['version']
    assert ready['version']=='17.0.41' and ready['ready']
    health=observe('GET /api/health',a.get('/api/health'),['version'])
    output['capabilities']['clientProtocol']=ready.get('clientProtocol',health.get('clientProtocol'))
    output['capabilities']['heartbeatMs']=health.get('sseHeartbeatMs')
    observe('POST /api/channels/ticket',a.post('/api/channels/ticket'),['ticket'])
    observe('GET /api/channels',a.get('/api/channels'),['channels'])
    channel=a.post('/api/channels/create',{'name':'проверка-'+tag})['channel']
    path='/api/channels/'+channel['id']
    r=observe('POST channels/send',a.post(path+'/send',dict(text='Текст '+tag)),['ok','message'])
    mid=r['message']['id']
    output['routes']['channel.message']=shape(r['message'])
    denied('editSomeoneElse',b,path+'/edit',dict(messageId=mid,text='Недопустимо'))
    denied('nonOwnerChannelDelete',b,path+'/remove-channel',{})
    edit=observe('POST channels/edit',c.post(path+'/edit',dict(messageId=mid,text='Вторая версия '+tag)),['ok','message'])
    check('editFromLinkedDevice',edit['message']['text'].startswith('Вторая'))
    match=b.get(path+'/search?q='+quote(tag))['messages']
    check('searchAfterEdit',any(x['id']==mid for x in match))
    reacted=b.post(path+'/react',dict(messageId=mid,emoji='👀'))['message']
    check('reaction',any(x['emoji']=='👀' for x in reacted['reactions']))
    reply=b.post(path+'/send',dict(replyToId=mid,text='Ответ'))['message']
    check('reply',reply['replyTo']['id']==mid)
    data='Содержимое файла'.encode()
    uploaded=a.upload('Список дел.txt',data)
    output['routes']['file']=shape(uploaded)
    posted=a.post(path+'/send',dict(files=[uploaded['id']],text=''))['message']
    check('attachmentOnly',posted['files'][0]['id']==uploaded['id'])
    check('fileBytes',b.get(uploaded['url'])==data)
    duplicateKey=secrets.token_hex(16)
    payload=dict(clientMessageId=duplicateKey,text='Повтор')
    first=a.post(path+'/send',payload)['message']
    second=a.post(path+'/send',payload)['message']
    output['capabilities']['channelClientMessageIdDedup']=first['id']==second['id']
    page=observe('GET channels/messages',a.get(path+'/messages'),['messages','more'])
    assert len(set(m['id'] for m in page['messages']))==len(page['messages'])
    check('order',[m['at'] for m in page['messages']]==sorted(m['at'] for m in page['messages']))
    a.post(path+'/delete',dict(messageId=mid))
    check('deleteVisibleToSecondClient',not any(m['id']==mid for m in b.get(path+'/messages')['messages']))
    personal='/api/dm/'+b.id
    dm=a.post(personal+'/send',dict(text='Встреча '+tag))['message']
    check('privateChatOtherSide',b.get('/api/dm/'+a.id+'/messages')['messages'][-1]['id']==dm['id'])
    denied('unauthenticatedDm',outsider,personal+'/messages',{},method='GET')
    check('linkedDevicePrivateHistory',c.get(personal+'/messages')['messages'][-1]['id']==dm['id'])
    check('linkedEditPrivate',c.post(personal+'/edit',dict(messageId=dm['id'],text='Обновлено'))['ok'])
    check('dmDelete',a.post(personal+'/delete',dict(messageId=dm['id']))['ok'])
    room='contract-'+tag
    try:
        joined=observe('POST /api/join',a.join(room),['token','peer','peers','chat'])
        second=b.join(room)
        check('twoPeers',bool(second['peers']))
        output['routes']['peer']=shape(second['peer'])
        files=a.upload('Замечания.txt',data)
        own=a.room('/api/chat/send',dict(text='',files=[files['id']]))['message']
        output['routes']['room.message']=shape(own)
        first=a.room('/api/chat/send',payload)['message']
        second=a.room('/api/chat/send',payload)['message']
        output['capabilities']['roomClientMessageIdDedup']=first['id']==second['id']
        check('roomEdit',a.room('/api/chat/edit',dict(text='Новый текст',messageId=second['id']))['ok'])
        check('roomReaction',b.room('/api/chat/react',dict(messageId=first['id'],emoji='👍'))['ok'])
        check('roomDelete',a.room('/api/chat/delete',dict(messageId=second['id']))['ok'])
        resume=observe('POST /api/resume',b.room('/api/resume'),['eventToken','chat','peer'])
        check('fileOnlyAfterResume',any(m['id']==own['id'] and m['files'] for m in resume['chat']))
        check('sameSession',resume['peer']['id']==b.room_auth['peerId'])
        check('leaveHistory',not any(m['id']==second['id'] for m in resume['chat']))
    finally:
        b.leave()
        a.leave()
    a.post(path+'/remove-channel')
    output['sampleRequests']=sum(len(x.calls) for x in (a,b,c,outsider))
    Path(destination).write_text(json.dumps(output,indent=2,ensure_ascii=False)+'\n')
    print(len(output['checks']),'checks',output['capabilities'],output['permissions'])
if __name__=='__main__':run(*sys.argv[1:])
