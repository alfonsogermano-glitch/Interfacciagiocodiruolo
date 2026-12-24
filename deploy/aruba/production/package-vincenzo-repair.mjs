import {readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,basename} from 'node:path';

const out=resolve('.local/hg-vincenzo-repair-v2');
if(existsSync(out))throw Error('Repair bundle already exists');
const files=[
 'deploy/aruba/production/repair-vincenzo-incident.sh',
 'deploy/aruba/sql/repair_vincenzo_20261204.sql',
];
mkdirSync(out,{recursive:true});
for(const file of files)copyFileSync(file,resolve(out,basename(file)));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
writeFileSync(resolve(out,'SHA256SUMS'),files.map(file=>{
 const name=basename(file);
 return `${sha(readFileSync(resolve(out,name)))}  ${name}\n`;
}).join(''));
console.log(`VINCENZO_REPAIR_BUNDLE_READY ${sha(readFileSync(resolve(out,'SHA256SUMS')))}`);
