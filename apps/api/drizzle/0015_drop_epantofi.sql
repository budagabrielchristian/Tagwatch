-- epantofi iese din magazinele citite: regulamentul lui (cap. XII) permite conținutul, inclusiv informațiile despre
-- produse, doar în scop personal; altfel cere acord scris (docs/surse-scraping.md, „Doar cu acordul lor”).
-- Produsele lui ies din catalogul de căutare; parserul rămâne în cod pentru când primim acordul.
DELETE FROM "catalog_items" WHERE "store" = 'epantofi';--> statement-breakpoint
DELETE FROM "catalog_runs" WHERE "store" = 'epantofi';--> statement-breakpoint
DELETE FROM "store_checks" WHERE "store" = 'epantofi';--> statement-breakpoint
-- Din preferințe dispare doar epantofi; cine îl avea singur primește toate magazinele citite acum.
UPDATE "users"
SET "settings" = jsonb_set(
  "settings",
  '{preferences,stores}',
  CASE
    WHEN (("settings"->'preferences'->'stores') - 'epantofi') = '[]'::jsonb
      THEN '["carrefour","elefant","f64","forit","jysk","mobexpert","notino","ozone","hornbach","bonami","okian","flip","technomani","tefal","springfarma","animax","autobon","hamza","teilor","daar","lensa","mac","obsentum","lidl","motivi"]'::jsonb
    ELSE ("settings"->'preferences'->'stores') - 'epantofi'
  END
)
WHERE "settings"->'preferences'->'stores' ? 'epantofi';
