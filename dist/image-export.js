import {ROLES,isMain,isMainDps,validateFormation,mainPreclearOptions} from './engine.js';
import {CLASS_ASSETS} from './class-assets.js';
const number=n=>new Intl.NumberFormat('ko-KR').format(n);
let iconsPromise;
function loadIcons(){
  if(!iconsPromise)iconsPromise=Promise.all(Object.entries(CLASS_ASSETS).map(async([job,src])=>{
    const image=new Image();image.src=src;await image.decode();return [job,image];
  })).then(entries=>new Map(entries)).catch(error=>{iconsPromise=null;throw error;});
  return iconsPromise;
}
export async function formationPng(roster,formation){
  const errors=validateFormation(formation.forces,formation.hold,roster);
  if(errors.length)throw new Error(errors.join('\n'));
  await document.fonts.ready;
  const icons=await loadIcons(),preclear=mainPreclearOptions(roster,formation.forces);
  const byId=new Map(roster.map(c=>[c.id,c]));
  const width=1200,forceHeight=720,holdRows=Math.ceil(formation.hold.length/3);
  const height=180+formation.forces.length*forceHeight+(formation.hold.length?100+holdRows*85:0)+90;
  if(height>30000)throw new Error('한 이미지로 저장할 수 있는 크기를 초과했습니다. 인원을 줄여 편성해 주세요.');
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#10151d';ctx.fillRect(0,0,width,height);
  const text=(str,x,y,size=16,color='#e9eef6',weight=400)=>{ctx.font=`${weight} ${size}px "Noto Sans KR", sans-serif`;ctx.fillStyle=color;ctx.fillText(str,x,y);};
  const box=(x,y,w,h,color,r=8)=>{ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();};
  const clip=(str,maxWidth,size=16,weight=400)=>{ctx.font=`${weight} ${size}px "Noto Sans KR", sans-serif`;let s=str;while(s.length&&ctx.measureText(s).width>maxWidth)s=s.slice(0,-1);return s===str?s:s.slice(0,-1)+'…';};
  const classIcon=(job,x,y,size=32)=>ctx.drawImage(icons.get(job),x,y,size,size);
  text('MUSPEL RAID / FORCE PLANNER',42,43,13,'#d9b574',600);
  text('무스펠 포스 편성',40,95,36,'#f0f3f8',800);
  text(`${formation.forces.length}개 포스 · 참여 ${formation.forces.length*10}명 · 보류 ${formation.hold.length}명`,43,132,17,'#91a0b5');
  text(new Date().toLocaleDateString('ko-KR'),980,132,14,'#91a0b5');
  formation.forces.forEach((force,f)=>{
    const y=165+f*forceHeight,chars=force.map(id=>byId.get(id));box(40,y,1120,695,'#1b2431');
    text(`${String(f+1).padStart(2,'0')}  ${f+1}포스`,62,y+39,23,'#e7c18a',700);
    text(`본캐 ${chars.filter(isMain).length}명 (딜러 ${chars.filter(isMainDps).length}명)  ·  총 전투력 ${number(chars.reduce((s,c)=>s+c.power,0))}`,560,y+38,16,'#acbbcf');
    [0,1].forEach(p=>{
      const x=58+p*552;text(`${p+1}파티`,x+10,y+78,16,'#b8c5d8',600);
      chars.slice(p*5,p*5+5).forEach((c,i)=>{
        const slot=p*5+i,sy=y+94+i*114,heal=i===4,mains=preclear.get(c.id)||[];
        box(x,sy,536,104,heal?'#20362f':'#242f3f',5);
        text(String(slot+1).padStart(2,'0'),x+11,sy+34,15,heal?'#91ccb2':'#b5a181',700);
        classIcon(c.job,x+40,sy+14,32);
        text(clip(c.nick,223,20,700),x+83,sy+34,20,mains.length?'#92dce0':'#edf0f7',700);
        text(c.kind,x+320,sy+33,13,isMain(c)?'#e6bf83':'#9baac0');
        text(clip(`${c.pilot} · ${c.job} · ${number(c.power)}`,302,14),x+83,sy+62,14,'#9cabc1');
        if(mains.length)text(clip(`본캐 선투입 가능 · ${mains.map(m=>m.nick).join(', ')}`,302,13,500),x+83,sy+87,13,'#92dce0',500);
        if(heal)text('치유성 고정',x+418,sy+52,14,'#8cc9af');
        else{const role=ROLES[slot];text(`드리블 ${role[0]}`,x+406,sy+35,14,'#acbcd2');text(`신호등 ${role[1]}`,x+406,sy+65,14,'#d5bc8d');}
      });
    });
    const count=chars.filter(c=>preclear.has(c.id)).length;
    if(count)text(`본캐 선투입 가능 ${count}명 · 본캐로 진행 후 보스 전에 표시된 부캐로 교체`,69,y+678,13,'#82bfc9');
  });
  if(formation.hold.length){
    const y=180+formation.forces.length*forceHeight;text(`보류 인원 · ${formation.hold.length}명`,43,y+26,20,'#c0ccdd',700);
    formation.hold.forEach((id,i)=>{const c=byId.get(id),x=40+(i%3)*379,sy=y+46+Math.floor(i/3)*85;box(x,sy,362,74,'#1f2937');classIcon(c.job,x+12,sy+15,40);text(clip(`${c.nick} · ${c.kind}`,286,17,600),x+62,sy+29,17,'#dce5f0',600);text(clip(`${c.pilot} · ${c.job} · ${number(c.power)}`,286,13),x+62,sy+55,13,'#92a3bc');});
  }
  text('본캐 선투입: 현재 참여 목록 기준 · 앞선 포스에서 본캐가 보스에 참여했다면 제외 · 현재 포스의 본캐 제외',42,height-48,13,'#82bfc9');
  text('자리별 역할 고정 · 5·10번 치유성 · 파일럿 중복 없음 · 본캐 최소 2명 (딜러 본캐가 없으면 3명)',42,height-24,13,'#70829c');
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw new Error('이미지를 생성하지 못했습니다.');return blob;
}
