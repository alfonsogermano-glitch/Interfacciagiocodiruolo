import {readFileSync,writeFileSync,mkdirSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-campaign-categories-117');
if(existsSync(out))throw Error('Immutable UI release exists');
const sha=x=>createHash('sha256').update(x).digest('hex');
const prior='.local/hg-campaign-spacing-116/vtt';
const old=sha(readFileSync(prior+'/index.html'));
if(old!=='fc579ed4cea76565d9839f2abef839527b4046c857018d87efe43bdcb36f5b94')
 throw Error('UI116 baseline changed');
const build='deploy/aruba/dist/vtt-pilot',index=readFileSync(build+'/index.html'),fresh=sha(index);
if(fresh===old)throw Error('No frontend change');
let script=readFileSync('.local/hg-campaign-spacing-116/release-campaign-spacing-116.sh','utf8');
script=script.replaceAll('20261208-campaign-spacing-116','20261208-campaign-categories-117')
 .replaceAll('hg-campaign-spacing-116','hg-campaign-categories-117')
 .replaceAll('.campaign-spacing-116.','.campaign-categories-117.')
 .replaceAll('release-campaign-spacing-116.sh','release-campaign-categories-117.sh')
 .replaceAll('CAMPAIGN_SPACING_116','CAMPAIGN_CATEGORIES_117');
script=script.replace(/^OLD=.*$/m,`OLD=${old}`).replace(/^NEW=.*$/m,`NEW=${fresh}`);
if(!script.includes('exec bash "$CANONICAL/release-campaign-categories-117.sh" "$@"'))throw Error('Canonical launcher mismatch');
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
writeFileSync(resolve(out,'release-campaign-categories-117.sh'),script);
writeFileSync(resolve(out,'vtt/index.html'),index);
const paths=['release-campaign-categories-117.sh','vtt/index.html'];
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(m=>m[1]),seen=new Set();
while(pending.length){
 const name=pending.pop();if(seen.has(name)||!available.has(name))continue;seen.add(name);
 const bytes=readFileSync(build+'/assets/'+name);
 for(const m of bytes.toString().matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))if(available.has(m[1]))pending.push(m[1]);
}
for(const name of [...seen].sort()){
 const bytes=readFileSync(build+'/assets/'+name);
 if(existsSync(prior+'/assets/'+name)){
  if(sha(bytes)!==sha(readFileSync(prior+'/assets/'+name)))throw Error('Asset collision: '+name);
  continue;
 }
 writeFileSync(resolve(out,'vtt/assets',name),bytes);paths.push('vtt/assets/'+name);
}
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log(`CAMPAIGN_CATEGORIES_117_READY index=${fresh} newAssets=${paths.length-2}`);
