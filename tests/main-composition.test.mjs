import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFormation,validateFormation,swapFormation,forceUpperBound,isMainDps,mainPreclearOptions} from '../dist/engine.js';
import {validateStoredState} from '../dist/storage.js';
import {formationPng} from '../dist/image-export.js';

const dpsJobs=['살성','권성','정령성','마도성','궁성'];
const character=(id,more={})=>({id,nick:id,pilot:id,job:'궁성',kind:'부캐',power:10000,...more});
const roster=(mainJobs,offset=0)=>Array.from({length:10},(_,i)=>character(`c${i+offset}`,{job:i<mainJobs.length?mainJobs[i]:i===4||i===9?'치유성':'궁성',kind:i<mainJobs.length?'본캐':'부캐'}));
const members=(r,f)=>f.forces.map(ids=>ids.map(id=>r.find(c=>c.id===id)));
const validate=(r,f)=>assert.deepEqual(validateFormation(f.forces,f.hold,r),[]);

test('each of the five DPS jobs makes a two-main force eligible',()=>{
  for(const job of dpsJobs){const r=roster(['수호성',job]),f=buildFormation(r);validate(r,f);assert.equal(f.forces.length,1,job);}
});

test('two non-DPS mains are rejected even with many alt DPS characters',()=>{
  for(const job of ['수호성','검성','치유성','호법성']){
    const r=roster(['치유성',job]),f=buildFormation(r);
    assert.equal(isMainDps(r[1]),false);assert.equal(forceUpperBound(r),0);assert.equal(f.forces.length,0);assert.equal(f.hold.length,10);
    assert.match(validateFormation([r.map(c=>c.id)],[],r).join(' '),/본캐 딜러/);
  }
});

test('one main DPS still cannot replace the minimum of two mains',()=>{
  const r=roster(['마도성']);assert.equal(buildFormation(r).forces.length,0);
  assert.match(validateFormation([r.map(c=>c.id)],[],r).join(' '),/최소 2명/);
});

test('both requested three-main non-DPS examples are valid',()=>{
  for(const jobs of [['검성','치유성','호법성'],['수호성','검성','치유성']]){
    const r=roster(jobs),f=buildFormation(r);validate(r,f);assert.equal(f.forces.length,1);assert.equal(members(r,f)[0].filter(isMainDps).length,0);
  }
});

test('a scarce main DPS supports two forces with a 2-main and 3-main split',()=>{
  const r=[...roster(['수호성','마도성']),...roster(['검성','치유성','호법성'],10)],f=buildFormation(r);validate(r,f);
  assert.equal(forceUpperBound(r),2);assert.equal(f.forces.length,2);
  const groups=members(r,f);assert.equal(groups.find(g=>!g.some(isMainDps)).filter(c=>c.kind==='본캐').length,3);
  assert.equal(groups.find(g=>g.some(isMainDps)).filter(c=>c.kind==='본캐').length,2);
});

test('main-DPS coverage is spread even when three mains per force would be legal',()=>{
  const r=[...roster(['살성','권성','수호성']),...roster(['검성','호법성','치유성'],10)],f=buildFormation(r);validate(r,f);
  assert.equal(f.forces.length,2);for(const g of members(r,f))assert.ok(g.some(isMainDps));
});

test('four non-DPS mains cannot sustain two forces; six can',()=>{
  for(const count of [2,3]){
    const jobs=['수호성','검성','호법성'].slice(0,count),r=[...roster(jobs),...roster(jobs,10)],f=buildFormation(r);validate(r,f);
    assert.equal(forceUpperBound(r),count===2?1:2);assert.equal(f.forces.length,count===2?1:2);
  }
});

test('three-main fallback remains feasible when the only main DPS shares a required healer pilot',()=>{
  const r=roster(['수호성','검성','호법성']);r.push(character('dps',{job:'살성',kind:'본캐',pilot:r[4].pilot}));
  const f=buildFormation(r);validate(r,f);assert.equal(f.forces.length,1);assert.ok(f.hold.includes('dps'));assert.equal(members(r,f)[0].filter(c=>c.kind==='본캐').length,3);
});

test('replacing the only main DPS by a non-DPS main is rejected without mutating slots',()=>{
  const r=roster(['수호성','살성']),f=buildFormation(r);r.push(character('held',{job:'검성',kind:'본캐'}));f.hold.push('held');
  const before=structuredClone(f),slot=f.forces[0].indexOf('c1');
  const result=swapFormation(f,{force:0,slot},{force:-1,slot:0},r);
  assert.match(result.errors.join(' '),/본캐 딜러/);assert.deepEqual(f,before);
});

test('three mains permit replacing the only main DPS with a non-DPS main',()=>{
  const r=roster(['수호성','살성','검성']),f=buildFormation(r);r.push(character('held',{job:'호법성',kind:'본캐'}));f.hold.push('held');
  const result=swapFormation(f,{force:0,slot:f.forces[0].indexOf('c1')},{force:-1,slot:0},r);
  assert.deepEqual(result.errors,[]);validate(r,result.state);
});

test('removing the third non-DPS main for an alt DPS is rejected',()=>{
  const r=roster(['수호성','검성','호법성']),f=buildFormation(r);r.push(character('alt',{job:'살성'}));f.hold.push('alt');
  assert.match(swapFormation(f,{force:0,slot:f.forces[0].indexOf('c2')},{force:-1,slot:0},r).errors.join(' '),/본캐 딜러/);
});

test('cross-force swaps cannot leave either two-main force without main DPS',()=>{
  const r=[...roster(['수호성','살성']),...roster(['수호성','궁성'],10)],f=buildFormation(r),groups=members(r,f);
  const a=groups[0].findIndex(isMainDps),b=groups[1].findIndex(c=>c.kind==='본캐'&&!isMainDps(c));
  assert.match(swapFormation(f,{force:0,slot:a},{force:1,slot:b},r).errors.join(' '),/본캐 딜러/);
});

test('an unused main shown as preclear support does not count toward boss main DPS',()=>{
  const r=roster(['수호성','검성']);r.push(character('held-main',{job:'마도성',kind:'본캐',pilot:'c2'}));
  const force=r.slice(0,10).map(c=>c.id);assert.ok(mainPreclearOptions(r,[force]).has('c2'));
  assert.match(validateFormation([force],['held-main'],r).join(' '),/본캐 딜러/);
});

const legacyState=()=>{
  const r=roster(['수호성','검성']),formation={forces:[r.map(c=>c.id)],hold:[]};
  return {version:1,roster:r,library:[{...r[0]}],formation,saves:[{id:'saved',name:'기존 편성',createdAt:'2026-12-03T01:00:00Z',roster:structuredClone(r),formation:structuredClone(formation)}]};
};
test('old local saves and JSON backups retain all rosters and formations for correction',()=>{
  const data=legacyState(),before=structuredClone(data),loaded=validateStoredState(JSON.parse(JSON.stringify(data)));
  assert.deepEqual(loaded,before);assert.match(validateFormation(loaded.formation.forces,loaded.formation.hold,loaded.roster).join(' '),/본캐 딜러/);
});

test('legacy loading still rejects invalid healer slots, duplicate pilots and missing members',()=>{
  let data=legacyState();data.roster[4].job='궁성';assert.throws(()=>validateStoredState(data),/치유성/);
  data=legacyState();data.roster[1].pilot=data.roster[0].pilot;assert.throws(()=>validateStoredState(data),/파일럿/);
  data=legacyState();data.formation.forces[0][2]='missing';assert.throws(()=>validateStoredState(data),/목록에 없는/);
});

test('invalid legacy formations cannot be exported as a valid raid PNG',async()=>{
  const data=legacyState();await assert.rejects(formationPng(data.roster,data.formation),/본캐 딜러/);
});
