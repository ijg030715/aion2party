export const CLASSES=['수호성','검성','치유성','호법성','권성','살성','궁성','정령성','마도성'];
export const ROLES=[['3-3시','12시'],['3-3시','1시'],['9-12시','3시'],['9-12시','5시'],[null,null],['6-6시','6시'],['6-6시','7시'],['12-9시','9시'],['12-9시','11시'],[null,null]];
export const key = s=>String(s).normalize('NFKC').trim().toLocaleLowerCase('ko-KR');
export const isMain = c=>c.kind==='본캐';
export const isHeal = c=>c.job==='치유성';
export const DPS_CLASSES=['살성','권성','정령성','마도성','궁성'];
export const isMainDps = c=>isMain(c)&&DPS_CLASSES.includes(c.job);
export const hasMainComposition = group=>group.filter(isMain).length>=2&&(group.some(isMainDps)||group.filter(isMain).length>=3);
// A main's entry is spent only by its boss-force assignment, not by pre-boss help.
// Derive this from the current order every time; never persist stale eligibility.
export function mainPreclearOptions(roster,forces){
  const byId=new Map(roster.map(c=>[c.id,c])),mainsByPilot=new Map(),spent=new Set(),options=new Map();
  for(const c of roster)if(isMain(c)){
    const pilot=key(c.pilot);if(!mainsByPilot.has(pilot))mainsByPilot.set(pilot,[]);
    mainsByPilot.get(pilot).push(c);
  }
  for(const force of forces){
    const members=force.map(id=>byId.get(id)).filter(Boolean);
    const currentMainPilots=new Set(members.filter(isMain).map(c=>key(c.pilot)));
    for(const c of members){
      if(isMain(c)||currentMainPilots.has(key(c.pilot)))continue;
      const available=(mainsByPilot.get(key(c.pilot))||[]).filter(main=>!spent.has(main.id));
      if(available.length)options.set(c.id,available);
    }
    members.filter(isMain).forEach(c=>spent.add(c.id));
  }
  return options;
}
export function tankRank(c){return c.job==='수호성'?0:c.job==='검성'&&isMain(c)?1:isMain(c)&&['권성','궁성','정령성','마도성'].includes(c.job)?2:3;}
export function validateRoster(roster){
  if(!Array.isArray(roster))return ['인원 목록 형식이 올바르지 않습니다.'];
  const errors=[],ids=new Set(),names=new Set();
  for(const c of roster){
    if(!c||typeof c.id!=='string'||!c.id||typeof c.pilot!=='string'||!c.pilot.trim()||c.pilot.length>40||typeof c.nick!=='string'||!c.nick.trim()||c.nick.length>40||!CLASSES.includes(c.job)||!['본캐','부캐'].includes(c.kind)||!Number.isSafeInteger(c.power)||c.power<1||c.power>999999999999){errors.push('파일럿·닉네임·직업·전투력·본캐/부캐 정보를 확인해 주세요.');continue;}
    if(ids.has(c.id))errors.push('인원 식별자가 중복되었습니다.');ids.add(c.id);
    if(names.has(key(c.nick)))errors.push(`닉네임 ‘${c.nick}’이 중복되었습니다. 같은 닉네임은 한 번만 참여할 수 있습니다.`);names.add(key(c.nick));
  }return [...new Set(errors)];
}
export function validateFormation(forces,hold,roster,{allowLegacyMainComposition=false}={}){
  const errors=validateRoster(roster);if(errors.length)return errors;
  if(!Array.isArray(forces)||!Array.isArray(hold))return ['편성 형식이 올바르지 않습니다.'];
  const byId=new Map(roster.map(c=>[c.id,c])),seen=new Set();
  forces.forEach((f,fi)=>{
    if(!Array.isArray(f)||f.length!==10){errors.push(`${fi+1}포스는 5명씩 두 파티, 총 10명이어야 합니다.`);return;}
    const pilots=new Set();let mains=0,mainDps=0;
    f.forEach((id,s)=>{
      const c=byId.get(id);if(!c){errors.push('목록에 없는 인원이 편성에 포함되었습니다.');return;}
      if(seen.has(id))errors.push(`‘${c.nick}’은 이미 다른 자리에 참여 중입니다.`);seen.add(id);
      if(pilots.has(key(c.pilot)))errors.push(`${fi+1}포스에 파일럿 ‘${c.pilot}’이 중복됩니다.`);pilots.add(key(c.pilot));
      if(isMain(c))mains++;
      if(isMainDps(c))mainDps++;
      if((s===4||s===9)&&!isHeal(c))errors.push(`${fi+1}포스 ${s+1}번 자리는 치유성만 배치할 수 있습니다.`);
    });
    if(mains<2)errors.push(`${fi+1}포스의 본캐가 ${mains}명입니다. 최소 2명이 필요합니다.`);
    else if(!allowLegacyMainComposition&&mainDps===0&&mains<3)errors.push(`${fi+1}포스에 본캐 딜러가 없습니다. 본캐 딜러(살성·권성·정령성·마도성·궁성)를 1명 이상 배치하거나 본캐를 최소 3명 배치해야 합니다.`);
  });
  hold.forEach(id=>{if(!byId.has(id)||seen.has(id))errors.push('보류 인원이 중복되었거나 올바르지 않습니다.');seen.add(id);});
  if(seen.size!==roster.length)errors.push('모든 인원은 포스 또는 보류에 한 번씩 포함되어야 합니다.');
  return [...new Set(errors)];
}
export function swapFormation(state,a,b,roster){
  const next=structuredClone(state),list=p=>p.force===-1?next.hold:next.forces[p.force];
  const x=list(a),y=list(b);if(!x||!y||!x[a.slot]||!y[b.slot])return {errors:['교체할 두 인원을 선택해 주세요.']};
  [x[a.slot],y[b.slot]]=[y[b.slot],x[a.slot]];
  const errors=validateFormation(next.forces,next.hold,roster);return errors.length?{errors}:{state:next,errors:[]};
}
// Successive shortest augmenting paths. All initial costs are nonnegative.
// Source -> character -> (pilot, force) -> force ensures one character per pilot per force.
function flowFill(roster,groups,used){
  const edges=[],newNode=()=>{edges.push([]);return edges.length-1;};const source=newNode(),sink=newNode();
  const add=(a,b,cap,cost)=>{const e={to:b,cap,cost,rev:edges[b].length};edges[a].push(e);edges[b].push({to:a,cap:0,cost:-cost,rev:edges[a].length-1});return e;};
  const forceNodes=groups.map(g=>{const n=newNode();add(n,sink,10-g.length,0);return n;});
  const pf=new Map(),assignments=[];const mains=roster.filter(isMain).length;
  const altRank=new Map(roster.filter(c=>!isMain(c)).sort((a,b)=>a.power-b.power||a.id.localeCompare(b.id)).map((c,i)=>[c.id,i+1]));
  const needed=groups.reduce((n,g)=>n+10-g.length,0);let total=0,cost=0;
  for(const c of roster){if(used.has(c.id))continue;const cn=newNode();add(source,cn,1,isMain(c)?0:(mains+roster.length+1)*roster.length+(altRank.get(c.id)||0));
    groups.forEach((g,f)=>{if(g.length===10||g.some(x=>key(x.pilot)===key(c.pilot)))return;const k=key(c.pilot)+'\0'+f;let pn=pf.get(k);if(pn===undefined){pn=newNode();pf.set(k,pn);add(pn,forceNodes[f],1,0);}const edge=add(cn,pn,1,0);assignments.push({c,f,edge});});
  }
  while(total<needed){
    const d=Array(edges.length).fill(Infinity),prev=Array(edges.length),q=[source],queued=Array(edges.length).fill(false);d[source]=0;queued[source]=true;
    for(let qi=0;qi<q.length;qi++){const v=q[qi];queued[v]=false;edges[v].forEach((e,i)=>{if(e.cap&&d[e.to]>d[v]+e.cost){d[e.to]=d[v]+e.cost;prev[e.to]=[v,i];if(!queued[e.to]){q.push(e.to);queued[e.to]=true;}}});}
    if(d[sink]===Infinity)return null;
    for(let v=sink;v!==source;){const [u,i]=prev[v];const e=edges[u][i];e.cap--;edges[v][e.rev].cap++;v=u;}total++;cost+=d[sink];
  }
  const result=groups.map(g=>[...g]);for(const {c,f,edge} of assignments)if(edge.cap===0)result[f].push(c);
  return {groups:result,cost};
}
export function forceUpperBound(roster){
  let bound=Math.min(Math.floor(roster.length/10),Math.floor(roster.filter(isMain).length/2),Math.floor(roster.filter(isHeal).length/2));
  const counts=pred=>{const map=new Map();roster.filter(pred).forEach(c=>map.set(key(c.pilot),(map.get(key(c.pilot))||0)+1));return [...map.values()];};
  const all=counts(()=>true),heals=counts(isHeal),mains=counts(isMain),mainDps=counts(isMainDps);
  const capacity=ns=>ns.reduce((s,x)=>s+Math.min(x,bound),0);
  // Each force costs three mains, reduced to two when it has a main DPS.
  while(bound>0&&([ [all,10],[heals,2] ].some(([ns,n])=>capacity(ns)<n*bound)||capacity(mains)<3*bound-Math.min(bound,capacity(mainDps))))bound--;
  return bound;
}
function arrange(group){
  let best=null,bestRank=Infinity;
  const healers=group.filter(isHeal);
  for(let i=0;i<healers.length;i++)for(let j=i+1;j<healers.length;j++){
    const rest=group.filter(c=>c.id!==healers[i].id&&c.id!==healers[j].id).sort((a,b)=>tankRank(a)-tankRank(b)||Number(isMain(b))-Number(isMain(a))||b.power-a.power);
    const tank=rest.shift();const assassinIndex=rest.findIndex(c=>c.job==='살성');const assassin=rest.splice(assassinIndex>=0?assassinIndex:0,1)[0];
    const rank=tankRank(tank)*10+(assassin.job==='살성'?0:1);
    if(rank<bestRank){bestRank=rank;best=[tank,...rest.slice(0,3),healers[i],assassin,...rest.slice(3),healers[j]];}
  }return best;
}
function objective(groups,roster){
  const assigned=new Set(groups.flat().map(c=>c.id)),counts=groups.map(g=>g.filter(isMain).length);
  // Strict lexicographic priorities: all existing preferences precede class diversity.
  const mainHold=roster.filter(c=>isMain(c)&&!assigned.has(c.id)).length;
  const balance=counts.reduce((s,n)=>s+n*n,0);
  const seats=groups.map(arrange),tank=seats.reduce((s,g)=>s+tankRank(g[0]),0),assassin=seats.filter(g=>g[5].job!=='살성').length;
  const ranked=roster.filter(c=>!isMain(c)).sort((a,b)=>a.power-b.power);const powerPenalty=ranked.reduce((s,c,i)=>s+(assigned.has(c.id)?i:0),0);
  const duplicateClasses=groups.reduce((sum,g)=>sum+g.length-new Set(g.map(c=>c.job)).size,0);
  const withoutMainDps=groups.filter(g=>!g.some(isMainDps)).length;
  return [mainHold,withoutMainDps,balance,tank,assassin,powerPenalty,duplicateClasses];
}
const better=(a,b)=>{for(let i=0;i<a.length;i++){if(a[i]!==b[i])return a[i]<b[i];}return false;};
function improve(groups,roster){
  let score=objective(groups,roster);const valid=g=>g.length===10&&new Set(g.map(c=>key(c.pilot))).size===10&&hasMainComposition(g)&&g.filter(isHeal).length>=2;
  for(let pass=0;pass<Math.min(100,roster.length*2);pass++){
    let changed=false;const taken=new Set(groups.flat().map(c=>c.id)),hold=roster.filter(c=>!taken.has(c.id));const all=[...groups,hold];
    outer:for(let a=0;a<groups.length;a++)for(let b=a+1;b<all.length;b++)for(let i=0;i<all[a].length;i++)for(let j=0;j<all[b].length;j++){
      [all[a][i],all[b][j]]=[all[b][j],all[a][i]];
      if(valid(all[a])&&(b===groups.length||valid(all[b]))){const s=objective(groups,roster);if(better(s,score)){score=s;changed=true;break outer;}}
      [all[a][i],all[b][j]]=[all[b][j],all[a][i]];
    }if(!changed)break;
  }return groups;
}
export function buildFormation(roster,{maxNodes=150000}={}){
  const errors=validateRoster(roster);if(errors.length)throw new Error(errors.join('\n'));
  const upper=forceUpperBound(roster);let nodes=0,limited=false,result=null,everLimited=false;
  // Reserve the constrained healer/main seats with exact backtracking, then fill
  // the rest using min-cost flow. Failed states are memoized; equal forces are symmetric.
  for(let count=upper;count>0;count--){
    limited=false;
    const groups=Array.from({length:count},()=>[]),used=new Set(),memo=new Set();
    function search(){
      if(++nodes>maxNodes){limited=true;return null;}
      const remaining=roster.filter(c=>!used.has(c.id));let choice=null;
      for(let f=0;f<count;f++){
        const g=groups[f],mainCount=g.filter(isMain).length,needHeal=Math.max(0,2-g.filter(isHeal).length);
        // Reserve at least two mains; two non-DPS mains require a third main.
        // Starting with a two-main requirement keeps the DPS branch feasible.
        const needMain=Math.max(0,(mainCount===2&&!g.some(isMainDps)?3:2)-mainCount);
        const available=remaining.filter(c=>!g.some(x=>key(x.pilot)===key(c.pilot)));
        if(new Set(available.map(c=>key(c.pilot))).size<10-g.length)return null;
        for(const [need,pred,type] of [[needHeal,isHeal,'heal'],[needMain,isMain,'main']])if(need){
          const candidates=available.filter(pred);if(new Set(candidates.map(c=>key(c.pilot))).size<need)return null;
          if(!choice||candidates.length/need<choice.candidates.length/choice.need)choice={f,candidates,need,type};
        }
      }
      if(!choice)return flowFill(roster,groups,used)?.groups||null;
      const signature=groups.map(g=>g.map(c=>c.id).sort().join(',')).sort().join('|');if(memo.has(signature))return null;memo.add(signature);
      const {f,type}=choice;
      const frequency=c=>remaining.filter(x=>key(x.pilot)===key(c.pilot)).length;
      const candidates=choice.candidates.sort((a,b)=>(type==='main'?Number(isMainDps(b))-Number(isMainDps(a)):0)||Number(isMain(b)&&isHeal(b))-Number(isMain(a)&&isHeal(a))||frequency(a)-frequency(b)||Number(isMain(b))-Number(isMain(a))||a.power-b.power);
      for(const c of candidates){groups[f].push(c);used.add(c.id);const found=search();if(found)return found;used.delete(c.id);groups[f].pop();if(limited)return null;}
      return null;
    }
    result=search();if(result)break;
    if(limited){
      // Preserve a usable, strictly valid lower-count result if the exact search budget is exhausted.
      everLimited=true;nodes=0;maxNodes=Math.max(10000,Math.floor(maxNodes/2));
    }
  }
  const groups=result?improve(result,roster):[];const forces=groups.map(g=>arrange(g).map(c=>c.id));
  const taken=new Set(forces.flat());const hold=roster.filter(c=>!taken.has(c.id)).sort((a,b)=>Number(isMain(a))-Number(isMain(b))||b.power-a.power).map(c=>c.id);
  const validation=validateFormation(forces,hold,roster);if(validation.length)throw new Error(validation.join('\n'));
  return {forces,hold,limited:everLimited,upper};
}
