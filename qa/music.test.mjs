import test from 'node:test';
import assert from 'node:assert/strict';
import {musicPreferences,shareable} from '../public/music.js';
import {browserMetadata,extensionOrigin} from '../public/next/music-source.js';
import {positionAt,musicMarkup} from '../public/music-card.js';

test('Consent, manual source and exclusion are checked before publishing',()=>{
  const track={sourceId:'p1',source:'Player 1',title:'Описание',artist:'Студия',status:'playing',positionMs:420,durationMs:40500,sampledAt:900};
  const options={enabled:true,source:'p1',auto:false};
  assert.equal(shareable(track,musicPreferences({enabled:'true'})),null);
  assert.equal(shareable(track,musicPreferences({...options,excluded:['p1']})),null);
  assert.equal(shareable({...track,sourceId:undefined},musicPreferences(options)),null);
  assert.equal(shareable({...track,status:'paused'},musicPreferences(options)),null);
  assert.equal(shareable({...track,sourceId:'p2'},musicPreferences(options)),null);
  const shared=shareable({...track,sourceId:undefined},musicPreferences({...options,progress:false}),[{name:'Player 1',id:'p1'}]);
  assert.deepEqual(shared,{source:'Player 1',service:'other',artist:'Студия',title:'Описание',status:'playing'});
});
test('Extension contract keeps only metadata on supported origins',()=>{
  assert(extensionOrigin('https://veynelo.ru'));
  assert(extensionOrigin('http://127.0.0.1:8080'));
  for (const origin of ['http://veynelo.ru','https://veynelo.ru.example','http://127.0.0.1.evil','http://localhost'])assert(!extensionOrigin(origin));
  assert.deepEqual(browserMetadata({service:'yandex',title:' Зал\n1 ',artist:'  Студия ',extra:'ignore'}),
    {service:'yandex',title:'Зал 1',artist:'Студия'});
  assert.equal(browserMetadata({service:'unknown',title:'Браузер'}),null);
  assert.equal(browserMetadata({service:'zvuk',title:' '}),null);
});
test('Paused clock is stable, cover must be valid',()=>{
  const t={title:'Метка',positionMs:1000,durationMs:4000,updatedAt:4000};
  assert.equal(positionAt(t,4500),1500);
  assert.equal(positionAt(t,11000),4000);
  assert.equal(positionAt({...t,status:'paused'},5000),1000);
  assert(!musicMarkup({...t,cover:'https://example.org/a.jpg'},String).includes('<img'));
});
