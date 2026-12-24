import {readFile} from 'node:fs/promises';
import {Pool} from 'pg';
if(!/^hg_realtime85_\d+$/.test(process.env.PGDATABASE??''))throw Error('Disposable clone required');
const pool=new Pool({host:process.env.PGHOST,port:Number(process.env.PGPORT??5432),
 user:process.env.PGUSER,database:process.env.PGDATABASE,
 password:(await readFile(process.env.POSTGRES_PASSWORD_FILE,'utf8')).trim(),max:2});
const root='http://127.0.0.1:'+(process.env.PORT||3000);
const controller=new AbortController();
let reader;
async function changed(){
 let text='';
 for(let i=0;i<30;i++){
  const chunk=await reader.read();
  if(chunk.done)throw Error('Stream closed unexpectedly');
  text+=new TextDecoder().decode(chunk.value);
  if(text.includes('event: catalog-changed'))return;
 }
 throw Error('Catalog event missing');
}
try{
 const role=(await pool.query('SELECT current_user AS name,rolsuper FROM pg_roles WHERE rolname=current_user')).rows[0];
 if(role.name!=='hollowgate_auth_app'||role.rolsuper)throw Error('Restricted runtime principal required');
 const response=await fetch(root+'/vtt/catalog/events',{headers:{cookie:'__Host-hg_session='+ 'B'.repeat(43)},
  signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])});
 if(response.status!==200)throw Error('Catalog stream status '+response.status);
 reader=response.body.getReader();await changed();
 const actor='a8500000-0000-4000-8000-000000000002';
 const sheet={style:'Jock',viaggio:'Campione',ambiti:{},abilita:{},tratti:[],equipment:[]};
 const created=(await pool.query(
  "SELECT hollowgate_vtt.create_logical_character_catalog_entry($1,'Catalog realtime QA','hsc',$2::jsonb) AS entry",
  [actor,JSON.stringify(sheet)])).rows[0].entry;
 if(!created?.id)throw Error('Fixture catalog creation failed');
 await changed();
 const archived=(await pool.query(
  'SELECT hollowgate_vtt.archive_logical_character_catalog_entry($1,$2,$3) AS entry',
  [actor,created.id,created.revision])).rows[0].entry;
 if(archived?.status!=='archived')throw Error('Fixture catalog archive failed');
 await changed();
 console.log('CATALOG86_AUTHENTICATED_CLONE_EVENTS_OK: restricted role, create, archive, actual SQL notifications');
}finally{
 controller.abort();await reader?.cancel().catch(()=>{});
 await pool.end();
}
