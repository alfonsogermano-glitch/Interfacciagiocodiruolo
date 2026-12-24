import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-news-public-127');
if(existsSync(out))throw Error('Immutable release exists');
mkdirSync(out,{recursive:true});
const files=['release-news-public-127.sh','news-public-page.html'];
for(const name of files)writeFileSync(resolve(out,name),readFileSync('deploy/aruba/production/'+name));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort().map(name=>
 `${createHash('sha256').update(readFileSync(resolve(out,name))).digest('hex')}  ${name}\n`).join(''));
console.log('NEWS_PUBLIC_127_READY');
