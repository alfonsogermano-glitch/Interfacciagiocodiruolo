// Immutable bundle for the chapter-map draft/Save fix (SQL function + VTT).
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-map-draft-177');
if(existsSync(out))throw Error('Immutable release directory already exists');
mkdirSync(out,{recursive:true});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const files=[];
function write(name,bytes){
 const target=resolve(out,name);
 mkdirSync(dirname(target),{recursive:true});
 writeFileSync(target,bytes);
 files.push(name);
}
const build=resolve('deploy/aruba/dist/vtt-pilot');
const index=readFileSync(resolve(build,'index.html'));
if(sha(index)!=='ce3104bcf381e2ab193197afc4521a973200f91e45379e0bdf12398c9485e301')
 throw Error('Unexpected index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-DDtLSR4W.js')||
   !index.toString().includes('/vtt/assets/index-BN7BN5OV.css'))
 throw Error('Unexpected index contents');
write('vtt/index.html',index);
const assets={
 'index-DDtLSR4W.js':'c47c1c24588418c9d13dd19108e8f1814ef0ca31ce50d3c0577b6f68242781ad',
 'dice3dRenderer-BQbrlIp9.js':'cac226fe2d1887e43d7e60355bf3e98631348ac15665f929ce8c45e66dbebbbd',
};
for(const [name,expected] of Object.entries(assets)){
 const bytes=readFileSync(resolve(build,'assets',name));
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}
write('003_chapter_map_draft.sql',
 readFileSync('deploy/aruba/sql/chapters/003_chapter_map_draft.sql'));
write('rollback_002_chapter_map_draft.sql',
 readFileSync('deploy/aruba/sql/chapters/rollback_002_chapter_map_draft.sql'));
write('release.sh',readFileSync('deploy/aruba/production/release-map-draft-177.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`MAP_DRAFT_177_READY files=${files.length} index=${sha(index)}`);
