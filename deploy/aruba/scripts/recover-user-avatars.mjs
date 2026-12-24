#!/usr/bin/env node
/** Recover legacy user avatars from the preserved Supabase export.
 * Stored avatar files become bounded data URLs (no new public bucket);
 * external provider URLs are preserved verbatim. Nothing is invented. */
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

const data=JSON.parse(readFileSync('deploy/aruba/data/supabase-export.json','utf8'));
const mediaRoot=resolve('deploy/aruba/data/legacy-public-media/avatars');
const slugs=[];
const quote=value=>`'${String(value).replaceAll("'","''")}'`;
for(const row of data.profiles??[]){
 if(!row.avatar_url)continue;
 const match=/^https:\/\/[^/]+\/storage\/v1\/object\/public\/avatars\/([0-9a-f-]{36})\/([^/]+)$/i.exec(row.avatar_url);
 let value=row.avatar_url;
 if(match){
  const bytes=readFileSync(resolve(mediaRoot,match[1],match[2]));
  if(!bytes.length||bytes.length>524288)throw Error('Avatar fuori limite: '+match[1]);
  const mime=/\.png$/i.test(match[2])?'image/png':/\.webp$/i.test(match[2])?'image/webp':'image/jpeg';
  value=`data:${mime};base64,${bytes.toString('base64')}`;
 }
 if(value.length>700000)throw Error('Avatar troppo grande: '+row.id);
 slugs.push(`UPDATE hollowgate_auth.users SET avatar_url=${quote(value)}
 WHERE id=${quote(row.id)} AND avatar_url IS NULL;`);
}
if(!slugs.length)throw Error('Nessun avatar recuperabile');
const sql=`-- Recovered from the preserved Supabase export; no avatar is fabricated.
BEGIN;
ALTER TABLE hollowgate_auth.users ADD COLUMN IF NOT EXISTS avatar_url text;
GRANT SELECT (avatar_url) ON hollowgate_auth.users TO hollowgate_api_runtime;
${slugs.join('\n')}
COMMIT;
`;
writeFileSync('deploy/aruba/sql/067_vtt_user_avatar_recovery.sql',sql);
console.log(`USER_AVATAR_RECOVERY_READY users=${slugs.length} bytes=${sql.length}`);
