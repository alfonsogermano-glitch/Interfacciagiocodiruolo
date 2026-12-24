import {readFileSync,writeFileSync,mkdirSync,readdirSync,cpSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-public-home-136');
if(existsSync(out))throw Error('Immutable release exists');
mkdirSync(resolve(out,'auth'),{recursive:true});
mkdirSync(resolve(out,'vtt/assets'),{recursive:true});
const sha=x=>createHash('sha256').update(x).digest('hex');
const specs=[
 ['5a4582ea21e97c052052d7993dc976c7b6da91852892f4e9379bf3070eb94f52','auth/styles.css','apps/aruba-auth-web/styles.css','/auth-ui/styles.css?v=136'],
 ['00e750d5325eed4b15a838004e0551530cdeb4a247fcd6734c3d565486895f9c','auth/app.mjs','apps/aruba-auth-web/app.mjs','/auth-ui/app.mjs?v=136'],
 ['99898b630ac54acaf231f73e771ad0de229c0751e4f34e520d0c262ab53a2f0a','auth/index.trial.html','apps/aruba-auth-web/index.trial.html','/'],
 ['ab602405014ce4cba7b714a9a33965b83a12f680b736fa440c00e0cbc7bc66c1','vtt/index.html','deploy/aruba/dist/vtt-pilot/index.html','/vtt/'],
];
const manifest=[];
for(const [old,path,source,url] of specs){
 const bytes=readFileSync(source),fresh=sha(bytes);
 if(fresh===old)throw Error('Unchanged candidate '+path);
 cpSync(source,resolve(out,path));
 manifest.push(`${old} ${fresh} ${path} ${url}\n`);
}
writeFileSync(resolve(out,'FILES'),manifest.join(''));
// Ship the entire build asset directory, never a differential subset.
const assets='deploy/aruba/dist/vtt-pilot/assets';
for(const name of readdirSync(assets))cpSync(resolve(assets,name),resolve(out,'vtt/assets',name));
const index=readFileSync(resolve(out,'vtt/index.html'),'utf8');
for(const match of index.matchAll(/\/vtt\/assets\/([^"' ]+)/g))
 if(!existsSync(resolve(out,'vtt/assets',match[1])))throw Error('Missing entry asset '+match[1]);
cpSync('deploy/aruba/production/release-public-home-136.sh',resolve(out,'release-public-home-136.sh'));
const files=[];
function walk(dir,base=''){
 for(const entry of readdirSync(dir,{withFileTypes:true})){
  const name=base+entry.name;
  if(entry.isDirectory())walk(resolve(dir,entry.name),name+'/');
  else files.push(name);
 }
}
walk(out);
writeFileSync(resolve(out,'SHA256SUMS'),files.sort().map(p=>`${sha(readFileSync(resolve(out,p)))}  ${p}\n`).join(''));
console.log(`PUBLIC_HOME_136_READY assets=${readdirSync(assets).length} index=${sha(Buffer.from(index))}`);
