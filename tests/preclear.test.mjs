import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mainPreclearOptions,buildFormation,swapFormation,validateFormation} from '../dist/engine.js';
import {CLASS_ASSETS} from '../dist/class-assets.js';
const c=(id,pilot,kind='부캐')=>({id,nick:id,pilot,kind,job:'궁성',power:10000});
test('main unused until its boss force: only earlier alts get the indicator',()=>{
  const roster=[c('main','A','본캐'),c('alt1','A'),c('alt2','A'),c('alt4','A')];
  const options=mainPreclearOptions(roster,[['alt1'],['alt2'],['main'],['alt4']]);
  assert.deepEqual([...options.keys()],['alt1','alt2']);
  assert.equal(options.get('alt1')[0].nick,'main');
});
test('main in hold stays available across multiple forces without spending its entry',()=>{
  const roster=[c('held-main','A','본캐'),c('alt1','A'),c('alt2','A')];
  assert.deepEqual([...mainPreclearOptions(roster,[['alt1'],['alt2']]).keys()],['alt1','alt2']);
});
test('current-force mains never receive an indicator and exclude their pilot',()=>{
  const roster=[c('main','A','본캐'),c('main2','A','본캐'),c('alt','A')];
  assert.equal(mainPreclearOptions(roster,[['main','alt'],['main2']]).size,0);
});
test('unknown main and held alt do not get indicators',()=>{
  const roster=[c('alt','unknown'),c('main','A','본캐'),c('held-alt','A')];
  assert.equal(mainPreclearOptions(roster,[['alt'],['main']]).size,0);
});
test('pilot normalization and multiple registered mains',()=>{
  const roster=[c('main1',' Player ','본캐'),c('main2','player','본캐'),c('alt','PLAYER')];
  const options=mainPreclearOptions(roster,[['main1'],['alt'],['main2']]);
  assert.deepEqual(options.get('alt').map(x=>x.id),['main2']);
});
test('force reorder and saved data restore recalculate eligibility',()=>{
  const roster=[c('main','A','본캐'),c('alt','A')];
  assert.equal(mainPreclearOptions(roster,[['alt'],['main']]).size,1);
  assert.equal(mainPreclearOptions(roster,[['main'],['alt']]).size,0);
  const restored=JSON.parse(JSON.stringify({roster,forces:[['alt'],['main']]}));
  assert.equal(mainPreclearOptions(restored.roster,restored.forces).size,1);
});
test('legal hold swap updates eligibility without affecting hard rules or counting preclear as a main',()=>{
  const roster=Array.from({length:20},(_,i)=>({...c('c'+i,'p'+i,i%10<2?'본캐':'부캐'),job:i%10===4||i%10===9?'치유성':'궁성'}));
  const f=buildFormation(roster);const laterMain=roster.find(x=>x.kind==='본캐'&&f.forces[1].includes(x.id));
  const alt={...c('new-alt',laterMain.pilot),power:999999};roster.push(alt);f.hold.push(alt.id);
  const slot=f.forces[0].findIndex(id=>{const x=roster.find(c=>c.id===id);return x.kind==='부캐'&&x.job!=='치유성';});
  const swapped=swapFormation(f,{force:0,slot},{force:-1,slot:0},roster);assert.deepEqual(swapped.errors,[]);
  assert.ok(mainPreclearOptions(roster,swapped.state.forces).has(alt.id));
  assert.deepEqual(validateFormation(swapped.state.forces,swapped.state.hold,roster),[]);
});
test('all nine supplied class assets are separate 56 by 56 PNG crops',()=>{
  assert.equal(Object.keys(CLASS_ASSETS).length,9);assert.equal(new Set(Object.values(CLASS_ASSETS)).size,9);
  for(const asset of Object.values(CLASS_ASSETS)){
    const data=fs.readFileSync(new URL('../dist/'+asset,import.meta.url));
    assert.equal(data.subarray(1,4).toString(),'PNG');assert.equal(data.readUInt32BE(16),56);assert.equal(data.readUInt32BE(20),56);
  }
});
