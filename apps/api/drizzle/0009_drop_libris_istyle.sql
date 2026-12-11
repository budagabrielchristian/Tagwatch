-- Libris și iStyle ies din magazinele citite: termenii lor cer acord (docs/surse-scraping.md, „Doar cu acordul lor”).
-- Pe bazele unde 0008 i-a pus deja în preferințe și în catalog, îi scoatem; în rest nu schimbă nimic.
DELETE FROM "catalog_items" WHERE "store" IN ('libris', 'istyle');--> statement-breakpoint
DELETE FROM "catalog_runs" WHERE "store" IN ('libris', 'istyle');--> statement-breakpoint
-- Cine rămâne fără niciun magazin primește toate magazinele citite acum.
UPDATE "users"
SET "settings" = jsonb_set(
  "settings",
  '{preferences,stores}',
  CASE
    WHEN (("settings"->'preferences'->'stores') - 'libris' - 'istyle') = '[]'::jsonb
      THEN '["carrefour","elefant","epantofi","f64","forit","jysk","mobexpert","notino","ozone","hornbach","bonami","okian","flip","technomani","tefal","springfarma","animax","autobon","hamza","teilor","daar","lensa","mac","obsentum"]'::jsonb
    ELSE ("settings"->'preferences'->'stores') - 'libris' - 'istyle'
  END
)
WHERE "settings"->'preferences'->'stores' ?| ARRAY['libris', 'istyle'];
