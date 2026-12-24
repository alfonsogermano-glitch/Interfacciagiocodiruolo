import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const out=resolve('.local/hg-dice-background-99');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const prior='.local/hg-dice-release-98/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='b2ed8ebfa0d45dd57101f38a79832c7133e3b80033f5c6b6200e26f568f7a576')
 throw Error('UI98 baseline changed');
const build='deploy/aruba/dist/vtt-pilot';
const index=readFileSync(build+'/index.html'),fresh=sha(index);
if(fresh===old)throw Error('No frontend change');
let script=readFileSync('.local/hg-chat-dots-96/release-chat-dots-96.sh','utf8')
 .replaceAll('20261207-chat-dots-96','20261207-dice-background-99')
 .replaceAll('release-chat-dots-96.sh','release-dice-background-99.sh')
 .replaceAll('hg-chat-dots-96','hg-dice-background-99')
 .replaceAll('.chat-dots-96.','.dice-background-99.')
 .replaceAll('CHAT_DOTS_96','DICE_BACKGROUND_99')
 .replaceAll('hollowgate-api:chat-realtime-91','hollowgate-api:dice-sync-98')
 .replaceAll('API baseline differs from 91','API baseline differs from 98')
 .replace(/^OLD=.*$/m,()=>`OLD=${old}`)
 .replace(/^NEW=.*$/m,()=>`NEW=${fresh}`);
if(!script.includes('exec bash "$CANONICAL/release-dice-background-99.sh" "$@"')
 ||!script.includes('hollowgate-api:dice-sync-98'))throw Error('Launcher or API guard mismatch');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-dice-background-99.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-dice-background-99.sh','vtt/index.html'];
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(match=>match[1]);
const reachable=new Set();
while(pending.length){
 const name=pending.pop();
 if(reachable.has(name)||!available.has(name))continue;
 reachable.add(name);
 const source=readFileSync(build+'/assets/'+name,'utf8');
 for(const match of source.matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))
  if(available.has(match[1]))pending.push(match[1]);
}
if(!reachable.size)throw Error('Empty asset closure');
for(const name of [...reachable].sort()){
 const bytes=readFileSync(build+'/assets/'+name);
 if(existsSync(prior+'/assets/'+name)){
  if(sha(bytes)!==sha(readFileSync(prior+'/assets/'+name)))throw Error('Asset hash collision: '+name);
  continue;
 }
 writeFileSync(resolve(out,'vtt/assets',name),bytes);
 paths.push('vtt/assets/'+name);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`DICE_BACKGROUND_99_READY index=${fresh} newAssets=${paths.length-2}`);
