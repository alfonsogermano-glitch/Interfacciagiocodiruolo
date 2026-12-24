import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-polaroid-cards-164');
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
let release=readFileSync('deploy/aruba/production/icon-unification-163/release.sh','utf8');
const old='c6b44256d0d95c1d4c573352e3bd5805d582299d4411be31490fe885f1c260ba';
if(!release.includes('ICON_UNIFICATION_163')||!release.includes('@NEW@')||
 !release.includes('for path in "$ROOT"/vtt/assets/*.js "$ROOT"/vtt/assets/*.css;do'))
 throw Error('Release template contract changed');
release=release.replaceAll('icon-unification-163','polaroid-cards-164')
 .replaceAll('ICON_UNIFICATION_163','POLAROID_CARDS_164')
 .replace('20261213-polaroid-cards-164','20261214-polaroid-cards-164')
 .replace('477561707f8a620e2fb9aa2335bee8ddf9bd3e5642a4ea7f046ab279ff3ed2f8',old)
 .replaceAll('@NEW@',sha(index))
 .replace('for path in "$ROOT"/vtt/assets/*.js "$ROOT"/vtt/assets/*.css;do',
  'for path in "$ROOT"/vtt/assets/*;do')
 .replace('Phosphor icons and empty campaign category headings.',
  'Polaroid and notebook character cards, frontend only.');
if(!release.includes(`OLD=${old}`)||!release.includes(`NEW=${sha(index)}`)||
 !release.includes('20261214-polaroid-cards-164'))throw Error('Incomplete release substitution');
add('release.sh',Buffer.from(release));
mkdirSync(out,{recursive:true});
for(const [name,bytes] of files){
 const target=resolve(out,name);
 mkdirSync(dirname(target),{recursive:true});
 writeFileSync(target,bytes);
}
writeFileSync(resolve(out,'SHA256SUMS'),[...files].sort(([a],[b])=>a.localeCompare(b))
 .map(([name,bytes])=>`${sha(bytes)}  ${name}\n`).join(''));
console.log(`POLAROID_CARDS_164_READY index=${sha(index)} assets=${seen.size}`);
console.log([...seen].filter(name=>name.startsWith('polaroid-')).join('\n'));
