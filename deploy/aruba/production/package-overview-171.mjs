import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const root=resolve('.local/hg-overview-171');
if(existsSync(root))throw Error('Release 171 already packaged');
const sha=b=>createHash('sha256').update(b).digest('hex');
const files=new Map();
const add=(path,bytes)=>files.set(path,bytes);
const build=resolve('deploy/aruba/dist/vtt-pilot');
const assetDir=resolve(build,'assets');
const available=new Set(readdirSync(assetDir));
const index=readFileSync(resolve(build,'index.html'));
add('vtt/index.html',index);
const queue=[...index.toString().matchAll(/\/vtt\/assets\/([\w.-]+)/g)].map(m=>m[1]);
const seen=new Set();
const include=n=>/\.(?:js|css)$/.test(n)||
 /^(?:polaroid-(?:frame|texture|notepad)|pg-(?:magnifier|notepad-soft-lines|coffee-ring)|npc-(?:vintage-key|ink-stain)|monster-(?:classified-stamp|blood-stain)|home-shadow-handprints|1942-report)-[\w.-]+\.(?:png|jpg|ttf)$/.test(n)||
 /^quick-action-paper-(?:campaign|character|session)-[\w.-]+\.png$/.test(n);
while(queue.length){
 const name=queue.pop();
 if(seen.has(name)||!include(name))continue;
 if(!available.has(name))throw Error('Missing build asset '+name);
 seen.add(name);
 const bytes=readFileSync(resolve(assetDir,name));
 add('vtt/assets/'+name,bytes);
 if(!/\.(?:js|css)$/.test(name))continue;
 const source=bytes.toString();
 for(const m of source.matchAll(/\/vtt\/assets\/([\w.-]+)/g))
  if(available.has(m[1])&&include(m[1]))queue.push(m[1]);
 for(const m of source.matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))
  if(available.has(m[1]))queue.push(m[1]);
}
for(const prefix of ['quick-action-paper-campaign-','quick-action-paper-character-',
 'quick-action-paper-session-','home-shadow-handprints-'])
 if([...seen].filter(n=>n.startsWith(prefix)).length!==1)throw Error('Missing overview asset '+prefix);
add('vtt/assets/LICENSE-1942-report.txt',readFileSync('apps/aruba-vtt-pilot/src/assets/LICENSE-1942-report.txt'));
add('auth/app.mjs',readFileSync('apps/aruba-auth-web/app.mjs'));
add('auth/index.trial.html',readFileSync('apps/aruba-auth-web/index.trial.html'));
add('vtt/assets/hg-paper171-decorations.mjs',readFileSync('apps/aruba-auth-web/paper-decorations.mjs'));
for(const name of ['01','02','03'])
 add(`vtt/assets/hg-paper139-blood-monster-${name}.png`,
  readFileSync(`apps/aruba-auth-web/assets/paper-139/blood-monster-${name}.png`));
add('verify-public-home-html.py',readFileSync('deploy/aruba/production/verify-public-home-html.py'));
const old={
 'vtt/index.html':'5b3f29273fd7874aec9b375fe027f7d3a5fe51cbb7697960822ee743511307e3',
 'auth/app.mjs':'1a172a947361bfb063aa634655612402c6cb29da6faef6831d202853e39c9a45',
 'auth/index.trial.html':'5623abce36b703fe49accc79faf2a673e3882bfc95983ce650b6e0b5220bd21a',
};
add('BASELINES',Buffer.from(Object.entries(old).map(([p,h])=>`${h}  ${p}\n`).join('')));
add('release.sh',readFileSync('deploy/aruba/production/release-overview-171.sh'));
for(const [path,bytes] of files){
 const to=resolve(root,path);mkdirSync(dirname(to),{recursive:true});writeFileSync(to,bytes);
}
writeFileSync(resolve(root,'SHA256SUMS'),[...files].sort(([a],[b])=>a.localeCompare(b))
 .map(([path,bytes])=>`${sha(bytes)}  ${path}\n`).join(''));
console.log(`OVERVIEW_171_READY index=${sha(index)} assets=${seen.size} files=${files.size}`);
