"""Requests to a loopback fixture. Never log room tickets, credentials or profile IDs."""
from http.client import HTTPConnection
from urllib.parse import urlsplit,quote
import secrets,time,json
from local import validate

class Client:
    def __init__(self,origin,name,member=None):
        validate(origin)
        self.origin=origin
        self.port=urlsplit(origin).port
        self.key=member or secrets.token_hex(32)
        self.name=name
        self.room_auth={}
        self.calls=[]

    def request(self,method,path,payload=None,extra=None,ok=(200,)):
        assert path.startswith('/') and not path.startswith('//')
        c=HTTPConnection("127.0.0.1",self.port,timeout=12)
        headers={'Origin':self.origin}
        if payload is not None and not isinstance(payload,bytes):
            payload=json.dumps(payload).encode()
            headers.update({'Content-Type':'application/json'})
        headers.update(extra or {})
        start=time.perf_counter()
        try:
            c.request(method,path,payload,headers)
            r=c.getresponse()
            raw=r.read()
            elapsed=(time.perf_counter()-start)*1000
            self.calls.append((method,path.partition('?')[0],r.status,round(elapsed,2)))
            if r.status not in ok:raise AssertionError(f'{method} {path.partition("?")[0]} HTTP {r.status}')
            if 'json' in r.getheader('Content-Type',''):return json.loads(raw)
            return raw
        finally:c.close()

    def get(self,path,**options):
        return self.request('GET',path,extra={'X-Voxora-Key':self.key},**options)

    def post(self,path,data=None,**options):
        return self.request('POST',path,dict(memberKey=self.key,name=self.name)| (data or {}),**options)

    def room(self,path,data=None,**options):
        return self.request('POST',path,self.room_auth | (data or {}),**options)

    def join(self,name,**options):
        info=self.post('/api/join',dict(roomId=name,roomTitle=name,muted=True,listed=False,**options))
        self.room_auth={'peerId':info['peer']['id'],'token':info['token']}
        return info

    def upload(self,name,data,mime='text/plain'):
        return self.request('POST','/api/files/upload',data,{'X-Voxora-Key':self.key,'X-File-Name':quote(name),'Content-Type':mime})['file']

    def leave(self):
        if self.room_auth:
            self.room('/api/leave')
            self.room_auth.clear()
