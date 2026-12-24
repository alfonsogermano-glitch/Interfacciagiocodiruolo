import {readFileSync,writeFileSync,cpSync,mkdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';

const baseline=resolve('.local/hg-public-paper-139-v2');
const out=resolve('.local/hg-public-fingerprint-140');
if(existsSync(out))throw Error('Immutable release exists');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
for(const dir of ['auth','vtt/assets'])mkdirSync(resolve(out,dir),{recursive:true});
for(const name of ['verify-public-home-html.py','test-public-home-html.py'])
 cpSync(resolve(baseline,name),resolve(out,name));
for(const name of ['app.mjs','index.trial.html'])
 cpSync(`apps/aruba-auth-web/${name}`,resolve(out,'auth',name));
cpSync('apps/aruba-auth-web/paper-decorations.mjs',
 resolve(out,'vtt/assets/hg-paper140-decorations.mjs'));

const oldManifest=readFileSync(resolve(baseline,'FILES'),'utf8').trim().split('\n')
 .map(line=>line.split(' '));
const oldHash=path=>{
 const entry=oldManifest.find(parts=>parts[2]===path);
 if(!entry)throw Error('Missing 139 baseline: '+path);
 if(sha(readFileSync(resolve(baseline,path)))!==entry[1])throw Error('Invalid 139 baseline: '+path);
 return entry[1];
};
const entries=[
 ['auth/app.mjs','/auth-ui/app.mjs?v=139'],
 ['auth/index.trial.html','/'],
];
writeFileSync(resolve(out,'FILES'),entries.map(([path,url])=>
 `${oldHash(path)} ${sha(readFileSync(resolve(out,path)))} ${path} ${url}\n`).join(''));

let script=readFileSync(resolve(baseline,'release-public-paper-139.sh'),'utf8')
 .replaceAll('public-paper-139','public-fingerprint-140')
 .replaceAll('PUBLIC_PAPER_139','PUBLIC_FINGERPRINT_140')
 .replaceAll('20261210-public-fingerprint-140','20261211-public-fingerprint-140');
// This patch adds one immutable asset and replaces only the home HTML and app module.
// The 139 script checks the exact old public hashes from FILES before changing anything.
writeFileSync(resolve(out,'release-public-fingerprint-140.sh'),script);
const paths=[
 'FILES','auth/app.mjs','auth/index.trial.html',
 'release-public-fingerprint-140.sh','test-public-home-html.py',
 'verify-public-home-html.py','vtt/assets/hg-paper140-decorations.mjs',
];
writeFileSync(resolve(out,'SHA256SUMS'),paths.map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log('PUBLIC_FINGERPRINT_140_READY');
