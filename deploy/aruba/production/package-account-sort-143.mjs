import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-account-sort-143');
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
// Deployed account-settings 142 index, verified in the release.
const old='3fd5fb8339e5ef3d85c0a020d63286724111a363c7587df80d4e19248fd4e89d';
const build='deploy/aruba/dist/vtt-pilot';
const index=readFileSync(build+'/index.html');
const fresh=sha(index);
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
const template=readFileSync('deploy/aruba/production/account-sort-143/release-account-sort-143.sh','utf8');
if(!template.includes('@OLD@')||!template.includes('@NEW@'))throw Error('Release template placeholders missing');
write('release-account-sort-143.sh',template.replaceAll('@OLD@',old).replaceAll('@NEW@',fresh));
writeFileSync(resolve(out,'SHA256SUMS'),
 paths.sort().map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`ACCOUNT_SORT_143_READY old=${old} new=${fresh} assets=${seen.size}`);
