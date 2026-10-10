// Bounded mechanical migration of existing selectors/copy; no user data touched.
import fs from 'node:fs';
const replacements={
 'public/desk.css':[['.members-open','.mobile-members-open']],
 'public/app.js':[["p.muted ? 'Микрофон выключен'","p.deafened ? 'Звук выключен' : p.muted ? 'Микрофон выключен'"],['андуча писька','Андуча писька']],
 'public/conversation.js':[["peer.muted?'Микрофон выключен'","peer.deafened?'Звук выключен':peer.muted?'Микрофон выключен'"]],
 'public/server-presence.js':[["p.muted?'Микрофон выключен'","p.deafened?'Звук выключен':p.muted?'Микрофон выключен'"]],
 'server.mjs':[['muted:Boolean(peer.muted),speaking:','muted:Boolean(peer.muted),deafened:Boolean(peer.deafened),speaking:']],
 'tests/desktop-community.mjs':[['андуча писька','Андуча писька']]
};
for(const [file,edits] of Object.entries(replacements)){let source=fs.readFileSync(file,'utf8');for(const [from,to] of edits){if(!source.includes(from))throw Error('Missing '+file+': '+from);source=source.replaceAll(from,to);}fs.writeFileSync(file,source);}
