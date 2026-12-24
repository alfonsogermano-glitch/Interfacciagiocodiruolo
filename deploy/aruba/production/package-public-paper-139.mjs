import {readFileSync,writeFileSync,cpSync,readdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-public-paper-139-v2');
if(existsSync(out))throw Error('Immutable release exists');
cpSync('.local/hg-public-title-138-final',out,{recursive:true,
 filter:source=>!source.endsWith('release-public-title-138.sh')&&!source.includes('__pycache__')});
const sha=x=>createHash('sha256').update(x).digest('hex');
let script=readFileSync('.local/hg-public-title-138-final/release-public-title-138.sh','utf8')
 .replaceAll('public-title-138','public-paper-139')
 .replaceAll('PUBLIC_TITLE_138','PUBLIC_PAPER_139');
const old='"$ROOT"/vtt/assets/*.js "$ROOT"/vtt/assets/*.css "$ROOT"/vtt/assets/*.png';
if(!script.includes(old))throw Error('Asset verification contract changed');
script=script.replace(old,()=>'"$ROOT"/vtt/assets/*.js "$ROOT"/vtt/assets/*.mjs "$ROOT"/vtt/assets/*.css "$ROOT"/vtt/assets/*.png');
writeFileSync(resolve(out,'release-public-paper-139.sh'),script);
for(const name of ['index.trial.html','styles.css','app.mjs'])
 cpSync(`apps/aruba-auth-web/${name}`,resolve(out,'auth',name));
cpSync('apps/aruba-auth-web/paper-decorations.mjs',resolve(out,'vtt/assets/hg-paper139-decorations.mjs'));
cpSync('apps/aruba-auth-web/paper-cards.css',resolve(out,'vtt/assets/hg-paper139-cards.css'));
for(const name of readdirSync('apps/aruba-auth-web/assets/paper-139'))
 cpSync(`apps/aruba-auth-web/assets/paper-139/${name}`,resolve(out,'vtt/assets/hg-paper139-'+name));
writeFileSync(resolve(out,'FILES'),readFileSync(resolve(out,'FILES'),'utf8').trim().split('\n').map(line=>{
 const [,old,path,url]=line.split(' ');
 return `${old} ${sha(readFileSync(resolve(out,path)))} ${path} ${url.replace('v=138','v=139')}\n`;
}).join(''));
// Verify every newly introduced static dependency is actually included.
for(const name of ['hg-paper139-cards.css','hg-paper139-decorations.mjs','hg-paper139-paper-torn.png',
 'hg-paper139-blood-01.png','hg-paper139-blood-05.png','hg-paper139-blood-06.png','hg-paper139-blood-08.png',
 'hg-paper139-ink-01.png','hg-paper139-ink-02.png','hg-paper139-coffee-ring.png',
 'hg-paper139-paperclip.png','hg-paper139-fingerprint.png'])
 if(!existsSync(resolve(out,'vtt/assets',name)))throw Error('Missing paper asset '+name);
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
console.log('PUBLIC_PAPER_139_READY');
