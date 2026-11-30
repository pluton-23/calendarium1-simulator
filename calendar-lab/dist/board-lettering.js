// Coordinates of the original glyphs in Calendarium-en-ch.png.
const letters={
  A:[66,55,40,65], B:[281,55,35,65], C:[248,941,36,65], D:[1354,233,36,64],
  E:[246,55,28,65], F:[213,55,28,65], G:[114,764,36,65], I:[1360,587,12,64],
  J:[29,55,32,65], K:[1618,235,36,64], L:[113,587,35,64], M:[377,55,46,65],
  N:[110,55,36,65], O:[425,941,36,65], P:[603,55,34,65], R:[471,55,35,65],
  S:[31,941,35,65], T:[1266,410,36,64], U:[68,587,36,64], V:[466,941,37,65],
  Y:[114,233,36,64], Z:[1618,944,37,64], Á:[1660,926,40,82]
};
const custom={
  Ä:{base:'A',mark:'<rect x="-13" y="38" width="9" height="10" rx="1.4"/><rect x="4" y="38" width="9" height="10" rx="1.4"/>'},
  É:{base:'E',mark:'<path d="m-5 48 5-13h11l-7 13z"/>'},
  Û:{base:'U',mark:'<path d="m-14 48 10-13h8l10 13H5l-5-6-5 6z"/>'}
};

export const drawnLetters=Object.keys(custom);

export function lettering(word,image='./calendarium-en-ch.png'){
  const glyphs=[...word].map(letter=>({box:letters[custom[letter]?.base??letter],mark:custom[letter]?.mark}));
  const gap=5;
  const width=glyphs.reduce((sum,{box})=>sum+box[2]+gap,0)-gap;
  let left=(177-width)/2;
  return `<svg class="printed-label" aria-hidden="true" viewBox="0 0 177 177">${glyphs.map(({box,mark})=>{
    const [x,y,w,h]=box;
    const start=left;
    left+=w+gap;
    return `<svg x="${start}" y="${120-h}" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}"><image href="${image}" width="3187" height="1066"/></svg>${mark?`<g fill="#000" transform="translate(${start+w/2} 0)">${mark}</g>`:''}`;
  }).join('')}</svg>`;
}
