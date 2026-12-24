import {mkdirSync,existsSync,readFileSync,writeFileSync,cpSync,readdirSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve('.local/hg-personal-flow-42b');
if(existsSync(out))throw Error('Immutable 42b bundle exists; never overwrite');
mkdirSync(out,{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
const read=p=>readFileSync(p,'utf8').replace(/\r\n/g,'\n');
const put=(p,s)=>writeFileSync(resolve(out,p),s.replace(/\r\n/g,'\n'));
function replace(s,old,value){
 if(!s.includes(old))throw Error('Installer template changed: '+old.slice(0,100));
 const result=s.replace(old,()=>value);
 if(result===s)throw Error('Installer replacement made no change');
 return result;
}
let script=read('.local/hg-personal-media-41b/release-personal-media-41b.sh')
 .replaceAll('personal-media-41b','personal-flow-42b').replaceAll('PERSONAL_MEDIA_41B_','PERSONAL_FLOW_42B_')
 .replaceAll('hg_media_qa_','hg_flow_qa_');
script=replace(script,'# Personal PG media only. Campaign assignment remains unchanged.',
 '# Complete personal wizard + explicit campaign attachment. No ownership transfer.');
script=replace(script,'PROOF=/opt/hollowgate/backups/20261201-personal-catalog-40b',
 'PROOF=/opt/hollowgate/backups/20261201-personal-media-41b');
script=replace(script,"'Successful 40b evidence missing'","'Successful 41b evidence missing'");
script=script.replace(/^OLD=.*$/m,()=>'OLD='+hash(readFileSync('.local/hg-personal-media-41b/vtt/index.html')));
script=replace(script,'created=0\nchanged=0','created=0\nqa_created=0\nQA_API="hg_flow_api_$$"\nchanged=0');
script=replace(script,'restore(){',`restore(){
 if [[ $(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c \\
  "SELECT to_regclass('hollowgate_vtt.personal_campaign_attachment_settings') IS NOT NULL") == t ]];then
  docker exec "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c \\
   "UPDATE hollowgate_vtt.personal_campaign_attachment_settings SET enabled=false WHERE singleton" >/dev/null
 fi`);
script=replace(script,'local rc=$?;trap - EXIT','local rc=$?;trap - EXIT\n if ((qa_created));then docker rm -f "$QA_API" >/dev/null || echo "QA_CONTAINER_CLEANUP_REQUIRED: $QA_API" >&2;fi');
script=replace(script,"\"SELECT to_regprocedure('hollowgate_vtt.save_personal_character_portrait(uuid,uuid,integer,text,bytea,integer,text,bytea)') IS NULL\"",
 `"SELECT to_regprocedure('hollowgate_vtt.save_character_wizard(uuid,uuid,integer,uuid,text,text,jsonb,jsonb)') IS NULL
 AND to_regclass('hollowgate_vtt.personal_character_campaigns') IS NULL"`);
script=replace(script,"'Personal media SQL already present'","'Wizard/attachment SQL already present; inspect previous attempt'");
script=replace(script,'echo PERSONAL_FLOW_42B_PREFLIGHT_OK',
 `! docker inspect "$QA_API" >/dev/null 2>&1 || die 'QA container name collision'
echo PERSONAL_FLOW_42B_PREFLIGHT_OK`);
script=replace(script,"json.dumps(v)+'\\n' for k,v in sorted(env.items())",
 "json.dumps(v.replace('$','$$'))+'\\n' for k,v in sorted(env.items())");
script=replace(script,"(p/'qa.env').write_text(''.join(k+'='+env[k]+'\\n' for k in keys if k in env))",
 `(p/'qa.env').write_text(''.join(k+'='+env[k]+'\\n' for k in keys if k in env))
assert all('\\n' not in v and '\\r' not in v for v in env.values())
(p/'clone-api.env').write_text(''.join(k+'='+v+'\\n' for k,v in sorted(env.items())))`);
script=replace(script,"for module in auth-http logical-character-catalog-startup personal-character-media-service;do",
 "for module in index auth-http logical-character-catalog-startup personal-character-media-service personal-campaign-attachment-service;do");
script=replace(script,"echo 'Backing up and restoring isolated clone'",
 `docker exec "$API" sha256sum /app/src/index.mjs > "$BACKUP/live-index.sha256"
docker run --rm --network none --entrypoint node "$IMAGE" -e \\
 'process.stdout.write(require("fs").readFileSync("/app/personal-attachments-index-proof.json","utf8"))' > "$BACKUP/index-patch-proof.json"
docker run --rm --network none --entrypoint node "$IMAGE" -e \\
 'const c=require("crypto"),f=require("fs");process.stdout.write(c.createHash("sha256").update(f.readFileSync("/app/src/index.mjs")).digest("hex")+"\\n")' > "$BACKUP/candidate-index.sha256"
python3 - "$BACKUP" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1])
proof=json.loads((p/'index-patch-proof.json').read_text())
if proof['before']!=(p/'live-index.sha256').read_text().split()[0]:
 raise SystemExit('Inherited index differs from live runtime index; stop before live changes')
if proof['after']!=(p/'candidate-index.sha256').read_text().strip():
 raise SystemExit('Patched index in candidate differs from audited proof')
PY
for module in auth-http logical-character-catalog-startup personal-character-media-service personal-campaign-attachment-service;do
 actual=$(docker run --rm --network none --entrypoint node "$IMAGE" -e \\
  "const c=require('crypto'),f=require('fs');process.stdout.write(c.createHash('sha256').update(f.readFileSync('/app/src/$module.mjs')).digest('hex'))")
 [[ "$actual" == "$(hash "$ROOT/api-overlay/src/$module.mjs")" ]] || die "Candidate module differs: $module"
done
echo 'Backing up and restoring isolated clone'`);
script=replace(script,`docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \\
 < "$ROOT/049_vtt_personal_character_media.sql" > "$BACKUP/clone-migration.log" 2>&1`,
 `for migration in 050_vtt_character_wizard_media.sql 051_vtt_personal_campaign_attachments.sql;do
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" \\
  < "$ROOT/$migration" > "$BACKUP/clone-$migration.log" 2>&1
done
docker exec "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d "$CLONE" -c \\
 "UPDATE hollowgate_vtt.personal_campaign_attachment_settings SET enabled=true WHERE singleton" >/dev/null`);
script=replace(script,"echo 'Testing candidate personal media, privacy and atomic source/crop on clone ONLY'",
 "echo 'Testing complete wizard/media/assignment/CAS/privacy/revocation on clone ONLY'");
script=script.replaceAll('personal-media-clone-smoke.mjs','personal-flow-clone-smoke.mjs')
 .replaceAll('PERSONAL_MEDIA_CANDIDATE_CLONE_OK','PERSONAL_FLOW_CANDIDATE_CLONE_OK');
script=replace(script,'docker exec "$PG" dropdb -U hollowgate "$CLONE"\ncreated=0',
 `echo 'Booting FULL candidate API against clone, without published ports'
qa_created=1
docker run -d --name "$QA_API" "\${runtime_identity[@]}" --network hollowgate-db --volumes-from "$API":ro \\
 --env-file "$BACKUP/clone-api.env" -e PGDATABASE="$CLONE" -e API_BIND_HOST=127.0.0.1 \\
 --entrypoint node "$IMAGE" /app/src/index.mjs > "$BACKUP/clone-api-container-id"
clone_ready=0
for attempt in {1..20};do
 if docker exec "$QA_API" node -e \\
  'fetch("http://127.0.0.1:"+(process.env.PORT||3000)+"/ready").then(async r=>{const b=await r.json();if(!r.ok||b.database!=="ready")process.exit(1)}).catch(()=>process.exit(1))' \\
  >/dev/null 2>&1;then clone_ready=1;break;fi
 if [[ $(docker inspect -f '{{.State.Running}}' "$QA_API") != true ]];then break;fi
 sleep 1
done
docker logs "$QA_API" > "$BACKUP/clone-api.log" 2>&1
if (( ! clone_ready ));then tail -n 25 "$BACKUP/clone-api.log" >&2;die 'Full candidate API failed clone startup';fi
docker exec "$QA_API" node -e \\
 'fetch("http://127.0.0.1:"+(process.env.PORT||3000)+"/vtt/catalog/logical-characters/wizard",{method:"POST"}).then(r=>{if(r.status!==401)process.exit(1)}).catch(()=>process.exit(1))'
docker rm -f "$QA_API" >/dev/null
qa_created=0
echo PERSONAL_FLOW_FULL_API_CLONE_OK
docker exec "$PG" dropdb -U hollowgate "$CLONE"
created=0`);
script=replace(script,'runtime_user=$(docker inspect -f \'{{.Config.User}}\' "$API")',
 `runtime_user=$(docker inspect -f '{{.Config.User}}' "$API")
[[ "$runtime_user" != 0 && "$runtime_user" != 0:* && "$runtime_user" != root && "$runtime_user" != root:* ]] || die 'Live runtime identity is root; refuse'`);
script=replace(script,`docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \\
 < "$ROOT/049_vtt_personal_character_media.sql" > "$BACKUP/production-migration.log" 2>&1`,
 `for migration in 050_vtt_character_wizard_media.sql 051_vtt_personal_campaign_attachments.sql;do
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate \\
  < "$ROOT/$migration" > "$BACKUP/production-$migration.log" 2>&1
done`);
script=replace(script,"install -o hgadmin -g hgadmin -m 0644 \"$ROOT/vtt/index.html\"",
 `[[ $(curl -sS --max-time 20 -X POST -o /dev/null -w '%{http_code}' "$BASE/vtt/catalog/logical-characters/wizard") == 401 ]] || die 'Wizard route missing or not protected'
[[ $(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/vtt/campaigns/b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b/personal-character-sheets/00000000-0000-4000-8000-000000000001") == 401 ]] || die 'Personal campaign route missing or not protected'
install -o hgadmin -g hgadmin -m 0644 "$ROOT/vtt/index.html"`);
script=replace(script,"ready || die 'Final readiness failed'\nchanged=0",
 `ready || die 'Final readiness failed'
# Activate attachment only AFTER both candidate API and public UI are verified.
docker exec "$PG" psql -X -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c \\
 "UPDATE hollowgate_vtt.personal_campaign_attachment_settings SET enabled=true WHERE singleton" >/dev/null
[[ $(docker exec "$PG" psql -XAt -U hollowgate -d hollowgate -c \\
 "SELECT enabled FROM hollowgate_vtt.personal_campaign_attachment_settings WHERE singleton") == t ]] || die 'Attachment activation failed'
changed=0`);
script=replace(script,"echo 'Personal portraits only; campaign assignment is NOT fixed by this release. Real-user image acceptance required.'",
 "echo 'Wizard images and explicit personal attachment installed; no live PG assigned or ownership changed by installer. GM/player acceptance still required.'");
script=script.replaceAll('additive personal media SQL','additive wizard/attachment SQL; shared attachment gate disabled');
// Candidate image identity is checked only after compose has actually switched
// the live API; a successful `up -d` alone is not proof.
script=replace(script,'docker inspect "$API" > "$BACKUP/candidate-api.json"',
 `docker inspect "$API" > "$BACKUP/candidate-api.json"
[[ $(docker inspect -f '{{.Image}}' "$API") == "$(docker image inspect -f '{{.Id}}' "$IMAGE")" ]] || die 'Candidate API image is not active'`);
// Refuse ambiguous/duplicated installer text before freezing the bundle.
for(const [pattern,label] of [
 [/PERSONAL_FLOW_42B_RELEASE_OK/g,'final release marker'],
 [/Building candidate on the verified live image/g,'build step'],
 [/Booting FULL candidate API/g,'full clone boot'],
 [/Personal portraits only;/g,'stale 41b acceptance text'],
 [/personal-media-clone-smoke/g,'stale clone smoke name'],
 [/049_vtt_personal_character_media\.sql/g,'stale 049 migration'],
 [/v\.replace\('/g,'unexpected env rewrite'],
])if((script.match(pattern)||[]).length!==1&&!/stale|unexpected/.test(label))throw Error('Installer marker count invalid: '+label);
if((script.match(/user's request/g)||[]).length)throw Error('Installer text was corrupted');
put('release-personal-flow-42b.sh',script);
for(const name of ['050_vtt_character_wizard_media.sql','051_vtt_personal_campaign_attachments.sql'])
 put(name,read('deploy/aruba/sql/'+name));
put('personal-flow-clone-smoke.mjs',read('deploy/aruba/qa/personal-flow-clone-smoke.mjs'));
mkdirSync(resolve(out,'api-overlay/src'),{recursive:true});
const modules=['auth-http','logical-character-catalog-startup','personal-character-media-service','personal-campaign-attachment-service'];
for(const name of modules)put('api-overlay/src/'+name+'.mjs',read('apps/aruba-api/src/'+name+'.mjs'));
put('api-overlay/patch-index.mjs',read('deploy/aruba/production/patch-personal-attachments-index.mjs'));
put('api-overlay/Dockerfile',`ARG HG_BASE_IMAGE
FROM \${HG_BASE_IMAGE} AS original
FROM original AS patched
USER 0:0
COPY --chmod=0644 patch-index.mjs /tmp/patch-index.mjs
RUN node /tmp/patch-index.mjs --apply
FROM original
COPY --from=patched --chmod=0644 /app/src/index.mjs /app/src/index.mjs
COPY --from=patched --chmod=0644 /app/personal-attachments-index-proof.json /app/personal-attachments-index-proof.json
`+modules.map(name=>`COPY --chmod=0644 src/${name}.mjs /app/src/${name}.mjs\n`).join(''));
put('API-BASELINE.SHA256SUMS',['auth-http','logical-character-catalog-startup','personal-character-media-service']
 .map(name=>hash(readFileSync('.local/hg-personal-media-41b/api-overlay/src/'+name+'.mjs'))+'  src/'+name+'.mjs\n').join(''));
cpSync(resolve('deploy/aruba/dist/vtt-pilot'),resolve(out,'vtt'),{recursive:true});
put('BUILD.txt','Personal flow 42b: original wizard step 6 photo+cover and explicit campaign attachment.\nCanonical owner/campaign_id/private Note/media unchanged on attachment.\nNo imported ownership backfill, claims or availability inferred.\nSQL 050/051 and services, real UI regression tests; not production acceptance.\nMandatory clone tests + FULL candidate index boot before live SQL/API/UI.\nRestricted runtime identity preserved; inherited index patched at exactly two explicit anchors and audited.\nAttachment defaults off in SQL until BOTH public API+UI are verified; rollback disables shared access without deleting user data.\n');
const files=[];function walk(dir){for(const e of readdirSync(dir,{withFileTypes:true})){
 const p=resolve(dir,e.name);if(e.isDirectory())walk(p);else files.push(p);
}}
walk(out);
put('SHA256SUMS',files.sort().map(p=>hash(readFileSync(p))+'  '+relative(out,p).replaceAll('\\','/')+'\n').join(''));
console.log(out);
