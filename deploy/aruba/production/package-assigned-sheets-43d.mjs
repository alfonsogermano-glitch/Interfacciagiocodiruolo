import {mkdirSync,existsSync,readFileSync,writeFileSync,cpSync,readdirSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';

const out=resolve('.local/hg-assigned-sheets-43d');
if(existsSync(out))throw Error('Immutable 43d bundle exists; never overwrite');
mkdirSync(out,{recursive:true});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=path=>readFileSync(path,'utf8').replace(/\r\n/g,'\n');
const put=(path,value)=>writeFileSync(resolve(out,path),value.replace(/\r\n/g,'\n'));

const release=read('deploy/aruba/production/release-assigned-sheets-43d.sh');
for(const marker of [
 'ASSIGNED_SHEETS_43D_PREFLIGHT_OK',
 'ASSIGNED_SHEETS_43D_RELEASE_OK',
 'ASSIGNED_SHEETS_FULL_API_CLONE_OK',
 'HG_ALLOW_PRODUCTION=1',
 'DROP FUNCTION hollowgate_vtt.list_assigned_member_player_character_sheets(uuid,uuid)',
])if((release.split(marker).length-1)!==1)throw Error('Release marker count invalid: '+marker);
if(release.includes('personal-flow-42b/SHA256SUMS'))throw Error('Stale 42b bundle path');
if(/release-assigned-sheets-43\.sh/.test(release))throw Error('Stale 43 script self-reference');
if(!release.includes('docker run --rm -i "${runtime_identity[@]}" --network hollowgate-db --volumes-from "$API":ro \\\n --env-file "$BACKUP/qa.env" -e HG_ALLOW_PRODUCTION=1'))
 throw Error('Production smoke must attach stdin');
if(!release.includes("grep -q '^ASSIGNED_SHEETS_CANDIDATE_CLONE_OK:' \"$BACKUP/production-smoke.log\""))
 throw Error('Production smoke marker check missing');
put('release-assigned-sheets-43d.sh',release);

put('052_vtt_assigned_member_player_sheets.sql',
 read('deploy/aruba/sql/052_vtt_assigned_member_player_sheets.sql'));
const smoke=read('deploy/aruba/qa/assigned-sheets-clone-smoke.mjs');
if(smoke.includes('character_player_assignments'))
 throw Error('Clone smoke must not read assignment tables directly');
put('assigned-sheets-clone-smoke.mjs',smoke);

mkdirSync(resolve(out,'api-overlay/src'),{recursive:true});
for(const name of ['player-character-service','personal-campaign-attachment-service'])
 put('api-overlay/src/'+name+'.mjs',read('apps/aruba-api/src/'+name+'.mjs'));
put('api-overlay/Dockerfile',`ARG HG_BASE_IMAGE
FROM \${HG_BASE_IMAGE}
COPY --chmod=0644 src/player-character-service.mjs /app/src/player-character-service.mjs
COPY --chmod=0644 src/personal-campaign-attachment-service.mjs /app/src/personal-campaign-attachment-service.mjs
`);

const unchanged=['auth-http','logical-character-catalog-startup','personal-character-media-service'];
put('API-UNCHANGED.SHA256SUMS',unchanged.map(name=>
 hash(readFileSync('.local/hg-personal-flow-42b/api-overlay/src/'+name+'.mjs'))+'  src/'+name+'.mjs\n').join(''));

put('BUILD.txt',`Assigned-only player Schede 43d: additive fix, no UI or ownership change.
The player session list uses list_assigned_member_player_character_sheets.
Unassigned campaign-native PGs stay in the GM catalog and remain claimable.
Explicit personal attachments are still merged by the existing 42b service.
SQL 052 is additive; rollback restores the prior API and drops only that function.
Claim discovery, assignments, Notes, media, ownership and campaign links untouched.
43d retains the 43b runtime-safe smoke and waits up to 90 seconds for both
container-local and public readiness after recreation. On failure it records
the candidate logs before rolling back.
The production smoke now attaches stdin and requires its success marker.
Real-user reload acceptance remains required after release.
`);

const files=[];
function walk(dir){
 for(const entry of readdirSync(dir,{withFileTypes:true})){
  const path=resolve(dir,entry.name);
  if(entry.isDirectory())walk(path);else files.push(path);
 }
}
walk(out);
put('SHA256SUMS',files.sort().map(path=>
 hash(readFileSync(path))+'  '+relative(out,path).replaceAll('\\','/')+'\n').join(''));
console.log(out);
