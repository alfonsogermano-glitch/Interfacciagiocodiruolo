import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-campaign-layout-154');
if(existsSync(out))throw Error('Immutable release exists');
mkdirSync(out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths=[];
function write(name,bytes){
 const target=resolve(out,name);
 mkdirSync(dirname(target),{recursive:true});
 writeFileSync(target,bytes);paths.push(name);
}
const build='deploy/aruba/dist/vtt-pilot';
const index=readFileSync(build+'/index.html');
write('vtt/index.html',index);
const available=new Set(readdirSync(build+'/assets'));
const pending=[...index.toString().matchAll(/\/vtt\/assets\/([^"' ]+)/g)].map(match=>match[1]);
const seen=new Set();
while(pending.length){
 const name=pending.pop();
 if(seen.has(name)||!available.has(name))continue;
 seen.add(name);
 const bytes=readFileSync(build+'/assets/'+name);
 write('vtt/assets/'+name,bytes);
 for(const match of bytes.toString().matchAll(/(?:^|["'`/])([\w.-]+\.(?:js|css))/g))
  if(available.has(match[1]))pending.push(match[1]);
}
let release=readFileSync('deploy/aruba/production/settings-close-151/release.sh','utf8');
const previous='b967beda74a523a0ae08c6ab10910c5eddb7ba28c0a4ea1f577e7db78a804e68';
const old='56eea1e5a3fb0841db04fbaa7e3df7e4140d8446b2acf626e66c17cd130cbc18';
if(!release.includes(previous)||!release.includes('@NEW@')||!release.includes('SETTINGS_CLOSE_151'))
 throw Error('Unexpected release template');
release=release.replaceAll('settings-close-151','campaign-layout-154')
 .replaceAll('SETTINGS_CLOSE_151','CAMPAIGN_LAYOUT_154')
 .replaceAll(previous,old).replaceAll('@NEW@',sha(index))
 .replace('Only the VTT frontend changes: Settings no longer closes on backdrop or Escape.',
  'Only the VTT frontend changes: original Campaigns geometry; new black/gold palette and invite flow unchanged.');
write('release.sh',release);
writeFileSync(resolve(out,'SHA256SUMS'),paths.sort().map(path=>
 `${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`CAMPAIGN_LAYOUT_154_READY index=${sha(index)} assets=${seen.size}`);
