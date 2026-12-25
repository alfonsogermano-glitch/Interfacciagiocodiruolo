import {readFileSync,writeFileSync} from 'node:fs';
const src='deploy/aruba/production/release-parity-188.sh';
const dst='deploy/aruba/production/release-parity-188b.sh';
let s=readFileSync(src,'utf8');
s=s.replaceAll('20261224-parity-188','20261224-parity-188b');
s=s.replaceAll('hg-parity-188','hg-parity-188b');
s=s.replaceAll('.parity-188.','.parity-188b.');
s=s.replaceAll('hg_parity_188_','hg_parity_188b_');
s=s.replaceAll('hollowgate-api:parity-188','hollowgate-api:parity-188b');
s=s.replaceAll('PARITY_188','PARITY_188B');
const between=(text,startMarker,endMarker,replacement)=>{
 const start=text.indexOf(startMarker);
 const end=text.indexOf(endMarker,start);
 if(start<0||end<0)throw Error('marker not found: '+startMarker);
 return text.slice(0,start)+replacement+text.slice(end);
};
s=between(s,'sql_preconditions(){','apply_migrations(){',`sql_preconditions(){
 local out
 out=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d hollowgate -c "
SELECT
 (to_regprocedure('hollowgate_vtt.delete_native_catalog_media(uuid,text,uuid,integer,text)') IS NULL),
 (to_regprocedure('hollowgate_vtt.save_owned_campaign_document_before_images_046(uuid,uuid,text,jsonb)') IS NOT NULL),
 (position('sync_map_note_images' in pg_get_functiondef('hollowgate_vtt.save_owned_campaign_document(uuid,uuid,text,jsonb)'::regprocedure))>0),
 (to_regprocedure('hollowgate_vtt.assign_native_catalog_entry(uuid,text,uuid,integer,uuid)') IS NOT NULL),
 (to_regclass('hollowgate_vtt.campaign_documents') IS NOT NULL),
 (to_regclass('hollowgate_vtt.catalog_entity_media') IS NOT NULL),
 pg_has_role('hollowgate_auth_app','hollowgate_api_runtime','MEMBER');") || return 1
 [[ $out == 't|t|t|t|t|t|t' ]]
}
verify_schema(){
 local db=$1 out
 out=$(docker exec "$PG" psql -XAt -v ON_ERROR_STOP=1 -U hollowgate -d "$db" -c "
SELECT
 (to_regprocedure('hollowgate_vtt.delete_native_catalog_media(uuid,text,uuid,integer,text)') IS NOT NULL),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.delete_native_catalog_media(uuid,text,uuid,integer,text)','EXECUTE'),
 (position('notes-order' in pg_get_constraintdef((SELECT oid FROM pg_constraint WHERE conname='campaign_documents_document_key_check' LIMIT 1)))>0),
 (position('notes-order' in pg_get_functiondef('hollowgate_vtt.save_owned_campaign_document_before_images_046(uuid,uuid,text,jsonb)'::regprocedure))>0),
 (position('sync_map_note_images' in pg_get_functiondef('hollowgate_vtt.save_owned_campaign_document(uuid,uuid,text,jsonb)'::regprocedure))>0),
 has_function_privilege('hollowgate_auth_app','hollowgate_vtt.save_owned_campaign_document(uuid,uuid,text,jsonb)','EXECUTE');") || return 1
 [[ $out == 't|t|t|t|t|t' ]]
}
`);
const leftovers=s.split('\n').filter(line=>/20261224-parity-188(?!b)|hg-parity-188(?!b)|hollowgate-api:parity-188(?!b)|PARITY_188(?!B)/.test(line));
if(leftovers.length)throw Error('leftover 188 reference: '+leftovers[0]);
writeFileSync(dst,s);
console.log('wrote',dst);
