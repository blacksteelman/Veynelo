import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeWorkspace,dimensions,stepWidth} from '../public/workspace-layout.js';
import {clampNav,navLimit,NAV_FOLDED,savedNavigation} from '../public/nav-width.js';
test('old chat and folded rail migrate independently',()=>{
  const orig={collapsed:true,chatWidth:403};
  assert.deepEqual(normalizeWorkspace(orig),{...orig,channelWidth:null,mixWidth:null,presenceWidth:null,navWidth:null});
  assert.equal(savedNavigation({getItem:()=>'64'}),NAV_FOLDED);
  assert.equal(savedNavigation({getItem:()=>{throw Error()}}),null);
  assert.equal(savedNavigation({getItem:()=>'208'}),null);
  assert.equal(savedNavigation({getItem:()=>'broken'}),null);
  assert.equal(clampNav(321.7,1440),322);
  assert.equal(clampNav(129,1920),NAV_FOLDED);
  assert.equal(clampNav(330,960),navLimit(960));
});
test('a narrow window constrains dimensions without corrupting the wide preference',()=>{
  const pref=normalizeWorkspace({navWidth:360,mixWidth:420,chatWidth:625,presenceWidth:420});
  for(const w of [981,1051,1121,1280,1440,1920,2560,3840]){
    const d=dimensions(pref,w,true,false);
    for(const [k,[min,max,value]] of Object.entries(d)){
      assert(value>=min&&value<=max);
      if(k==='navWidth')continue;
      if(k==='channelWidth'&&w<=1059||k==='chatWidth'&&w<=1050||k==='mixWidth'&&w<=1339)continue;
      assert(w-value-d.navWidth[2]>=432,JSON.stringify({w,d,k}));
    }
  }
  assert.equal(pref.chatWidth,625);
  assert.equal(dimensions(pref,3840,true,false).chatWidth[2],625);
  assert.equal(dimensions(pref,1920,true,false).presenceWidth[2],420);
  assert.equal(normalizeWorkspace(null).chatWidth,340);
  assert.equal(normalizeWorkspace({chatWidth:'Infinity'}).chatWidth,340);
});
test('separator arrows work in the same physical direction on both edges',()=>{
  assert.equal(stepWidth('ArrowRight',350,1,64,360,1),351);
  assert.equal(stepWidth('ArrowRight',350,-1,280,520,1),349);
  assert.equal(stepWidth('ArrowLeft',176,1,64,360),64);
  assert.equal(stepWidth('ArrowRight',64,1,64,360),176);
  assert.equal(stepWidth('Home',320,-1,280,520),280);
  assert.equal(stepWidth('End',320,-1,280,520),520);
});

test('readers and room chat have independent limits around the tool strip',()=>{
  const settings=normalizeWorkspace({chatWidth:456,channelWidth:665,navWidth:350});
  for(const w of [1060,1250,1339,1340,1440,1920,3840]){
    for(const dense of [true,false]){
      const sizes=dimensions(settings,w,true,dense);
      const edge=w>=1340&&!dense?64:0;
      for(const k of ['channelWidth','chatWidth']){
        const [min,max,n]=sizes[k];
        assert.ok(n>=min&&n<=max);
        assert.ok(w-sizes.navWidth[2]-edge-n>=432);
      }
    }
  }
  assert.equal(dimensions(settings,3840,true,false).channelWidth[2],665);
  assert.equal(dimensions(settings,3840,true,false).chatWidth[2],456);
  assert.equal(normalizeWorkspace({channelWidth:'NaN'}).channelWidth,null);
});

test('chat and the mixer share one default desktop track without overwriting custom panels',()=>{
  for(const dense of [false,true]){
    for(const w of [1340,1366,1440,1536,1680,1920,2560,3840]){
      for(const navWidth of [null,64,228,350]){
        for(const collapsed of [false,true]){
          const pref=normalizeWorkspace({navWidth,collapsed});
          const dims=dimensions(pref,w,true,dense);
          assert.equal(dims.chatWidth[2],340);
          assert.equal(dims.mixWidth[2],dims.chatWidth[2]);
          assert.equal(pref.mixWidth,null);
          const custom=normalizeWorkspace({mixWidth:266,chatWidth:377,navWidth,collapsed});
          assert.equal(dimensions(custom,w,true,dense).mixWidth[2],266);
          assert.equal(dimensions(custom,w,true,dense).chatWidth[2],377);
        }
      }
    }
  }
  const pref=normalizeWorkspace({});
  assert.equal(dimensions(pref,1440,false,false).mixWidth[2],302);
  assert.equal(dimensions(pref,1339,true,false).mixWidth[2],281);
  assert.equal(dimensions(normalizeWorkspace({chatWidth:511}),1920,true,false).mixWidth[2],340);
  assert.equal(dimensions(normalizeWorkspace({mixWidth:428}),1440,true,false).chatWidth[2],340);
});
