import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const out=resolve('.local/hg-campaign-polish-106');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const prior='.local/hg-chat-dot-icon-105/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='d16717aebcd77f88ae21408df790c5cd937fada3ecb8ec0c4fdce38c7940b817')
 throw Error('UI105 baseline changed');
const build='deploy/aruba/dist/vtt-pilot';
const index=readFileSync(build+'/index.html'),fresh=sha(index);
if(fresh===old)throw Error('No frontend change');
let script=readFileSync('.local/hg-chat-dot-icon-105/release-chat-dot-icon-105.sh','utf8')
 .replaceAll('20261207-chat-dot-icon-105','20261207-campaign-polish-106')
 .replaceAll('release-chat-dot-icon-105.sh','release-campaign-polish-106.sh')
 .replaceAll('hg-chat-dot-icon-105','hg-campaign-polish-106')
 .replaceAll('.chat-dot-icon-105.','.campaign-polish-106.')
 .replaceAll('CHAT_DOT_ICON_105','CAMPAIGN_POLISH_106')
 .replace(/^OLD=.*$/m,()=>`OLD=${old}`)
 .replace(/^NEW=.*$/m,()=>`NEW=${fresh}`);
if(!script.includes('exec bash "$CANONICAL/release-campaign-polish-106.sh" "$@"')
 ||!script.includes('hollowgate-api:portrait-presence-103'))throw Error('Launcher or API guard mismatch');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-campaign-polish-106.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-campaign-polish-106.sh','vtt/index.html'];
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
console.log(`CAMPAIGN_POLISH_106_READY index=${fresh} newAssets=${paths.length-2}`);
