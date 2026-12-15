-- Reversao manual de drizzle/0061_inbox.sql (o drizzle nao tem migration de volta). Rodar a mao e apagar a linha da
-- 0061 em drizzle.__drizzle_migrations. Perde todos os avisos da caixa de avisos (/avisos).
DROP TABLE IF EXISTS "inbox"."notifications";
DROP SCHEMA IF EXISTS "inbox";
