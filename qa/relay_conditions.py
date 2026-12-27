"""Controlled delay and loss inside a disposable VEYNELO test.

Only the two loopback ports allocated by this fixture are used. The shaper
changes delivery timing and discards whole TURN channel frames in the relay-
to-browser direction. It never decodes media, writes payloads, alters ICE
credentials, changes system routing or touches another application's traffic.
"""
import asyncio
import struct
from threading import Thread,Event
from dataclasses import dataclass
from contextlib import suppress
from fixture import Fixture


@dataclass(frozen=True)
class Conditions:
    delay_ms:int=0
    jitter_ms:int=0
    drop_every:int=0
    rate_kbps:int=0
    queue_ms:int=120

    def __post_init__(self):
        assert 0<=self.jitter_ms<=self.delay_ms<=500
        assert 0<=self.queue_ms<=500 and 0<=self.drop_every<=1000
        assert self.rate_kbps==0 or 200<=self.rate_kbps<=8000


class Delivery:
    def __init__(self):
        self.n=0
        self.gate=0.
        self.previous=0.

    def submit(self,c,now,length):
        self.n+=1
        if c.drop_every and self.n%c.drop_every==0:return 0.,'discard'
        if c.rate_kbps:
            if self.gate>now+.001*c.queue_ms:return 0.,'overflow'
            self.gate=max(self.gate,now)+length*8/(1000*c.rate_kbps)
        else:self.gate=now
        # Repeating delay pattern, reproducible even on the first run. Preserve
        # delivery order on the TCP leg and leave control frames intact.
        phase=(self.n*37%101-50)/50
        advance=(c.delay_ms+phase*c.jitter_ms)*.001
        self.previous=max(self.previous,self.gate+advance)
        return self.previous,'pass'


class Impaired(Fixture):
    def __init__(self,public=None):
        super().__init__(public=public)
        self.condition=Conditions()
        self.counts=dict(channels=0,discard=0,overflow=0,bytes=0)
        self.thread=None
        self.faults=[]

    async def forward(self,source,dest):
        while data:=await source.read(65536):
            dest.write(data)
            await dest.drain()

    async def receive(self,stream,queue):
        schedule=Delivery()
        while True:
            header=await stream.readexactly(4)
            number,size=struct.unpack('!HH',header)
            channel=0x4000<=number<0x8000
            body=await stream.readexactly((size+3)&~3 if channel else size+16)
            now=asyncio.get_running_loop().time()
            release=now
            if channel:
                length=len(body)+4
                self.counts['channels']+=1
                self.counts['bytes']+=length
                release,result=schedule.submit(self.condition,now,length)
                if result!='pass':
                    self.counts[result]+=1
                    continue
            await queue.put((release,header+body))

    async def flush(self,queue,dest):
        loop=asyncio.get_running_loop()
        while True:
            at,data=await queue.get()
            if at>loop.time():await asyncio.sleep(max(0,at-loop.time()))
            dest.write(data)
            await dest.drain()

    async def relay(self,reader,writer):
        tasks=[]
        upstream=None
        try:
            incoming,upstream=await asyncio.open_connection('127.0.0.1',self.port_turn)
            q=asyncio.Queue(384)
            tasks=[asyncio.create_task(c) for c in (self.forward(reader,upstream),self.receive(incoming,q),self.flush(q,writer))]
            done,_=await asyncio.wait(tasks,return_when=asyncio.FIRST_COMPLETED)
            for item in done:item.result()
        except (asyncio.IncompleteReadError,ConnectionError):pass
        except Exception as exc:self.faults.append(type(exc).__name__)
        finally:
            for task in tasks:task.cancel()
            if tasks:await asyncio.gather(*tasks,return_exceptions=True)
            for socket in (upstream,writer):
                if socket:
                    socket.close()
                    with suppress(OSError):await socket.wait_closed()

    async def serve(self):
        self.loop=asyncio.get_running_loop()
        self.ending=asyncio.Event()
        server=await asyncio.start_server(self.relay,'127.0.0.1',0)
        async with server:
            self.relay_port=server.sockets[0].getsockname()[1]
            self.started.set()
            await self.ending.wait()

    def start_host(self):
        if not self.thread:
            self.started=Event()
            self.thread=Thread(target=asyncio.run,args=(self.serve(),),daemon=True)
            self.thread.start()
            if not self.started.wait(5):raise RuntimeError('Cannot open local shaper')
        super().start_host()

    def advertised_turn_port(self):
        return self.relay_port

    def __exit__(self,*args):
        try:
            if self.thread and self.started.is_set():
                self.loop.call_soon_threadsafe(self.ending.set)
                self.thread.join(timeout=4)
        finally:super().__exit__(*args)
