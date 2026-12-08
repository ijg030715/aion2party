import test from 'node:test';
import assert from 'node:assert/strict';
import {membersShare,formationShare,readShare,mergeSharedMembers,summarizeMemberImport,importSharedFormation} from '../dist/sharing.js';
import {buildFormation,validateFormation} from '../dist/engine.js';
import {validateStoredState} from '../dist/storage.js';

const c=(id,overrides={})=>({id,pilot:`파일럿${id}`,nick:`캐릭터${id}`,job:'궁성',power:10000,kind:'부캐',...overrides});
const ids=()=>{let i=0;return ()=>`fresh-${i++}`;};
const fixture=()=>{const roster=Array.from({length:11},(_,i)=>c(`c${i}`,{job:i===4||i===9?'치유성':i===0?'수호성':'궁성',kind:i<2?'본캐':'부캐'}));return {roster,formation:buildFormation(roster)};};
const portable=data=>JSON.parse(JSON.stringify(data));

test('members share exports only the selected character fields',()=>{
  const source=[c('private-id',{secret:'do not share'})],before=structuredClone(source);
  const file=portable(membersShare(source));
  assert.deepEqual(Object.keys(file.members[0]).sort(),['job','kind','nick','pilot','power']);
  assert.equal(file.members[0].nick,source[0].nick);assert.equal(file.roster,undefined);assert.equal(file.saves,undefined);assert.deepEqual(source,before);
});
test('merging a list keeps same nicknames by default and allocates fresh IDs',()=>{
  const library=[c('existing',{nick:'Hero',power:20000})],source=membersShare([c('source',{nick:' ＨＥＲＯ ',power:90000}),c('new')]);
  const before=structuredClone(library),result=mergeSharedMembers(library,source,{newId:ids()});
  assert.deepEqual(summarizeMemberImport(library,source.members),{added:1,duplicates:1});
  assert.equal(result.library.length,2);assert.equal(result.library[0].power,20000);assert.equal(result.library[1].id,'fresh-0');assert.equal(result.skipped,1);assert.equal(result.updated,0);assert.deepEqual(library,before);
});
test('explicit conflict replacement updates all character fields but preserves local identity',()=>{
  const result=mergeSharedMembers([c('local',{nick:'별'})],membersShare([c('remote',{nick:'별',pilot:'새 파일럿',job:'살성',power:50000,kind:'본캐'})]),{replace:true});
  assert.deepEqual(result.library,[c('local',{nick:'별',pilot:'새 파일럿',job:'살성',power:50000,kind:'본캐'})]);assert.equal(result.updated,1);assert.equal(result.added,0);assert.equal(result.skipped,0);
});
test('sharing and receiving a formation preserves force order, seats and hold',()=>{
  const {roster,formation}=fixture(),before=structuredClone({roster,formation});
  const share=portable(formationShare('주말 포스',roster,formation));
  const saved=importSharedFormation([],share,{newId:ids(),now:'2026-12-09T00:00:00.000Z'})[0];
  const names=(r,f)=>f.map(group=>group.map(id=>r.find(c=>c.id===id).nick));
  assert.deepEqual(names(saved.roster,saved.formation.forces),names(roster,formation.forces));
  assert.deepEqual(names(saved.roster,[saved.formation.hold]),names(roster,[formation.hold]));
  assert.equal(saved.name,'주말 포스');assert.deepEqual(validateFormation(saved.formation.forces,saved.formation.hold,saved.roster),[]);
  assert.equal(saved.roster.some(member=>roster.some(original=>original.id===member.id)),false);
  assert.deepEqual({roster,formation},before);
});
test('received data survives storage reload without replacing the active board or other saves',()=>{
  const active=fixture(),state={version:1,...active,library:[c('mine')],saves:[{id:'saved',name:'기존 편성',createdAt:'2026-12-08T00:00:00.000Z',...structuredClone(active)}]};
  const before=structuredClone(state);
  const library=mergeSharedMembers(state.library,membersShare([c('other')]),{newId:ids()}).library;
  const saves=importSharedFormation(state.saves,formationShare('받은 편성',active.roster,active.formation),{newId:ids()});
  const reloaded=validateStoredState(portable({...state,library,saves}));
  assert.deepEqual(reloaded.roster,before.roster);assert.deepEqual(reloaded.formation,before.formation);assert.deepEqual(reloaded.saves[1],before.saves[0]);assert.equal(reloaded.library.length,2);assert.equal(reloaded.saves.length,2);assert.deepEqual(state,before);
});
test('unknown fields are stripped from incoming data',()=>{
  const {roster,formation}=fixture();const share=formationShare('공유',roster,formation);
  share.extra='private';share.roster[0].extra='private';share.formation.extra='private';
  const result=readShare(share);assert.equal(result.extra,undefined);assert.equal(result.roster[0].extra,undefined);assert.equal(result.formation.extra,undefined);
});
test('invalid format, version, empty lists and invalid characters are rejected',()=>{
  for(const bad of [null,{}, {version:1,roster:[],library:[],saves:[]}, {...membersShare([c('x')]),shareVersion:2}, {...membersShare([c('x')]),type:'backup'}, {...membersShare([c('x')]),members:[]}, {...membersShare([c('x')]),members:[null]}])assert.throws(()=>readShare(bad));
  for(const override of [{power:-1},{power:1.2},{power:'1000'},{job:'없는 직업'},{kind:'기타'},{nick:''},{pilot:''}])assert.throws(()=>membersShare([c('x',override)]));
});
test('duplicate normalized nicknames within a share are rejected before merging',()=>{
  assert.throws(()=>membersShare([c('one',{nick:'ABC'}),c('two',{nick:'ＡＢＣ'})]),/중복/);
});
test('malformed or incomplete formations never reach the saved collection',()=>{
  const {roster,formation}=fixture(),valid=formationShare('공유',roster,formation),existing=[];
  const invalids=[null,{forces:[],hold:[]},{forces:[valid.formation.forces[0].slice(1)],hold:valid.formation.hold},{...valid.formation,hold:[]}];
  for(const invalid of invalids)assert.throws(()=>importSharedFormation(existing,{...valid,formation:invalid}));
  const badSeat=structuredClone(valid);[badSeat.formation.forces[0][0],badSeat.formation.forces[0][4]]=[badSeat.formation.forces[0][4],badSeat.formation.forces[0][0]];
  assert.throws(()=>importSharedFormation(existing,badSeat),/치유성/);assert.deepEqual(existing,[]);
});
test('shared formations enforce the main DPS rule as well as unique pilots',()=>{
  const {roster,formation}=fixture(),share=formationShare('공유',roster,formation);
  const noDps=structuredClone(share);noDps.roster.find(c=>c.kind==='본캐'&&c.job==='궁성').job='검성';assert.throws(()=>readShare(noDps),/본캐 딜러/);
  const duplicatePilot=structuredClone(share),force=duplicatePilot.formation.forces[0];duplicatePilot.roster.find(c=>c.id===force[1]).pilot=duplicatePilot.roster.find(c=>c.id===force[0]).pilot;assert.throws(()=>readShare(duplicatePilot),/파일럿/);
});
test('size limits are checked before adding to local collections',()=>{
  const fullLibrary=Array.from({length:5000},(_,i)=>c(`p${i}`)),before=structuredClone(fullLibrary);
  assert.throws(()=>mergeSharedMembers(fullLibrary,membersShare([c('extra')])),/5000/);assert.deepEqual(fullLibrary,before);
  assert.doesNotThrow(()=>mergeSharedMembers(fullLibrary,membersShare([c('p0')])));
  assert.throws(()=>membersShare([...fullLibrary,c('extra')]),/크기/);
  const {roster,formation}=fixture();assert.throws(()=>importSharedFormation(Array(500).fill({}),formationShare('공유',roster,formation)),/500/);
});
test('members and formation files cannot be confused during import',()=>{
  const {roster,formation}=fixture();assert.throws(()=>mergeSharedMembers([],formationShare('공유',roster,formation)));assert.throws(()=>importSharedFormation([],membersShare([c('x')])));
});
