import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const out=resolve('.local/hg-claimable-portrait-101');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const prior='.local/hg-dice-race-100/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='232d4b32c16856d7b7925fb0edba1ecfee1363ec5a3a495b2da13d61fdd96659')
 throw Error('UI100 baseline changed');
const build='deploy/aruba/dist/vtt-pilot';
const index=readFileSync(build+'/index.html'),fresh=sha(index);
if(fresh===old)throw Error('No frontend change');
let script=readFileSync('.local/hg-dice-race-100/release-dice-race-100.sh','utf8')
 .replaceAll('20261207-dice-race-100','20261207-claimable-portrait-101')
 .replaceAll('release-dice-race-100.sh','release-claimable-portrait-101.sh')
 .replaceAll('hg-dice-race-100','hg-claimable-portrait-101')
 .replaceAll('.dice-race-100.','.claimable-portrait-101.')
 .replaceAll('DICE_RACE_100','CLAIMABLE_PORTRAIT_101')
 .replace(/^OLD=.*$/m,()=>`OLD=${old}`)
 .replace(/^NEW=.*$/m,()=>`NEW=${fresh}`);
if(!script.includes('exec bash "$CANONICAL/release-claimable-portrait-101.sh" "$@"')
 ||!script.includes('hollowgate-api:dice-sync-98'))throw Error('Launcher or API guard mismatch');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-claimable-portrait-101.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-claimable-portrait-101.sh','vtt/index.html'];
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
console.log(`CLAIMABLE_PORTRAIT_101_READY index=${fresh} newAssets=${paths.length-2}`);
