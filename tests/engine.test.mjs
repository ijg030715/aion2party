import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFormation,validateRoster,validateFormation,swapFormation,ROLES,tankRank} from '../dist/engine.js';
const make=(i,more={})=>({id:`c${i}`,nick:`닉${i}`,pilot:`p${i}`,job:'궁성',power:10000+i,kind:'부캐',...more});
const base=(offset=0)=>Array.from({length:10},(_,i)=>make(i+offset,{job:i===0?'수호성':i===4||i===9?'치유성':i===5?'살성':'궁성',kind:i===0||i===1?'본캐':'부캐'}));
const valid=(r,f)=>assert.deepEqual(validateFormation(f.forces,f.hold,r),[]);
test('ten slots, two healers, main count, tank and assassin',()=>{const r=base(),f=buildFormation(r);valid(r,f);assert.equal(f.forces.length,1);assert.equal(r.find(c=>c.id===f.forces[0][0]).job,'수호성');assert.equal(r.find(c=>c.id===f.forces[0][5]).job,'살성');});
test('tank priority follows requested exclusions exactly',()=>{assert.equal(tankRank(make(1,{job:'수호성'})),0);assert.equal(tankRank(make(1,{job:'검성',kind:'본캐'})),1);for(const job of ['권성','궁성','정령성','마도성'])assert.equal(tankRank(make(1,{job,kind:'본캐'})),2);for(const job of ['호법성','치유성','살성'])assert.equal(tankRank(make(1,{job,kind:'본캐'})),3);assert.equal(tankRank(make(1,{job:'검성'})),3);});
test('short roster and insufficient requirements go to hold',()=>{for(const r of [base().slice(0,9),base().map(c=>({...c,kind:'부캐'})),base().map(c=>({...c,job:'궁성'})),base().map(c=>({...c,pilot:'one'}))]){const f=buildFormation(r);valid(r,f);assert.equal(f.forces.length,0);assert.equal(f.hold.length,r.length);}});
test('unique nickname normalization, power validation',()=>{assert.ok(validateRoster([make(1),make(2,{nick:' 닉1 '})]).length);assert.ok(validateRoster([make(1,{power:0})]).length);assert.ok(validateRoster([make(1,{power:2.4})]).length);assert.ok(validateRoster([make(1,{job:'알수없음'})]).length);});
test('same pilot allowed in separate forces only',()=>{const r=[...base(),...base(10).map((c,i)=>({...c,pilot:`p${i}`}))];const f=buildFormation(r);valid(r,f);assert.equal(f.forces.length,2);});
test('hold highest-power alts when interchangeable',()=>{const r=[...base(),make(11,{power:900000}),make(12,{power:800000})],f=buildFormation(r);valid(r,f);assert.deepEqual(new Set(f.hold),new Set(['c11','c12']));});
test('balance main characters across forces',()=>{const r=[...base(),...base(10)];r.slice(0,7).forEach(c=>c.kind='본캐');const f=buildFormation(r);valid(r,f);const counts=f.forces.map(g=>g.filter(id=>r.find(c=>c.id===id).kind==='본캐').length);assert.ok(Math.abs(counts[0]-counts[1])<=1);});
test('reject healer seat swap and do not mutate the original',()=>{const r=base(),f=buildFormation(r),snapshot=structuredClone(f);const result=swapFormation(f,{force:0,slot:0},{force:0,slot:4},r);assert.match(result.errors.join(' '),/치유성/);assert.deepEqual(f,snapshot);});
test('reject duplicate pilot hold swap',()=>{const r=[...base(),make(11,{pilot:'p1',power:999999})],f=buildFormation(r);assert.ok(f.hold.includes('c11'));const slot=f.forces[0].findIndex(id=>id==='c2');const result=swapFormation(f,{force:0,slot},{force:-1,slot:f.hold.indexOf('c11')},r);assert.match(result.errors.join(' '),/파일럿/);});
test('reject main count below two and allow legal hold exchange',()=>{const r=[...base(),make(11,{power:900000})],f=buildFormation(r);let result=swapFormation(f,{force:0,slot:f.forces[0].indexOf('c1')},{force:-1,slot:0},r);assert.match(result.errors.join(' '),/최소 2명/);result=swapFormation(f,{force:0,slot:f.forces[0].indexOf('c2')},{force:-1,slot:0},r);assert.deepEqual(result.errors,[]);valid(r,result.state);});
test('roles remain attached to positions',()=>{assert.deepEqual(ROLES,[['3-3시','12시'],['3-3시','1시'],['9-12시','3시'],['9-12시','5시'],[null,null],['6-6시','6시'],['6-6시','7시'],['12-9시','9시'],['12-9시','11시'],[null,null]]);});
test('cross-force swaps validate both sides',()=>{const r=[...base(),...base(10)],f=buildFormation(r);const s=swapFormation(f,{force:0,slot:1},{force:1,slot:1},r);assert.equal(s.errors.length,0);valid(r,s.state);});
test('extra healers may occupy general slots',()=>{const r=base().map((c,i)=>i===2?{...c,job:'치유성'}:c);const f=buildFormation(r);assert.equal(f.forces.length,1);valid(r,f);});
// Independent exhaustive oracle for one force: enumerate each ten-member subset.
function bruteOne(r){let yes=false;function choose(start,g){if(yes)return;if(g.length===10){yes=new Set(g.map(c=>c.pilot)).size===10&&g.filter(c=>c.job==='치유성').length>=2&&g.filter(c=>c.kind==='본캐').length>=2&&(g.filter(c=>c.kind==='본캐').length>=3||g.some(c=>c.kind==='본캐'&&['살성','권성','정령성','마도성','궁성'].includes(c.job)));return;}for(let i=start;i<=r.length-(10-g.length);i++)choose(i+1,[...g,r[i]]);}choose(0,[]);return yes;}
let seed=7283;const rnd=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
test('random small rosters agree with exhaustive feasibility oracle',()=>{for(let t=0;t<100;t++){const r=Array.from({length:10+Math.floor(rnd()*5)},(_,i)=>make(i,{pilot:`p${Math.floor(rnd()*16)}`,job:rnd()<.3?'치유성':rnd()<.5?'수호성':'궁성',kind:rnd()<.35?'본캐':'부캐'}));const f=buildFormation(r);valid(r,f);assert.equal(f.forces.length>0,bruteOne(r),`case ${t}`);}});
test('random multi-force rosters always meet all hard constraints',()=>{for(let t=0;t<40;t++){const r=Array.from({length:20+Math.floor(rnd()*20)},(_,i)=>make(i,{pilot:`p${Math.floor(rnd()*25)}`,job:rnd()<.25?'치유성':rnd()<.2?'살성':'수호성',kind:rnd()<.3?'본캐':'부캐'}));const f=buildFormation(r,{maxNodes:10000});valid(r,f);assert.equal(f.forces.flat().length+f.hold.length,r.length);}});
test('saved JSON round-trip preserves all roster and formation information',()=>{const r=[...base(),make(11)],f=buildFormation(r),copy=JSON.parse(JSON.stringify({roster:r,formation:f}));assert.deepEqual(copy.roster,r);valid(copy.roster,copy.formation);});
test('100 characters can fill ten forces',()=>{const r=Array.from({length:10},(_,i)=>base(i*10)).flat(),f=buildFormation(r);valid(r,f);assert.equal(f.forces.length,10);});
test('class diversity spreads all nine jobs when higher priorities tie',()=>{
  const jobs=['수호성','검성','권성','살성','궁성','정령성','마도성','호법성','치유성','치유성'];
  const r=jobs.flatMap((job,i)=>[0,1].map(j=>make(i*2+j,{job,kind:i===0||i===2?'본캐':'부캐',power:10000}))),f=buildFormation(r);
  valid(r,f);assert.equal(f.forces.length,2);
  for(const force of f.forces)assert.equal(new Set(force.map(id=>r.find(c=>c.id===id).job)).size,9);
});
test('higher-power alt hold preference wins over adding a unique class',()=>{
  const r=[...base(),make(11,{job:'정령성',power:900000})],f=buildFormation(r);valid(r,f);
  assert.ok(f.hold.includes('c11'));
});
test('tank and assassin priorities win over class diversity',()=>{
  const r=[...base(),...base(10)].map(c=>({...c,power:10000})),f=buildFormation(r);valid(r,f);
  for(const force of f.forces){assert.equal(r.find(c=>c.id===force[0]).job,'수호성');assert.equal(r.find(c=>c.id===force[5]).job,'살성');}
});
