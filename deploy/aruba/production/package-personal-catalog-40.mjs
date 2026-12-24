import {mkdirSync,existsSync,readFileSync,writeFileSync,cpSync,readdirSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const revision=process.argv[2]??'40';
if(!['40','40b'].includes(revision))throw Error('Unsupported revision');
const root=resolve('.'),out=resolve('.local/hg-personal-catalog-'+revision);
if(existsSync(out))throw Error('Frozen package exists: do not overwrite');
mkdirSync(out,{recursive:true});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
function text(dest,value){writeFileSync(resolve(out,dest),value.replace(/\r\n/g,'\n'),'utf8');}
for(let [src,dest] of [
 ['deploy/aruba/production/release-personal-catalog-40.sh','release-personal-catalog-40.sh'],
 ['deploy/aruba/sql/048_vtt_narrative_visibility.sql','048_vtt_narrative_visibility.sql'],
 ['deploy/aruba/sql/test_vtt_narrative_visibility.sql','test_vtt_narrative_visibility.sql'],
 ['deploy/aruba/qa/personal-catalog-clone-smoke.mjs','personal-catalog-clone-smoke.mjs'],
]){
 let content=readFileSync(src,'utf8');
 if(revision==='40b'&&dest==='release-personal-catalog-40.sh'){
  content=content.replaceAll('personal-catalog-40','personal-catalog-40b')
   .replaceAll('PERSONAL_CATALOG_40_','PERSONAL_CATALOG_40B_');
  const marker='docker run --rm -i --network hollowgate-db --volumes-from "$API":ro --env-file "$BACKUP/qa.env"';
  if(!content.includes(marker))throw Error('QA launcher source changed');
  content=content.replace(marker,`# Match Compose's effective OS identity; image USER alone may differ.
runtime_user=$(docker inspect -f '{{.Config.User}}' "$API")
[[ -n "$runtime_user" ]] || die 'Missing explicit live runtime identity'
runtime_identity=(--user "$runtime_user")
while IFS= read -r group;do
 [[ -z "$group" ]] || runtime_identity+=(--group-add "$group")
done < <(docker inspect -f '{{range .HostConfig.GroupAdd}}{{println .}}{{end}}' "$API")
docker run --rm -i "\${runtime_identity[@]}" --network hollowgate-db --volumes-from "$API":ro --env-file "$BACKUP/qa.env"`);
  dest='release-personal-catalog-40b.sh';
  content=content.replaceAll('release-personal-catalog-40.sh','release-personal-catalog-40b.sh');
 }
 text(dest,content);
}
mkdirSync(resolve(out,'api-overlay/src'),{recursive:true});
for(const name of ['auth-http','narrative-content-service'])
 text('api-overlay/src/'+name+'.mjs',readFileSync('apps/aruba-api/src/'+name+'.mjs','utf8'));
text('api-overlay/Dockerfile','ARG HG_BASE_IMAGE\nFROM ${HG_BASE_IMAGE}\nCOPY --chmod=0644 src/auth-http.mjs /app/src/auth-http.mjs\nCOPY --chmod=0644 src/narrative-content-service.mjs /app/src/narrative-content-service.mjs\n');
// Exact modules deployed with 38c, not the current dirty tree.
const baseline=[
 ['src/auth-http.mjs',readFileSync('.local/hg-player-sheets-38/api-overlay/src/auth-http.mjs')],
 ['src/narrative-content-service.mjs',execFileSync('git',['show','HEAD:apps/aruba-api/src/narrative-content-service.mjs'])],
];
text('API-BASELINE.SHA256SUMS',baseline.map(([p,b])=>hash(b)+'  '+p+'\n').join(''));
cpSync(resolve(root,'deploy/aruba/dist/vtt-pilot'),resolve(out,'vtt'),{recursive:true});
text('BUILD.txt','Personal catalog 40\nOriginal personal archive compiled by default; runtime capability gates required.\nLocal API 342/342; VTT 619/619; TypeScript clean.\nBrowser: original catalog, player sheets, Custom dice, Notes-only passed.\nAssignment browser scenario passed after navigating management/Schede.\nFull historical Notes suite still includes obsolete Home/roster navigation; not claimed passing.\nClone SQL security regression passed in PGlite. Candidate PostgreSQL clone gate runs before live changes.\nNo automatic assignment; real GM/player acceptance remains open.\n');
const files=[];
function walk(dir){for(const e of readdirSync(dir,{withFileTypes:true})){
 const p=resolve(dir,e.name);if(e.isDirectory())walk(p);else files.push(p);
}}
walk(out);
text('SHA256SUMS',files.sort().map(p=>hash(readFileSync(p))+'  '+relative(out,p).replaceAll('\\','/')+'\n').join(''));
console.log(out);
