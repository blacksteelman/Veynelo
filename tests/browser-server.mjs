import http from 'node:http';
import fs from 'node:fs';
const files = new Map([
  ['/', ['browser-media.html','text/html; charset=utf-8']],
  ['/browser-media.js', ['browser-media.js','text/javascript; charset=utf-8']],
  ['/collaboration.js', ['../public/collaboration.js','text/javascript; charset=utf-8']],
  ['/process-audio.js', ['../public/process-audio.js','text/javascript; charset=utf-8']],
  ['/process-audio-worklet.js', ['../public/process-audio-worklet.js','text/javascript; charset=utf-8']],
  ['/styles.css', ['../public/styles.css','text/css; charset=utf-8']]
  ,['/screen-player.css', ['../public/screen-player.css','text/css; charset=utf-8']]
  ,['/design.css', ['../public/design.css','text/css; charset=utf-8']]
]);
http.createServer((req,res)=>{
  const file=files.get(new URL(req.url,'http://localhost').pathname);
  if(!file){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':file[1],'Cache-Control':'no-store'});
  res.end(fs.readFileSync(new URL(file[0],import.meta.url)));
}).listen(8797,'127.0.0.1',()=>console.log('VEYNELO deterministic media QA: http://127.0.0.1:8797'));
