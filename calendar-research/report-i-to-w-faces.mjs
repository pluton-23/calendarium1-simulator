import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {PRESETS} from '../calendar-lab/dist/presets.js';
import {orientations} from '../calendar-lab/dist/core.js';

const local=name=>new URL(name,import.meta.url);
const added=(process.argv[2]??'W').toUpperCase();
if(!['W','X'].includes(added))throw Error('Use W or X');
const slug=added.toLowerCase();
const pieces=PRESETS.find(p=>p.id==='pluton').pieces.filter(p=>p.name!=='I');
const chiral=pieces.filter(p=>orientations({...p,flip:true}).length>orientations({...p,flip:false}).length);
const names=Array.from({length:2**chiral.length},(_,mask)=>pieces.map(p=>{
  const bit=chiral.indexOf(p);
  return bit>=0&&(mask&(1<<bit))?p.name.toLowerCase():p.name;
}).join('')+added);
const results=new Map();
function readSummary(file,rename={}){
  if(!existsSync(local(file)))return;
  for(const line of readFileSync(local(file),'utf8').trim().split(/\r?\n/)){
    const match=line.match(/^(\S+) (excluded|found|limit|stopped) \(\d+ states\)$/);
    if(!match)throw Error(`Invalid result: ${line}`);
    const name=rename[match[1]]??match[1];
    if(!names.includes(name))throw Error(`Unknown set: ${name}`);
    if(match[2]==='excluded'||match[2]==='found'||!results.has(name))results.set(name,match[2]);
  }
}
const aliases={[`${added}-F1`]:`TYNVZPUFL${added}`,[`${added}-F2`]:`TYNVZPUfL${added}`};
readSummary(`wx-search-result-exact-single-${slug}.txt.summary`,aliases);
readSummary(`wx-search-result-exact-single-${slug}-resume.txt.summary`,aliases);
readSummary(`wx-search-result-exact-single-${slug}-resume-faces.txt.summary`);
const labels={excluded:'решения нет',found:'решение есть',limit:'лимит перебора',stopped:'проверка прервана'};
const excluded=[...results.values()].filter(status=>status==='excluded').length;
const found=[...results.values()].filter(status=>status==='found').length;
const report=[
  `Замена I на ${added}. Исходный контур Pluton, 53 клетки.`,
  'Надписи и три пустые клетки можно переставлять. Строчная буква обозначает зеркальную фиксированную сторону.',
  '«Решения нет» означает отсутствие универсальной раскладки для всех 2 562 дат.',
  '',
  ...names.map(name=>`${name} - ${labels[results.get(name)]??'ожидает проверки'}.`),
  '',
  `Проверено ${excluded+found} из ${names.length}. Решения нет: ${excluded}. Решение есть: ${found}.`,
];
writeFileSync(local(`calendar-i-to-${slug}-all-faces-report.txt`),report.join('\n')+'\n','utf8');
console.log({checked:excluded+found,expected:names.length,excluded,found});
