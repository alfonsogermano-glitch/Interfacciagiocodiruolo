import test from 'node:test';
import assert from 'node:assert/strict';
import {Pool} from 'pg';
import {createCampaignChangeBus} from '../../../apps/aruba-api/src/campaign-change-bus.mjs';

test('production LISTEN bus receives committed PostgreSQL notifications and recovers after backend termination',{
 skip:!process.env.HG_REALTIME_LOCAL_PG_PORT,
 timeout:15000,
},async()=>{
 const port=Number(process.env.HG_REALTIME_LOCAL_PG_PORT);
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid local QA port');
 const pool=new Pool({host:'127.0.0.1',port,user:'postgres',database:'postgres',
  password:'isolated-realtime-qa',max:3});
 const campaign='a1000000-0000-4000-8000-000000000003';
 let backend,signal;
 const events=[];
 const next=()=>new Promise(resolve=>{signal=resolve;});
 const bus=createCampaignChangeBus({retryMs:20,connect:async()=>{
  const client=await pool.connect();
  backend=(await client.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
  return client;
 }});
 const unsubscribe=bus.subscribe(campaign,()=>{events.push('changed');signal?.();signal=null;});
 try{
  await next(); // Initial LISTEN readiness triggers authoritative resync.
  const received=next();
  await pool.query('SELECT pg_notify($1,$2)',['hollowgate_campaign_changed',campaign]);
  await received;
  assert.equal(events.length,2);
  const reconnected=next();
  const oldBackend=backend;
  await pool.query('SELECT pg_terminate_backend($1)',[oldBackend]);
  await reconnected;
  assert.notEqual(backend,oldBackend);
  const afterReconnect=next();
  await pool.query('SELECT pg_notify($1,$2)',['hollowgate_campaign_changed',campaign]);
  await afterReconnect;
  assert.equal(events.length,4);
 }finally{
  unsubscribe();bus.close();await pool.end();
 }
});
