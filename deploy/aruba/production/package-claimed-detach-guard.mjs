import {readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync} from 'node:fs';
import {resolve,basename} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-claimed-detach-guard');
if(existsSync(out))throw Error('Guard bundle already exists');
const files=[
 'deploy/aruba/production/apply-claimed-detach-guard.sh',
 'deploy/aruba/sql/055_vtt_claimed_detach_membership_guard.sql',
];
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
mkdirSync(out,{recursive:true});
for(const file of files)copyFileSync(file,resolve(out,basename(file)));
writeFileSync(resolve(out,'SHA256SUMS'),files.map(file=>{
 const name=basename(file);
 return `${sha(readFileSync(resolve(out,name)))}  ${name}\n`;
}).join(''));
console.log(`CLAIMED_DETACH_GUARD_BUNDLE_READY ${sha(readFileSync(resolve(out,'SHA256SUMS')))}`);
