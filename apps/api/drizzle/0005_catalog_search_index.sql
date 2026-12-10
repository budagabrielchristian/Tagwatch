-- Căutare rapidă în catalog (sute de mii de produse): index de trigrame pe textul de căutare.
-- `search` devine „ cuvânt cuvânt …” (un spațiu înainte, doar litere și cifre), ca „% lego%” să găsească începutul
-- unui cuvânt („LEGO Technic”), nu mijlocul altuia („Elegoo”).
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
UPDATE "catalog_items" SET "search" = ' ' || btrim(regexp_replace("search", '[^a-z0-9]+', ' ', 'g'));--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "catalog_items_search_trgm" ON "catalog_items" USING gin ("search" gin_trgm_ops);
