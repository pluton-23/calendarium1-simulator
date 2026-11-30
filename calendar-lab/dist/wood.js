// Each palette describes the cut surface and contrast of the grain.
const species={
  ply:    ['#dfbd88','#f4d9ac','#aa7850',.15,.35],
  oak:    ['#c0945f','#e5b985','#825435',.34,.55],
  walnut: ['#896045','#bc9271','#493023',.38,.65],
  cherry: ['#bc795c','#dba889','#803e30',.26,.5],
  zebra:  ['#d2a574','#edd0a1','#573522',.22,.95],
  curly:  ['#dabc8a','#fae2b4','#a2774e',.7,.45]
};

export function woodPattern(finish){
  const palette=species[finish];
  if(!palette)return '';
  const [base,light,dark,wave,contrast]=palette;
  let state=23917;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const curve=(x,y)=>{
    const rhythm=wave*(.25*Math.sin(x*1.35+y*.95)+.13*Math.sin(x*3+y*2.5));
    const curling=finish==='curly'?.16*Math.sin(x*7+y*5)*Math.sin(y*4):0;
    return y+rhythm+curling;
  };
  const grain=[];
  for(let y=-1.4;y<7.5;y+=.025+random()*.05){
    const points=[];
    for(let x=-1.1;x<=10.2;x+=.085)points.push(`${x.toFixed(3)} ${curve(x,y).toFixed(3)}`);
    const stripe=finish==='zebra'&&Math.sin(y*17+.7*Math.sin(y*5))>.56;
    const color=stripe||random()>.38?dark:light;
    const width=stripe?.035+random()*.035:.002+random()*.019;
    grain.push(`<path d="M${points.join('L')}" stroke="${color}" stroke-width="${width}" opacity="${stripe?.7:(.12+random()*.5)*contrast}"/>`);
  }
  const fibers=grain.join('');
  return `<pattern id="wood-surface" x="-1" y="-1" width="11" height="8" patternUnits="userSpaceOnUse" viewBox="-1 -1 11 8">
    <rect x="-1" y="-1" width="11" height="8" fill="${base}"/>
    <g fill="none">${fibers}</g>
  </pattern>
  <pattern id="wood-frame-grain" x="-1" y="-1" width="11" height="8" patternUnits="userSpaceOnUse" viewBox="-1 -1 11 8">
    <rect x="-1" y="-1" width="11" height="8" fill="var(--frame)"/>
    <g fill="none" opacity=".58">${fibers}</g>
  </pattern>`;
}
