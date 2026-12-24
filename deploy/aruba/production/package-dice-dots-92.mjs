import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const out=resolve('.local/hg-dice-dots-93');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const prior='.local/hg-chat-release-91/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='4ca9ccd5bee6a6e0178e25e32a5ed1375dd310488ec9d052d7988ac094d5428a')
 throw Error('UI91 baseline changed');
const build='deploy/aruba/dist/vtt-pilot';
const index=readFileSync(build+'/index.html'),fresh=sha(index);
let script=readFileSync('.local/hg-claimant-tooltip-90/release-claimant-tooltip-90.sh','utf8')
 .replaceAll('20261206-claimant-tooltip-90','20261207-dice-dots-93')
 .replaceAll('claimant-tooltip-90','dice-dots-93')
 .replaceAll('CLAIMANT_TOOLTIP_90','DICE_DOTS_93')
 .replace(/^OLD=.*$/m,()=>`OLD=${old}`)
 .replace(/^NEW=.*$/m,()=>`NEW=${fresh}`)
 .replaceAll('hollowgate-api:claimed-87','hollowgate-api:chat-realtime-91')
 .replaceAll('API baseline differs from 87','API baseline differs from 91');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-dice-dots-93.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-dice-dots-93.sh','vtt/index.html'];
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(match=>match[1]);
const reachable=new Set();
while(pending.length){
 const name=pending.pop();
 if(reachable.has(name)||!available.has(name))continue;
 reachable.add(name);
 const source=readFileSync(build+'/assets/'+name,'utf8');
 for(const match of source.matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g)){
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
console.log(`DICE_DOTS_92_READY index=${fresh} newAssets=${paths.length-2}`);
