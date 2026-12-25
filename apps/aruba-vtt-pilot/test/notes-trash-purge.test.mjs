import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {purgeArubaCampaignTrashItem} from '../src/campaign-notes-client.mjs';

const campaign='00000000-0000-4000-8000-000000000001';
const item='00000000-0000-4000-8000-000000000002';
test('purge trash item posts exact owner-scoped request and requires confirmation',async()=>{
 const calls=[];
 const fetcher=async(url,options)=>{
  calls.push({url,options});
  return new Response(JSON.stringify({purgedId:item,kind:'note'}),
   {status:200,headers:{'content-type':'application/json'}});
 };
 assert.equal(await purgeArubaCampaignTrashItem(fetcher,campaign,'note',item),item);
 assert.equal(calls[0].url,'/vtt/campaign-notes/trash/purge');
 assert.equal(calls[0].options.method,'POST');
 assert.equal(calls[0].options.credentials,'same-origin');
 assert.deepEqual(JSON.parse(calls[0].options.body),{campaignId:campaign,kind:'note',itemId:item});
 const bad=async()=>new Response(JSON.stringify({purgedId:'other',kind:'note'}),
  {status:200,headers:{'content-type':'application/json'}});
 await assert.rejects(()=>purgeArubaCampaignTrashItem(bad,campaign,'note',item),/non confermata/);
 await assert.rejects(()=>purgeArubaCampaignTrashItem(fetcher,campaign,'other',item),/Tipo Cestino/);
});
test('Aruba trash hook binds individual purge to owner-only capability and API route',()=>{
 const hook=readFileSync(new URL('../src/ArubaOriginalNotesTrash.ts',import.meta.url),'utf8');
 assert.match(hook,/purgeArubaCampaignTrashItem/);
 assert.match(hook,/canPurge=enabled&&identity\.isGm&&identity\.trashPurgeEnabled===true/);
 assert.match(hook,/purgeNote:\(id:string\)=>purge\('note',id\)/);
 assert.match(hook,/purgeFolder:\(id:string\)=>purge\('folder',id\)/);
 const http=readFileSync(new URL('../../aruba-api/src/auth-http.mjs',import.meta.url),'utf8');
 assert.match(http,/\/vtt\/campaign-notes\/trash\/purge/);
 assert.match(http,/campaignNotes\.purgeTrash/);
 const sql=readFileSync(new URL('../../../deploy/aruba/sql/085_vtt_campaign_trash_purge_item.sql',import.meta.url),'utf8');
 assert.match(sql,/purge_owned_campaign_trash_note/);
 assert.match(sql,/purge_owned_campaign_trash_folder/);
 assert.match(sql,/status='archived'/);
});
