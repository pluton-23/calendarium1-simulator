import {woodPattern} from './wood.js';
import {normalize,turn,flip} from './core.js';
const cellKey=(x,y)=>`${x},${y}`;
const edges=[
  [0,-1,[0,0],[1,0]],
  [1,0,[1,0],[1,1]],
  [0,1,[1,1],[0,1]],
  [-1,0,[0,1],[0,0]]
];

// Follow the outside of the whole pentomino so internal cell seams disappear.
export function pieceOutline(cells,inset=.025){
  const occupied=new Set(cells.map(c=>cellKey(...c)));
  const boundary=new Map();
  for(const [x,y] of cells){
    for(const [dx,dy,[ax,ay],[bx,by]] of edges){
      if(!occupied.has(cellKey(x+dx,y+dy)))boundary.set(cellKey(x+ax,y+ay),[x+bx,y+by]);
    }
  }
  const path=[];
  while(boundary.size){
    const start=boundary.keys().next().value;
    let next=start;
    const points=[];
    do{
      points.push(next.split(',').map(Number));
      const end=boundary.get(next);
      boundary.delete(next);
      next=cellKey(...end);
    }while(next!==start);
    const corners=points.filter(([x,y],i)=>{
      const a=points.at(i-1),b=points[(i+1)%points.length];
      return (a[0]!==x)!==(b[0]!==x);
    });
    const rounded=corners.map(([x,y],i)=>{
      const a=corners.at(i-1),b=corners[(i+1)%corners.length];
      const ux=Math.sign(x-a[0]),uy=Math.sign(y-a[1]);
      const vx=Math.sign(b[0]-x),vy=Math.sign(b[1]-y);
      const cx=x-inset*(uy+vy),cy=y+inset*(ux+vx),radius=.07;
      return [cx-radius*ux,cy-radius*uy,cx,cy,cx+radius*vx,cy+radius*vy];
    });
    rounded.forEach(([ax,ay,x,y,bx,by],i)=>path.push(`${i?'L':'M'}${ax} ${ay}Q${x} ${y} ${bx} ${by}`));
    path.push('Z');
  }
  return path.join('');
}

let lastFinish, lastWood='';
export function showsRecess(piece, orientation){
  return piece.name!=='F'&&orientation.mirrored;
}
export function grainOrientation(original,cells){
  const target=JSON.stringify(normalize(cells));
  for(const mirrored of [false,true]){
    let shape=mirrored?flip(original):normalize(original);
    for(let angle=0;angle<360;angle+=90){
      if(JSON.stringify(shape)===target)return {angle,mirrored};
      shape=turn(shape);
    }
  }
  return {angle:0,mirrored:false};
}

function grainTransform(piece,cells,{angle,mirrored}){
  const id=piece.id;
  const seed=id.charCodeAt(0)-64;
  const x=Math.min(...cells.map(c=>c[0])),y=Math.min(...cells.map(c=>c[1]));
  const c=[1,0,-1,0][angle/90],s=[0,1,0,-1][angle/90],sign=mirrored?-1:1;
  const corners=piece.cells.flatMap(([a,b])=>[[a,b],[a+1,b],[a,b+1],[a+1,b+1]]);
  const dx=Math.min(...corners.map(([a,b])=>c*sign*a-s*b));
  const dy=Math.min(...corners.map(([a,b])=>s*sign*a+c*b));
  return `translate(${x-dx} ${y-dy}) rotate(${angle}) scale(${sign} 1) translate(${-(seed*1.79%11)} ${-(seed*2.37%8)})`;
}

export function drawSolids(container, placements, pieceFor, finish, miniatures=[],preview=null){
  if(lastFinish!==finish){lastWood=woodPattern(finish);lastFinish=finish;}
  const faces=placements.map(({id,cells,grain})=>{
    const piece=pieceFor(id), orientation=grain??grainOrientation(piece.cells,cells);
    const surface=`<path class="piece-surface" d="${pieceOutline(cells)}" style="--surface-fill:url(#surface-${id})"/>`;
    const back=showsRecess(piece,orientation)?`<path class="back-recess" d="${pieceOutline(cells,.2)}"/>`:'';
    const group=`<g data-land-piece="${id}" style="--piece-color:${piece.color}">`;
    return {top:group+surface+back+'</g>',side:group+surface+'</g>'};
  });
  const baseSurface=lastWood?'wood-surface':finish==='blue'?'photo-tile':null;
  const surfaces=[...placements.map(p=>({...p,prefix:'surface'})),...miniatures.map(p=>({...p,prefix:'mini'}))];
  if(preview)surfaces.push({...preview,prefix:'preview'});
  const grains=surfaces.map(({id,cells,grain,prefix})=>{
    const piece=pieceFor(id);
    const transform=grainTransform(piece,cells,grain??grainOrientation(piece.cells,cells));
    if(baseSurface)return `<pattern id="${prefix}-${id}" href="#${baseSurface}" patternTransform="${transform}"/>`;
    return `<pattern id="${prefix}-${id}" width="1" height="1" patternUnits="userSpaceOnUse" patternTransform="${transform}" style="--tile:${piece.color}">
      <rect width="1" height="1" fill="var(--finish-tile)"/>
      <path d="M0 .04H1M0 .17H1M0 .34H1M0 .55H1M0 .68H1M0 .9H1" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width=".013"/>
      <path d="M0 .1H1M0 .23H1M0 .39H1M0 .61H1M0 .76H1M0 .95H1" fill="none" stroke="#000" stroke-opacity=".15" stroke-width=".016"/>
    </pattern>`;
  }).join('');
  const texture=`<defs>
  <linearGradient id="print-bevel" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity=".55"/>
    <stop offset=".43" stop-color="#fff" stop-opacity=".18"/>
    <stop offset=".62" stop-color="#172034" stop-opacity=".25"/>
    <stop offset="1" stop-color="#101624" stop-opacity=".58"/>
  </linearGradient>
  <filter id="invalid-piece-tint" color-interpolation-filters="sRGB">
    <feColorMatrix type="matrix" values=".20 .68 .12 0 .42  .08 .27 .05 0 0  .07 .23 .04 0 0  0 0 0 1 0"/>
  </filter>
  ${lastWood}
  ${grains}
  <filter id="frame-letter-ink" color-interpolation-filters="sRGB">
    <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.32 0 0 0 -.21" result="letters"/>
    <feFlood class="frame-letter-color" result="ink"/>
    <feComposite in="ink" in2="letters" operator="in" result="engraved"/>
    <feOffset in="letters" dy="2" result="lip"/>
    <feFlood flood-color="#fff0c9" flood-opacity=".65" result="light"/>
    <feComposite in="light" in2="lip" operator="in" result="lit"/>
    <feOffset in="letters" dy="-2" result="upper"/>
    <feFlood flood-color="#160e08" flood-opacity=".8" result="shadow"/>
    <feComposite in="shadow" in2="upper" operator="in" result="shaded"/>
    <feMerge><feMergeNode in="lit"/><feMergeNode in="shaded"/><feMergeNode in="engraved"/></feMerge>
  </filter>
  <pattern id="photo-tile" width="1.1" height=".55" patternUnits="userSpaceOnUse" viewBox="465 218 176 88">
    <image href="./calendarium-surface.jpg" width="1854" height="1327"/>
  </pattern>
  <pattern id="photo-frame" width="1.3" height=".45" patternUnits="userSpaceOnUse" viewBox="520 43 208 72">
    <image href="./calendarium-surface.jpg" width="1854" height="1327"/>
  </pattern>
  <filter id="print-surface" x="-12%" y="-12%" width="124%" height="124%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="24 38" numOctaves="2" seed="7" result="grain"/>
    <feColorMatrix in="grain" type="matrix" values=".21 .72 .07 0 0  .21 .72 .07 0 0  .21 .72 .07 0 0  0 0 0 0 .64" result="speckle"/>
    <feBlend in="speckle" in2="SourceGraphic" mode="overlay" result="textured"/>
    <feComposite in="textured" in2="SourceAlpha" operator="in"/>
  </filter></defs>`;
  const layers=13;
  const moving=preview?`<g class="moving-piece${preview.valid?'':' invalid-piece'}" style="--piece-color:${pieceFor(preview.id).color}">
    <path class="moving-surface" d="${pieceOutline(preview.cells)}" fill="url(#preview-${preview.id})"/>
    ${showsRecess(pieceFor(preview.id),preview.grain)?`<path class="back-recess" d="${pieceOutline(preview.cells,.2)}"/>`:''}
  </g>`:'';
  const lettering=`<g class="frame-lettering">
    <svg x="1" y="-.79" width="7" height=".59" viewBox="470 2025 1665 140"><image href="./calendarium-font.png" width="2607" height="3872" filter="url(#frame-letter-ink)"/></svg>
    <svg x="0" y="6.19" width="9" height=".59" viewBox="228 3685 2151 141"><image href="./calendarium-font.png" width="2607" height="3872" filter="url(#frame-letter-ink)"/></svg>
  </g>`;
  const frame='<path class="solid-frame" fill-rule="evenodd" d="M-.78-1H9.78Q10-1 10-.78V6.78Q10 7 9.78 7H-.78Q-1 7-1 6.78V-.78Q-1-1-.78-1ZM0 0H9V5H8V6H0Z"/>';
  container.innerHTML=Array.from({length:layers},(_,level)=>{
    const top=level===layers-1;
    return `<svg class="solid-layer" data-face="${top?'top':'side'}" style="--level:${level}" viewBox="0 0 9 6">${top?texture:''}${frame}<g class="piece-faces">${faces.map(face=>top?face.top:face.side).join('')}</g>${top?lettering:''}</svg>`;
  }
  ).join('')+(preview?`<svg class="solid-layer moving-layer" viewBox="0 0 9 6">${moving}</svg>`:'');
}

export function animateSolution(container, timeline, elapsed=0){
  const stage=container.closest('.model-view');
  const board=container.querySelector('[data-face="top"]');
  const stageRect=stage.getBoundingClientRect(), boardRect=board.getBoundingClientRect();
  if(!stageRect.height||!boardRect.width)return;
  const style=getComputedStyle(stage);
  const matrix=new DOMMatrixReadOnly(style.transform==='none'?undefined:style.transform);
  const scale=Number.parseFloat(style.getPropertyValue('--tetris-scale'))||.5;
  const drop=Number.parseFloat(style.getPropertyValue('--tetris-drop'))/100||.38;
  const normalHeight=stageRect.height/matrix.d;
  const targetTop=stageRect.top-matrix.f+normalHeight*drop+(boardRect.top-stageRect.top)/matrix.d*scale;
  const unit=boardRect.width/matrix.a*scale/9;
  for(const {placement,route,startsAt,landsAt} of timeline){
    const {id}=placement;
    if(landsAt<=elapsed)continue;
    for(const face of container.querySelectorAll(`[data-land-piece="${id}"]`)){
      const top=face.closest('[data-face]').dataset.face==='top';
      let frames=[{opacity:0},{opacity:0,offset:.99},{opacity:1}];
      if(top){
        const bounds=face.getBBox();
        const pose=(dx,dy,angle)=>`translate(${100*dx/bounds.width}%, ${100*dy/bounds.height}%) rotate(${angle}deg)`;
        const first=route[0];
        const start=-targetTop/Math.max(unit,1)-bounds.y-bounds.height;
        let angle=first.r*90, previous=first.r;
        frames=[
          {opacity:0,transform:pose(first.dx,start,angle)},
          {opacity:1,transform:pose(first.dx,start,angle),offset:.01},
          ...route.map(({dx,dy,r},i)=>{
            angle+=((r-previous+6)%4-2)*90;
            previous=r;
            return {opacity:1,transform:pose(dx,dy,angle),offset:.26+.74*i/(route.length-1),easing:'steps(1,end)'};
          })
        ];
      }
      face.animate(frames,{duration:landsAt-startsAt,delay:startsAt-elapsed,fill:'backwards'});
    }
  }
}
