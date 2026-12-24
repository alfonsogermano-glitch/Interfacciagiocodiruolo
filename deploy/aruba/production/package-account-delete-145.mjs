import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-account-delete-145');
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
for(const name of ['index','auth-http','account-admin-service','account-profile-service'])
 write(`api-overlay/src/${name}.mjs`,readFileSync(`apps/aruba-api/src/${name}.mjs`));
for(const name of ['account-admin-service.test','account-profile-service.test'])
 write(`api-overlay/test/${name}.mjs`,readFileSync(`apps/aruba-api/test/${name}.mjs`));
write('api-overlay/Dockerfile',`ARG HG_BASE_IMAGE\nFROM \${HG_BASE_IMAGE}\nCOPY --chmod=0644 src/ /app/src/\nCOPY --chmod=0755 test/ /app/test/\n`);
write('075_account_delete.sql',readFileSync('deploy/aruba/sql/075_account_delete.sql'));
for(const name of ['release-account-delete-145.sh','rehearse-account-delete-145.sh','account145-fixture.sql','account145-http.mjs'])
 write(name,readFileSync(`deploy/aruba/production/account-delete-145/${name}`));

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

write('BASELINE',[
 '6e30fea2356c6414b95a515f27a751f0fb5cb88ef1b9df2eff35e254f9d2107b index.mjs',
 'b191f0b591f5fc08ffd5e81cfb90a12d26a878dd58593da48e3d4f75ea39140b auth-http.mjs',
 '4072db92d501c508e1ab4b102eeaff4f89787fef46e95ea75d6ec6654a34ec6b account-admin-service.mjs',
 '76c77ab1e668b1e048a07774eb1bab5288a0497a5080aa6033bf5a6a07a28bb1 account-profile-service.mjs',
].join('\n')+'\n');
const fresh=sha(index);
const releasePath=resolve(out,'release-account-delete-145.sh');
const release=readFileSync(releasePath,'utf8');
if(!release.includes('@NEW@'))throw Error('Release template placeholder missing');
writeFileSync(releasePath,release.replaceAll('@NEW@',fresh));
writeFileSync(resolve(out,'SHA256SUMS'),
 paths.sort().map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`ACCOUNT_DELETE_145_READY index=${fresh} assets=${seen.size}`);
