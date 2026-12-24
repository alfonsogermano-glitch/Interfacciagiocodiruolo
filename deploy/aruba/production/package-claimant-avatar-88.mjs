import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
const out=resolve('.local/hg-claimant-avatar-88');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const prior='.local/hg-claimed-release-87/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='06dc6a4de0a90737e8ae9c68a5a5d87a3dd7de88423830e3704c12492ce2e895')
 throw Error('UI87 baseline changed');
const build='deploy/aruba/dist/vtt-pilot';
const index=readFileSync(build+'/index.html'),fresh=sha(index);
let script=readFileSync('.local/hg-liam-presence-ui-84/release-liam-presence-ui-84.sh','utf8')
 .replaceAll('20261204-liam-presence-ui-84','20261206-claimant-avatar-88')
 .replaceAll('liam-presence-ui-84','claimant-avatar-88')
 .replaceAll('LIAM_PRESENCE_UI_84','CLAIMANT_AVATAR_88')
 .replace(/^OLD=.*$/m,()=>`OLD=${old}`)
 .replace(/^NEW=.*$/m,()=>`NEW=${fresh}`)
 .replaceAll('hollowgate-api:campaign-delete-64','hollowgate-api:claimed-87')
 .replaceAll('API baseline differs from 64','API baseline differs from 87');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-claimant-avatar-88.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-claimant-avatar-88.sh','vtt/index.html'];
for(const name of readdirSync(build+'/assets')){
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
console.log(`CLAIMANT_AVATAR_88_READY index=${fresh} newAssets=${paths.length-2}`);
