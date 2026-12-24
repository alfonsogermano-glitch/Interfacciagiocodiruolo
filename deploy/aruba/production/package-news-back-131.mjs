import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-news-back-131');
if(existsSync(out))throw Error('Immutable release exists');
mkdirSync(out,{recursive:true});
const files=['release-news-icon-129.sh','news-public-page.html'];
for(const name of files)writeFileSync(resolve(out,name),readFileSync('deploy/aruba/production/'+name));
let s=readFileSync(resolve(out,'release-news-icon-129.sh'),'utf8')
 .replaceAll('20261209-news-icon-129','20261209-news-back-131')
 .replaceAll('NEWS_ICON_129','NEWS_BACK_131');
writeFileSync(resolve(out,'release-news-back-131.sh'),s);
writeFileSync(resolve(out,'SHA256SUMS'),['news-public-page.html','release-news-back-131.sh'].sort().map(name=>
 `${createHash('sha256').update(readFileSync(resolve(out,name))).digest('hex')}  ${name}\n`).join(''));
console.log('NEWS_BACK_131_READY');
