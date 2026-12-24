// Isolated PostgreSQL/WASM rehearsal: no production database access.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const sql=readFileSync(new URL('../sql/074_account_profile.sql',import.meta.url),'utf8');
const actor='10000000-0000-4000-8000-000000000001';
const other='10000000-0000-4000-8000-000000000002';
test('profile and password functions affect only the actor, compare hashes and retain current session',
 {skip:!process.env.HG_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(pathToFileURL(process.env.HG_PGLITE_MODULE).href);
 const db=new PGlite();
 try{
  await db.exec(`
   CREATE ROLE hollowgate_api_runtime;
   CREATE SCHEMA hollowgate_auth;
   CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,display_name text,avatar_url text,
    status text,email_verified_at timestamptz,updated_at timestamptz DEFAULT now());
   CREATE TABLE hollowgate_auth.password_credentials(user_id uuid PRIMARY KEY REFERENCES hollowgate_auth.users(id),
    password_hash text,changed_at timestamptz DEFAULT now());
   CREATE TABLE hollowgate_auth.sessions(user_id uuid,token_hash bytea PRIMARY KEY,revoked_at timestamptz,expires_at timestamptz);
   REVOKE ALL ON SCHEMA hollowgate_auth FROM PUBLIC;
   REVOKE ALL ON ALL TABLES IN SCHEMA hollowgate_auth FROM PUBLIC;
   GRANT USAGE ON SCHEMA hollowgate_auth TO hollowgate_api_runtime;
  `);
  await db.exec(sql);
  await db.query(`INSERT INTO hollowgate_auth.users(id,display_name,status,email_verified_at)
   VALUES($1,'Original','active',now()),($2,'Other','active',now())`,[actor,other]);
  const hash='$argon2id$'+'.'.repeat(50),next='$argon2id$'+'.'.repeat(51);
  await db.query('INSERT INTO hollowgate_auth.password_credentials VALUES($1,$2,now())',[actor,hash]);
  await db.query(`INSERT INTO hollowgate_auth.sessions VALUES($1,decode(repeat('aa',32),'hex'),NULL,now()+interval '1 hour'),
   ($1,decode(repeat('bb',32),'hex'),NULL,now()+interval '1 hour')`,[actor]);
  await db.exec('SET ROLE hollowgate_api_runtime');
  const profile=(id,name,avatar)=>db.query(
   'SELECT hollowgate_auth.update_own_profile($1,$2,$3) AS changed',[id,name,avatar]);
  assert.equal((await profile(actor,'Renamed',null)).rows[0].changed,true);
  await assert.rejects(()=>profile(actor,'',null));
  assert.equal((await profile(other,'Other',null)).rows[0].changed,true);
  const change=(id,old,newHash,session)=>db.query(
   'SELECT hollowgate_auth.change_own_password($1,$2,$3,$4) AS changed',
   [id,old,newHash,Buffer.from(session.repeat(32),'hex')]);
  assert.equal((await change(actor,'wrong',next,'aa')).rows[0].changed,false);
  assert.equal((await change(actor,hash,next,'aa')).rows[0].changed,true);
  assert.equal((await change(actor,hash,next,'aa')).rows[0].changed,false);
  await assert.rejects(()=>db.query('UPDATE hollowgate_auth.users SET display_name=$1',['Forged']));
  await db.exec('RESET ROLE');
  const {rows}=await db.query(`SELECT display_name,
   (SELECT password_hash FROM hollowgate_auth.password_credentials WHERE user_id=$1) AS hash,
   (SELECT count(*)::int FROM hollowgate_auth.sessions WHERE user_id=$1 AND revoked_at IS NOT NULL) AS revoked
   FROM hollowgate_auth.users WHERE id=$1`,[actor]);
  assert.equal(rows[0].display_name,'Renamed');
  assert.equal(rows[0].hash,next);
  assert.equal(rows[0].revoked,1);
 }finally{await db.close();}
});
