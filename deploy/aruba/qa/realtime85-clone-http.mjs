import {readFile} from 'node:fs/promises';
import {Pool} from 'pg';
import {setTimeout} from 'node:timers/promises';
if(!/^hg_realtime85_\d+$/.test(process.env.PGDATABASE??''))throw Error('Disposable clone required');
const pool=new Pool({host:process.env.PGHOST,port:Number(process.env.PGPORT??5432),
 user:process.env.PGUSER,database:process.env.PGDATABASE,
 password:(await readFile(process.env.POSTGRES_PASSWORD_FILE,'utf8')).trim(),max:2});
const root=process.env.QA_STREAM_ROOT??('http://127.0.0.1:'+(process.env.PORT||3000));
const campaign='a8500000-0000-4000-8000-000000000003';
const controllers=[],readers=[];
async function until(reader,predicate){
 let text='';
 for(let i=0;i<30;i++){
  const chunk=await reader.read();
  if(chunk.done)return {text,done:true};
  text+=new TextDecoder().decode(chunk.value);
  if(predicate(text))return {text,done:false};
 }
 throw Error('Expected stream event missing');
}
try{
 let ready=false;
 for(let attempt=0;attempt<15;attempt++){
  try{const response=await fetch(root+'/ready',{signal:AbortSignal.timeout(2000)});
   if(response.ok){ready=true;break;}
  }catch{}
  await setTimeout(1000);
 }
 if(!ready)throw Error('QA proxy not ready');
 // Verify the exact principal used by the real candidate, not an owner pool.
 const role=(await pool.query('SELECT current_user AS name,rolsuper FROM pg_roles WHERE rolname=current_user')).rows[0];
 if(role.name!=='hollowgate_auth_app'||role.rolsuper)throw Error('Restricted runtime principal required');
 // Session insertion is performed outside this restricted process by the
 // fixture loader. These fixed tokens exist only for the disposable accounts.
 const tokens=['A'.repeat(43),'B'.repeat(43)];
 for(const token of tokens){
  if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw Error('Invalid fixture token');
  const controller=new AbortController();controllers.push(controller);
  const response=await fetch(root+`/vtt/campaigns/${campaign}/chat/presence-stream`,{
   headers:{cookie:`__Host-hg_session=${token}`},
   signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]),
  });
  if(response.status!==200)throw Error('Authenticated stream status '+response.status);
  const reader=response.body.getReader();readers.push(reader);
  await until(reader,text=>text.includes('event: presence'));
 }
 console.log('REALTIME85_AUTHENTICATED_CLONE_STREAMS_OK');
}finally{
 for(const controller of controllers)controller.abort();
 await Promise.allSettled(readers.map(reader=>reader.cancel()));
 await pool.end();
}
