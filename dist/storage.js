import {validateRoster,validateFormation} from './engine.js';

// Reading old snapshots must not discard people's rosters or saved formations.
// Only the newly introduced main-DPS rule is deferred; all original integrity
// checks still run. The board, swaps, saving and PNG export use strict validation.
export function validateStoredState(data){
  if(!data||data.version!==1||!Array.isArray(data.roster)||!Array.isArray(data.library)||!Array.isArray(data.saves))throw new Error('무스펠 백업 파일 형식이 아닙니다.');
  const errors=[...validateRoster(data.roster),...validateRoster(data.library)];
  if(data.roster.length>1000||data.library.length>5000||data.saves.length>500)throw new Error('백업 데이터가 허용 크기를 초과했습니다.');
  const validateSnapshot=(formation,roster)=>validateFormation(formation.forces,formation.hold,roster,{allowLegacyMainComposition:true});
  if(data.formation)errors.push(...validateSnapshot(data.formation,data.roster));
  for(const s of data.saves){
    if(!s||typeof s.id!=='string'||typeof s.name!=='string'||s.name.length>100||typeof s.createdAt!=='string'||!Number.isFinite(Date.parse(s.createdAt))||!s.formation)throw new Error('저장한 편성의 형식이 올바르지 않습니다.');
    errors.push(...validateSnapshot(s.formation,s.roster));
  }
  if(errors.length)throw new Error(errors[0]);
  return data;
}
