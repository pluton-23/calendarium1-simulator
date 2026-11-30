import {normalize,turn,key} from './core.js';

const firstSolutionOrders={
  '11/29/7':['U','N*','T','I','Y','Z','F','V','P','L'],
  '4/12/7':['V','N','P','I','Y','U*','L*','F','Z','T']
};
export function firstSolutionOrder({m,d,w}){
  return firstSolutionOrders[`${m}/${d}/${w}`];
}

export function dropRoute(placement, board, occupied, slide=null){
  const original=normalize(placement.cells);
  const shapes=[original];
  for(let i=1;i<4;i++)shapes.push(turn(shapes[i-1]));
  const dimensions=shapes.map(cells=>[
    Math.max(...cells.map(c=>c[0]))+1,Math.max(...cells.map(c=>c[1]))+1
  ]);
  const tx=Math.min(...placement.cells.map(c=>c[0]));
  const ty=Math.min(...placement.cells.map(c=>c[1]));
  const visitKey=({x,y,r})=>`${x}/${y}/${r}`;
  const fits=({x,y,r})=>shapes[r].every(([a,b])=>{
    const px=x+a,py=y+b;
    return px>=0&&px<9&&(py<0||board.has(key(px,py))&&!occupied.has(key(px,py)));
  });
  const goal=({x,y,r})=>x===tx&&y===ty&&r===0;
  const queue=[1,0,2,3].map(r=>({
    r,x:Math.floor((9-dimensions[r][0])/2),y:-dimensions[r][1]
  }));
  const paths=new Map(queue.map(state=>[visitKey(state),null]));
  for(let i=0;i<queue.length;i++){
    const state=queue[i],{x,y,r}=state;
    const moves=[{x,y:y+1,r},{x:x-1,y,r},{x:x+1,y,r}];
    for(const turnBy of [1,-1]){
      const rotation=(r+turnBy+4)%4;
      const [w,h]=dimensions[r], [nw,nh]=dimensions[rotation];
      moves.push({x:x+Math.round((w-nw)/2),y:y+Math.round((h-nh)/2),r:rotation});
    }
    for(const next of moves){
      if(next.y<-5||next.y>ty||!fits(next))continue;
      if(goal(next)){
        const sideways=y===ty&&x!==tx&&r===next.r;
        if(slide!==null&&slide!==sideways)continue;
        const result=[next];
        for(let previous=state;previous;previous=paths.get(visitKey(previous)))result.push(previous);
        return result.reverse().map(({x,y,r})=>{
          const [w,h]=dimensions[r];
          return {dx:x+w/2-(tx+dimensions[0][0]/2),dy:y+h/2-(ty+dimensions[0][1]/2),r};
        });
      }
      const k=visitKey(next);
      if(paths.has(k))continue;
      paths.set(k,state);queue.push(next);
    }
  }
  return null;
}

export function planDrops(placements,puzzle,{order}={}){
  const board=new Set(puzzle.board.map(c=>key(c.x,c.y)));
  const name=placement=>puzzle.pieces.find(piece=>piece.id===placement.id).name;
  const depth=placement=>Math.max(...placement.cells.map(c=>c[1]));
  const requested=order?.map(step=>step[0]);
  const slides=new Set(order?.filter(step=>step.endsWith('*')).map(step=>step[0]));
  const pending=[...placements].sort(requested
    ?(a,b)=>requested.indexOf(name(a))-requested.indexOf(name(b))
    :(a,b)=>depth(b)-depth(a));
  const completed=(1<<pending.length)-1;
  const deadEnds=new Set();
  // Date cells are open space in transit; the final tiling leaves them uncovered.
  function search(mask,occupied,index){
    if(mask===completed)return [];
    if(deadEnds.has(mask))return null;
    const candidates=requested?[index]:pending.map((_,i)=>i);
    for(const i of candidates){
      if(mask&(1<<i))continue;
      const placement=pending[i];
      const marked=slides.has(name(placement));
      let route=dropRoute(placement,board,occupied,requested?marked:null);
      if(!route&&requested&&!marked)route=dropRoute(placement,board,occupied);
      if(!route)continue;
      const next=new Set(occupied);
      placement.cells.forEach(cell=>next.add(key(...cell)));
      const tail=search(mask|(1<<i),next,index+1);
      if(tail)return [{placement,route},...tail];
    }
    deadEnds.add(mask);
    return null;
  }
  const result=search(0,new Set(),0);
  const step=5000/placements.length;
  return result?.map((item,i)=>({...item,startsAt:i*step,landsAt:(i+1)*step}))??null;
}
