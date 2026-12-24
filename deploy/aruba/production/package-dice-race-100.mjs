import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const out=resolve('.local/hg-dice-race-100');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const prior='.local/hg-dice-background-99/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='31e378fdf4c47446f40da8bc90b89635de45de2dd876dd4ed3183bd7dbae68b4')
 throw Error('UI99 baseline changed');
const build='deploy/aruba/dist/vtt-pilot';
const index=readFileSync(build+'/index.html'),fresh=sha(index);
if(fresh===old)throw Error('No frontend change');
let script=readFileSync('.local/hg-dice-background-99/release-dice-background-99.sh','utf8')
 .replaceAll('20261207-dice-background-99','20261207-dice-race-100')
 .replaceAll('release-dice-background-99.sh','release-dice-race-100.sh')
 .replaceAll('hg-dice-background-99','hg-dice-race-100')
 .replaceAll('.dice-background-99.','.dice-race-100.')
 .replaceAll('DICE_BACKGROUND_99','DICE_RACE_100')
 .replace(/^OLD=.*$/m,()=>`OLD=${old}`)
 .replace(/^NEW=.*$/m,()=>`NEW=${fresh}`);
if(!script.includes('exec bash "$CANONICAL/release-dice-race-100.sh" "$@"')
 ||!script.includes('hollowgate-api:dice-sync-98'))throw Error('Launcher or API guard mismatch');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-dice-race-100.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-dice-race-100.sh','vtt/index.html'];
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
console.log(`DICE_RACE_100_READY index=${fresh} newAssets=${paths.length-2}`);
