import {readFileSync,writeFileSync,cpSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-account-settings-142');
if(existsSync(out))throw Error('Immutable release exists');
mkdirSync(out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths=[];
const write=(name,bytes)=>{
 const target=resolve(out,name);
 mkdirSync(dirname(target),{recursive:true});
 writeFileSync(target,bytes);
 paths.push(name);
};
// API overlay: whole modules, so no partially patched source reaches production.
for(const name of ['index','auth-http','account-admin-service','account-profile-service'])
 write(`api-overlay/src/${name}.mjs`,readFileSync(`apps/aruba-api/src/${name}.mjs`));
for(const name of ['account-admin-service.test','account-profile-service.test'])
 write(`api-overlay/test/${name}.mjs`,readFileSync(`apps/aruba-api/test/${name}.mjs`));
write('api-overlay/Dockerfile',`ARG HG_BASE_IMAGE\nFROM \${HG_BASE_IMAGE}\nCOPY --chmod=0644 src/ /app/src/\nCOPY --chmod=0755 test/ /app/test/\n`);
for(const name of ['073_account_settings_admin.sql','074_account_profile.sql'])
 write(name,readFileSync(`deploy/aruba/sql/${name}`));
for(const name of ['release-account-settings-142.sh','rehearse-account-settings-142.sh','account142-fixture.sql','account142-http.mjs'])
 write(name,readFileSync(`deploy/aruba/production/account-settings-142/${name}`));

// Only the index and the transitive assets it references; unchanged hashed
// assets already on the server are not replaced.
const build='deploy/aruba/dist/vtt-pilot';
const index=readFileSync(build+'/index.html');
write('vtt/index.html',index);
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(m=>m[1]);
const seen=new Set();
while(pending.length){
 const name=pending.pop();
 if(seen.has(name)||!available.has(name))continue;
 seen.add(name);
 const bytes=readFileSync(build+'/assets/'+name);
 write('vtt/assets/'+name,bytes);
 for(const m of bytes.toString().matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))
  if(available.has(m[1]))pending.push(m[1]);
}

// Hashes observed inside the live API container before this release.
write('BASELINE',[
 'ab6f0f850ac86115c31111a947f7cf8e2bdcb56f7c28a74d924983d7dab0489d index.mjs',
 'aa8d0a8751170a7bc0a5fe6573d2d8b2ed643ff9fdf1670cca9c48a929142f7c auth-http.mjs',
].join('\n')+'\n');
const fresh=sha(index);
const releasePath=resolve(out,'release-account-settings-142.sh');
const release=readFileSync(releasePath,'utf8');
if(!release.includes('@NEW@'))throw Error('Release template placeholder missing');
writeFileSync(releasePath,release.replaceAll('@NEW@',fresh));
writeFileSync(resolve(out,'SHA256SUMS'),
 paths.sort().map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`ACCOUNT_SETTINGS_142_READY index=${fresh} assets=${seen.size}`);
