import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const sql=readFileSync(new URL('../sql/077_account_block.sql',import.meta.url),'utf8');
const admin='10000000-0000-4000-8000-000000000001';
const other='10000000-0000-4000-8000-000000000002';
const second='10000000-0000-4000-8000-000000000003';
test('block and unblock are admin-only and never lock out the final admin',
 {skip:!process.env.HG_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(pathToFileURL(process.env.HG_PGLITE_MODULE).href);
 const db=new PGlite();
 try{
  await db.exec(`CREATE ROLE hollowgate_api_runtime; CREATE SCHEMA hollowgate_auth;
   CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,email text,status text CHECK(status IN('active','disabled','pending_reset')),
    email_verified_at timestamptz,created_at timestamptz DEFAULT now());
   CREATE TABLE hollowgate_auth.user_roles(user_id uuid PRIMARY KEY,role text);
   CREATE TABLE hollowgate_auth.oauth_identities(provider text,subject text,user_id uuid);
   REVOKE ALL ON SCHEMA hollowgate_auth FROM PUBLIC;
   REVOKE ALL ON ALL TABLES IN SCHEMA hollowgate_auth FROM PUBLIC;
   GRANT USAGE ON SCHEMA hollowgate_auth TO hollowgate_api_runtime;`);
  await db.exec(sql);
  await db.query(`INSERT INTO hollowgate_auth.users(id,email,status,email_verified_at)
   VALUES($1,'admin@fixture.invalid','active',now()),
   ($2,'other@fixture.invalid','active',now()),
   ($3,'second@fixture.invalid','active',now())`,[admin,other,second]);
  await db.query(`INSERT INTO hollowgate_auth.user_roles VALUES($1,'admin'),($2,'standard'),($3,'standard')`,
   [admin,other,second]);
  await db.query(`INSERT INTO hollowgate_auth.oauth_identities VALUES('google','linked',$1)`,[other]);
  await db.exec('SET ROLE hollowgate_api_runtime');
  const set=(actor,target,blocked)=>db.query(
   'SELECT hollowgate_auth.set_admin_user_block($1,$2,$3) AS blocked',[actor,target,blocked]);
  const statuses=actor=>db.query('SELECT * FROM hollowgate_auth.list_admin_user_statuses($1)',[actor]);
  assert.deepEqual((await statuses(other)).rows,[]);
  await assert.rejects(()=>set(other,admin,true),/Admin role required/);
  await assert.rejects(()=>set(admin,admin,true),/Cannot block own account/);
  await set(admin,other,true);
  assert.equal((await statuses(admin)).rows.find(row=>row.user_id===other).status,'disabled');
  assert.equal((await db.query(`SELECT hollowgate_auth.oauth_identity_blocked('google','linked') AS blocked`)).rows[0].blocked,true);
  await set(admin,other,false);
  assert.equal((await statuses(admin)).rows.find(row=>row.user_id===other).status,'active');
  await set(admin,second,true);
  assert.equal((await statuses(admin)).rows.find(row=>row.user_id===second).status,'disabled');
  await assert.rejects(()=>db.query(`UPDATE hollowgate_auth.users SET status='disabled'`));
 }finally{await db.close();}
});
