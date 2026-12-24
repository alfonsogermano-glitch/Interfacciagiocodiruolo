// Immutable frontend-only release on top of workspace UI 168.
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-workspace-ui-169');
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
 /^(?:polaroid-(?:frame|texture|notepad)|pg-(?:magnifier|notepad-soft-lines|coffee-ring)|npc-(?:vintage-key|ink-stain)|monster-(?:classified-stamp|blood-stain)|1942-report)-[\w.-]+\.(?:png|jpg|ttf)$/.test(name);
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
 'polaroid-notepad-soft-lines','pg-magnifier','pg-notepad-soft-lines',
 'pg-coffee-ring','npc-vintage-key','npc-ink-stain','monster-classified-stamp',
 'monster-blood-stain','1942-report']){
 const found=[...seen].filter(name=>name.startsWith(kind+'-')&&
  (kind!=='polaroid-notepad'||!name.startsWith('polaroid-notepad-soft-lines-')));
 if(found.length!==1)throw Error(`Expected exactly one referenced ${kind} asset: ${found}`);
}
add('vtt/assets/LICENSE-1942-report.txt',
 readFileSync('apps/aruba-vtt-pilot/src/assets/LICENSE-1942-report.txt'));
const old='c5660f6edc44fdc867e1d6ea4d03ab358af1809543a83611ba7665bc8b749a30';
let release=readFileSync('.local/hg-workspace-ui-168/release.sh','utf8');
if(!release.includes(`NEW=${old}`)||!release.includes('WORKSPACE_UI_168'))throw Error('Release 168 template contract changed');
release=release.replaceAll('20261216-workspace-ui-168','20261217-workspace-ui-169')
 .replaceAll('workspace-ui-168','workspace-ui-169')
 .replaceAll('WORKSPACE_UI_168','WORKSPACE_UI_169')
 .replace(/OLD=[a-f0-9]{64}/,`OLD=${old}`)
 .replace(`NEW=${old}`,`NEW=${sha(index)}`)
 .replace('Campaign logos, exclusive expansion, compact cards and readable catalog list, frontend only.',
  'Catalog palette, filters, visible hidden icon and paper decorations, frontend only.');
if(!release.includes(`OLD=${old}`)||!release.includes(`NEW=${sha(index)}`))throw Error('Incomplete release substitution');
add('release.sh',Buffer.from(release));
mkdirSync(out,{recursive:true});
for(const [name,bytes] of files){
 const target=resolve(out,name);
 mkdirSync(dirname(target),{recursive:true});
 writeFileSync(target,bytes);
}
writeFileSync(resolve(out,'SHA256SUMS'),[...files].sort(([a],[b])=>a.localeCompare(b))
 .map(([name,bytes])=>`${sha(bytes)}  ${name}\n`).join(''));
console.log(`WORKSPACE_UI_169_READY old=${old} new=${sha(index)} assets=${seen.size}`);
