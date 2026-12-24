import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Pool} from 'pg';
import {createPersonalCharacterMediaService} from '/app/src/personal-character-media-service.mjs';
import {configureLogicalCharacterCatalog} from '/app/src/logical-character-catalog-startup.mjs';
import {createLogicalCharacterService} from '/app/src/logical-character-service.mjs';
const database=process.argv[2];
assert.match(database??'',/^hg_media_qa_\d+$/);
assert.notEqual(database,process.env.PGDATABASE);
const password=(await readFile(process.env.POSTGRES_PASSWORD_FILE,'utf8')).trim();
const pool=new Pool({host:process.env.PGHOST,port:Number(process.env.PGPORT??5432),user:process.env.PGUSER,
 password,database,max:1,connectionTimeoutMillis:5000});
try{
 assert.equal((await pool.query('SELECT current_database() AS db')).rows[0].db,database);
 const catalog=await configureLogicalCharacterCatalog({flag:'true',logicalCharacters:createLogicalCharacterService({pool}),pool});
 assert(catalog.media,'Candidate startup must detect media SQL/grants');
 const owner='78e9543f-bb7c-440b-a8fb-bccb4f966295',other='3c298159-e7d1-4507-ad06-b44765968162';
 const body={name:'QA CLONE ONLY personal media',ruleset:'hsc',sheetData:{
  style:'Jock',viaggio:'Campione',ambiti:{},abilita:{},tratti:[],equipment:[],notes:'private QA'}};
 const created=(await catalog.create(owner,body)).character;
 assert.equal(created.campaignId,null);
 const media=createPersonalCharacterMediaService({pool});
 const dataBase64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRk0AAAAASUVORK5CYII=';
 const image={revision:0,mimeType:'image/png',dataBase64};
 const bundle={portrait:image,source:image};
 await assert.rejects(()=>media.savePortrait(other,created.id,bundle),{status:404});
 const saved=await media.savePortrait(owner,created.id,bundle);
 assert.deepEqual(saved.media,{portrait:1,source:1});
 for(const role of ['portrait','source']){
  assert.equal((await media.read(owner,created.id,role)).dataBase64,dataBase64);
  await assert.rejects(()=>media.read(other,created.id,role),{status:404});
 }
 await assert.rejects(()=>media.savePortrait(owner,created.id,{
  portrait:image,source:{...image,revision:1},
 }),{status:409});
 assert.equal((await media.read(owner,created.id,'source')).revision,1,'Failed crop must roll back source');
 const fresh=(await catalog.read(owner,created.id)).character;
 assert.equal(fresh.campaignId,null);
 assert.equal(fresh.logicalOwnerId,owner);
 assert.equal(fresh.revision,created.revision);
 assert.deepEqual(fresh.sheetData,created.sheetData);
 assert.deepEqual(fresh.personalMedia,{portrait:1,source:1});
 assert((await catalog.list(owner)).characters.some(row=>row.id===created.id&&row.personalMedia.portrait===1));
 await assert.rejects(()=>pool.query('SELECT * FROM hollowgate_vtt.personal_character_media'),{code:'42501'});
 await catalog.archive(owner,created.id,{revision:fresh.revision});
 await assert.rejects(()=>media.read(owner,created.id,'portrait'),{status:404});
 console.log('PERSONAL_MEDIA_CANDIDATE_CLONE_OK: unassigned portrait/source, atomic rollback, private owner, unchanged Note/sheet, archive');
}finally{await pool.end();}
