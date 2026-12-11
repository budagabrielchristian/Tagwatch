-- About You iese din magazinele citite: robotului îi trimite pagina fără produs, deci nu-i putem citi prețul.
-- Produsele lui scot din catalogul de căutare; parserul rămâne în cod pentru când primim acces.
DELETE FROM "catalog_items" WHERE "store" = 'aboutyou';--> statement-breakpoint
DELETE FROM "catalog_runs" WHERE "store" = 'aboutyou';--> statement-breakpoint
-- Din preferințe dispare doar About You; cine îl avea singur primește toate magazinele citite acum.
UPDATE "users"
SET "settings" = jsonb_set(
  "settings",
  '{preferences,stores}',
  CASE
    WHEN "settings"->'preferences'->'stores' = '["aboutyou"]'::jsonb
      THEN '["carrefour","elefant","epantofi","f64","forit","jysk","mobexpert","notino","ozone"]'::jsonb
    ELSE ("settings"->'preferences'->'stores') - 'aboutyou'
  END
)
WHERE "settings"->'preferences'->'stores' ? 'aboutyou';
