-- Aggregate fingerprints only. No raw content or credentials returned.
SELECT 'preserved_rows|'||md5(coalesce(string_agg(s,',' ORDER BY s),'')) FROM(
 SELECT 'd:'||campaign_id||':'||document_key||':'||md5(to_jsonb(d)::text) s FROM hollowgate_vtt.campaign_documents d
 UNION ALL SELECT 'n:'||id||':'||md5(to_jsonb(n)::text) FROM hollowgate_vtt.campaign_notes n
 UNION ALL SELECT 'f:'||id||':'||md5(to_jsonb(f)::text) FROM hollowgate_vtt.campaign_note_folders f
 UNION ALL SELECT 'a:'||id||':'||md5(to_jsonb(a)::text) FROM hollowgate_vtt.visual_assets a
 UNION ALL SELECT 'b:'||id||':'||md5(to_jsonb(b)::text) FROM hollowgate_vtt.note_image_blobs b
 UNION ALL SELECT 'l:'||note_id||':'||image_id||':'||md5(to_jsonb(l)::text) FROM hollowgate_vtt.note_image_links l
 UNION ALL SELECT 'u:'||id||':'||md5(to_jsonb(u)::text) FROM hollowgate_vtt.note_image_leases u
 UNION ALL SELECT 'c:'||id||':'||md5(to_jsonb(c)::text) FROM hollowgate_vtt.campaigns c
 UNION ALL SELECT 'auth:'||id||':'||md5(to_jsonb(a)::text) FROM hollowgate_auth.users a
) preserved;
