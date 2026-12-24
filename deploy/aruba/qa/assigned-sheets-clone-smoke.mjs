// Candidate API services + restricted runtime user. Read-only against clone.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Pool} from 'pg';
import {createCharacterService} from '/app/src/character-service.mjs';
import {createPlayerCharacterService} from '/app/src/player-character-service.mjs';
import {createCharacterAssignmentService} from '/app/src/character-assignment-service.mjs';
import {createCharacterPortraitService} from '/app/src/character-portrait-service.mjs';
import {configurePersonalCampaignAttachments} from '/app/src/personal-campaign-attachment-service.mjs';

const database=process.argv[2];
const production=process.env.HG_ALLOW_PRODUCTION==='1';
if(production){
 assert.equal(database,'hollowgate','production smoke must target hollowgate');
}else{
 assert.match(database??'',/^hg_assigned_qa_\d+$/);
 assert.notEqual(database,process.env.PGDATABASE);
}
const password=(await readFile(process.env.POSTGRES_PASSWORD_FILE,'utf8')).trim();
const player='78e9543f-bb7c-440b-a8fb-bccb4f966295';
const campaign='b597f5f7-1dc8-42f1-aa2e-c0de3a79e20b';
const expected={
 old:Number(process.env.HG_EXPECTED_OLD),
 assigned:Number(process.env.HG_EXPECTED_ASSIGNED),
 claimable:Number(process.env.HG_EXPECTED_CLAIMABLE),
 personal:Number(process.env.HG_EXPECTED_PERSONAL),
 editable:Number(process.env.HG_EXPECTED_PERSONAL_EDITABLE),
};
for(const [key,value] of Object.entries(expected))
 if(!Number.isInteger(value)||value<0)throw Error(`Invalid ${key} baseline`);

const pool=new Pool({host:process.env.PGHOST,port:Number(process.env.PGPORT??5432),user:process.env.PGUSER,
 password,database,max:2,connectionTimeoutMillis:5000});
try{
 assert.equal((await pool.query('SELECT current_database() AS db')).rows[0].db,database);
 const count=async(sql,args=[player,campaign])=>
  Number((await pool.query(sql,args)).rows[0].count);
 const old=await count('SELECT count(*)::int AS count FROM hollowgate_vtt.list_member_player_character_sheets($1,$2)');
 const assigned=await count('SELECT count(*)::int AS count FROM hollowgate_vtt.list_assigned_member_player_character_sheets($1,$2)');
 const claimable=await count('SELECT count(*)::int AS count FROM hollowgate_vtt.list_claimable_characters($1,$2)');
 assert.equal(old,expected.old,'legacy helper changed');
 assert.equal(assigned,expected.assigned,'assigned-only count changed');
 assert.equal(claimable,expected.claimable,'claim discovery changed');
 assert.ok(old>assigned,'no unassigned native character was filtered');

 const services={characters:createCharacterService({pool}),
  playerCharacters:createPlayerCharacterService({pool}),
  characterAssignments:createCharacterAssignmentService({pool}),
  characterPortraits:createCharacterPortraitService({pool})};
 const personal=await configurePersonalCampaignAttachments({pool,...services});
 assert(personal,'SQL 051/052 services must be ready');
 const personalDocs=await personal.list(player,campaign);
 assert.equal(personalDocs.length,expected.personal,'personal attachment count changed');
 assert.equal(personalDocs.filter(d=>d.canEditPersonal).length,expected.editable,'editable personal count changed');

 const result=await services.playerCharacters.listMemberSheets(player,campaign);
 const ids=new Set(result.characters.map(row=>row.id));
 assert.equal(ids.size,result.characters.length,'duplicate character identity');
 assert.equal(result.characters.length,assigned+personalDocs.length,'unexpected player sheet count');
 for(const document of personalDocs)
  assert(ids.has(document.id),'personal attachment missing from player list');

 // The runtime role has no direct SELECT on assignment tables by design.
 // Exactness is proven by the superuser baseline count and the projection:
 // native rows in the player list must equal the assigned active players.
 const personalIds=new Set(personalDocs.map(row=>row.id));
 const native=result.characters.filter(row=>!personalIds.has(row.id));
 assert.equal(native.length,assigned,'native player sheets must equal assigned active players');

 for(const character of result.characters)
  for(const key of ['notes','secrets','sourceRecord','portraitSourceImageUrl'])
   assert(!(key in character.sheetData),`private sheet key leaked: ${key}`);
 const mine=result.characters.filter(row=>row.canEditPersonal===true);
 assert.equal(mine.length,expected.editable,'personal editability changed');
 assert(mine.every(row=>row.personalOwnerId===player),'personal owner mismatch');
 console.log(`ASSIGNED_SHEETS_CANDIDATE_CLONE_OK: full=${old} assigned=${assigned} hidden=${old-assigned} claimable=${claimable} personal=${personalDocs.length} editable=${mine.length} listed=${result.characters.length}`);
}finally{
 await pool.end();
}
