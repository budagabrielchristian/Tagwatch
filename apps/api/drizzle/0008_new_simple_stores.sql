-- 15 magazine noi (packages/shared/src/simple-stores.ts) intră în căutare pentru conturile care aveau bifate toate
-- magazinele citite până acum. Cine și-a restrâns lista o păstrează așa.
UPDATE "users"
SET "settings" = jsonb_set(
  "settings",
  '{preferences,stores}',
  ("settings"->'preferences'->'stores') || '["hornbach","bonami","okian","flip","technomani","tefal","springfarma","animax","autobon","hamza","teilor","daar","lensa","mac","obsentum"]'::jsonb
)
WHERE "settings"->'preferences'->'stores' @> '["carrefour","elefant","epantofi","f64","forit","jysk","mobexpert","notino","ozone"]'::jsonb
  AND NOT ("settings"->'preferences'->'stores' ? 'hornbach');
