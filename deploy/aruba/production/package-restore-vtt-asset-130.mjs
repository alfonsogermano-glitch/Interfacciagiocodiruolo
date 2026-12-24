import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-restore-vtt-asset-130');
if(existsSync(out))throw Error('Immutable release exists');
mkdirSync(out,{recursive:true});
const files=['release-restore-vtt-asset-130.sh','index-CdCblMBq.js'];
for(const name of files){
 const source=name.endsWith('.js')?'deploy/aruba/dist/vtt-pilot/assets/'+name:'deploy/aruba/production/'+name;
 writeFileSync(resolve(out,name),readFileSync(source));
}
writeFileSync(resolve(out,'SHA256SUMS'),files.sort().map(name=>
 `${createHash('sha256').update(readFileSync(resolve(out,name))).digest('hex')}  ${name}\n`).join(''));
console.log('RESTORE_VTT_130_READY');
