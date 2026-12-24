import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCustomDieDefinition as validate,validateCustomDiePatch} from '../src/custom-die-contract.mjs';
import {createCustomDieService} from '../src/custom-die-service.mjs';
import {validateCustomDieDefinition as originalValidate} from '../../../src/app/components/session/dice/diceCustomDie.ts';

const uuid=n=>'b2000000-0000-4000-8000-'+String(n).padStart(12,'0');
const actor=uuid(1),campaign=uuid(2),dieId=uuid(3);
const face=(index,role='single')=>({index,role,visual:{kind:'icon',iconName:'Star'},numericValue:index});
export const numeric={name:'Dado numerico',sides:999,definitionMode:'numeric',faces:[]};
export const symbolic={name:'Esiti',sides:6,faces:Array.from({length:6},(_,i)=>face(i+1))};
test('native Custom core preserves numeric, face, text and percentile definitions',()=>{
 const percentile={name:'Percentile',sides:100,resultDisplayMode:'grouped',faces:[
  ...Array.from({length:10},(_,i)=>face(i+1,'tens')),
  ...Array.from({length:10},(_,i)=>face(i+1,'units'))],quickRollQuantity:500};
 const text=structuredClone(symbolic);
 text.faces[0]={...text.faces[0],visual:{kind:'text',text:'Prima\nSeconda'},numericValue:null,resultGroup:2};
 for(const input of [numeric,symbolic,percentile,text]){
  const result=validate(input);
  assert.equal(originalValidate(result).valid,true,'Native normalized definition must remain compatible with original engine');
  assert.equal(result.textureScale,138);
  assert.notEqual(result.faces,input.faces);
 }
 assert.equal(validate({...numeric,quickRollQuantity:1000}).quickRollQuantity,1000);
});
test('Custom core rejects malformed shapes, foreign metadata, URLs and inline binary',()=>{
 const invalid=[null,[],{}, {...numeric,name:' '},{...numeric,sides:1000},
  {...numeric,sides:1},{...numeric,sides:2.5},{...numeric,quickRollQuantity:0},
  {...numeric,quickRollQuantity:1001},{...numeric,definitionMode:'unexpected'},
  {...numeric,resultDisplayMode:'grouped'},{...numeric,faces:[face(1)]},
  {...numeric,ownerProfileId:actor},{...numeric,campaignId:campaign},
  {...numeric,folderId:uuid(4)},{...numeric,bodyColor:'red'},
  {...numeric,iconName:'<script>'},{...numeric,effectsEnabled:'true'},
  {...numeric,textureScale:99},{...numeric,skinId:'external'},
  {...symbolic,faces:symbolic.faces.slice(1)},
  {...symbolic,faces:symbolic.faces.map(()=>face(1))},
  {...symbolic,faces:symbolic.faces.map((f,i)=>i===0?{...f,role:'tens'}:f)},
  {...symbolic,faces:symbolic.faces.map(f=>({...f,numericValue:Infinity}))},
  {...symbolic,faces:symbolic.faces.map(f=>({...f,resultGroup:-1}))},
  {...symbolic,faces:symbolic.faces.map(f=>({...f,isLibraryIcon:'yes'}))},
  {...symbolic,faces:symbolic.faces.map(f=>({...f,visual:{kind:'text',text:'a\nb\nc'}}))},
  {...symbolic,faces:symbolic.faces.map(f=>({...f,visual:{kind:'icon',iconName:null}}))},
  {...symbolic,faces:symbolic.faces.map(f=>({...f,visual:{kind:'image',assetPath:'secret',publicUrl:'https://example.org/private'}}))},
  {...symbolic,faces:symbolic.faces.map(f=>({...f,visual:{kind:'image',assetPath:'x',publicUrl:'data:image/png;base64,AA=='}}))}];
 for(const value of invalid)assert.throws(()=>validate(value));
 assert.throws(()=>validateCustomDiePatch({}));
 assert.throws(()=>validateCustomDiePatch({id:dieId,name:'spoof'}));
 assert.deepEqual(validateCustomDiePatch({name:' Aggiornato ',iconName:null}),{name:'Aggiornato',iconName:null});
});
function row(data=validate(symbolic)){
 return {id:dieId,campaign_id:campaign,owner_id:actor,definition:data,
  sort_order:0,created_at:'2026-11-27T00:00:00Z',updated_at:'2026-11-27T00:00:00Z'};
}
test('core persistence passes trusted actor/campaign separately and never trusts owner fields',async()=>{
 const calls=[];
 const service=createCustomDieService({pool:{async query(sql,args){calls.push({sql,args});return {rows:[row()]};}}});
 const result=await service.create(actor,campaign,{id:dieId,...symbolic});
 assert.equal(result.die.ownerProfileId,actor);
 assert.equal(result.die.folderId,null);
 assert.deepEqual(calls[0].args.slice(0,3),[actor,campaign,dieId]);
 assert.equal(calls[0].args[4],true);
 assert.equal(JSON.parse(calls[0].args[3]).name,'Esiti');
 await assert.rejects(()=>service.create(actor,campaign,{...symbolic,ownerProfileId:uuid(5)}),/Campi/);
 assert.equal(calls.length,1,'Rejected metadata cannot reach the database');
 await service.update(actor,campaign,dieId,{name:' Nuovo '});
 assert.equal(calls[1].args[4],false);
 assert.deepEqual(JSON.parse(calls[1].args[3]),{name:'Nuovo'});
 await service.list(actor,campaign);
 assert.deepEqual(calls[2].args,[actor,campaign]);
});
test('core persistence fails closed and maps only its specific quota errors',async()=>{
 const absent=createCustomDieService({pool:{query:async()=>({rows:[]})}});
 await assert.rejects(()=>absent.update(actor,campaign,dieId,{name:'x'}),e=>e.status===404);
 await assert.rejects(()=>absent.remove(actor,campaign,dieId),e=>e.status===404);
 await assert.rejects(()=>absent.list('bad',campaign),e=>e.status===400);
 for(const [code,message,status] of [['22023','Invalid Custom die definition',400],
  ['23505','duplicate',409],['P0001','Custom dice metadata quota reached',409]]){
  const failing=createCustomDieService({pool:{query:async()=>{throw Object.assign(Error(message),{code});}}});
  await assert.rejects(()=>failing.create(actor,campaign,numeric),e=>e.status===status);
 }
 const unexpected=Error('Connection lost');
 const failing=createCustomDieService({pool:{query:async()=>{throw unexpected;}}});
 await assert.rejects(()=>failing.create(actor,campaign,numeric),e=>e===unexpected);
});
