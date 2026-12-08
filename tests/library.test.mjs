import test from 'node:test';
import assert from 'node:assert/strict';
import {selectLibrary} from '../dist/library.js';

const members=[
  {id:'1',nick:'다람',pilot:'하늘',job:'궁성',kind:'부캐',power:900},
  {id:'2',nick:'가람',pilot:'바다',job:'치유성',kind:'본캐',power:10000},
  {id:'3',nick:'나래',pilot:'하늘',job:'궁성',kind:'본캐',power:2000},
  {id:'4',nick:'별ABC',pilot:'구름',job:'살성',kind:'본캐',power:3000}
];
test('search tokens combine with exact job and character filters',()=>{
  assert.deepEqual(selectLibrary(members,{query:'하늘 궁성',job:'궁성',kind:'본캐'}).map(c=>c.id),['3']);
  assert.equal(selectLibrary(members,{query:'별ａｂｃ'}).length,1);
  assert.equal(selectLibrary(members,{job:'치유성',kind:'부캐'}).length,0);
  assert.equal(selectLibrary(members,{query:'  '} ).length,4);
});
test('combat power sorting is numeric in both directions and preserves the source',()=>{
  const before=structuredClone(members);assert.deepEqual(selectLibrary(members,{sort:'power-desc'}).map(c=>c.power),[10000,3000,2000,900]);assert.deepEqual(selectLibrary(members,{sort:'power-asc'}).map(c=>c.power),[900,2000,3000,10000]);assert.deepEqual(members,before);
});
test('name, pilot, job and main-first sorting use deterministic Korean ordering',()=>{
  assert.deepEqual(selectLibrary(members,{sort:'nick'}).map(c=>c.id),['2','3','1','4']);
  assert.deepEqual(selectLibrary(members,{sort:'pilot'}).map(c=>c.id),['4','2','3','1']);
  assert.deepEqual(selectLibrary(members,{sort:'job'}).map(c=>c.id),['2','4','3','1']);
  assert.deepEqual(selectLibrary(members,{sort:'kind'}).map(c=>c.id),['2','3','4','1']);
  assert.deepEqual(selectLibrary(members,{sort:'saved'}),members);
});
test('filtered sharing and participation both receive exactly the visible ordered subset',()=>{
  const result=selectLibrary(members,{job:'궁성',sort:'power-desc'});assert.deepEqual(result.map(c=>c.id),['3','1']);assert.deepEqual(selectLibrary([],{job:'궁성',sort:'power-desc'}),[]);
});
