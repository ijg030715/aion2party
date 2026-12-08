import {CLASSES,key} from './engine.js';

const compare=(a,b)=>a.localeCompare(b,'ko',{numeric:true});
export function selectLibrary(members,{query='',job='',kind='',sort='saved'}={}){
  const terms=key(query).split(/\s+/).filter(Boolean);
  const result=members.filter(c=>(!job||c.job===job)&&(!kind||c.kind===kind)&&terms.every(t=>key(`${c.pilot} ${c.nick} ${c.job} ${c.kind}`).includes(t)));
  const byName=(a,b)=>compare(a.nick,b.nick)||compare(a.pilot,b.pilot);
  const sorts={
    'power-desc':(a,b)=>b.power-a.power||byName(a,b),
    'power-asc':(a,b)=>a.power-b.power||byName(a,b),
    nick:byName,
    pilot:(a,b)=>compare(a.pilot,b.pilot)||byName(a,b),
    job:(a,b)=>CLASSES.indexOf(a.job)-CLASSES.indexOf(b.job)||byName(a,b),
    kind:(a,b)=>Number(b.kind==='본캐')-Number(a.kind==='본캐')||byName(a,b)
  };
  return sorts[sort]?result.sort(sorts[sort]):result;
}
