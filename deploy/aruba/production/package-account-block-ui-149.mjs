import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-account-block-ui-149');
if(existsSync(out))throw Error('Immutable release exists');
mkdirSync(out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths=[];
function write(name,bytes){
 const target=resolve(out,name);
 mkdirSync(dirname(target),{recursive:true});
 writeFileSync(target,bytes);paths.push(name);
}
const build='deploy/aruba/dist/vtt-pilot';
const index=readFileSync(build+'/index.html');
write('vtt/index.html',index);
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(match=>match[1]);
const seen=new Set();
while(pending.length){
 const name=pending.pop();
 if(seen.has(name)||!available.has(name))continue;
 seen.add(name);
 const bytes=readFileSync(build+'/assets/'+name);
 write('vtt/assets/'+name,bytes);
 for(const match of bytes.toString().matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))
  if(available.has(match[1]))pending.push(match[1]);
}
write('auth-ui/app.mjs',readFileSync('apps/aruba-auth-web/app.mjs'));
write('auth-ui/index.trial.html',readFileSync('apps/aruba-auth-web/index.trial.html'));
let template=readFileSync('deploy/aruba/production/account-block-ui-149/release.sh','utf8');
for(const [marker,file] of [
 ['@NEW_INDEX@','vtt/index.html'],
 ['@NEW_AUTH@','auth-ui/app.mjs'],
 ['@NEW_HTML@','auth-ui/index.trial.html'],
])template=template.replaceAll(marker,sha(readFileSync(resolve(out,file))));
if(template.includes('@NEW_'))throw Error('Unresolved placeholder');
write('release.sh',template);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`ACCOUNT_BLOCK_UI_149_READY index=${sha(index)} assets=${seen.size}`);
