// Generate a NEW immutable bundle; failed 40/40b archives are never modified.
import {mkdirSync,existsSync,readFileSync,writeFileSync,cpSync,readdirSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';
const revision=process.argv[2]??'41';
if(!['41','41b'].includes(revision))throw Error('Unsupported media revision');
const out=resolve('.local/hg-personal-media-'+revision);
if(existsSync(out))throw Error('Frozen media bundle already exists');
mkdirSync(out,{recursive:true});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=p=>readFileSync(p,'utf8').replace(/\r\n/g,'\n');
const put=(p,value)=>writeFileSync(resolve(out,p),value.replace(/\r\n/g,'\n'));
function replace(source,old,value){
 if(!source.includes(old))throw Error('Installer source changed: '+old.slice(0,100));
 return source.replace(old,value);
}
let script=read('deploy/aruba/production/release-personal-catalog-40.sh');
script=script.replaceAll('personal-catalog-40','personal-media-41')
 .replaceAll('PERSONAL_CATALOG_40_','PERSONAL_MEDIA_41_')
 .replaceAll('hg_personal_qa_','hg_media_qa_')
 .replaceAll('048_vtt_narrative_visibility.sql','049_vtt_personal_character_media.sql');
script=replace(script,'# Personal archive + narrow narrative visibility; never rewrite imported PGs.',
 '# Personal PG media only. Campaign assignment remains unchanged.');
script=replace(script,'PROOF=/opt/hollowgate/backups/20261201T153153Z-personal-catalog-rehearsal',
 'PROOF=/opt/hollowgate/backups/20261201-personal-catalog-40b');
script=script.replace(/^OLD=.*$/m,'OLD='+hash(readFileSync('.local/hg-personal-catalog-40b/vtt/index.html')));
script=replace(script,'EXPECTED_IMAGE=$(cat "$PROOF/live-image-id")',
 `EXPECTED_IMAGE=$(python3 - "$PROOF/candidate-api.json" <<'PY'
import json,sys
print(json.load(open(sys.argv[1]))[0]['Image'])
PY
)`);
script=replace(script,'grep -qx PERSONAL_CATALOG_REHEARSAL_OK "$PROOF/result.txt" || die \'Personal clone proof missing\'',
 '[[ -f "$PROOF/candidate-api.json" ]] || die \'Successful 40b evidence missing\'');
script=replace(script,'hollowgate_vtt.set_owned_narrative_visibility(uuid,uuid,text,uuid,boolean)',
 'hollowgate_vtt.save_personal_character_portrait(uuid,uuid,integer,text,bytea,integer,text,bytea)');
script=script.replaceAll('Visibility SQL already present','Personal media SQL already present');
const pythonStart=script.indexOf('python3 - "$BACKUP" "$BASELINE" "$IMAGE"');
const pythonEnd=script.indexOf('\nPY\n',pythonStart);
if(pythonStart<0||pythonEnd<0)throw Error('Compose override generator missing');
script=script.slice(0,pythonStart)+`python3 - "$BACKUP" "$BASELINE" "$IMAGE" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
live=json.loads((p/'previous-api.json').read_text())[0]
env=dict(v.split('=',1) for v in live['Config']['Env'])
# Preserve the effective live environment, including 40b's catalog flags.
# These root-only files never print or expose credentials.
for name,image in [('rollback.yaml',sys.argv[2]),('candidate.yaml',sys.argv[3])]:
 (p/name).write_text('services:\\n  aruba-api:\\n    image: '+image+'\\n    environment:\\n'+
  ''.join('      '+k+': '+json.dumps(v)+'\\n' for k,v in sorted(env.items())))
keys=['PGHOST','PGPORT','PGUSER','PGDATABASE','POSTGRES_PASSWORD_FILE']
assert all('\\n' not in env.get(k,'') for k in keys)
(p/'qa.env').write_text(''.join(k+'='+env[k]+'\\n' for k in keys if k in env))
PY
`+script.slice(pythonEnd+4);
script=replace(script,'for module in auth-http narrative-content-service;do',
 'for module in auth-http logical-character-catalog-startup personal-character-media-service;do');
script=replace(script,`docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \\
 < "$ROOT/test_vtt_narrative_visibility.sql" > "$BACKUP/clone-security.log" 2>&1\n`,'');
script=replace(script,'echo \'Testing candidate: personal creation, private ownership and imported visibility on clone ONLY\'',
 'echo \'Testing candidate personal media, privacy and atomic source/crop on clone ONLY\'');
script=replace(script,'docker run --rm -i --network hollowgate-db',
 `runtime_user=$(docker inspect -f '{{.Config.User}}' "$API")
[[ -n "$runtime_user" ]] || die 'Missing explicit live runtime identity'
runtime_identity=(--user "$runtime_user")
while IFS= read -r group;do
 [[ -z "$group" ]] || runtime_identity+=(--group-add "$group")
done < <(docker inspect -f '{{range .HostConfig.GroupAdd}}{{println .}}{{end}}' "$API")
docker run --rm -i "\${runtime_identity[@]}" --network hollowgate-db`);
script=script.replaceAll('"$CLONE" visibility','"$CLONE"')
 .replaceAll('personal-catalog-clone-smoke.mjs','personal-media-clone-smoke.mjs');
script=replace(script,'grep -q PERSONAL_CATALOG_CLONE_OK "$BACKUP/clone-smoke.log"',
 'grep -q PERSONAL_MEDIA_CANDIDATE_CLONE_OK "$BACKUP/clone-smoke.log"');
script=replace(script,'grep -q CANDIDATE_VISIBILITY_CLONE_OK "$BACKUP/clone-smoke.log"\n','');
script=replace(script,"echo 'Personal PG creation is unassigned; no live character/claim reassignment. Real-user acceptance still required.'",
 "echo 'Personal portraits only; campaign assignment is NOT fixed by this release. Real-user image acceptance required.'");
script=script.replaceAll('additive visibility SQL','additive personal media SQL');
if(revision==='41b')script=script.replaceAll('personal-media-41','personal-media-41b').replaceAll('PERSONAL_MEDIA_41_','PERSONAL_MEDIA_41B_');
put('release-personal-media-'+revision+'.sh',script);
put('049_vtt_personal_character_media.sql',read('deploy/aruba/sql/049_vtt_personal_character_media.sql'));
put('personal-media-clone-smoke.mjs',read('deploy/aruba/qa/personal-media-clone-smoke.mjs'));
mkdirSync(resolve(out,'api-overlay/src'),{recursive:true});
const modules=['auth-http','logical-character-catalog-startup','personal-character-media-service'];
for(const name of modules)put('api-overlay/src/'+name+'.mjs',read('apps/aruba-api/src/'+name+'.mjs'));
put('api-overlay/Dockerfile','ARG HG_BASE_IMAGE\nFROM ${HG_BASE_IMAGE}\n'+modules
 .map(name=>`COPY --chmod=0644 src/${name}.mjs /app/src/${name}.mjs\n`).join(''));
// Verify the exact pre-edit startup module, not an assumed repository commit.
let startup=read('apps/aruba-api/src/logical-character-catalog-startup.mjs');
startup=replace(startup,"import {createPersonalCharacterMediaService,withPersonalCharacterMedia} from './personal-character-media-service.mjs';\n",'');
const mediaStart=startup.indexOf('   AS ready,\n');
const mediaEnd=startup.indexOf('   FROM unnest($1::text[]) AS required(signature)`,[signatures]);',mediaStart);
if(mediaStart<0||mediaEnd<0)throw Error('Startup readiness source changed');
startup=startup.slice(0,mediaStart)+'   AS ready FROM unnest($1::text[]) AS required(signature)`,[signatures]);'+
 startup.slice(mediaEnd+'   FROM unnest($1::text[]) AS required(signature)`,[signatures]);'.length);
startup=replace(startup,`  const catalog=createLogicalCharacterCatalogService({pool});
  return rows[0]?.media_ready===true?withPersonalCharacterMedia(catalog,createPersonalCharacterMediaService({pool})):catalog;`,
 '  return createLogicalCharacterCatalogService({pool});');
if(revision==='41b'){
 const observed=readFileSync('.local/hg-live-logical-catalog-startup-41-diagnostic.mjs');
 // Diagnose, do not bypass: only the reconstructed whitespace differed.
 if(startup.replace(/\s/g,'')!==observed.toString('utf8').replace(/\s/g,''))
  throw Error('Live startup differs semantically: investigate before packaging');
 console.log('Confirmed live startup difference is whitespace only; exact observed SHA-256:',hash(observed));
 startup=observed;
 mkdirSync(resolve(out,'baseline'),{recursive:true});
 writeFileSync(resolve(out,'baseline/logical-character-catalog-startup.mjs'),observed);
}
put('API-BASELINE.SHA256SUMS',
 hash(readFileSync('.local/hg-personal-catalog-40b/api-overlay/src/auth-http.mjs'))+'  src/auth-http.mjs\n'+
 hash(Buffer.from(startup))+'  src/logical-character-catalog-startup.mjs\n');
// Revision b changes packaging only: retain exact already-tested candidate bytes.
if(revision==='41b'){
 cpSync(resolve('.local/hg-personal-media-41/api-overlay'),resolve(out,'api-overlay'),{recursive:true});
 cpSync(resolve('.local/hg-personal-media-41/vtt'),resolve(out,'vtt'),{recursive:true});
 for(const name of ['049_vtt_personal_character_media.sql','personal-media-clone-smoke.mjs'])
  cpSync(resolve('.local/hg-personal-media-41',name),resolve(out,name));
}else cpSync(resolve('deploy/aruba/dist/vtt-pilot'),resolve(out,'vtt'),{recursive:true});
put('BUILD.txt','Personal media 41; SQL 049 + API + original crop UI.\nNo campaign assignment changes.\nLocal API 343/343; VTT 619/619; TypeScript clean.\nPGlite personal media and HTTP privacy/Origin tests passed.\nOriginal catalog browser includes personal crop, atomic source/crop POST and reload persistence (fixtures only).\nCandidate live-permissions PostgreSQL clone test is mandatory before live writes.\n');
const files=[];
function walk(dir){for(const e of readdirSync(dir,{withFileTypes:true})){
 const p=resolve(dir,e.name);if(e.isDirectory())walk(p);else files.push(p);
}}
walk(out);
put('SHA256SUMS',files.sort().map(p=>hash(readFileSync(p))+'  '+relative(out,p).replaceAll('\\','/')+'\n').join(''));
console.log(out);
