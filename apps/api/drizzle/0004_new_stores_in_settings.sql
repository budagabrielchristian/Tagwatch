-- Ozone, f64 și Mobexpert intră în căutare și pentru conturile care aveau bifate toate magazinele de până acum.
-- Cine și-a restrâns lista o păstrează așa.
UPDATE "users"
SET "settings" = jsonb_set("settings", '{preferences,stores}', ("settings"->'preferences'->'stores') || '["ozone","f64","mobexpert"]'::jsonb)
WHERE "settings"->'preferences'->'stores' @> '["altex","amazon","forit","carrefour","elefant","notino","aboutyou","epantofi","jysk"]'::jsonb
  AND NOT ("settings"->'preferences'->'stores' ? 'ozone');
