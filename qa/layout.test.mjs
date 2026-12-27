import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stagePlan,seatPlan,stageWait} from '../public/next/people.js';
import {modeFor,milliseconds,stagger} from '../public/next/move.js';
import {initials} from '../public/next/portrait.js';

test('four participants fit into two equal rows and incomplete rows stay centred',()=>{
  for (let width of [576,765,950,1100,1600]) {
    assert.equal(seatPlan(4,width,width*.56).columns,2);
  }
  for (let w=200;w<=4000;w+=123) {
    for(let n=1;n<=12;n++) {
      const {rows,columns,offset}=seatPlan(n,w,620);
      assert.ok(colsFit(columns,w));
      assert.ok(rows*columns>=n);
      assert.equal(columns*rows-n,offset);
    }
  }
  function colsFit(columns,w){return columns===1||columns*210+(columns-1)*12<=w;}
});
test('stage holds its place until speech persists and pointer usage finishes',()=>{
  const t={now:1500,leadSince:200,candidateSince:1420};
  assert.equal(stageWait(t),250);
  assert.equal(stageWait({...t,now:1790}),0);
  assert.equal(stageWait({...t,now:1790,lockedUntil:2080}),290);
});
test('motion respects hidden WebView and eco constraints before user choice',()=>{
  const root={dataset:{motionMode:'full'},ownerDocument:{}};
  assert.equal(modeFor(root),'full');
  root.dataset.fx='eco';
  assert.equal(milliseconds('layout',modeFor(root)),0);
  root.dataset.background='1';
  assert.equal(milliseconds('panel',modeFor(root)),0);
  assert.equal(stagger(100,'balanced'),56);
  assert.equal(stagger(10,'disabled'),0);
});
test('first grapheme and compound names remain intact',()=>{
  assert.equal(initials('  Лев Лосев  '),'ЛЛ');
  assert.equal(initials('Анна Смирнова III'),'АС');
  assert.equal(initials('🥷🏾 Alex'),'🥷🏾');
});

test('central area selects panorama, gallery, filmstrip and a separate orbit on the same roster',()=>{
  for(const [view,w,n,want] of [['grid',706,3,'panorama'],['grid',465,3,'mosaic'],['grid',1200,12,'mosaic'],['field',646,12,'orbit'],['stage',876,5,'focus'],['stage',472,3,'stack'],['compact',767,8,'list']]){
    const s=stagePlan(n,w,534,view);
    assert.equal(s.layout,want);
    assert.ok(s.columns*s.rows>=n||view==='field');
    const watch=stagePlan(n,w,223,view,true);
    assert.equal(watch.layout,'monitor');
    assert.equal(watch.columns,n);
  }
});
