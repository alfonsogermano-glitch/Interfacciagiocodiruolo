// Builds a SQL-only, content-addressed rehearsal bundle. No deployment or SSH.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,basename} from 'node:path';
const root=resolve(import.meta.dirname,'../../..');
const inputs=[
 ...['002_custom_dice_core','003_custom_dice_library_folders','004_custom_dice_face_storage','005_published_dice_faces','006_note_dice_face_references'].map(n=>`deploy/aruba/sql/dice/${n}.sql`),
 'deploy/aruba/qa/custom-dice-clone.sql',
 'deploy/aruba/production/rehearse-custom-dice-clone.sh',
 'deploy/aruba/production/custom-dice-clone-concurrency.sh',
];
const files=inputs.map(path=>{
 const source=readFileSync(resolve(root,path),'utf8').replace(/\r\n/g,'\n');
 return {name:basename(path),source,hash:createHash('sha256').update(source).digest('hex')};
});
const manifest=files.map(f=>`${f.hash}  ${f.name}\n`).join('');
const hash=createHash('sha256').update(manifest).digest('hex');
const directory=resolve(root,'.local',`custom-dice-rehearsal-${hash.slice(0,16)}`);
mkdirSync(directory,{recursive:false});
for(const file of files)writeFileSync(resolve(directory,file.name),file.source,{flag:'wx'});
writeFileSync(resolve(directory,'SHA256SUMS'),manifest,{flag:'wx'});
console.log(JSON.stringify({directory,manifestSha256:hash,files:files.length}));
