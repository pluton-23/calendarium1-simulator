import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {PRESETS} from '../calendar-lab/dist/presets.js';
import {allDates, clone, flip, labelText, prepare, solve, validate, verify, orientations, key} from '../calendar-lab/dist/core.js';

const base=clone(PRESETS.find(p=>p.id==='pluton'));
delete base.sample;
for(const piece of base.pieces) piece.flip=false;
const dates=allDates();
const labels=base.board.map(c=>c.label);
const triples=dates.map(({m,d,w})=>[`m${m}`,`d${d}`,`w${w}`].map(label=>labels.indexOf(label)));
const extra=[
  {id:'W',name:'W',cells:[[0,0],[0,1],[1,1],[1,2],[2,2]],flip:false,color:'#5588bb'},
  {id:'X',name:'X',cells:[[1,0],[0,1],[1,1],[2,1],[1,2]],flip:false,color:'#bb8855'},
];
const original=base.pieces.filter(p=>p.name!=='I').map(removed=>{
  const p=clone(base);
  p.pieces=p.pieces.filter(t=>t.name!=='I'&&t.id!==removed.id).concat(clone(extra));
  if(process.argv.includes('--reverse-f')) {
    const f=p.pieces.find(t=>t.name==='F');
    if(f)f.cells=flip(f.cells);
  }
  return {tag:removed.name,removed:removed.name,puzzle:p};
});
const local=name=>fileURLToPath(new URL(name,import.meta.url));
const moreOutlines=process.argv.includes('--outlines');
const nearby=process.argv.includes('--nearby');
const cross=process.argv.includes('--cross');
const nearbyContour=process.argv.includes('--move-cutout');
const perimeter=process.argv.includes('--perimeter');
const refine=process.argv.includes('--refine');
const exact=process.argv.includes('--exact');
const exactLimit=process.argv.find(arg=>arg.startsWith('--limit='))?.slice(8)??'17000000';
const resume=process.argv.includes('--resume');
if(resume&&!exact)throw Error('--resume requires --exact');
if(!/^\d+$/.test(exactLimit)||Number(exactLimit)>2147483647)throw Error('--limit must be between 0 and 2147483647');
const single=process.argv.find(v=>v.startsWith('--single='))?.slice(9).toUpperCase();
if(single!==undefined&&!['W','X'].includes(single))throw Error('Use --single=W or --single=X');
const singleRemoved=process.argv.find(v=>v.startsWith('--replace='))?.slice(10).toUpperCase()??'I';
if(single&&!base.pieces.some(p=>p.name===singleRemoved))throw Error(`Unknown Pluton piece ${singleRemoved}`);
const singleRun=single?`-single-${single.toLowerCase()}${singleRemoved==='I'?'':`-replacing-${singleRemoved.toLowerCase()}`}`:'';
const shapes=process.argv.includes('--shapes')||moreOutlines||cross||perimeter||nearbyContour;
const singleOutput=single?`calendar-${singleRemoved.toLowerCase()}-to-${single.toLowerCase()}${shapes?'-alternative':''}`:'';
const faces=process.argv.includes('--faces');
const faceRemoved=process.argv.find(arg=>arg.startsWith('--face-removed='))?.slice(15).toUpperCase()??'Z';
const candidate=process.argv.find(arg=>arg.startsWith('--candidate='))?.slice(12);
const suffix=(process.argv.includes('--reverse-f')?'-reverse-f':'')+(exact?'-exact':refine?'-refine':'')+singleRun+(resume?'-resume':'')
  +(nearby?'-nearby':cross?'-cross':perimeter?'-perimeter':nearbyContour?'-move-cutout':moreOutlines?'-outlines':shapes?'-shapes':'')+(faces?`-faces${faceRemoved==='Z'?'':`-${faceRemoved.toLowerCase()}`}`:'');
const input=local(`wx-search-input${suffix}${candidate?'-report':''}.txt`), output=local(`wx-search-result${suffix}${candidate?'-report':''}.txt`);
const neighbours=({board})=>board.map(({x,y})=>board.reduce((mask,c,i)=>
  Math.abs(c.x-x)+Math.abs(c.y-y)===1?mask|(1n<<BigInt(i)):mask,0n));
const outlines=[
  [9,6,[4]],[9,6,[1]],[9,6,[2]],[9,6,[9]],[9,6,[18]],
  [8,7,[5,6,7]],[8,7,[6,7,15]],[8,7,[6,7,48]],[8,7,[0,7,55]],[8,7,[0,7,48]],
  [11,5,[9,10]],[11,5,[10,54]],[11,5,[0,10]],[11,5,[0,54]],
];
if(moreOutlines){
  let seed=58112;
  const pick=n=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n;
  for(const [width,height] of [[8,7],[9,6],[11,5],[9,7],[8,8]]) {
    const corners=[0,width-1,width*(height-1),width*height-1];
    const amount=width*height-53;
    const seen=new Set();
    for(let trial=0;trial<45;trial++){
      const excluded=[];
      while(excluded.length<amount){
        const corner=corners[pick(17)%4];
        const signX=corner%width===0?1:-1,signY=corner<width?1:-1;
        const options=[corner,corner+signX,corner+signY*width,corner+2*signX,corner+2*signY*width,corner+signX+signY*width];
        const eligible=options.filter((cell,i)=>!excluded.includes(cell)&&(i===0||excluded.includes(corner)));
        if(eligible.length)excluded.push(eligible[pick(eligible.length)]);
      }
      excluded.sort((a,b)=>a-b);
      if(!seen.has(excluded.join(','))){
        seen.add(excluded.join(','));
        outlines.push([width,height,excluded]);
      }
    }
  }
}
if(perimeter){
  const width=8,height=7;
  const boundary=Array.from({length:width*height},(_,i)=>i)
    .filter(i=>i<width||i>=width*(height-1)||i%width===0||i%width===width-1);
  const seen=new Set();
  for(const a of boundary)for(const b of boundary)for(const c of boundary){
    if(a>=b||b>=c)continue;
    const opposite=[55-c,55-b,55-a].join(',');
    if(seen.has(opposite))continue;
    seen.add([a,b,c].join(','));
    outlines.push([width,height,[a,b,c]]);
  }
}
const faceVariants=()=>{
  const {puzzle,removed}=original.find(v=>v.removed===faceRemoved);
  const chiral=puzzle.pieces.filter(p=>orientations({...p,flip:true}).length>orientations(p).length).map(p=>p.id);
  return Array.from({length:2**chiral.length},(_,mask)=>{
    const p=clone(puzzle);
    for(const t of p.pieces)if(chiral.includes(t.id)&&(mask&(1<<chiral.indexOf(t.id)))) t.cells=flip(t.cells);
    return {tag:`${removed}-${mask}`,removed,puzzle:p};
  });
};
const shapeVariants=outlines.map(([width,height,excluded],i)=>{
  const {puzzle,removed}=original.find(v=>v.removed==='Z');
  const board=Array.from({length:width*height},(_,i)=>i).filter(i=>!excluded.includes(i))
    .map((i,j)=>({x:i%width,y:Math.floor(i/width),label:labels[j]}));
  return {tag:`Z-${i}`,removed,puzzle:{...clone(puzzle),width,height,board}};
});
const neighboursOf=({x,y})=>[[x-1,y],[x+1,y],[x,y-1],[x,y+1]].map(([x,y])=>({x,y}));
const nearbyVariants=()=>{
  const {puzzle,removed}=shapeVariants[8];
  const seed=readFileSync(local('wx-search-result-shapes.txt.Z-8'),'utf8').trim().split(/\s+/).slice(1).map(Number);
  const existing=new Set(puzzle.board.map(c=>key(c.x,c.y)));
  const additions=new Map();
  for(const c of puzzle.board)for(const n of neighboursOf(c))if(!existing.has(key(n.x,n.y)))additions.set(key(n.x,n.y),n);
  const candidates=[{...shapeVariants[8],seed}];
  for(const replacement of additions.values())for(let remove=0;remove<53;remove++){
    const current=puzzle.board[remove];
    if(neighboursOf(current).every(n=>existing.has(key(n.x,n.y))))continue;
    const coords=puzzle.board.map((c,i)=>i===remove?replacement:c);
    const xs=coords.map(c=>c.x),ys=coords.map(c=>c.y),dx=Math.min(...xs),dy=Math.min(...ys);
    const width=Math.max(...xs)-dx+1,height=Math.max(...ys)-dy+1;
    const board=coords.map(({x,y},i)=>({x:x-dx,y:y-dy,label:labels[i]}));
    candidates.push({tag:`Z-${candidates.length+1000}`,removed,seed,puzzle:{...clone(puzzle),board,width,height}});
  }
  return candidates;
};
const crossVariants=()=>[shapeVariants[6],shapeVariants[8],shapeVariants[9]].flatMap(({tag,puzzle})=>
  original.concat(faceVariants()).map(v=>({...v,tag:`${tag}-${v.tag}`,
    puzzle:{...clone(v.puzzle),width:puzzle.width,height:puzzle.height,board:clone(puzzle.board)}})));
const nearbyContourVariants=()=>Array.from({length:27},(_,outside)=>[false,true].map(reverse=>{
  const {puzzle,removed}=original.find(v=>v.removed==='Z');
  const p=clone(puzzle);
  if(reverse){
    const piece=p.pieces.find(t=>t.name==='F');
    piece.cells=flip(piece.cells);
  }
  p.board=Array.from({length:54},(_,i)=>i).filter(i=>i!==outside)
    .map((i,j)=>({x:i%9,y:Math.floor(i/9),label:labels[j]}));
  return {tag:`Z-${outside}-F${reverse?2:1}`,removed,puzzle:p};
})).flat();
let variants=nearbyContour?nearbyContourVariants():nearby?nearbyVariants():cross?crossVariants():shapes?shapeVariants:faces?faceVariants():original;
if(single){
  variants=extra.filter(piece=>piece.name===single).flatMap(added=>(singleRemoved==='F'?[false]:[false,true]).map(reverse=>{
    const puzzle=clone(base);
    puzzle.pieces=puzzle.pieces.filter(p=>p.name!==singleRemoved).concat(clone(added));
    if(reverse){
      const f=puzzle.pieces.find(p=>p.name==='F');
      f.cells=flip(f.cells);
    }
    const tag=`${added.name}-F${reverse?2:1}`;
    const checkpoint=local(`wx-search-result-refine${singleRun}.txt.${tag}`);
    const seed=existsSync(checkpoint)?readFileSync(checkpoint,'utf8').trim().split(/\s+/).slice(1).map(Number):undefined;
    return {tag,removed:singleRemoved,added:added.name,puzzle,seed};
  }));
  if(faces){
    const initial=variants[0];
    const chiral=initial.puzzle.pieces.filter(p=>orientations({...p,flip:true}).length>orientations(p).length);
    variants=Array.from({length:2**chiral.length},(_,mask)=>{
      const puzzle=clone(initial.puzzle);
      const mirrored=new Set(chiral.filter((_,i)=>mask&(1<<i)).map(p=>p.id));
      for(const p of puzzle.pieces)if(mirrored.has(p.id))p.cells=flip(p.cells);
      const tag=puzzle.pieces.map(p=>mirrored.has(p.id)?p.name.toLowerCase():p.name).join('');
      return {...initial,puzzle,tag};
    });
  }
  if(nearbyContour){
    // Keep each label in place except the one displaced by the moved cutout.
    variants=variants.flatMap(v=>[45,44,52].map(outside=>{
      const puzzle=clone(v.puzzle);
      const board=Array.from({length:54},(_,i)=>i).filter(i=>i!==outside);
      puzzle.board=board.map((i,j)=>({x:i%9,y:Math.floor(i/9),label:labels[j]}));
      const seed=v.seed?.map(i=>board.indexOf(i===outside?53:i));
      return {...v,puzzle,seed,tag:`${v.tag}-cut${outside}`};
    }));
  }else if(shapes){
    variants=variants.flatMap(v=>[6,8,9].map(i=>{
      const {width,height,board}=shapeVariants[i].puzzle;
      const tag=`${v.tag}-shape${i}`;
      const checkpoint=local(`wx-search-result-refine${singleRun}-shapes.txt.${tag}`);
      const seed=existsSync(checkpoint)?readFileSync(checkpoint,'utf8').trim().split(/\s+/).slice(1).map(Number):v.seed;
      return {...v,puzzle:{...clone(v.puzzle),width,height,board:clone(board)},tag,seed};
    }));
  }
  const targets=process.argv.find(arg=>arg.startsWith('--targets='))?.slice(10).split(',');
  if(targets)variants=variants.filter(v=>targets.includes(v.tag));
  const skip=process.argv.find(arg=>arg.startsWith('--skip='))?.slice(7).split(',')??[];
  variants=variants.filter(v=>!skip.includes(v.tag));
}else if(refine||(exact&&!shapes&&!nearby&&!faces)){
  const targets=process.argv.find(arg=>arg.startsWith('--targets='))?.slice(10).split(',')??(exact?original.map(v=>v.removed):['Z','T','F']);
  variants=targets.flatMap(removed=>[false,true].flatMap(reverse=>{
    if(reverse&&removed==='F')return [];
    const tag=`${removed}-${reverse?'F2':'F1'}`;
    const checkpoint=`wx-search-result${reverse?'-reverse-f':''}.txt.${removed}`;
    const refined=`wx-search-result-refine.txt.${tag}`;
    const seedPath=local(existsSync(local(refined))?refined:checkpoint);
    const seed=existsSync(seedPath)?readFileSync(seedPath,'utf8').trim().split(/\s+/).slice(1).map(Number):undefined;
    const p=clone(original.find(v=>v.removed===removed).puzzle);
    if(removed!=='F'&&reverse!==process.argv.includes('--reverse-f')){
      const f=p.pieces.find(t=>t.name==='F');
      f.cells=flip(f.cells);
    }
    return [{tag,removed,puzzle:p,seed}];
  }));
}
if(candidate){
  const [, ...seed]=readFileSync(local(`wx-search-result${suffix}.txt.${candidate}`),'utf8').trim().split(/\s+/).map(Number);
  variants=variants.filter(v=>v.tag===candidate).map(v=>({...v,seed}));
}
const rows=p=>prepare(p).byPiece.flat().map(r=>r.mask|(1n<<BigInt(53+r.pi)));
const prior=JSON.parse(readFileSync(local('found-calendar.json'),'utf8')).puzzle;
const priorPermutation=labels.map((label,i)=>label?prior.board.findIndex(c=>c.label===label):i);
const remaining=labels.map((_,i)=>i).filter(i=>!labels.some((l,j)=>l&&priorPermutation[j]===i));
for(let i=0;i<labels.length;i++)if(!labels[i])priorPermutation[i]=remaining.shift();
writeFileSync(input,[
  neighbours(base).join(' '),priorPermutation.join(' '),
  String(triples.length),...triples.map(t=>t.join(' ')),
  String(variants.length),...variants.flatMap(({puzzle,tag,seed})=>[tag,rows(puzzle).join(' '),(nearby||shapes)?neighbours(puzzle).join(' '):'',seed?.join(' ')??'']),
  candidate?'0':exact?exactLimit:refine?(process.argv.find(arg=>arg.startsWith('--steps='))?.slice(8)??'600000'):(moreOutlines||nearby||cross||perimeter)?'250000':shapes?'30000':'240000',
  candidate?'0':(moreOutlines||nearby||cross||perimeter)?'16':faces&&!exact?'8':'0',
  candidate?'report':exact?(resume?(single||faces?'exact-resume-all':'exact-resume'):single||faces?'exact-all':perimeter?'exact-quick':'exact'):refine?'refine':nearby?'date-sample':perimeter?'quick-sample':'random-sample',
].join('\n'));
execFileSync('pwsh',['-NoProfile','-File',local('search-wx.ps1'),input,output],{stdio:'inherit'});
const [configuration,failures]=readFileSync(output,'utf8').trim().split(/\r?\n/);
if(configuration==='NO_LAYOUT'||configuration==='EXCLUDED'){
  console.log(failures);
  process.exit(0);
}
const [tag,...indices]=configuration.split(/\s+/);
const {puzzle,removed,added}=variants.find(v=>v.tag===tag);
puzzle.board.forEach(c=>c.label='');
indices.forEach((position,i)=>puzzle.board[Number(position)].label=labels[i]);
puzzle.id=single?`pluton-${removed.toLowerCase()}-to-${added.toLowerCase()}`:`pluton-wx-${removed.toLowerCase()}`;
puzzle.name=single?`Календарь Pluton с ${added} вместо ${removed}`:`Календарь W и X (без I и ${removed})`;
const errors=validate(puzzle);
if(errors.length)throw Error(errors.join('\n'));
const prepared=prepare(puzzle);
if((candidate||refine)&&failures){
  const missingIndices=failures.split(/\s+/).map(Number);
  const missing=new Set(missingIndices);
  const date=dates.find((_,i)=>!missing.has(i));
  const result=solve(prepared,date,{timeout:60000});
  if(!verify(puzzle,date,result.placements)) throw Error('Invalid sample solution');
  const basename=single?`${singleOutput}-partial`:`calendar-wx-partial${shapes||nearby?'-alternative':''}`;
  if(refine&&existsSync(local(basename+'-report.json'))){
    const previous=JSON.parse(readFileSync(local(basename+'-report.json'),'utf8'));
    if(previous.solved>=dates.length-missing.size){
      console.log(`Existing report is at least as good: ${previous.solved}/${dates.length}`);
      process.exit(0);
    }
  }
  puzzle.name+=' — экспериментальная раскладка';
  writeFileSync(local(basename+'.json'),JSON.stringify({schema:1,puzzle,date,placements:result.placements},null,2));
  writeFileSync(local(basename+'-report.json'),JSON.stringify({checked:dates.length,solved:dates.length-missing.size,unsolved:missingIndices.map(i=>dates[i])},null,2));
  console.log(`Partial layout: ${dates.length-missing.size}/${dates.length}`);
  process.exit(0);
}
const legal=new Map(puzzle.pieces.map(p=>[p.id,new Set(orientations(p).map(s=>JSON.stringify(s)))]));
const {normalize}=await import('../calendar-lab/dist/core.js');
const solutions=dates.map(date=>{
  const r=solve(prepared,date,{timeout:60000});
  if(r.status!=='solved'||!verify(puzzle,date,r.placements)||r.placements.some(p=>!legal.get(p.id).has(JSON.stringify(normalize(p.cells)))))throw Error(`Failed ${JSON.stringify(date)}`);
  return {date,placements:r.placements};
});
const example=solutions.find(s=>key(s.date.m,s.date.d)===key(puzzle.date.m,puzzle.date.d)&&s.date.w===puzzle.date.w);
const basename=single?singleOutput:'calendar-wx';
writeFileSync(local(basename+'.json'),JSON.stringify({schema:1,puzzle,...example},null,2));
writeFileSync(local(basename+'-solutions.json'),JSON.stringify({puzzle,count:solutions.length,solutions}));
for(let y=0;y<puzzle.height;y++)console.log(Array.from({length:puzzle.width},(_,x)=>{
  const cell=puzzle.board.find(c=>c.x===x&&c.y===y);
  return (cell?(labelText(cell.label)||'·'):'■').padStart(3);
}).join(' '));
console.log(single?`Verified ${solutions.length} dates with ${added} instead of ${removed}`:`Verified ${solutions.length} dates with I and ${removed} replaced`);
