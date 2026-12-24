import test from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

test('player sheets 047 installs over actual migrations and passes SQL security regression',async()=>{
 const db=new PGlite();
 const directory=new URL('../sql/',import.meta.url);
 const load=name=>db.exec(readFileSync(new URL(name,directory),'utf8'));
 try{
  for(const name of readdirSync(directory).filter(name=>
   /^\d{3}_.*\.sql$/.test(name)&&Number(name.slice(0,3))<=38&&
   ![35,36,37].includes(Number(name.slice(0,3)))).sort())await load(name);
  for(const name of ['chapters/001_chapter_documents.sql',
   'scenes/001_scene_documents.sql','visual-assets/001_visual_assets.sql',
   'narrative/001_narrative_content.sql',
   '047_vtt_player_sheet_reads.sql','test_vtt_member_sheet_reads.sql'])await load(name);
 }finally{await db.close();}
});
