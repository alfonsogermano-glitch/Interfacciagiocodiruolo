import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
const api=name=>readFileSync(new URL('../../../apps/aruba-api/src/'+name,import.meta.url),'utf8');
test('deletion is opt-in with exact owner confirmation',()=>{
 const service=api('campaign-service.mjs');
 assert.match(service,/deletionEnabled=false/);
 assert.match(service,/confirmationName/);
 assert.match(service,/delete_owned_campaign/);
 const http=api('auth-http.mjs');
 assert.match(http,/req\.method==='DELETE'/);
 assert.match(http,/campaignDelete:\{read:false,write:true\}/);
});
test('dialog states preservation and requires exact typed name',()=>{
 const dialog=read('ArubaDeleteCampaignDialog.tsx');
 assert.match(dialog,/La cancellazione è definitiva e non può essere annullata/);
 assert.match(dialog,/PG personali dei giocatori resteranno nei rispettivi account/);
 assert.match(dialog,/Le altre campagne non saranno modificate/);
 assert.match(dialog,/name!==campaign\.name/);
});
test('database routine detaches personal sheets before deleting campaign',()=>{
 const sql=readFileSync(new URL('../../../deploy/aruba/sql/054_vtt_delete_owned_campaign.sql',import.meta.url),'utf8');
 assert.match(sql,/pg_actor|p_actor/);
 assert.match(sql,/v_name IS DISTINCT FROM p_confirmation_name/);
 assert.match(sql,/UPDATE hollowgate_vtt\.character_drafts/);
 assert.match(sql,/DELETE FROM hollowgate_vtt\.campaigns/);
});
