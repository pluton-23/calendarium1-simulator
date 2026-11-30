import {prepare,solve,allDates,verify,holes,key} from './core.js';
import {planDrops,firstSolutionOrder} from './tetris.js';
self.onmessage=({data})=>{try{const prepared=prepare(data.puzzle);if(data.action==='solve'){let batch=[], lastSent=0, index=0, originalIndex=0, premiere=null, foundRoute=false;
const postponed=[];
const open=holes(data.puzzle,data.date);
const lineId=data.puzzle.pieces.find(piece=>piece.name==='I')?.id;
function canSlide(placements){
  const line=placements.find(placement=>placement.id===lineId);
  if(!line||line.cells.length!==5)return false;
  const [x,y]=line.cells[0];
  const xs=line.cells.map(cell=>cell[0]), ys=line.cells.map(cell=>cell[1]);
  if(xs.every(column=>column===x))return open.has(key(x,Math.min(...ys)-1))||open.has(key(x,Math.max(...ys)+1));
  if(ys.every(row=>row===y))return open.has(key(Math.min(...xs)-1,y))||open.has(key(Math.max(...xs)+1,y));
  return false;
}
const flush=()=>{
  if(!batch.length)return;
  postMessage({type:'solutions',batch,premiere});
  batch=[];premiere=null;lastSent=Date.now();
};
function queueSolution(placements,order,animate=true){
  batch.push(placements);
  if(data.animated&&animate&&!foundRoute){
    const timeline=planDrops(placements,data.puzzle,{order})??(order?planDrops(placements,data.puzzle):null);
    if(timeline){foundRoute=true;premiere={index,timeline};}
  }
  index++;
  if(premiere||batch.length>=64||Date.now()-lastSent>=150)flush();
}
const result=solve(prepared,data.date,{
  timeout:data.timeout,
  placements:data.placements||[],
  onSolution(placements){
    if(!verify(data.puzzle,data.date,placements))throw new Error(' Не прошла проверка укладки.');
    const order=originalIndex++===0?firstSolutionOrder(data.date):undefined;
    if(canSlide(placements))postponed.push({placements,order});
    else queueSolution(placements,order);
  }
});
const onlySliding=index===0;
for(const {placements,order} of postponed)queueSolution(placements,order,onlySliding);
flush();
postMessage({type:'result',result});}else{const dates=allDates(),report=[];for(let i=0;i<dates.length;i++){const result=solve(prepared,dates[i],{timeout:data.timeout});if(result.status==='solved'&&!verify(data.puzzle,dates[i],result.placements))throw new Error('Ошибка проверки решения.');report.push({date:dates[i],status:result.status,nodes:result.nodes,ms:result.ms});if(i%7===6||i===dates.length-1)postMessage({type:'progress',done:i+1,total:dates.length,solved:report.filter(r=>r.status==='solved').length,impossible:report.filter(r=>r.status==='impossible').length,unknown:report.filter(r=>r.status==='timeout').length});}postMessage({type:'audit',report});}}catch(e){postMessage({type:'error',message:e.message});}};
