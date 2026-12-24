import {readFileSync,writeFileSync,cpSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-public-title-138-final');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-public-menu-137',out,{recursive:true,
 filter:source=>!source.endsWith('release-public-menu-137.sh')&&!source.includes('__pycache__')});
const sha=x=>createHash('sha256').update(x).digest('hex');
const script=readFileSync('.local/hg-public-menu-137/release-public-menu-137.sh','utf8')
 .replaceAll('public-menu-137','public-title-138')
 .replaceAll('PUBLIC_MENU_137','PUBLIC_TITLE_138');
writeFileSync(resolve(out,'release-public-title-138.sh'),script);
for(const name of ['index.trial.html','styles.css','app.mjs'])
 cpSync(`apps/aruba-auth-web/${name}`,resolve(out,'auth',name));
for(const name of ['title-main-gold-138.png','title-sub-gold-138.png'])
 cpSync(`deploy/aruba/production/title-media-138/${name}`,resolve(out,'vtt/assets',name));
writeFileSync(resolve(out,'FILES'),readFileSync(resolve(out,'FILES'),'utf8').trim().split('\n').map(line=>{
 const [,old,path,url]=line.split(' ');
 return `${old} ${sha(readFileSync(resolve(out,path)))} ${path} ${url.replace('v=137','v=138')}\n`;
}).join(''));
const files=[];
function walk(dir,base=''){
 for(const entry of readdirSync(dir,{withFileTypes:true})){
  const name=base+entry.name;
  if(entry.isDirectory())walk(resolve(dir,entry.name),name+'/');
  else if(name!=='SHA256SUMS')files.push(name);
 }
}
walk(out);
writeFileSync(resolve(out,'SHA256SUMS'),files.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log('PUBLIC_TITLE_138_READY');
