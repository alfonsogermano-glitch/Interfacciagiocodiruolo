-- Read-only re-creation of the legacy News page on Aruba.
-- Posts are initialized from the preserved Supabase export by the migration
-- generator; no browser can write to this table.
BEGIN;
CREATE TABLE IF NOT EXISTS hollowgate_vtt.news_posts (
 id uuid NOT NULL,
 title text NOT NULL,
 content jsonb NOT NULL CHECK(jsonb_typeof(content)='array'),
 author_id uuid,
 created_at timestamptz NOT NULL,
 PRIMARY KEY(id)
);
REVOKE ALL ON hollowgate_vtt.news_posts FROM PUBLIC,hollowgate_api_runtime;
CREATE FUNCTION hollowgate_vtt.list_news_posts()
RETURNS TABLE(id uuid,title text,content jsonb,author_id uuid,created_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT id,title,content,author_id,created_at FROM hollowgate_vtt.news_posts
 ORDER BY created_at DESC,id DESC LIMIT 200
$$;
REVOKE ALL ON FUNCTION hollowgate_vtt.list_news_posts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION hollowgate_vtt.list_news_posts() TO hollowgate_api_runtime;
COMMIT;
