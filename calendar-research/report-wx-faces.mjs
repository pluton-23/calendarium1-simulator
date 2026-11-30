import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {PRESETS} from '../calendar-lab/dist/presets.js';
import {orientations} from '../calendar-lab/dist/core.js';

const base=PRESETS.find(p=>p.id==='pluton');
const local=name=>new URL(name,import.meta.url);
const report=[
  'Исходный контур Pluton, 53 клетки. Надписи и три пустые клетки можно переставлять.',
  'Строчная буква обозначает зеркальную фиксированную сторону относительно Pluton.',
  '«Решения нет» означает отсутствие раскладки для всех 2 562 дат.',
];
let checked=0, expected=0, excluded=0, found=0;
for(const {name:removed} of base.pieces.filter(p=>p.name!=='I')){
  const pieces=base.pieces.filter(p=>p.name!=='I'&&p.name!==removed);
  const chiral=pieces.filter(p=>orientations({...p,flip:true}).length>orientations({...p,flip:false}).length);
  const summary=local(`wx-search-result-exact-faces${removed==='Z'?'':`-${removed.toLowerCase()}`}.txt.summary`);
  const results=new Map();
  if(existsSync(summary))for(const line of readFileSync(summary,'utf8').trim().split(/\r?\n/)){
    const match=line.match(/^([A-Z])-(\d+) (excluded|found|limit|stopped) \((\d+) states\)$/);
    if(!match||match[1]!==removed||results.has(Number(match[2])))throw Error(`Invalid result: ${line}`);
    results.set(Number(match[2]),match[3]);
  }
  const count=2**chiral.length;
  expected+=count;
  report.push('',`Замена I и ${removed} на W и X`);
  for(let mask=0;mask<count;mask++){
    const state=results.get(mask);
    if(state==='excluded') { excluded++; checked++; }
    if(state==='found') { found++; checked++; }
    const name=pieces.map(piece=>{
      const i=chiral.indexOf(piece);
      return i>=0&&(mask&(1<<i))?piece.name.toLowerCase():piece.name;
    }).join('')+'WX';
    const label=state==='excluded'?'решения нет':state==='found'?'решение есть':state==='limit'?'лимит перебора':state==='stopped'?'проверка прервана':'ожидает проверки';
    report.push(`${name} - ${label}.`);
  }
}
report.push('',`Проверено ${checked} из ${expected}. Решения нет: ${excluded}. Решение есть: ${found}.`);
writeFileSync(local('calendar-wx-all-faces-report.txt'),report.join('\n')+'\n','utf8');
console.log(JSON.stringify({checked,expected,excluded,found}));
