import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const out=resolve('.local/hg-branding-diagnostics-107');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const prior='.local/hg-campaign-polish-106/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='e6587e1490de9d7d7849c69399732b1a131ef0608eaf5fe756df7e1f4cfce2d1')
 throw Error('UI106 baseline changed');
const build='deploy/aruba/dist/vtt-pilot';
const index=readFileSync(build+'/index.html'),fresh=sha(index);
if(fresh===old)throw Error('No frontend change');
let script=readFileSync('.local/hg-campaign-polish-106/release-campaign-polish-106.sh','utf8')
 .replaceAll('20261207-campaign-polish-106','20261207-branding-diagnostics-107')
 .replaceAll('release-campaign-polish-106.sh','release-branding-diagnostics-107.sh')
 .replaceAll('hg-campaign-polish-106','hg-branding-diagnostics-107')
 .replaceAll('.campaign-polish-106.','.branding-diagnostics-107.')
 .replaceAll('CAMPAIGN_POLISH_106','BRANDING_DIAGNOSTICS_107')
 .replace(/^OLD=.*$/m,()=>`OLD=${old}`)
 .replace(/^NEW=.*$/m,()=>`NEW=${fresh}`);
if(!script.includes('exec bash "$CANONICAL/release-branding-diagnostics-107.sh" "$@"')
 ||!script.includes('hollowgate-api:portrait-presence-103'))throw Error('Launcher or API guard mismatch');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-branding-diagnostics-107.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-branding-diagnostics-107.sh','vtt/index.html'];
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
console.log(`BRANDING_DIAGNOSTICS_107_READY index=${fresh} newAssets=${paths.length-2}`);
