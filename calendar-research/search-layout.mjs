import {PRESETS} from '../calendar-lab/dist/presets.js';
import {allDates,clone,flip,prepare,verify,validate} from '../calendar-lab/dist/core.js';
const dates=allDates(), base=clone(PRESETS[2]);
delete base.sample;
base.pieces.forEach(p=>p.flip=false);
const mappings=dates.map(({m,d,w})=>['m'+m,'d'+d,'w'+w].map(l=>base.board.findIndex(c=>c.label===l)));
const incident=base.board.map((_,j)=>mappings.flatMap((cells,i)=>cells.includes(j)?[i]:[]));
function evaluator(p) {
  const {byCell,byPiece}=prepare(p);
  const converted=new Map(byPiece.flat().map(a=>[a,{lo:Number(a.mask&0xffffffffn)|0,hi:Number(a.mask>>32n)|0,bit:1<<a.pi,a}]));
  const cols=[...byCell,...byPiece].map(rows=>rows.map(a=>converted.get(a)));
  const cache=new Map(),path=[];
  function dfs(lo,hi,used) {
    if(used===1023)return true;
    let best=null,count=Infinity;
    for(let i=0;i<63;i++){
      if(i<32?(lo&(1<<i)):i<53?(hi&(1<<(i-32))):(used&(1<<(i-53))))continue;
      const rows=cols[i];let n=0;
      for(const r of rows)if(!(r.lo&lo)&&!(r.hi&hi)&&!(r.bit&used)&&++n>=count)break;
      if(n<count){best=rows;count=n;if(n===0)return false;if(n===1)break;}
    }
    for(const r of best)if(!(r.lo&lo)&&!(r.hi&hi)&&!(r.bit&used)){
      path.push(r.a);if(dfs(lo|r.lo,hi|r.hi,used|r.bit))return true;path.pop();
    }
    return false;
  }
  return (indices,certificate=false)=>{
    const [a,b,c]=indices.slice().sort((x,y)=>x-y), hash=(a*53+b)*53+c;
    if(!certificate&&cache.has(hash))return cache.get(hash);
    let lo=0,hi=0;
    for(const i of indices)if(i<32)lo|=1<<i;else hi|=1<<(i-32);
    path.length=0;
    const ok=dfs(lo,hi,0);cache.set(hash,ok);
    return certificate?(ok?path.map(r=>({id:p.pieces[r.pi].id,cells:r.cells})):null):ok;
  };
}
const identity=base.board.map((_,i)=>i), chiral=['Y','N','Z','P','F','L'];
const {writeFileSync}=await import('node:fs');
const swap=(a,i,j)=>{[a[i],a[j]]=[a[j],a[i]];};
function investigate(p,tag) {
  const fits=evaluator(p);
  const misses=(a,limit=Infinity)=>{
    const bad=[];
    for(let i=0;i<dates.length;i++)if(!fits(mappings[i].map(j=>a[j]))&&bad.push(i)>=limit)break;
    return bad;
  };
  let a=identity.slice(), bad=misses(a);
  console.log(tag,'initial',bad.length);
  if(bad.length>120)return;
  if(process.argv.includes('--anneal')){
    let record=bad.length, champion=a.slice();
    const status=mappings.map((_,i)=>bad.includes(i)?1:0);
    for(let step=0;bad.length&&step<45000;step++){
      const i=mappings[bad[Math.floor(Math.random()*bad.length)]][Math.floor(Math.random()*3)];
      const j=Math.floor(Math.random()*53);
      if(i===j)continue;
      const affected=[...new Set([...incident[i],...incident[j]])];
      swap(a,i,j);
      const changes=[];let delta=0;
      for(const k of affected){
        const v=fits(mappings[k].map(l=>a[l]))?0:1;
        if(v!==status[k]){changes.push([k,v]);delta+=v-status[k];}
      }
      const heat=1.15*(1-(step%2500)/2500)+0.04;
      if(delta<=0||Math.random()<Math.exp(-delta/heat)){
        for(const [k,v] of changes){status[k]=v;if(v)bad.push(k);else bad.splice(bad.indexOf(k),1);}
        if(bad.length<record){record=bad.length;champion=a.slice();console.log(tag,'anneal',step,record);}
      }else swap(a,i,j);
      if(step%2500===2499&&bad.length){
        a=champion.slice();bad=misses(a);
        status.fill(0);bad.forEach(k=>status[k]=1);
      }
    }
  }else{
  for(let round=0;bad.length&&round<45;round++){
    const choices=[...new Set(bad.flatMap(i=>mappings[i]))];
    let best=bad, pair;
    for(const i of choices)for(let j=0;j<53;j++)if(i!==j){
      swap(a,i,j);const next=misses(a,best.length);swap(a,i,j);
      if(next.length<best.length){pair=[i,j];best=next;if(!best.length)break;}
    }
    if(pair){swap(a,...pair);bad=best;console.log(tag,'improved',bad.length);}
    else{
      const i=choices[Math.floor(Math.random()*choices.length)],j=Math.floor(Math.random()*53);
      swap(a,i,j);bad=misses(a);
    }
  }
  }
  if(bad.length)return;
  p.board.forEach(c=>c.label='');
  base.board.forEach((c,i)=>p.board[a[i]].label=c.label);
  p.id='pluton-fixed-faces';p.name='Pluton без переворотов';
  if(validate(p).length)throw Error(validate(p).join(';'));
  const solutions=dates.map((date,i)=>{
    const placements=fits(mappings[i].map(j=>a[j]),true);
    if(!placements||!verify(p,date,placements))throw Error('Invalid certificate');
    return {date,placements};
  });
  const example=solutions.find(s=>s.date.m===p.date.m&&s.date.d===p.date.d&&s.date.w===p.date.w);
  writeFileSync('found-calendar.json',JSON.stringify({schema:1,puzzle:p,...example},null,2));
  writeFileSync('found-calendar-solutions.json',JSON.stringify({puzzle:p,count:solutions.length,solutions}));
  console.log('VERIFIED',solutions.length);process.exit(0);
}
const start=Number(process.argv.find(v=>/^\d+$/.test(v))??0);
for(const mask of [start,...Array.from({length:64},(_,i)=>i).filter(i=>i!==start)]){
  const p=clone(base);
  p.pieces.forEach(t=>{const i=chiral.indexOf(t.name);if(i>=0&&(mask&(1<<i)))t.cells=flip(t.cells);});
  investigate(p,mask);
}
