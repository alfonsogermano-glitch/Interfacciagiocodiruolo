import {readFileSync,writeFileSync,cpSync,mkdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';

const baseline=resolve('.local/hg-public-paper-139-v2');
const out=resolve('.local/hg-public-cards-141');
if(existsSync(out))throw Error('Immutable release exists');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
for(const dir of ['auth','vtt/assets'])mkdirSync(resolve(out,dir),{recursive:true});
for(const name of ['verify-public-home-html.py','test-public-home-html.py'])
 cpSync(resolve(baseline,name),resolve(out,name));
for(const name of ['app.mjs','index.trial.html','styles.css'])
 cpSync(`apps/aruba-auth-web/${name}`,resolve(out,'auth',name));
cpSync('apps/aruba-auth-web/paper-decorations.mjs',resolve(out,'vtt/assets/hg-paper141-decorations.mjs'));
cpSync('apps/aruba-auth-web/paper-cards.css',resolve(out,'vtt/assets/hg-paper141-cards.css'));
for(const name of ['vintage-interior.jpg','vintage-abandoned-house.jpg','vintage-phantom.jpg'])
 cpSync(`apps/aruba-auth-web/assets/paper-139/${name}`,resolve(out,`vtt/assets/hg-paper139-${name}`));

const oldManifest=readFileSync(resolve(baseline,'FILES'),'utf8').trim().split('\n')
 .map(line=>line.split(' '));
const oldHash=path=>{
 const entry=oldManifest.find(parts=>parts[2]===path);
 if(!entry)throw Error('Missing 139 baseline: '+path);
 if(sha(readFileSync(resolve(baseline,path)))!==entry[1])throw Error('Invalid 139 baseline: '+path);
 return entry[1];
};
const entries=[
 ['auth/styles.css','/auth-ui/styles.css?v=139'],
 ['auth/app.mjs','/auth-ui/app.mjs?v=139'],
 ['auth/index.trial.html','/'],
];
writeFileSync(resolve(out,'FILES'),entries.map(([path,url])=>
 `${oldHash(path)} ${sha(readFileSync(resolve(out,path)))} ${path} ${url}\n`).join(''));

let script=readFileSync(resolve(baseline,'release-public-paper-139.sh'),'utf8')
 .replaceAll('public-paper-139','public-cards-141')
 .replaceAll('PUBLIC_PAPER_139','PUBLIC_CARDS_141')
 .replaceAll('20261210-public-cards-141','20261211-public-cards-141');
// The original release verifies JS, MJS, CSS and PNG; also verify the new JPEGs.
const originals='"$ROOT"/vtt/assets/*.png;do';
if(!script.includes(originals))throw Error('Asset verification contract changed');
script=script.replace(originals,'"$ROOT"/vtt/assets/*.png "$ROOT"/vtt/assets/*.jpg;do');
writeFileSync(resolve(out,'release-public-cards-141.sh'),script);
const paths=[
 'FILES','auth/app.mjs','auth/index.trial.html','auth/styles.css',
 'release-public-cards-141.sh','test-public-home-html.py','verify-public-home-html.py',
 'vtt/assets/hg-paper141-decorations.mjs','vtt/assets/hg-paper141-cards.css',
 ...['vintage-interior.jpg','vintage-abandoned-house.jpg','vintage-phantom.jpg']
  .map(name=>'vtt/assets/hg-paper139-'+name),
];
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log('PUBLIC_CARDS_141_READY');
