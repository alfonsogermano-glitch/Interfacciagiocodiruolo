// Immutable bundle for chapter-map Save/preview/remove fix (SQL cleanup + VTT).
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-map-draft-178');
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
if(sha(index)!=='6ab9d7d38e24b9d5314ae91ef05dd218c7ed65dc84f610c4b3a38d580424dd72')
 throw Error('Unexpected index hash '+sha(index));
if(!index.toString().includes('/vtt/assets/index-B-vTHYDT.js')||
   !index.toString().includes('/vtt/assets/index-BN7BN5OV.css'))
 throw Error('Unexpected index contents');
write('vtt/index.html',index);
const assets={
 'index-B-vTHYDT.js':'da231a60c15d575f474e3a5c982d3cb2083497638868f74ca69015078d70cc02',
 'dice3dRenderer-CAWKqOeY.js':'2670958e0b71961dd5c6ab90b5ce92191b7bf40e26bb388291419103408b2931',
};
for(const [name,expected] of Object.entries(assets)){
 const bytes=readFileSync(resolve(build,'assets',name));
 if(sha(bytes)!==expected)throw Error('Unexpected asset hash '+name);
 write('vtt/assets/'+name,bytes);
}
write('004_chapter_map_cleanup.sql',
 readFileSync('deploy/aruba/sql/chapters/004_chapter_map_cleanup.sql'));
write('rollback_004_chapter_map_cleanup.sql',
 readFileSync('deploy/aruba/sql/chapters/rollback_004_chapter_map_cleanup.sql'));
write('release.sh',readFileSync('deploy/aruba/production/release-map-draft-178.sh'));
writeFileSync(resolve(out,'SHA256SUMS'),files.sort()
 .map(path=>`${sha(readFileSync(resolve(out,path)))}  ${path}\n`).join(''));
console.log(`MAP_DRAFT_178_READY files=${files.length} index=${sha(index)}`);
