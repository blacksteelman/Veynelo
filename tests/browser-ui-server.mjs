// Test-only reverse proxy. Production sources are unchanged; only the capture
// boundaries are replaced with synthetic streams for permission-free UI QA.
import http from 'node:http';
import fs from 'node:fs';
const root=new URL('../public/',import.meta.url);
for(const port of (process.env.QA_PORTS||'8798,8799').split(',').map(Number))http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/qa-capture.js'){res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});res.end(fs.readFileSync(new URL('./qa-capture.js',import.meta.url)));return;}
  if(pathname==='/mobile'||pathname==='/compact'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
    const width=pathname==='/compact'?640:390,height=pathname==='/compact'?480:844;
    res.end(`<!doctype html><html><meta charset="utf-8"><title>VEYNELO responsive QA</title><body style="margin:0;background:#090b10;color:white;font:14px system-ui"><p style="margin:12px">VEYNELO · CSS viewport ${width} × ${height} · synthetic devices</p><iframe title="VEYNELO responsive" src="/" width="${width}" height="${height}" style="border:1px solid #3a4050;margin:0 12px" allow="autoplay"></iframe></body></html>`);return;
  }
  if(pathname==='/app.js'||pathname==='/collaboration.js'){
    let source=fs.readFileSync(new URL(pathname.slice(1),root),'utf8');
    if(pathname==='/app.js'){
      const start=source.indexOf('async function openMicrophone('),end=source.indexOf('function audioConstraints(',start);
      if(start<0||end<start)throw new Error('Microphone test boundary changed');
      source=source.slice(0,start)+`async function openMicrophone(){const context=new AudioContext();context.resume().catch(()=>{});const oscillator=context.createOscillator(),gain=context.createGain(),destination=context.createMediaStreamDestination();gain.gain.value=0;oscillator.connect(gain);gain.connect(destination);oscillator.start();return destination.stream;}\n`+source.slice(end);
      if(process.env.QA_DIAGNOSTICS==='1')source+=`\nsetInterval(async()=>{let report=document.getElementById('qaMediaDiagnostics');if(!report){report=document.createElement('pre');report.id='qaMediaDiagnostics';report.style.cssText='position:fixed;bottom:0;right:0;z-index:9999;background:#111;color:#fff;font:10px monospace;max-width:500px;max-height:100px;overflow:auto';document.body.append(report);}report.textContent=JSON.stringify(await Promise.all([...state.peers.values()].map(async link=>({connection:link.pc.connectionState,transceivers:link.pc.getTransceivers().map(t=>({direction:t.currentDirection,kind:t.receiver.track.kind,muted:t.receiver.track.muted,sender:t.sender.track?.kind})),stats:[...(await link.pc.getStats()).values()].filter(s=>s.type==='inbound-rtp'||s.type==='outbound-rtp').map(s=>({type:s.type,kind:s.kind,bytes:s.bytesSent||s.bytesReceived,frames:s.framesDecoded||s.framesEncoded}))}))),null,2);},1500);`;
    }else{
      source=source.replace('captureScreen = null','captureScreen = options => import("/qa-capture.js").then(module=>module.captureScreen(options))');
    }
    source=source.replace("report.style.cssText='position:fixed;", "report.style.cssText='pointer-events:none;position:fixed;");
    res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});res.end(source);return;
  }
  const upstream=http.request({hostname:'127.0.0.1',port:8796,path:req.url,method:req.method,headers:{...req.headers,host:'127.0.0.1:8796'}},response=>{const headers={...response.headers};if(headers['content-security-policy'])headers['content-security-policy']=headers['content-security-policy'].replace("frame-ancestors 'none'","frame-ancestors 'self'");res.writeHead(response.statusCode,headers);response.pipe(res);});
  upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end('Start the QA VEYNELO server on 8796 first');});
  res.on('close',()=>upstream.destroy());req.pipe(upstream);
}).listen(port,'127.0.0.1',()=>console.log(`VEYNELO synthetic-device UI QA: http://127.0.0.1:${port}`));
