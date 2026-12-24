import {readFileSync,writeFileSync,cpSync,existsSync,unlinkSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const out=resolve('.local/hg-portrait-presence-103');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-console-noise-102',out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(line=>line.slice(66));
const old=sha(readFileSync(resolve(out,'api-overlay/src/character-claim-service.mjs')));
if(old!=='829acb8edd2d9655032ba094a4fa19025b0d45b30649d1335eae2746fe96d3a7')
 throw Error('API102 baseline module changed');
let candidate=readFileSync('apps/aruba-api/src/character-claim-service.mjs','utf8');
candidate=candidate.replace('Personaggio non disponibile o già richiesto da un altro giocatore','Personaggio non disponibile');
if(!candidate.includes('portraits.get(row.id)===true'))throw Error('Candidate missing authorized read');
writeFileSync(resolve(out,'api-overlay/src/character-claim-service.mjs'),candidate);
let release=readFileSync(resolve(out,'release-console-noise-102.sh'),'utf8');
let rehearsal=readFileSync(resolve(out,'rehearse-console-noise-102.sh'),'utf8');
const replace=(text,before,after)=>{
 if(!text.includes(before))throw Error('Release contract changed: '+before);
 return text.replace(before,()=>after);
};
for(const name of ['release','rehearsal']){
 let script=name==='release'?release:rehearsal;
 script=replace(script,'hollowgate-api:dice-sync-98','hollowgate-api:console-noise-102');
 script=replace(script,`== 066cd5da422d2590d76aa1b00de7d5890b599a132328d713d88ec816bf177c26`,`== ${old}`);
 script=script.replaceAll('CONSOLE102','PORTRAIT103').replaceAll('.console102','.portrait103')
  .replaceAll('20261207-console-noise-102','20261207-portrait-presence-103')
  .replaceAll('hg-console-noise-102','hg-portrait-presence-103')
  .replaceAll('release-console-noise-102.sh','release-portrait-presence-103.sh')
  .replaceAll('rehearse-console-noise-102.sh','rehearse-portrait-presence-103.sh')
  .replaceAll('console102-clone-fixture.sql','portrait103-clone-fixture.sql')
  .replaceAll('console102-clone-http.mjs','portrait103-clone-http.mjs');
 if(name==='release'){
  script=replace(script,'IMAGE=hollowgate-api:console-noise-102','IMAGE=hollowgate-api:portrait-presence-103');
  script=replace(script,'BASELINE=hollowgate-api:console-noise-102-baseline','BASELINE=hollowgate-api:portrait-presence-103-baseline');
  script=replace(script,'/opt/hollowgate/releases/.console-noise-102.','/opt/hollowgate/releases/.portrait-presence-103.');
  release=script;
 }else{
  script=replace(script,'-console102-$$','-portrait103-$$');
  rehearsal=script;
 }
}
const ui=sha(readFileSync(resolve(out,'vtt/index.html')));
if(ui!=='72440270af402230d2f91e46b0fe806336133efa7cab2331641b76978652a040')
 throw Error('UI102 baseline changed');
release=replace(release,'OLD=900e88861153ab58b7b07d8b66ad27ac1ff6a64bf965c4e45287401e4df314d7',`OLD=${ui}`);
release=replace(release,'NEW=72440270af402230d2f91e46b0fe806336133efa7cab2331641b76978652a040',`NEW=${ui}`);
const rename=(from,to)=>{
 const bytes=readFileSync(resolve(out,from));
 writeFileSync(resolve(out,to),bytes);
 unlinkSync(resolve(out,from));
 paths.splice(paths.indexOf(from),1,to);
};
for(const [from,to] of [['console102-clone-fixture.sql','portrait103-clone-fixture.sql'],
 ['console102-clone-http.mjs','portrait103-clone-http.mjs']])rename(from,to);
rehearsal=rehearsal.replace('CONSOLE102_CLONE_OK','PORTRAIT103_CLONE_OK');
writeFileSync(resolve(out,'portrait103-clone-http.mjs'),
 readFileSync(resolve(out,'portrait103-clone-http.mjs'),'utf8').replace('CONSOLE102_CLONE_OK','PORTRAIT103_CLONE_OK'));
for(const [from,to,data] of [
 ['release-console-noise-102.sh','release-portrait-presence-103.sh',release],
 ['rehearse-console-noise-102.sh','rehearse-portrait-presence-103.sh',rehearsal]]){
 writeFileSync(resolve(out,to),data);unlinkSync(resolve(out,from));
 paths.splice(paths.indexOf(from),1,to);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`PORTRAIT103_READY api=${sha(candidate)} ui=${ui}`);
