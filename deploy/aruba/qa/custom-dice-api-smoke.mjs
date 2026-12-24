import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

// Never use real users or production: the caller seeds synthetic clone-only
// actors/sessions and supplies the loopback URL of an isolated candidate API.
export async function smokeCustomDiceApi({baseURL,state,origin,revoke}){
 const {gm,player,other,campaign}=state;
 const call=async(actor,path,method='GET',body,expected=200,extra={})=>{
  const r=await fetch(baseURL+path,{method,redirect:'error',headers:{
   cookie:`__Host-hg_session=${actor.token}`,origin,
   ...(body!==undefined?{'content-type':'application/json'}:{}),...extra,
  },...(body!==undefined?{body:JSON.stringify(body)}:{})});
  assert.equal(r.status,expected,`${method} ${path}: unexpected status ${r.status}`);
  return r;
 };
 const json=async(...args)=>(await call(...args)).json();
 const root=`/vtt/campaigns/${campaign}`;
 const boot=await json(player,'/vtt/bootstrap');
 assert.equal(boot.capabilities.diceLibraryCore.read,true);
 assert.equal(boot.capabilities.diceFaceImages.read,true);
 const folder=(await json(player,root+'/dice-folders','POST',{name:'Native QA',parentFolderId:null},201)).folder;
 const numeric={name:'Native QA die',sides:6,definitionMode:'numeric',faces:[],folderId:folder.id};
 const die=(await json(player,root+'/custom-dice','POST',numeric,201)).die;
 assert.equal(die.folderId,folder.id);
 assert.equal((await json(gm,root+'/custom-dice')).dice.length,0);
 const imageBody={mimeType:'image/png',dataBase64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRk0AAAAASUVORK5CYII='};
 const upload=root+`/custom-dice/${die.id}/face-images`;
 const [a,b]=await Promise.all([json(player,upload,'POST',imageBody,201),json(player,upload,'POST',imageBody,201)]);
 assert.equal(a.imageId,b.imageId);assert.notEqual(a.leaseId,b.leaseId);
 const imageURL=a.publicUrl;
 await call(gm,imageURL,'GET',undefined,404);
 await call(other,imageURL,'GET',undefined,404);
 const faces=Array.from({length:6},(_,i)=>({index:i+1,role:'single',numericValue:i+1,
  visual:{kind:'image',assetPath:a.assetPath,publicUrl:a.publicUrl},label:'',resultGroup:null,isLibraryIcon:i===0}));
 const definition={name:'Native image die',sides:6,definitionMode:'faces',faces};
 const updated=(await json(player,root+`/custom-dice/${die.id}`,'PATCH',definition)).die;
 assert.equal(updated.faces[0].visual.assetPath,a.imageId);
 await json(player,upload+'/'+a.imageId,'DELETE',{leaseId:a.leaseId});
 await json(player,upload+'/'+a.imageId,'DELETE',{leaseId:b.leaseId});
 await call(player,imageURL);
 await call(gm,root+`/custom-dice/${die.id}`,'PATCH',{name:'Forbidden'},404);
 const createNote=async actor=>(await json(actor,'/vtt/campaign-notes','POST',{
  campaignId:campaign,title:'Native Note',parentId:null,scope:'shared',
 },201)).note;
 const note=await createNote(player),foreign=await createNote(other);
 const doc={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'\u200b',marks:[{
  type:'inlineDice',attrs:{mode:'custom',customDie:{...updated}},
 }]}]}]};
 const noteBody=visibility=>({campaignId:campaign,title:'Native Note',contentRich:doc,position:0,visibility});
 await json(other,`/vtt/campaign-notes/${foreign.id}`,'PATCH',noteBody('all'),403);
 await json(player,`/vtt/campaign-notes/${note.id}`,'PATCH',noteBody('private'));
 await call(other,imageURL,'GET',undefined,404);
 await call(gm,imageURL); // Real GM Note permission, not library enumeration.
 assert.equal((await json(gm,root+'/custom-dice')).dice.length,0);
 await json(player,`/vtt/campaign-notes/${note.id}`,'PATCH',noteBody('all'));
 const shared=await call(other,imageURL),etag=shared.headers.get('etag');
 assert.ok(etag);
 await call(other,imageURL,'GET',undefined,304,{'if-none-match':etag});
 await json(player,`/vtt/campaign-notes/${note.id}`,'PATCH',noteBody('private'));
 await call(other,imageURL,'GET',undefined,404,{'if-none-match':etag});
 const messageId=randomUUID(),roll={visibility:'public',sourceItems:[{kind:'custom-die',customDie:updated}]};
 await json(player,root+'/chat','POST',{id:messageId,kind:'roll',content:'Native roll',roll},201);
 await call(other,imageURL);
 const quoted=(await json(other,root+'/chat','POST',{kind:'message',content:'Native quote',
  quote:{kind:'roll',content:'Native roll',senderName:'QA',diceFaces:[{face:faces[0],count:1}]},
 },201)).message;
 await json(player,root+'/chat/'+messageId,'DELETE');
 await call(other,imageURL);
 if(revoke){
  await revoke(other.id,false);
  await call(other,imageURL,'GET',undefined,404,{'if-none-match':etag});
  await revoke(other.id,true);
 }
 await json(other,root+'/chat/'+quoted.id,'DELETE');
 await call(other,imageURL,'GET',undefined,404);
 await json(player,root+`/custom-dice/${die.id}`,'DELETE');
 console.log('CUSTOM_DICE_CANDIDATE_API_QA_OK: native HTTP + database, private libraries, concurrent leases, Note privacy/ETag, chat/quote retention and membership revocation.');
}

if(process.env.HG_DICE_QA_STATE){
 if(!/^hg_dice_clone_/.test(process.env.PGDATABASE??''))throw Error('Candidate API QA forbidden outside clone');
 const {Pool}=await import('pg');
 const {readFile}=await import('node:fs/promises');
 const state=JSON.parse(process.env.HG_DICE_QA_STATE);
 const pool=new Pool({host:process.env.PGHOST,port:Number(process.env.PGPORT??5432),
  user:process.env.PGUSER,database:process.env.PGDATABASE,
  password:(await readFile(process.env.POSTGRES_PASSWORD_FILE,'utf8')).trim()});
 try{
  await smokeCustomDiceApi({baseURL:'http://127.0.0.1:'+Number(process.env.PORT??3000),state,origin:process.env.AUTH_ORIGIN,
   revoke:(actor,active)=>pool.query("SELECT hollowgate_vtt.set_campaign_membership($1,$2,$3,'player',$4)",[state.gm.id,state.campaign,actor,active])});
 }finally{await pool.end();}
}
