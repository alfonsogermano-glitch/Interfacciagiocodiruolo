-- Disposable clone only; the two new claimable cards differ solely in
-- whether an authorized portrait exists.
INSERT INTO hollowgate_vtt.character_drafts
 (id,owner_id,logical_owner_id,campaign_id,name,ruleset,sheet_data,status,available_for_players)
SELECT id,'a8500000-0000-4000-8000-000000000001',
 'a8500000-0000-4000-8000-000000000001','a8500000-0000-4000-8000-000000000003',
 name,'hsc','{"style":"Jock","viaggio":"Campione","ambiti":{},"abilita":{},"tratti":[],"equipment":[]}',
 'active',true
FROM (VALUES ('a8500000-0000-4000-8000-000000000005'::uuid,'Has portrait'),
 ('a8500000-0000-4000-8000-000000000006'::uuid,'No portrait')) entries(id,name);
INSERT INTO hollowgate_vtt.character_portraits(character_id,mime_type,bytes)
VALUES('a8500000-0000-4000-8000-000000000005','image/png',decode('89504e470d0a1a0a00000000','hex'));
