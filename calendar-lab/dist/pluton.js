import {MONTHS,WEEK,LENGTHS,normalize,turn,flip,holes,key,labelText,verify} from './core.js';
import {PRESETS} from './presets.js';
import {drawSolids,grainOrientation,pieceOutline,showsRecess,animateSolution} from './model.js';
import {planDrops,firstSolutionOrder} from './tetris.js';
import {languages,shortLabels,translate,translatePage} from './i18n.js';
import {lettering} from './board-lettering.js';

const puzzle=PRESETS.find(p=>p.id==='pluton');
const $=id=>document.getElementById(id);
let language='ru';
try{const saved=localStorage.getItem('calendarium:language');if(Object.hasOwn(languages,saved))language=saved;}catch{}
const t=(key,values)=>translate(language,key,values);
const themeToggle=$('themeToggle');
let lightTheme=false;
try{lightTheme=localStorage.getItem('calendarium:theme')==='light';}catch{}
function applyTheme(){
  document.documentElement.dataset.theme=lightTheme?'light':'dark';
  themeToggle.setAttribute('aria-pressed',String(lightTheme));
}
themeToggle.onclick=()=>{
  lightTheme=!lightTheme;
  applyTheme();
  try{localStorage.setItem('calendarium:theme',lightTheme?'light':'dark');}catch{}
};
applyTheme();
function shortLabel(label){
  if(!label||label[0]==='d'||language==='ru')return labelText(label);
  return shortLabels[language][label[0]==='m'?0:1].split(' ')[Number(label.slice(1))-1];
}
function dateText({m,d,w,year}){
  const format=options=>new Intl.DateTimeFormat(language,{...options,timeZone:'UTC'});
  const calendarDate=new Date(Date.UTC(2024,m-1,d));
  if(year)calendarDate.setUTCFullYear(year);
  const weekdayDate=new Date(Date.UTC(2024,0,w));
  const dayFormat=format({month:'long',day:'numeric',...(year&&{year:'numeric'})});
  const formatted=dayFormat.format(calendarDate);
  const dayLabel=language==='ru'&&year?formatted.replace(/\s*г\.$/u,''):formatted;
  return `${dayLabel}, ${format({weekday:'long'}).format(weekdayDate)}`;
}
const today=new Date();
let date={year:today.getFullYear(),m:today.getMonth()+1,d:today.getDate(),w:(today.getDay()+6)%7+1};
const favoriteStorage='calendarium:favorite-dates';
const favoriteWords={
  ru:['Избранные даты','Сохранить дату в избранное','Удалить дату из избранного','Не удалось сохранить избранное в браузере.'],
  en:['Favorite dates','Save date to favorites','Remove date from favorites','Could not save favorites in this browser.'],
  cs:['Oblíbená data','Přidat datum do oblíbených','Odebrat datum z oblíbených','Oblíbená data nelze uložit v tomto prohlížeči.'],
  de:['Lieblingsdaten','Datum zu Favoriten hinzufügen','Datum aus Favoriten entfernen','Favoriten konnten nicht gespeichert werden.'],
  fr:['Dates favorites','Ajouter la date aux favoris','Retirer la date des favoris','Impossible d’enregistrer les favoris dans ce navigateur.'],
  es:['Fechas favoritas','Añadir la fecha a favoritos','Quitar la fecha de favoritos','No se pudieron guardar los favoritos en este navegador.'],
  it:['Date preferite','Aggiungi la data ai preferiti','Rimuovi la data dai preferiti','Impossibile salvare i preferiti in questo browser.']
};
const favoriteKey=({year,m,d,w})=>`${year??''}/${m}/${d}/${w}`;
let favorites=[], favoriteError=false, favoriteRenderKey='';
try{
  const saved=JSON.parse(localStorage.getItem(favoriteStorage)||'[]');
  if(Array.isArray(saved))favorites=saved.filter(item=>item
    &&Number.isInteger(item.m)&&item.m>=1&&item.m<=12
    &&Number.isInteger(item.d)&&item.d>=1&&item.d<=LENGTHS[item.m-1]
    &&Number.isInteger(item.w)&&item.w>=1&&item.w<=7
    &&(item.year===undefined||(Number.isInteger(item.year)&&item.year>=1&&item.year<=9999)));
}catch{}
let placed=[], selected=null, shape=[], preview=null, worker=null;
let drag=null, ignoreDragClick=false, hoveredCell=null;
let grain={angle:0,mirrored:false};
let simple=false;
let solutions=[], shown=0, phase='', message='';
let showingSolution=false;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let animationEnabled=!reducedMotion.matches;
try{
  const saved=localStorage.getItem('calendarium:solution-animation');
  if(saved==='on'||saved==='off')animationEnabled=saved==='on';
}catch{}
const animationToggle=$('animationToggle');
animationToggle.setAttribute('aria-pressed',String(animationEnabled));
let solutionAnimation=null,lastModelKey='',landingTimer;
let waitingForDrop=false;
const positions=new Map(puzzle.board.map(c=>[key(c.x,c.y),c]));
const boardButtons=new Map();
let cursor=[0,0];
const piece=id=>puzzle.pieces.find(p=>p.id===id);

function options(element, labels, value){
  element.replaceChildren(...labels.map((label,i)=>new Option(label,i+1,false,i+1===value)));
}
function days(){options($('day'),Array.from({length:LENGTHS[date.m-1]},(_,i)=>i+1),date.d);}
days();

const finishes={
  plastic:{name:'3D-печать',choices:[
    ['blue','Синий корпус · голубые детали','#15517e','#279ace'],
    ['white','Белый корпус · синие детали','#e8e5dc','#1763a0'],
    ['red','Графитовый корпус · коралловые детали','#353641','#d9665d'],
    ['color','Графитовый корпус · разноцветные детали','#354357',null]
  ]},
  wood:{name:'Дерево',choices:[
    ['ply','Берёзовая фанера','#be9462','#e0ba82'],
    ['oak','Дуб','#966c42','#c99659'],
    ['walnut','Орех','#593929','#967052'],
    ['cherry','Вишня','#793e2e','#bb7053'],
    ['zebra','Зебрано','#755136','#d2a574'],
    ['curly','Узорчатая берёза · Curly birch','#90724e','#dabc8a']
  ]},
  metal:{name:'Металл · стимпанк',choices:[
    ['brass','Латунь','#66503a','#c5a35d'],
    ['copper','Медь','#683d32','#c58469'],
    ['steel','Воронёная сталь','#333740','#7b8895']
  ]}
};
const panel=document.querySelector('.board-panel');
// Keep the other materials available for a future release.
const showMaterialOptions=false;
const palette=['#15517e','#279ace','#1763a0','#4d43a7','#a857b3','#e985ac','#d9665d','#b1383e',
  '#e88b41','#e6b94b','#9fbd55','#3e8e65','#2d9d91','#e8e5dc','#a7adb6','#353641'];
const paletteNames={
  ru:['Цвет рамки','Цвет деталей','Тёмно-синий','Голубой','Синий','Индиго','Фиолетовый','Розовый','Коралловый','Красный','Оранжевый','Жёлтый','Лаймовый','Зелёный','Бирюзовый','Белый','Серый','Графитовый'],
  en:['Frame color','Piece color','Navy','Light blue','Blue','Indigo','Purple','Pink','Coral','Red','Orange','Yellow','Lime','Green','Teal','White','Gray','Graphite'],
  cs:['Barva rámu','Barva dílků','Tmavě modrá','Světle modrá','Modrá','Indigová','Fialová','Růžová','Korálová','Červená','Oranžová','Žlutá','Limetková','Zelená','Tyrkysová','Bílá','Šedá','Grafitová'],
  de:['Rahmenfarbe','Farbe der Teile','Dunkelblau','Hellblau','Blau','Indigo','Violett','Rosa','Koralle','Rot','Orange','Gelb','Limette','Grün','Türkis','Weiß','Grau','Graphit'],
  fr:['Couleur du cadre','Couleur des pièces','Bleu marine','Bleu clair','Bleu','Indigo','Violet','Rose','Corail','Rouge','Orange','Jaune','Vert citron','Vert','Turquoise','Blanc','Gris','Graphite'],
  es:['Color del marco','Color de las piezas','Azul marino','Azul claro','Azul','Índigo','Morado','Rosa','Coral','Rojo','Naranja','Amarillo','Lima','Verde','Turquesa','Blanco','Gris','Grafito'],
  it:['Colore della cornice','Colore dei pezzi','Blu navy','Azzurro','Blu','Indaco','Viola','Rosa','Corallo','Rosso','Arancione','Giallo','Lime','Verde','Turchese','Bianco','Grigio','Grafite']
};
let finishKey='blue';
try{finishKey=localStorage.getItem('pluton:finish')||finishKey;}catch{}
const material=$('material'), finish=$('finish');
for(const id of Object.keys(finishes))material.add(new Option(t(id),id));
material.value=(showMaterialOptions&&Object.keys(finishes).find(id=>finishes[id].choices.some(c=>c[0]===finishKey)))||'plastic';
$('materialControl').hidden=!showMaterialOptions;
$('finishControl').hidden=!showMaterialOptions;
const previousColors=finishes.plastic.choices.find(([id])=>id===finishKey);
let frameColor=palette.includes(previousColors?.[2])?previousColors[2]:palette[0];
let pieceColor=palette.includes(previousColors?.[3])?previousColors[3]:palette[1];
try{
  const saved=JSON.parse(localStorage.getItem('calendarium:plastic-colors')||'{}');
  if(palette.includes(saved.frame))frameColor=saved.frame;
  if(palette.includes(saved.piece))pieceColor=saved.piece;
}catch{}
function updateColorOptions(){
  const [frameLabel,pieceLabel,...labels]=paletteNames[language];
  $('frameColorLabel').textContent=frameLabel;
  $('pieceColorLabel').textContent=pieceLabel;
  $('frameColorName').textContent=labels[palette.indexOf(frameColor)];
  $('pieceColorName').textContent=labels[palette.indexOf(pieceColor)];
}
function applyColors(){
  panel.dataset.material='plastic';
  panel.dataset.finish='custom';
  panel.style.setProperty('--frame',frameColor);
  panel.style.setProperty('--finish-tile',pieceColor);
  document.body.style.setProperty('--mini-tile',pieceColor);
  $('frameSwatch').style.backgroundColor=frameColor;
  $('pieceSwatch').style.backgroundColor=pieceColor;
  render();
}
for(const [id,isFrame] of [['frameColor',true],['pieceColor',false]])$(id).onclick=()=>{
  const dialog=$('colorDialog'), [frameLabel,pieceLabel,...labels]=paletteNames[language];
  $('colorDialogTitle').textContent=isFrame?frameLabel:pieceLabel;
  const current=isFrame?frameColor:pieceColor;
  $('colorPalette').replaceChildren(...palette.map((color,i)=>{
    const swatch=document.createElement('button');
    swatch.type='button';
    swatch.style.backgroundColor=color;
    swatch.title=labels[i];
    swatch.setAttribute('aria-label',labels[i]);
    swatch.setAttribute('aria-pressed',String(color===current));
    swatch.onclick=()=>{
      if(isFrame)frameColor=color;else pieceColor=color;
      try{localStorage.setItem('calendarium:plastic-colors',JSON.stringify({frame:frameColor,piece:pieceColor}));}catch{}
      updateColorOptions();
      applyColors();
      dialog.close();
    };
    return swatch;
  }));
  dialog.showModal();
  $('colorPalette').querySelector('[aria-pressed=true]').focus();
};
updateColorOptions();
function setFinish(){
  const choice=finishes[material.value].choices.find(c=>c[0]===finish.value);
  const [id,,frame,tile]=choice;
  panel.dataset.material=material.value;
  panel.dataset.finish=id;
  panel.style.setProperty('--frame',frame);
  panel.style.setProperty('--finish-tile',tile||'var(--tile)');
  document.body.style.setProperty('--mini-tile',tile||'var(--tile)');
  try{localStorage.setItem('pluton:finish',id);}catch{}
  render();
}
function fillFinishes(preferred){
  finish.replaceChildren(...finishes[material.value].choices.map(([id])=>new Option(t(id),id,false,id===preferred)));
  setFinish();
}
if(showMaterialOptions)fillFinishes(finishKey);
else applyColors();
material.onchange=()=>fillFinishes();
finish.onchange=setFinish;

function candidate(x,y){return shape.map(([a,b])=>[a+x,b+y]);}
function occupied(placements=placed){
  return new Map(placements.flatMap(p=>p.cells.map(c=>[key(...c),p.id])));
}
function fits(cells){
  const blocked=holes(puzzle,date), taken=occupied();
  return cells.every(c=>positions.has(key(...c))&&!blocked.has(key(...c))&&!taken.has(key(...c)));
}
function drawBoard(){
  $('board').classList.toggle('showing-solution',showingSolution);
  const elapsed=solutionAnimation?performance.now()-solutionAnimation.start:Infinity;
  const visible=solutionAnimation?solutionAnimation.timeline.filter(step=>step.landsAt<=elapsed).map(step=>step.placement):placed;
  const blocked=holes(puzzle,date), taken=occupied(visible);
  for(const cell of $('board').children){
    if(!cell.dataset.cell)continue;
    const k=cell.dataset.cell, {x,y,label}=positions.get(k), id=taken.get(k);
    cell.className='cell';
    cell.style.removeProperty('--tile');
    cell.setAttribute('aria-label',id?t('lift',{piece:piece(id).name}):t('cell',{x:x+1,y:y+1})+(label?', '+shortLabel(label):''));
    if(blocked.has(k))cell.classList.add('date-cell');
    if(id){
      cell.classList.add('covered');
      cell.style.setProperty('--tile',piece(id).color);
      for(const [side,a,b] of [['top',0,-1],['right',1,0],['bottom',0,1],['left',-1,0]]){
        cell.classList.toggle('join-'+side,taken.get(key(x+a,y+b))===id);
      }
    }
  }
}
for(let y=0;y<puzzle.height;y++)for(let x=0;x<puzzle.width;x++){
  const k=key(x,y), exists=positions.has(k);
  const cell=document.createElement(exists?'button':'span');
  if(exists){
    cell.dataset.cell=k;
    cell.tabIndex=k==='0,0'?0:-1;
    boardButtons.set(k,cell);
    cell.addEventListener('click',event=>{
      const action=pointerAction(event);
      if(!action){placeAt(x,y);return;}
      if(selected){
        preview=[x,y];
        transform(action);
        return;
      }
      const id=occupied().get(key(x,y));
      if(!id)return;
      const move=()=>{liftAt(x,y);transform(action);};
      if(action==='flip'&&!piece(id).flip)requestEasyMode(move);
      else move();
    });
    cell.addEventListener('pointerenter',()=>{hoveredCell=[x,y];if(!drag?.active){preview=[x,y];drawModel();}});
    cell.addEventListener('focus',()=>{
      boardButtons.get(key(...cursor)).tabIndex=-1;
      cursor=[x,y];preview=cursor;cell.tabIndex=0;
      drawModel();
    });
  }
  $('board').append(cell);
}
$('board').addEventListener('pointerleave',()=>{
  hoveredCell=null;
  if(drag?.active)return;
  preview=$('board').contains(document.activeElement)?cursor:null;
  drawModel();
});

function focusCell(x,y){
  const button=boardButtons.get(key(x,y));
  if(button)button.focus({preventScroll:true});
}

function drawPieces(){
  const focused=document.activeElement?.dataset.pieceId;
  $('pieces').replaceChildren(...puzzle.pieces.map(p=>{
    const button=document.createElement('button');
    button.className='piece';
    button.dataset.pieceId=p.id;
    button.disabled=placed.some(a=>a.id===p.id);
    button.setAttribute('aria-pressed',String(selected===p.id));
    button.setAttribute('aria-label',t('piece',{piece:p.name}));
    const cells=selected===p.id?shape:p.cells;
    const mini=document.createElement('span');
    mini.className='mini';
    mini.setAttribute('aria-hidden','true');
    mini.style.setProperty('--tile',p.color);
    const width=Math.max(...cells.map(c=>c[0]))+1,height=Math.max(...cells.map(c=>c[1]))+1;
    const fill=panel.dataset.finish==='custom'?pieceColor:material.value==='plastic'
      ? finishes.plastic.choices.find(([id])=>id===finish.value)[3]??p.color
      : `url(#mini-${p.id})`;
    const color=(fill.startsWith('#')?fill:p.color).slice(1);
    const [red,green,blue]=(color.length===3?[...color].map(c=>c+c):color.match(/../g)).map(c=>{
      const channel=parseInt(c,16)/255;
      return channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4;
    });
    button.dataset.lightPiece=String(.2126*red+.7152*green+.0722*blue>=.18);
    const back=selected===p.id&&showsRecess(p,grain)
      ?`<path class="back-recess" style="--piece-color:${p.color}" d="${pieceOutline(cells,.20)}"/>`:'';
    mini.innerHTML=`<svg width="50" height="50" viewBox="${(width-5)/2} ${(height-5)/2} 5 5"><path d="${pieceOutline(cells)}" fill="${fill}"/>${back}</svg>`;
    button.append(mini,p.name);
    button.onclick=event=>{
      const action=pointerAction(event);
      if(!action||selected!==p.id){
        selectTrayPiece(p.id);
      }
      if($('panelPicker').getClientRects().length)selectPanel(document.querySelector('.board-panel'));
      render();
      if(action)transform(action);
      if(event.detail===0)focusCell(...cursor);
    };
    return button;
  }));
  if(focused)$('pieces').querySelector(`[data-piece-id="${focused}"]:enabled`)?.focus({preventScroll:true});
}
function selectTrayPiece(id){
  selected=id;shape=normalize(piece(id).cells);grain={angle:0,mirrored:false};message='';
}
function drawModel(){
  const cells=selected&&preview?candidate(...preview):null;
  const moving=cells?{id:selected,cells,grain,valid:fits(cells)}:null;
  const visualFinish=panel.dataset.finish;
  const modelKey=JSON.stringify([visualFinish,placed,selected,selected?shape:null,selected?grain:null,moving,solutionAnimation]);
  if(modelKey===lastModelKey)return;
  lastModelKey=modelKey;
  const solids=$('solidPieces');
  drawSolids(solids,placed,piece,visualFinish,puzzle.pieces.map(p=>({
    id:p.id,cells:selected===p.id?shape:p.cells,grain:selected===p.id?grain:{angle:0,mirrored:false}
  })),moving);
  if(solutionAnimation)animateSolution(solids,solutionAnimation.timeline,performance.now()-solutionAnimation.start);
}

function stopLanding(){
  clearTimeout(landingTimer);
  solutionAnimation=null;
}
function updateTetrisStage(){
  const active=animationEnabled&&(worker!==null||solutionAnimation!==null);
  $('modelView').classList.toggle('tetris-stage',active);
}
function startLanding(order,preparedTimeline){
  stopLanding();
  if(!animationEnabled)return;
  const timeline=preparedTimeline??planDrops(placed,puzzle,{order})??(order?planDrops(placed,puzzle):null);
  if(!timeline)return;
  const animation={start:performance.now(),timeline};
  solutionAnimation=animation;
  function update(){
    if(solutionAnimation!==animation)return;
    const elapsed=performance.now()-animation.start;
    const next=animation.timeline.find(step=>step.landsAt>elapsed);
    if(next)landingTimer=setTimeout(update,Math.ceil(next.landsAt-elapsed));
    else{stopLanding();updateTetrisStage();}
    drawBoard();
  }
  update();
}
function render(){
  updateTetrisStage();
  drawBoard();
  drawModel();
  drawPieces();
  $('rotate').disabled=!selected;
  $('rotateLeft').disabled=!selected;
  $('cancelSelection').disabled=!selected;
  $('flip').disabled=!selected;
  $('hardMode').setAttribute('aria-pressed',String(!simple));
  $('easyMode').setAttribute('aria-pressed',String(simple));
  $('clear').disabled=!placed.length&&!worker;
  $('solve').disabled=!!worker;
  $('stop').hidden=!worker;
  $('solutionNav').hidden=!phase;
  $('previous').disabled=shown===0;
  $('next').disabled=shown+1>=solutions.length;
  const count=solutions.length.toLocaleString(language);
  const progress=phase==='running'||phase==='partial'?t(phase):'';
  $('count').textContent=t(solutions.length?'solution':'count',{index:(shown+1).toLocaleString(language),count})+progress;
  $('status').textContent=favoriteError?favoriteWords[language][3]:t(message||(selected?'selected':'ready'),{piece:selected?piece(selected).name:'',date:dateText(puzzle.date)});
  $('dateTitle').textContent=dateText(date);
  renderFavorites();
}

function renderFavorites(){
  const [title,add,remove]=favoriteWords[language];
  const current=favoriteKey(date);
  const renderKey=JSON.stringify([language,current,...favorites.map(favoriteKey)]);
  if(renderKey===favoriteRenderKey)return;
  favoriteRenderKey=renderKey;
  const saved=favorites.some(item=>favoriteKey(item)===current);
  const picker=$('favoriteDates');
  picker.setAttribute('aria-label',title);
  picker.replaceChildren(new Option(title,'',!saved,!saved),...favorites.map(item=>{
    const key=favoriteKey(item);
    return new Option(dateText(item),key,false,key===current);
  }));
  picker.disabled=favorites.length===0;
  const button=$('favoriteToggle');
  button.textContent=saved?'★':'☆';
  button.setAttribute('aria-pressed',String(saved));
  button.setAttribute('aria-label',saved?remove:add);
  button.title=saved?remove:add;
}
$('favoriteToggle').onclick=()=>{
  const current=favoriteKey(date);
  const saved=favorites.some(item=>favoriteKey(item)===current);
  const next=saved?favorites.filter(item=>favoriteKey(item)!==current):[...favorites,{...date}];
  try{localStorage.setItem(favoriteStorage,JSON.stringify(next));favorites=next;favoriteError=false;}
  catch{favoriteError=true;}
  render();
};
$('favoriteDates').onchange=()=>{
  const saved=favorites.find(item=>favoriteKey(item)===$('favoriteDates').value);
  if(!saved||favoriteKey(saved)===favoriteKey(date)){favoriteRenderKey='';renderFavorites();return;}
  date={...saved};
  $('month').value=date.m;
  $('weekday').value=date.w;
  days();clearSearch();placed=[];selected=null;preview=null;
  favoriteError=false;render();
};
function stop(){
  worker?.terminate();
  worker=null;
  if(phase==='running')phase='partial';
}
function clearSearch(){
  stopLanding();
  waitingForDrop=false;
  stop();
  phase='';solutions=[];shown=0;message='';
  showingSolution=false;
}
function setDifficulty(next){
  clearSearch();
  simple=next;
  for(const p of puzzle.pieces)p.flip=simple||p.name==='F';
  if(!simple){
    const allowed=({id,cells,grain:side})=>piece(id).flip||!(side??grainOrientation(piece(id).cells,cells)).mirrored;
    const previousCount=placed.length;
    placed=placed.filter(allowed);
    if(placed.length!==previousCount)message='returned';
    if(selected&&!piece(selected).flip&&grain.mirrored){
      shape=normalize(piece(selected).cells);
      grain={angle:0,mirrored:false};
    }
  }
  render();
}
function liftAt(x,y){
  const id=occupied().get(key(x,y));
  if(!id)return;
  clearSearch();
  const old=placed.find(p=>p.id===id);
  placed=placed.filter(p=>p.id!==id);
  selected=id;shape=normalize(old.cells);
  grain=old.grain??grainOrientation(piece(id).cells,old.cells);
  preview=[Math.min(...old.cells.map(c=>c[0])),Math.min(...old.cells.map(c=>c[1]))];
  focusCell(...preview);
  render();
}
function placeAt(x,y){
  if(selected){
    const cells=candidate(x,y);
    if(!fits(cells)){message='conflict';render();return;}
    clearSearch();
    placed.push({id:selected,cells,grain});selected=null;
    if(verify(puzzle,date,placed))message='solved';
    render();
  }else liftAt(x,y);
}
function pointerAction(event){
  if(event.button!==0||!event.detail)return null;
  if(event.shiftKey)return 'flip';
  return event.ctrlKey?'turn':null;
}
let pendingEasyAction=null;
function requestEasyMode(action){
  const dialog=$('flipConfirm');
  if(dialog.open)return;
  pendingEasyAction=action;
  dialog.returnValue='';
  dialog.showModal();
}
function transform(action){
  if(!selected)return;
  if(action==='flip'&&!piece(selected).flip){
    requestEasyMode(()=>transform('flip'));
    return;
  }
  if(drag?.active){
    const [x,y]=drag.grab;
    const maxX=Math.max(...shape.map(cell=>cell[0])), maxY=Math.max(...shape.map(cell=>cell[1]));
    drag.grab=action==='flip'?[maxX-x,y]:action==='left'?[y,maxX-x]:[maxY-y,x];
    preview=dragPreview(drag);
  }
  shape=action==='flip'?flip(shape):action==='left'?turn(turn(turn(shape))):turn(shape);
  grain=action==='flip'
    ?{angle:(360-grain.angle)%360,mirrored:!grain.mirrored}
    :{...grain,angle:(grain.angle+(action==='left'?270:90))%360};
  message='';render();
}
$('rotate').onclick=()=>transform('turn');
$('rotateLeft').onclick=()=>transform('left');
$('flip').onclick=()=>transform('flip');
$('cancelSelection').onclick=cancelSelection;
function cancelSelection(){selected=null;preview=null;message='';render();}
function pointerCell(x,y){
  const first=boardButtons.get('0,0').getBoundingClientRect();
  return [Math.floor((x-first.left)/first.width),Math.floor((y-first.top)/first.height)];
}
function dragPreview({x,y,grab}){
  return pointerCell(x,y).map((coordinate,axis)=>coordinate-grab[axis]);
}
panel.addEventListener('pointerdown',event=>{
  ignoreDragClick=false;
  if(event.button!==0||event.shiftKey||event.ctrlKey||drag)return;
  const tile=event.target.closest('.piece:enabled');
  const cell=event.target.closest('[data-cell]');
  const id=cell&&occupied().get(cell.dataset.cell);
  const original=id&&placed.find(entry=>entry.id===id);
  if(!tile&&!original)return;
  const start=[event.clientX,event.clientY];
  const cells=tile?(selected===tile.dataset.pieceId?shape:piece(tile.dataset.pieceId).cells):normalize(original.cells);
  let grab;
  if(tile){
    const svg=tile.querySelector('svg');
    const point=new DOMPoint(...start).matrixTransform(svg.getScreenCTM().inverse());
    const distance=([x,y])=>Math.hypot(x+.5-point.x,y+.5-point.y);
    grab=cells.reduce((best,c)=>distance(c)<distance(best)?c:best,cells[0]);
  }else{
    grab=cell.dataset.cell.split(',').map((value,axis)=>Number(value)-Math.min(...original.cells.map(c=>c[axis])));
  }
  drag={pointer:event.pointerId,start,grab,original,id:tile?.dataset.pieceId??id};
});
window.addEventListener('pointermove',event=>{
  if(!drag||drag.pointer!==event.pointerId)return;
  const x=event.clientX,y=event.clientY;
  if(!drag.active){
    if(Math.hypot(x-drag.start[0],y-drag.start[1])<5)return;
    drag.active=true;
    panel.setPointerCapture(event.pointerId);
    if(drag.original)liftAt(...drag.original.cells[0]);
    else{
      clearSearch();
      if(selected!==drag.id)selectTrayPiece(drag.id);
    }
  }
  Object.assign(drag,{x,y});
  preview=dragPreview(drag);
  drawModel();
  if(!drag.rendered){drag.rendered=true;render();}
});
function endDrag(event){
  if(!drag||drag.pointer!==event.pointerId)return;
  const current=drag;
  drag=null;
  if(!current.active)return;
  ignoreDragClick=true;
  const target=event.type==='pointerup'?document.elementFromPoint(event.clientX,event.clientY):null;
  const onBoard=target?.closest('#board');
  const inTray=target?.closest('.manual');
  const position=onBoard&&dragPreview({...current,x:event.clientX,y:event.clientY});
  if(position&&fits(candidate(...position))){placeAt(...position);return;}
  if(current.original&&!inTray)placed.push(current.original);
  selected=null;preview=null;
  message=onBoard?'conflict':'';
  render();
}
window.addEventListener('pointerup',endDrag);
window.addEventListener('pointercancel',endDrag);
panel.addEventListener('lostpointercapture',endDrag);
panel.addEventListener('click',event=>{
  if(!ignoreDragClick||event.detail===0)return;
  ignoreDragClick=false;
  event.stopImmediatePropagation();
},true);
function pointerTransform(event,action){
  const tile=event.target.closest('.piece:enabled');
  const cell=event.target.closest('[data-cell]');
  const point=cell?.dataset.cell.split(',').map(Number);
  const id=cell&&occupied().get(cell.dataset.cell);
  if(!drag?.active&&!tile&&!id&&!(point&&selected))return;
  event.preventDefault();
  const apply=()=>{
    if(!drag?.active){
      if(tile&&selected!==tile.dataset.pieceId)selectTrayPiece(tile.dataset.pieceId);
      if(id&&!selected)liftAt(...point);
      else if(point)preview=point;
    }
    transform(action);
  };
  if(action==='flip'&&id&&!selected&&!piece(id).flip)requestEasyMode(apply);
  else apply();
}
panel.addEventListener('wheel',event=>{
  if(event.deltaY&&!event.ctrlKey)pointerTransform(event,event.deltaY>0?'turn':'left');
},{passive:false});
panel.addEventListener('mousedown',event=>{if(event.button===1)pointerTransform(event,'flip');});
$('hardMode').onclick=()=>{if(simple)setDifficulty(false);};
$('easyMode').onclick=()=>{if(!simple)setDifficulty(true);};
$('flipConfirm').onclose=()=>{
  const action=pendingEasyAction;
  pendingEasyAction=null;
  if($('flipConfirm').returnValue==='confirm'){setDifficulty(true);action?.();}
};
const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
document.addEventListener('keydown',event=>{
  if($('flipConfirm').open||event.target.closest('dialog'))return;
  if(event.target instanceof HTMLSelectElement||event.ctrlKey||event.altKey||event.metaKey)return;
  const onBoard=$('board').contains(event.target);
  const shortcut=/^[a-z]$/i.test(event.key)?event.key.toLowerCase():event.code.slice(3).toLowerCase();
  if(directions[event.key]&&(selected||onBoard)){
    event.preventDefault();
    const [dx,dy]=directions[event.key];
    if(!onBoard){focusCell(...(preview&&boardButtons.has(key(...preview))?preview:cursor));return;}
    focusCell(cursor[0]+dx,cursor[1]+dy);
  }else if(event.key==='Delete'&&event.shiftKey&&!drag?.active){
    event.preventDefault();
    $('clear').click();
  }else if(event.key==='Delete'&&!drag?.active&&(hoveredCell||onBoard)){
    event.preventDefault();
    const id=occupied().get(key(...(hoveredCell??cursor)));
    if(id){
      clearSearch();
      placed=placed.filter(entry=>entry.id!==id);
      render();
    }
  }else if(selected&&['q','r','f'].includes(shortcut)){
    event.preventDefault();
    transform({q:'left',r:'turn',f:'flip'}[shortcut]);
  }else if(event.key==='Escape'&&selected){
    event.preventDefault();cancelSelection();
  }
});
for(const id of ['day','month','weekday'])$(id).onchange=()=>{
  date={m:+$('month').value,d:+$('day').value,w:+$('weekday').value};
  date.d=Math.min(date.d,LENGTHS[date.m-1]);
  days();
  clearSearch();placed=[];selected=null;render();
};
$('clear').onclick=()=>{clearSearch();placed=[];selected=null;render();};
$('stop').onclick=()=>{stop();if(waitingForDrop&&solutions.length)show(0,null);waitingForDrop=false;message='stopped';render();};
function show(index,timeline){
  if(!solutions[index])return;
  waitingForDrop=false;
  shown=index;placed=solutions[index].slice();selected=null;
  showingSolution=true;
  if(timeline!==null)startLanding(index===0?firstSolutionOrder(date):undefined,timeline);
  else stopLanding();
  render();
}
$('previous').onclick=()=>show(shown-1);
$('next').onclick=()=>show(shown+1);
animationToggle.onclick=()=>{
  animationEnabled=!animationEnabled;
  animationToggle.setAttribute('aria-pressed',String(animationEnabled));
  try{localStorage.setItem('calendarium:solution-animation',animationEnabled?'on':'off');}catch{}
  if(!animationEnabled){
    if(waitingForDrop&&solutions.length)show(0,null);
    waitingForDrop=false;
    stopLanding();
  }
  render();
};
$('solve').onclick=()=>{
  clearSearch();
  try{worker=new Worker('./worker.js',{type:'module'});}
  catch{message='unavailable';render();return;}
  phase='running';message='searching';
  waitingForDrop=animationEnabled;
  const active=worker;
  const fail=()=>{if(worker!==active)return;stop();message='error';render();};
  worker.onerror=fail;
  worker.onmessage=({data})=>{
    if(worker!==active)return;
    if(data.type==='solutions'){
      const first=!solutions.length;
      solutions.push(...data.batch);
      if(waitingForDrop&&data.premiere)show(data.premiere.index,data.premiere.timeline);
      else if(first&&!waitingForDrop)show(0);
      else render();
    }else if(data.type==='result'){
      stop();phase='complete';
      if(waitingForDrop&&solutions.length)show(0,null);
      waitingForDrop=false;
      message=data.result.status==='solved'?'complete':'none';
      render();
    }else if(data.type==='error')fail();
  };
  worker.postMessage({action:'solve',puzzle,date,timeout:Infinity,placements:[],animated:waitingForDrop});
  render();
};
function refreshLanguage(){
  translatePage(language);
  updateColorOptions();
  translateDashboard();
  const format=part=>new Intl.DateTimeFormat(language,{[part]:'long',timeZone:'UTC'});
  const months=format('month'), weekdays=format('weekday');
  options($('month'),Array.from({length:12},(_,i)=>months.format(new Date(Date.UTC(2024,i,1)))),date.m);
  options($('weekday'),Array.from({length:7},(_,i)=>weekdays.format(new Date(Date.UTC(2024,0,i+1)))),date.w);
  for(const option of material.options)option.textContent=t(option.value);
  for(const option of finish.options)option.textContent=t(option.value);
  for(const {x,y,label} of puzzle.board){
    if(!label)continue;
    const cell=boardButtons.get(key(x,y));
    if(language==='en'||language==='cs'){
      const size=177, left=(language==='cs'?1593:0)+x*size, top=(language==='cs'?2:0)+y*size;
      cell.innerHTML=`<svg class="printed-label" aria-hidden="true" viewBox="${left} ${top} ${size} ${size}"><image href="./calendarium-en-ch.png" width="3187" height="1066"/></svg>`;
    }else if(language==='ru'||label[0]==='d'){
      cell.innerHTML=`<svg class="printed-label" aria-hidden="true" viewBox="${237+237*x} ${238+237*y} 237 237"><image href="./calendarium-font.png" width="2607" height="3872"/></svg>`;
    }else{
      cell.innerHTML=lettering(shortLabel(label));
    }
  }
  render();
}
const languagePicker=$('language');
const dashboardWords={
  ru:['Панели','Поле','Управление','Информация','Где купить','Закрыть'],
  en:['Panels','Board','Controls','Information','Where to buy','Close'],
  cs:['Panely','Pole','Ovládání','Informace','Kde koupit','Zavřít'],
  de:['Bereiche','Spielfeld','Steuerung','Information','Bezugsquellen','Schließen'],
  fr:['Panneaux','Plateau','Commandes','Informations','Où acheter','Fermer'],
  es:['Paneles','Tablero','Controles','Información','Dónde comprar','Cerrar'],
  it:['Pannelli','Tabellone','Comandi','Informazioni','Dove acquistare','Chiudi']
};
const panels=[...document.querySelectorAll('.dashboard > [data-panel]')];
function selectPanel(panel){
  for(const item of panels)item.toggleAttribute('data-active',item===panel);
  for(const button of $('panelPicker').children)button.setAttribute('aria-pressed',String(button.dataset.target===panel.dataset.panel));
}
for(const panel of panels){
  const button=document.createElement('button');
  button.dataset.target=panel.dataset.panel;
  button.onclick=()=>selectPanel(panel);
  $('panelPicker').append(button);
}
selectPanel(panels[0]);
const purchaseCopy={
  ru:'Собрали дату на экране? Попробуйте сделать это руками. Готовую головоломку можно поставить на стол, чтобы выбранная дата оставалась перед глазами. Купить Calendarium можно здесь:',
  en:'Solved a date on screen? Try it by hand. Set the finished puzzle on your desk to keep your chosen date in view. You can buy Calendarium here:',
  cs:'Složili jste datum na obrazovce? Zkuste si ho složit vlastníma rukama. Hotový hlavolam si můžete postavit na stůl, abyste měli vybrané datum na očích. Calendarium můžete koupit zde:',
  de:'Ein Datum am Bildschirm gelegt? Probier es mit echten Puzzleteilen. Stell das fertige Puzzle auf den Schreibtisch, damit du dein gewähltes Datum im Blick hast. Calendarium kannst du hier kaufen:',
  fr:'Vous avez composé une date à l’écran ? Essayez de le faire à la main. Posez le puzzle terminé sur votre bureau pour garder la date choisie sous les yeux. Vous pouvez acheter Calendarium ici :',
  es:'¿Has compuesto una fecha en la pantalla? Intenta hacerlo con tus manos. Pon el rompecabezas terminado en tu escritorio para tener a la vista la fecha elegida. Puedes comprar Calendarium aquí:',
  it:'Hai composto una data sullo schermo? Prova a farlo con le mani. Metti il rompicapo completato sulla scrivania per tenere in vista la data che hai scelto. Puoi acquistare Calendarium qui:'
};
function translateDashboard(){
  animationToggle.textContent={"ru":"Анимация решения","en":"Solution animation","cs":"Animace řešení","de":"Lösungsanimation","fr":"Animation de la solution","es":"Animación de la solución","it":"Animazione della soluzione"}[language];
  const lightLabel={ru:'Светлая тема',en:'Light theme',cs:'Světlý motiv',de:'Helles Design',fr:'Thème clair',es:'Tema claro',it:'Tema chiaro'}[language];
  themeToggle.setAttribute('aria-label',lightLabel);
  themeToggle.title=lightLabel;
  $('pointerHelp').textContent={
    ru:'Ctrl + щелчок левой кнопкой поворачивает деталь вправо. Shift + щелчок левой кнопкой переворачивает её.',
    en:'Ctrl + left-click rotates a piece right. Shift + left-click flips it.',
    cs:'Ctrl + kliknutí levým tlačítkem otočí dílek doprava. Shift + kliknutí jej převrátí.',
    de:'Strg + Linksklick dreht ein Teil nach rechts. Umschalt + Linksklick wendet es.',
    fr:'Ctrl + clic gauche fait pivoter une pièce à droite. Maj + clic gauche la retourne.',
    es:'Ctrl + clic izquierdo gira la pieza a la derecha. Mayús + clic izquierdo la voltea.',
    it:'Ctrl + clic sinistro ruota il pezzo a destra. Maiusc + clic sinistro lo capovolge.'
  }[language];
  $('pointerHelp').textContent+=' '+{
    ru:'Перетаскивайте детали между набором и полем. Колесо поворачивает деталь влево или вправо, нажатие колеса переворачивает. Delete возвращает деталь под указателем или в фокусе в набор, Shift + Delete очищает поле.',
    en:'Drag pieces between the tray and the board. Scroll to rotate, middle-click to flip. Delete returns the hovered or focused piece to the tray. Shift + Delete clears the board.',
    cs:'Přetahujte dílky mezi zásobníkem a polem. Kolečkem otáčíte, stiskem kolečka dílek převrátíte. Delete vrátí dílek do zásobníku, Shift + Delete vyprázdní pole.',
    de:'Ziehe Teile zwischen Ablage und Spielfeld. Das Mausrad dreht, der Mittelklick wendet. Entf legt das Teil zurück, Umschalt + Entf leert das Spielfeld.',
    fr:'Faites glisser les pièces entre la réserve et le plateau. Tournez la molette pour pivoter et cliquez dessus pour retourner. Suppr remet la pièce en réserve, Maj + Suppr vide le plateau.',
    es:'Arrastra las piezas entre la bandeja y el tablero. Gira la rueda para rotar y púlsala para voltear. Supr devuelve la pieza a la bandeja y Mayús + Supr vacía el tablero.',
    it:'Trascina i pezzi tra il vassoio e il tabellone. Gira la rotella per ruotare e premila per capovolgere. Canc rimette il pezzo nel vassoio, Maiusc + Canc svuota il tabellone.'
  }[language];
  const difficultyLabels={
    ru:['Выберите уровень сложности','Сложный','Простой'],
    en:['Choose difficulty','Hard','Easy'],
    cs:['Vyberte obtížnost','Obtížná','Snadná'],
    de:['Schwierigkeit wählen','Schwierig','Einfach'],
    fr:['Choisissez la difficulté','Difficile','Facile'],
    es:['Elige la dificultad','Difícil','Fácil'],
    it:['Scegli la difficoltà','Difficile','Facile']
  };
  const [heading,hard,easy]=difficultyLabels[language];
  $('difficultyHeading').textContent=heading;
  $('hardMode').textContent=hard;
  $('easyMode').textContent=easy;
  const [nav,board,controls,,buy,close]=dashboardWords[language];
  $('panelPicker').setAttribute('aria-label',nav);
  for(const button of $('panelPicker').children){
    const panel=panels.find(p=>p.dataset.panel===button.dataset.target);
    button.textContent=({board,controls})[button.dataset.target]??panel.querySelector('h2')?.textContent??button.dataset.target;
  }
  $('buyTitle').textContent=buy;
  $('buyDescription').textContent=purchaseCopy[language];
  const [calendar,apply]=calendarWords[language];
  $('openDate').setAttribute('aria-label',calendar);
  $('openDate').title=calendar;
  $('calendarTitle').textContent=calendar;
  $('applyDate').textContent=apply;
  for(const button of document.querySelectorAll('.close-dialog'))button.textContent=close;
}
$('keyboardHelp').onclick=()=>$('keyboardDialog').showModal();
const calendarWords={
  ru:['Выбрать дату с годом','Применить'],en:['Choose a date and year','Apply'],cs:['Vybrat datum a rok','Použít'],
  de:['Datum und Jahr wählen','Übernehmen'],fr:['Choisir une date et une année','Appliquer'],
  es:['Elegir fecha y año','Aplicar'],it:['Scegli data e anno','Applica']
};
$('openDate').onclick=()=>{
  const input=$('calendarDate'), year=date.year??today.getFullYear();
  const day=Math.min(date.d,new Date(year, date.m, 0).getDate());
  input.value=[String(year).padStart(4,'0'),String(date.m).padStart(2,'0'),String(day).padStart(2,'0')].join('-');
  $('dateDialog').showModal();
  try{input.showPicker?.();}catch{}
};
$('closeDate').onclick=()=>$('dateDialog').close();
$('calendarForm').onsubmit=event=>{
  event.preventDefault();
  const value=$('calendarDate').valueAsDate;
  if(!value)return;
  date={year:value.getUTCFullYear(),m:value.getUTCMonth()+1,d:value.getUTCDate(),w:(value.getUTCDay()+6)%7+1};
  $('month').value=date.m;
  $('weekday').value=date.w;
  days();
  clearSearch();placed=[];selected=null;preview=null;
  $('dateDialog').close();
  render();
};
for(const [id,name] of Object.entries(languages))languagePicker.add(new Option(name,id,false,id===language));
languagePicker.onchange=()=>{
  language=languagePicker.value;
  try{localStorage.setItem('calendarium:language',language);}catch{}
  refreshLanguage();
};
refreshLanguage();
