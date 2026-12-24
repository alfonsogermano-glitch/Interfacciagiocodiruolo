import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-paper-contrast-165');
if(existsSync(out))throw Error('Immutable release already exists');
const build=resolve('deploy/aruba/dist/vtt-pilot');
const assets=resolve(build,'assets');
const available=new Set(readdirSync(assets));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const files=new Map();
const add=(name,bytes)=>files.set(name,bytes);
const index=readFileSync(resolve(build,'index.html'));
add('vtt/index.html',index);
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([\w.-]+)/g)].map(match=>match[1]);
const seen=new Set();
const included=name=>/\.(?:js|css)$/.test(name)||
 /^polaroid-(?:frame|texture|notepad)-[\w.-]+\.(?:png|jpg)$/.test(name);
while(pending.length){
 const name=pending.pop();
 if(seen.has(name)||!included(name))continue;
 if(!available.has(name))throw Error(`Missing build asset ${name}`);
 seen.add(name);
 const bytes=readFileSync(resolve(assets,name));
 add('vtt/assets/'+name,bytes);
 if(!/\.(?:js|css)$/.test(name))continue;
 const source=bytes.toString();
 for(const match of source.matchAll(/\/vtt\/assets\/([\w.-]+)/g))
  if(available.has(match[1])&&included(match[1]))pending.push(match[1]);
 for(const match of source.matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))
  if(available.has(match[1]))pending.push(match[1]);
}
for(const kind of ['frame','texture','notepad']){
 const found=[...seen].filter(name=>name.startsWith(`polaroid-${kind}-`));
 if(found.length!==1)throw Error(`Polaroid ${kind} asset missing or ambiguous: ${found}`);
}
const old='d213175e7f66451048d7ca4f740cd4d7f5d357a8b858ef728cce857da5088fc9';
let release=readFileSync('.local/hg-polaroid-cards-164/release.sh','utf8');
if(!release.includes(`OLD=c6b44256d0d95c1d4c573352e3bd5805d582299d4411be31490fe885f1c260ba`)||
 !release.includes(`NEW=${old}`)||!release.includes('POLAROID_CARDS_164'))
 throw Error('Release template contract changed');
release=release.replaceAll('polaroid-cards-164','paper-contrast-165')
 .replaceAll('POLAROID_CARDS_164','PAPER_CONTRAST_165')
 .replace('OLD=c6b44256d0d95c1d4c573352e3bd5805d582299d4411be31490fe885f1c260ba',`OLD=${old}`)
 .replace(`NEW=${old}`,`NEW=${sha(index)}`)
 .replace('Polaroid and notebook character cards, frontend only.',
  'Readable ruleset and campaign labels on notebook cards, frontend only.');
if(!release.includes(`OLD=${old}`)||!release.includes(`NEW=${sha(index)}`)||
 !release.includes('20261214-paper-contrast-165'))throw Error('Incomplete release substitution');
add('release.sh',Buffer.from(release));
mkdirSync(out,{recursive:true});
for(const [name,bytes] of files){
 const target=resolve(out,name);
 mkdirSync(dirname(target),{recursive:true});
 writeFileSync(target,bytes);
}
writeFileSync(resolve(out,'SHA256SUMS'),[...files].sort(([a],[b])=>a.localeCompare(b))
 .map(([name,bytes])=>`${sha(bytes)}  ${name}\n`).join(''));
console.log(`PAPER_CONTRAST_165_READY old=${old} new=${sha(index)} assets=${seen.size}`);
