-- Beautymania și GymBeam (packages/shared/src/simple-stores.ts) intră în căutare pentru conturile care aveau bifate toate
-- magazinele citite până acum. Cine și-a restrâns lista o păstrează așa.
UPDATE "users"
SET "settings" = jsonb_set(
  "settings",
  '{preferences,stores}',
  ("settings"->'preferences'->'stores') || '["beautymania","gymbeam"]'::jsonb
)
WHERE "settings"->'preferences'->'stores' @> '["carrefour","elefant","f64","forit","jysk","mobexpert","notino","ozone","hornbach","bonami","okian","flip","technomani","tefal","springfarma","animax","autobon","hamza","teilor","daar","lensa","mac","obsentum","lidl","motivi"]'::jsonb
  AND NOT ("settings"->'preferences'->'stores' ? 'beautymania');
