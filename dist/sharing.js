import {key,validateRoster,validateFormation} from './engine.js';

const APP='muspel-force';
const member=c=>({pilot:c?.pilot,nick:c?.nick,job:c?.job,power:c?.power,kind:c?.kind});
const fail=message=>{throw new Error(message);};
const checkRoster=(list,limit)=>{
  if(!Array.isArray(list)||!list.length||list.length>limit)fail(`인원 목록은 1명 이상 ${limit}명 이하이어야 합니다.`);
  const errors=validateRoster(list);if(errors.length)fail(errors[0]);
};

// Whitelist portable fields. Private backups and unrelated saved data never enter a share.
export function readShare(data){
  if(!data||data.app!==APP||data.shareVersion!==1||!['members','formation'].includes(data.type))fail('무스펠 공유 파일이 아닙니다. 전체 백업 파일은 상단의 백업 불러오기를 이용해 주세요.');
  if(data.type==='members'){
    if(!Array.isArray(data.members)||data.members.length>5000)fail('공유 인원 목록의 형식이나 크기가 올바르지 않습니다.');
    const roster=data.members.map((c,i)=>({id:`member-${i}`, ...member(c)}));
    checkRoster(roster,5000);
    return {app:APP,shareVersion:1,type:'members',members:roster.map(member)};
  }
  if(typeof data.name!=='string'||!data.name.trim()||data.name.length>100||!Array.isArray(data.roster))fail('공유 편성의 이름이나 인원 형식이 올바르지 않습니다.');
  const roster=data.roster.map(c=>({id:c?.id,...member(c)}));checkRoster(roster,1000);
  if(!data.formation||!Array.isArray(data.formation.forces)||!data.formation.forces.length)fail('공유할 포스 편성이 없습니다.');
  const errors=validateFormation(data.formation.forces,data.formation.hold,roster);if(errors.length)fail(errors[0]);
  return {app:APP,shareVersion:1,type:'formation',name:data.name.trim(),roster,formation:{forces:data.formation.forces.map(f=>[...f]),hold:[...data.formation.hold]}};
}
export function membersShare(members){return readShare({app:APP,shareVersion:1,type:'members',members});}
export function formationShare(name,roster,formation){
  const clean=readShare({app:APP,shareVersion:1,type:'formation',name,roster,formation});
  return {...clean,...remapFormation(clean,(_,i)=>`member-${i}`)};
}

export function summarizeMemberImport(library,members){
  const existing=new Set(library.map(c=>key(c.nick)));
  const duplicates=members.filter(c=>existing.has(key(c.nick))).length;
  return {added:members.length-duplicates,duplicates};
}
export function mergeSharedMembers(library,data,{replace=false,newId=()=>crypto.randomUUID()}={}){
  const share=readShare(data);if(share.type!=='members')fail('인원 목록 공유 파일이 아닙니다.');
  const summary=summarizeMemberImport(library,share.members);
  if(library.length+summary.added>5000)fail('저장한 인원은 최대 5000명까지 보관할 수 있습니다.');
  const merged=structuredClone(library),byName=new Map(merged.map((c,i)=>[key(c.nick),i]));
  for(const c of share.members){
    const index=byName.get(key(c.nick));
    if(index===undefined){byName.set(key(c.nick),merged.length);merged.push({id:newId(),...member(c)});}
    else if(replace)merged[index]={id:merged[index].id,...member(c)};
  }
  const errors=validateRoster(merged);if(errors.length)fail(errors[0]);
  return {library:merged,added:summary.added,updated:replace?summary.duplicates:0,skipped:replace?0:summary.duplicates};
}
function remapFormation(share,newId){
  const ids=new Map();const roster=share.roster.map((c,i)=>{const id=newId(c,i);ids.set(c.id,id);return {id,...member(c)};});
  const formation={forces:share.formation.forces.map(f=>f.map(id=>ids.get(id))),hold:share.formation.hold.map(id=>ids.get(id))};
  const errors=validateFormation(formation.forces,formation.hold,roster);if(errors.length)fail(errors[0]);
  return {roster,formation};
}
export function importSharedFormation(saves,data,{newId=()=>crypto.randomUUID(),now=new Date().toISOString()}={}){
  const share=readShare(data);if(share.type!=='formation')fail('포스 편성 공유 파일이 아닙니다.');
  if(saves.length>=500)fail('저장한 편성은 최대 500개까지 보관할 수 있습니다.');
  const snapshot={id:newId(),name:share.name,createdAt:now,...remapFormation(share,newId)};
  return [snapshot,...structuredClone(saves)];
}
