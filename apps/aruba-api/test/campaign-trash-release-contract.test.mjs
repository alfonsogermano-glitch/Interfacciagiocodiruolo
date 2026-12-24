import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const script=readFileSync(new URL('../../../deploy/aruba/production/release-menu-services.sh',import.meta.url),'utf8');
test('trash release backs up and restores clone before installing additive live SQL',()=>{
 assert.match(script,/\[\[ \$EUID == 0 \]\]/);
 assert.match(script,/\[\[ \$mode == --apply \]\]\|\|return 0/);
 const dump=script.indexOf('pg_dump -Fc');
 const restore=script.indexOf('pg_restore --exit-on-error');
 const rehearsal=script.indexOf('< "$ROOT/campaign-trash-empty-clone.sql"');
 const live=script.indexOf('-d "$DB" < "$ROOT/041_vtt_campaign_trash_empty.sql"');
 assert.ok(dump>0&&restore>dump&&rehearsal>restore&&live>rehearsal);
 assert.match(script,/API source differs from reviewed baseline/);
 assert.match(script,/rollback.yaml/);
 assert.doesNotMatch(script,/install-private\.sh|DROP DATABASE hollowgate|docker system prune/);
});
test('refinement release preserves existing empty capability and rehearses SQL 042 first',()=>{
 const next=readFileSync(new URL('../../../deploy/aruba/production/release-note-menu-refinement.sh',import.meta.url),'utf8');
 assert.match(next,/AUTH_VTT_CAMPAIGN_TRASH_RESTORE_ALL_ENABLED/);
 assert.doesNotMatch(next,/AUTH_VTT_CAMPAIGN_TRASH_EMPTY_ENABLED: "false"/);
 const clone=next.indexOf('< "$ROOT/campaign-trash-restore-all-clone.sql"');
 const live=next.indexOf('-d "$DB" < "$ROOT/042_vtt_campaign_trash_restore_all.sql"');
 assert.ok(clone>0&&live>clone);
 assert.match(next,/to_regprocedure\('hollowgate_vtt.empty_owned_campaign_trash/);
});
