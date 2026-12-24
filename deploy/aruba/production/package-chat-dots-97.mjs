import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const out=resolve('.local/hg-chat-dots-97');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const prior='.local/hg-chat-dots-96/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='d7bc22e89594cd30e5d23f0f29bf9d954abb704602df905e2623e855e5ae011a')
 throw Error('UI96 baseline changed');
const build='deploy/aruba/dist/vtt-pilot';
const index=readFileSync(build+'/index.html'),fresh=sha(index);
if(fresh===old)throw Error('No frontend change');
let script=readFileSync('.local/hg-chat-dots-96/release-chat-dots-96.sh','utf8')
 .replaceAll('20261207-chat-dots-96','20261207-chat-dots-97')
 .replaceAll('release-chat-dots-96.sh','release-chat-dots-97.sh')
 .replaceAll('hg-chat-dots-96','hg-chat-dots-97')
 .replaceAll('.chat-dots-96.','.chat-dots-97.')
 .replaceAll('CHAT_DOTS_96','CHAT_DOTS_97')
 .replace(/^OLD=.*$/m,()=>`OLD=${old}`)
 .replace(/^NEW=.*$/m,()=>`NEW=${fresh}`);
if(!script.includes('hollowgate-api:chat-realtime-91'))throw Error('API baseline guard missing');
if(/96|dice-dots/.test(script.replace(/[0-9a-f]{64}/g,'')))throw Error('Stale release identifier');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-chat-dots-97.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-chat-dots-97.sh','vtt/index.html'];
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(match=>match[1]);
const reachable=new Set();
while(pending.length){
 const name=pending.pop();
 if(reachable.has(name)||!available.has(name))continue;
 reachable.add(name);
 const source=readFileSync(build+'/assets/'+name,'utf8');
 for(const match of source.matchAll(/(?:^|["'`\/])([\w.-]+\.(?:js|css))/g)){
  if(available.has(match[1]))pending.push(match[1]);
 }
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
console.log(`CHAT_DOTS_97_READY index=${fresh} newAssets=${paths.length-2}`);
