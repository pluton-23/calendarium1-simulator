import {normalize} from './core.js';
const colors=['#d47945','#55a89e','#8375bc','#d3a83e','#6693c4','#c9718b','#92a655','#bb885d','#5fadae','#9b82a4'];
function preset(id,name,rows,map,names,flips,date){const board=[];rows.forEach((row,y)=>row.split(' ').forEach((label,x)=>{if(label!=='#')board.push({x,y,label:label==='_'?'':label});}));const groups={};map.forEach((row,y)=>row.split(' ').forEach((id,x)=>{if(id!=='.'&&id!=='#')(groups[id]??=[]).push([x,y]);}));const pieces=Object.entries(groups).map(([id,cells],i)=>({id,name:names?.[id]||id,cells:normalize(cells),flip:flips==='all'||flips.includes(id),color:colors[i%colors.length]}));return {id,name,width:Math.max(...rows.map(r=>r.split(' ').length)),height:rows.length,board,pieces,date,sample:Object.entries(groups).map(([id,cells])=>({id,cells}))};}
export const PRESETS=[
preset('simple','Простой',[
'm1 m2 m3 m4 m5 m6 #','m7 m8 m9 m10 m11 m12 #','d1 d2 d3 d4 d5 d6 d7','d8 d9 d10 d11 d12 d13 d14','d15 d16 d17 d18 d19 d20 d21','d22 d23 d24 d25 d26 d27 d28','d29 d30 d31 w7 w1 w2 w3','# # # # w4 w5 w6'],[
'A B . B C C #','A B B B C D #','A A A C C D D','E F F F F . D','E F G H I I I','E G G H H I J','E G G . H I J','# # # # H J J'],{A:'V',B:'U',C:'N',D:'Z₄',E:'I₄',F:'L',G:'P',H:'N′',I:'T',J:'L₄'},'all',{m:3,d:13,w:7}),
preset('moscow','Московский',[
'm1 m2 m3 m4 d1 d2 d3 d4 w1 w2','m5 m6 d5 d6 d7 d8 d9 d10 d11 w3','d12 d13 d14 d15 d16 d17 d18 d19 d20 w4','m7 m8 d21 d22 d23 d24 d25 d26 d27 w5','m9 m10 m11 m12 d28 d29 d30 d31 w7 w6'],[
'A A A . B C C C C C','A D A A B F C G G .','. D D D B F F G G G','E D E D B F F F H H','E E E E B B H H H H'],null,'all',{m:4,d:12,w:3}),
preset('pluton','Pluton',[
'm1 m2 m3 m4 d1 d2 d3 w1 w2','m5 d4 d5 d6 d7 d8 d9 w3 _','m6 d10 d11 d12 d13 d31 d15 w4 _','m7 d16 d17 d18 d19 d20 d21 w5 w6','m8 d22 d23 d24 d25 d26 d27 _ w7','m9 m10 m11 m12 d28 d29 d30 d14 #'],[
'A B B B B B D E .','A A A C C C D E E','A F F G G C D D E','H H F G G C D J E','. H F F G I . J J','H H I I I I J J #'],{A:'T',B:'I',C:'V',D:'Y',E:'N',F:'Z',G:'P',H:'U',I:'L',J:'F'},['J'],{m:8,d:27,w:2})];
export {colors};
