import test from 'node:test';
import assert from 'node:assert/strict';
import {seatBalance} from '../public/next/orbit.js';
import {createSettingsBackup,parseSettingsBackup} from '../public/settings-transfer.js';

test('Circle azimuth preserves both ears and is independent of gain',()=>{
  assert.equal(seatBalance(Math.PI/2),0);
  assert.equal(seatBalance(-Math.PI/2),0);
  assert.equal(seatBalance(-Math.PI*.75),-.44);
  assert.equal(seatBalance(Math.PI),-.62);
  assert.equal(seatBalance(0),.62);
  for(const a of [null,undefined,'0',Infinity,NaN])assert.equal(seatBalance(a),null);
  for(let i=-360;i<=360;i++){
    const angle=i*Math.PI/180;
    const pan=seatBalance(angle);
    assert(Math.abs(pan)<=.62);
    assert(Math.abs(pan+seatBalance(angle+Math.PI))<.011);
    assert.equal(pan,seatBalance(-angle));
  }
});
test('only a binary stereo preference transfers, never seats or credentials',()=>{
  const key='veynelo-circle-stereo',seat='voxora-field-angle:room:peer';
  for(const mode of ['0','1','yes','2','0.5','',null]){
    const state={[key]:mode,[seat]:'-2.356','veynelo-ticket':'omit'};
    const storage={length:3,key:i=>Object.keys(state)[i],getItem:k=>state[k]};
    const expected=['0','1'].includes(mode)?{[key]:mode}:{};
    const backup=createSettingsBackup(storage,'17.0.41','');
    assert.deepEqual(backup.data,expected);
    assert.deepEqual(parseSettingsBackup(JSON.stringify({...backup,data:state})).data,expected);
  }
});
