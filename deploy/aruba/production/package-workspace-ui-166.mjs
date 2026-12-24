// Immutable frontend delta on top of release 165. API/SQL/auth already live.
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-workspace-ui-166');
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
 /^(?:polaroid-(?:frame|texture|notepad)|pg-(?:magnifier|notepad-soft-lines|coffee-ring)|npc-vintage-key|1942-report)-[\w.-]+\.(?:png|jpg|ttf)$/.test(name);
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
for(const kind of ['polaroid-frame','polaroid-texture','polaroid-notepad',
 'pg-magnifier','pg-notepad-soft-lines','pg-coffee-ring','npc-vintage-key','1942-report']){
 const found=[...seen].filter(name=>name.startsWith(kind+'-'));
 if(found.length!==1)throw Error(`Expected exactly one referenced ${kind} asset: ${found}`);
}
add('vtt/assets/LICENSE-1942-report.txt',
 readFileSync('apps/aruba-vtt-pilot/src/assets/LICENSE-1942-report.txt'));
const old='70ad7a098f1626e37c86cb5d6fb398a4c3248027b9786def601b4bf337b581f3';
let release=readFileSync('.local/hg-paper-contrast-165/release.sh','utf8');
if(!release.includes(`NEW=${old}`)||!release.includes('PAPER_CONTRAST_165'))
 throw Error('Release 165 template contract changed');
release=release.replaceAll('20261214-paper-contrast-165','20261215-workspace-ui-166')
 .replaceAll('paper-contrast-165','workspace-ui-166')
 .replaceAll('PAPER_CONTRAST_165','WORKSPACE_UI_166')
 .replace(`OLD=d213175e7f66451048d7ca4f740cd4d7f5d357a8b858ef728cce857da5088fc9`,`OLD=${old}`)
 .replace(`NEW=${old}`,`NEW=${sha(index)}`)
 .replace('Readable ruleset and campaign labels on notebook cards, frontend only.',
  'Consolidated VTT workspace UI on already-live API and SQL.');
if(!release.includes(`OLD=${old}`)||!release.includes(`NEW=${sha(index)}`)||
 !release.includes('20261215-workspace-ui-166'))throw Error('Incomplete release substitution');
add('release.sh',Buffer.from(release));
mkdirSync(out,{recursive:true});
for(const [name,bytes] of files){
 const target=resolve(out,name);
 mkdirSync(dirname(target),{recursive:true});
 writeFileSync(target,bytes);
}
writeFileSync(resolve(out,'SHA256SUMS'),[...files].sort(([a],[b])=>a.localeCompare(b))
 .map(([name,bytes])=>`${sha(bytes)}  ${name}\n`).join(''));
console.log(`WORKSPACE_UI_166_READY old=${old} new=${sha(index)} assets=${seen.size}`);
