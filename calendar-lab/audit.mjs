import {PRESETS} from './dist/presets.js';
import {prepare,solve,allDates,verify} from './dist/core.js';
import {writeFile} from 'node:fs/promises';
const reports=[];
for(const puzzle of PRESETS){const prep=prepare(puzzle),dates=allDates(),report=[];for(const date of dates){const r=solve(prep,date,{timeout:10000});if(r.status==='solved'&&!verify(puzzle,date,r.placements))throw Error('Invalid solution');report.push({date,status:r.status,ms:r.ms,nodes:r.nodes});if(report.length%200===0)console.log(puzzle.name,report.length,'/',dates.length);}reports.push({name:puzzle.name,solved:report.filter(r=>r.status==='solved').length,impossible:report.filter(r=>r.status==='impossible').length,timeout:report.filter(r=>r.status==='timeout').length,report});console.log(puzzle.name,JSON.stringify({...reports.at(-1),report:undefined}));await writeFile(new URL('./audit-results.json',import.meta.url),JSON.stringify(reports,null,2));}
