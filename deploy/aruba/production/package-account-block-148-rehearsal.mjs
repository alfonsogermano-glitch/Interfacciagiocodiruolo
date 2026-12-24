// Immutable candidate rehearsal bundle. Does not publish to production.
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-account-block-148-rehearsal');
if(existsSync(out))throw Error('Immutable rehearsal already exists');
mkdirSync(out,{recursive:true});
const sha=data=>createHash('sha256').update(data).digest('hex');
const paths=[];
function write(name,data){
 const path=resolve(out,name);
 mkdirSync(dirname(path),{recursive:true});
 writeFileSync(path,data);paths.push(name);
}
for(const name of readdirSync('apps/aruba-api/src').filter(name=>name.endsWith('.mjs')))
 write('api-overlay/src/'+name,readFileSync('apps/aruba-api/src/'+name));
for(const name of [
 'account-admin-service.test.mjs','account-profile-service.test.mjs','login-service.test.mjs',
 'oauth-service.test.mjs','account-admin-http.test.mjs',
])write('api-overlay/test/'+name,readFileSync('apps/aruba-api/test/'+name));
write('api-overlay/Dockerfile',`ARG HG_BASE_IMAGE
FROM \${HG_BASE_IMAGE}
COPY --chmod=0644 src/ /app/src/
COPY --chmod=0755 test/ /app/test/
`);
write('077_account_block.sql',readFileSync('deploy/aruba/sql/077_account_block.sql'));
write('fixture.sql',readFileSync('deploy/aruba/production/account-block-148/fixture.sql'));
write('clone-http.mjs',readFileSync('deploy/aruba/production/account-block-148/clone-http.mjs'));
write('rehearse.sh',readFileSync('deploy/aruba/production/account-block-148/rehearse.sh'));
write('auth-ui/app.mjs',readFileSync('apps/aruba-auth-web/app.mjs'));
write('auth-ui/index.trial.html',readFileSync('apps/aruba-auth-web/index.trial.html'));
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
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`ACCOUNT_BLOCK_148_REHEARSAL_READY index=${sha(index)} assets=${seen.size} api=${readdirSync('apps/aruba-api/src').filter(name=>name.endsWith('.mjs')).length}`);
