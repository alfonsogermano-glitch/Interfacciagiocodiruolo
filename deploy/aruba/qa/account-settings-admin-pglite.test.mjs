// Isolated PostgreSQL/WASM rehearsal: no real account or VPS access.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const sql=readFileSync(new URL('../sql/073_account_settings_admin.sql',import.meta.url),'utf8');
const admin='10000000-0000-4000-8000-000000000001';
const other='10000000-0000-4000-8000-000000000002';
const third='10000000-0000-4000-8000-000000000003';
test('admin functions enforce role in SQL and preserve the final active administrator',
 {skip:!process.env.HG_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(pathToFileURL(process.env.HG_PGLITE_MODULE).href);
 const db=new PGlite();
 try{
  await db.exec(`
   CREATE ROLE hollowgate_api_runtime;
   CREATE SCHEMA hollowgate_auth;
   CREATE TABLE hollowgate_auth.users(id uuid PRIMARY KEY,email text,display_name text,
    status text,email_verified_at timestamptz,created_at timestamptz DEFAULT now());
   CREATE TABLE hollowgate_auth.user_roles(user_id uuid PRIMARY KEY REFERENCES hollowgate_auth.users(id),role text);
   REVOKE ALL ON SCHEMA hollowgate_auth FROM PUBLIC;
   REVOKE ALL ON ALL TABLES IN SCHEMA hollowgate_auth FROM PUBLIC;
   GRANT USAGE ON SCHEMA hollowgate_auth TO hollowgate_api_runtime;
  `);
  await db.exec(sql);
  await db.query(`INSERT INTO hollowgate_auth.users(id,email,display_name,status,email_verified_at) VALUES
   ($1,'admin@example.invalid','Admin','active',now()),
   ($2,'other@example.invalid','Other','active',now()),
   ($3,'third@example.invalid','Third','active',now())`,[admin,other,third]);
  await db.query('INSERT INTO hollowgate_auth.user_roles VALUES($1,$2)',[admin,'admin']);
  await db.exec('SET ROLE hollowgate_api_runtime');
  const list=id=>db.query('SELECT * FROM hollowgate_auth.list_admin_users($1)',[id]);
  const set=(actor,target,role)=>db.query(
   'SELECT hollowgate_auth.set_admin_user_role($1,$2,$3) AS role',[actor,target,role]);
  assert.equal((await list(admin)).rows.length,3);
  assert.deepEqual((await list(other)).rows,[]);
  await assert.rejects(()=>set(other,third,'admin'),/Admin role required/);
  await assert.rejects(()=>set(admin,admin,'standard'),/Cannot remove final administrator/);
  await set(admin,other,'admin');
  await set(admin,admin,'standard');
  assert.deepEqual((await list(admin)).rows,[]);
  assert.equal((await list(other)).rows.length,3);
  await assert.rejects(()=>db.query('UPDATE hollowgate_auth.user_roles SET role=$1',['admin']));
 }finally{await db.close();}
});
