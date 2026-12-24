import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-account-user-overview-146');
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
write('076_account_user_overview.sql',readFileSync('deploy/aruba/sql/076_account_user_overview.sql'));
for(const name of ['release-account-user-overview-146.sh','rehearse-account-user-overview-146.sh','account146-fixture.sql','account146-http.mjs'])
 write(name,readFileSync(`deploy/aruba/production/account-user-overview-146/${name}`));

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
 '483ed92a8ea26a85947eeccfcd104f7115dcb34aa42da7d634a8407a303d0fad auth-http.mjs',
 '393550b9b87d491e3b174619437b8ebbef37804fc6b6d2a4f70112d1dc7ab9d1 account-admin-service.mjs',
 '76c77ab1e668b1e048a07774eb1bab5288a0497a5080aa6033bf5a6a07a28bb1 account-profile-service.mjs',
].join('\n')+'\n');
const fresh=sha(index);
const releasePath=resolve(out,'release-account-user-overview-146.sh');
const release=readFileSync(releasePath,'utf8');
if(!release.includes('@NEW@'))throw Error('Release template placeholder missing');
writeFileSync(releasePath,release.replaceAll('@NEW@',fresh));
writeFileSync(resolve(out,'SHA256SUMS'),
 paths.sort().map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`ACCOUNT_USER_OVERVIEW_146_READY index=${fresh} assets=${seen.size}`);
