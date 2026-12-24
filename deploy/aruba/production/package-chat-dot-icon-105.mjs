import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const out=resolve('.local/hg-chat-dot-icon-105');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const prior='.local/hg-portrait-presence-103/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='72440270af402230d2f91e46b0fe806336133efa7cab2331641b76978652a040')
 throw Error('UI102 baseline changed');
const build='deploy/aruba/dist/vtt-pilot';
const index=readFileSync(build+'/index.html'),fresh=sha(index);
if(fresh===old)throw Error('No frontend change');
let script=readFileSync('.local/hg-claimable-portrait-101/release-claimable-portrait-101.sh','utf8')
 .replaceAll('20261207-claimable-portrait-101','20261207-chat-dot-icon-105')
 .replaceAll('release-claimable-portrait-101.sh','release-chat-dot-icon-105.sh')
 .replaceAll('hg-claimable-portrait-101','hg-chat-dot-icon-105')
 .replaceAll('.claimable-portrait-101.','.chat-dot-icon-105.')
 .replaceAll('CLAIMABLE_PORTRAIT_101','CHAT_DOT_ICON_105')
 .replaceAll('hollowgate-api:dice-sync-98','hollowgate-api:portrait-presence-103')
 .replaceAll('API baseline differs from 98','API baseline differs from 103')
 .replace(/^OLD=.*$/m,()=>`OLD=${old}`)
 .replace(/^NEW=.*$/m,()=>`NEW=${fresh}`);
if(!script.includes('exec bash "$CANONICAL/release-chat-dot-icon-105.sh" "$@"')
 ||!script.includes('hollowgate-api:portrait-presence-103'))throw Error('Launcher or API guard mismatch');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-chat-dot-icon-105.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-chat-dot-icon-105.sh','vtt/index.html'];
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
console.log(`CHAT_DOT_ICON_105_READY index=${fresh} newAssets=${paths.length-2}`);
