import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,existsSync,unlinkSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
const out=resolve('.local/hg-console-noise-102');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-dice-release-98',out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths=readFileSync(resolve(out,'SHA256SUMS'),'utf8').trim().split('\n').map(line=>line.slice(66));
const write=(path,data)=>{
 mkdirSync(dirname(resolve(out,path)),{recursive:true});writeFileSync(resolve(out,path),data);
 if(!paths.includes(path))paths.push(path);
};
const baseline=readFileSync('.local/hg-multiple-claims-46/api-overlay/src/character-claim-service.mjs','utf8');
const baselineHash=sha(baseline);
if(baselineHash!=='066cd5da422d2590d76aa1b00de7d5890b599a132328d713d88ec816bf177c26')
 throw Error('API live module baseline changed');
let candidate=readFileSync('apps/aruba-api/src/character-claim-service.mjs','utf8');
candidate=candidate.replace('Personaggio non disponibile o già richiesto da un altro giocatore','Personaggio non disponibile');
if(!candidate.includes('hasPortrait:row.has_portrait===true'))throw Error('Candidate missing portrait presence');
write('api-overlay/src/character-claim-service.mjs',candidate);
write('console102-clone-fixture.sql',readFileSync('deploy/aruba/qa/console102-clone-fixture.sql'));
write('console102-clone-http.mjs',readFileSync('deploy/aruba/qa/console102-clone-http.mjs'));
const build='deploy/aruba/dist/vtt-pilot',prior='.local/hg-claimable-portrait-101/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='900e88861153ab58b7b07d8b66ad27ac1ff6a64bf965c4e45287401e4df314d7')
 throw Error('UI101 baseline changed');
const index=readFileSync(build+'/index.html'),fresh=sha(index);
write('vtt/index.html',index);
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(match=>match[1]);
const reachable=new Set();
while(pending.length){
 const name=pending.pop();
 if(reachable.has(name)||!available.has(name))continue;
 reachable.add(name);
 const bytes=readFileSync(build+'/assets/'+name);
 for(const match of bytes.toString().matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))
  if(available.has(match[1]))pending.push(match[1]);
 write(`vtt/assets/${name}`,bytes);
}
if(reachable.size<2)throw Error('Asset closure empty');
let rehearsal=readFileSync(resolve(out,'rehearse-dice-98.sh'),'utf8');
let release=readFileSync(resolve(out,'release-dice-98.sh'),'utf8');
const replace=(text,before,after)=>{
 if(!text.includes(before))throw Error('Release contract changed: '+before);
 return text.replace(before,()=>after);
};
for(let text of ['rehearsal','release']){
 let script=text==='rehearsal'?rehearsal:release;
 script=replace(script,'hollowgate-api:chat-realtime-91','hollowgate-api:dice-sync-98');
 for(const name of ['index','auth-http','campaign-chat-service','chat-presence','campaign-change-bus']){
  const before=sha(readFileSync(`.local/hg-chat-release-91/api-overlay/src/${name}.mjs`));
  const after=sha(readFileSync(`.local/hg-dice-release-98/api-overlay/src/${name}.mjs`));
  script=replace(script,`== ${before}`,`== ${after}`);
 }
 if(text==='rehearsal'){
  if(!script.includes('for migration in 062_vtt_dice_start_events.sql;do'))throw Error('Clone migration contract changed');
  script=script.replace(/for migration in 062_vtt_dice_start_events\.sql;do\n[\s\S]*?\ndone\n/,'');
  script=replace(script,'-dice98-$$','-console102-$$');
  script=replace(script,'logical-character-catalog-service;do',
   'logical-character-catalog-service character-claim-service;do');
  script=replace(script,'[[ $(docker exec "$API" sha256sum /app/src/logical-character-catalog-service.mjs',
   `[[ $(docker exec "$API" sha256sum /app/src/character-claim-service.mjs | cut -d' ' -f1) == ${baselineHash} ]] || { echo 'Claim service baseline changed';exit 1; }\n[[ $(docker exec "$API" sha256sum /app/src/logical-character-catalog-service.mjs`);
  script=replace(script,'docker logs "$QA" > "$EVIDENCE/api.log" 2>&1',
   `docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" < "$ROOT/console102-clone-fixture.sql" > "$EVIDENCE/portrait-fixture.log" 2>&1
docker exec -i "$QA" node --input-type=module < "$ROOT/console102-clone-http.mjs" > "$EVIDENCE/portrait-http.log" 2>&1
cat "$EVIDENCE/portrait-http.log"
docker logs "$QA" > "$EVIDENCE/api.log" 2>&1`);
  rehearsal=script;
 }else{
  script=replace(script,'OLD=cfb6f1d7cf1d04a36916cb8e7ae0212c7634753d6d23b600fcd3c596991df2d8',`OLD=${old}`);
  script=replace(script,'NEW=b2ed8ebfa0d45dd57101f38a79832c7133e3b80033f5c6b6200e26f568f7a576',`NEW=${fresh}`);
  script=replace(script,'IMAGE=hollowgate-api:dice-sync-98','IMAGE=hollowgate-api:console-noise-102');
  script=replace(script,'BASELINE=hollowgate-api:dice-sync-98-baseline','BASELINE=hollowgate-api:console-noise-102-baseline');
  script=replace(script,'BACKUP=/opt/hollowgate/backups/20261207-dice-sync-98','BACKUP=/opt/hollowgate/backups/20261207-console-noise-102');
  script=replace(script,'CANONICAL=/opt/hollowgate/releases/hg-dice-sync-98','CANONICAL=/opt/hollowgate/releases/hg-console-noise-102');
  script=replace(script,'/opt/hollowgate/releases/.dice-sync-98.','/opt/hollowgate/releases/.console-noise-102.');
  script=replace(script,'release-dice-98.sh','release-console-noise-102.sh');
  script=replace(script,'rehearse-dice-98.sh','rehearse-console-noise-102.sh');
  script=replace(script,"to_regprocedure('hollowgate_vtt.start_campaign_dice(uuid,uuid,uuid,jsonb)') IS NULL",
   "to_regprocedure('hollowgate_vtt.start_campaign_dice(uuid,uuid,uuid,jsonb)') IS NOT NULL");
  script=replace(script,'docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate < "$ROOT/062_vtt_dice_start_events.sql"\n','');
  script=replace(script,'logical-character-catalog-service;do',
   'logical-character-catalog-service character-claim-service;do');
  script=replace(script,'[[ $(docker exec "$API" sha256sum /app/src/logical-character-catalog-service.mjs',
   `[[ $(docker exec "$API" sha256sum /app/src/character-claim-service.mjs | cut -d' ' -f1) == ${baselineHash} ]] || die 'Claim service baseline changed'\n[[ $(docker exec "$API" sha256sum /app/src/logical-character-catalog-service.mjs`);
  script=script.replaceAll('DICE98','CONSOLE102').replaceAll('.dice98','.console102')
   .replaceAll('additive SQL 062 retained','no SQL changes');
  release=script;
 }
}
write('rehearse-console-noise-102.sh',rehearsal);
write('release-console-noise-102.sh',release);
for(const name of ['rehearse-dice-98.sh','release-dice-98.sh','062_vtt_dice_start_events.sql']){
 const i=paths.indexOf(name);if(i>=0)paths.splice(i,1);
 unlinkSync(resolve(out,name));
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`CONSOLE102_READY index=${fresh} api=${sha(candidate)} assets=${reachable.size}`);
