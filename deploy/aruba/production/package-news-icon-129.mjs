import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-news-icon-129');
if(existsSync(out))throw Error('Immutable release exists');
mkdirSync(out,{recursive:true});
const files=['release-news-icon-129.sh','news-public-page.html'];
for(const f of files)writeFileSync(resolve(out,f),readFileSync('deploy/aruba/production/'+f));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort().map(f=>
 `${createHash('sha256').update(readFileSync(resolve(out,f))).digest('hex')}  ${f}\n`).join(''));
console.log('NEWS_ICON_129_READY');
