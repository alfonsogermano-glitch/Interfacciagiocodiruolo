import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const source=resolve('.local/hg-account-block-148-rehearsal');
const out=resolve('.local/hg-account-block-148');
if(!existsSync(source)||existsSync(out))throw Error('Missing rehearsal or immutable release exists');
mkdirSync(out,{recursive:true});
const sha=data=>createHash('sha256').update(data).digest('hex');
const paths=[];
function write(name,data){
 const target=resolve(out,name);
 mkdirSync(dirname(target),{recursive:true});
 writeFileSync(target,data);paths.push(name);
}
function copyTree(path){
 for(const entry of readdirSync(resolve(source,path))){
  const sub=path?path+'/'+entry:entry;
  if(statSync(resolve(source,sub)).isDirectory())copyTree(sub);
  else if(sub!=='SHA256SUMS'&&sub!=='auth-ui/index.trial.html')
   write(sub,readFileSync(resolve(source,sub)));
 }
}
copyTree('');
write('auth-ui/index.trial.html',readFileSync('apps/aruba-auth-web/index.trial.html'));
write('BASELINE',readFileSync('deploy/aruba/production/account-block-148/BASELINE'));
let release=readFileSync('deploy/aruba/production/account-block-148/release.sh','utf8');
for(const [marker,file] of [
 ['@NEW@','vtt/index.html'],['@NEW_AUTH@','auth-ui/app.mjs'],
 ['@NEW_AUTH_HTML@','auth-ui/index.trial.html'],
])release=release.replaceAll(marker,sha(readFileSync(resolve(out,file))));
if(release.includes('@NEW'))throw Error('Unresolved hash placeholder');
write('release.sh',release);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`ACCOUNT_BLOCK_148_READY index=${sha(readFileSync(resolve(out,'vtt/index.html')))} assets=${readdirSync(resolve(out,'vtt/assets')).length}`);
