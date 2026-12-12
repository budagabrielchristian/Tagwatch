-- Flip vinde fiecare dispozitiv în mai multe stări, fiecare cu prețul ei. Până acum salvam starea pe care o deschidea
-- pagina, scrisă la finalul numelui („…, 128 GB, Ca nou”). Produsele deja citite trec pe starea aceea, cu istoricul lor.
UPDATE "products" AS p
SET "external_id" = p."external_id" || ':' || g.id,
    "url" = p."url" || '?shape=' || g.param,
    "variant" = g.label,
    "title" = left(p."title", length(p."title") - length(g.label) - 2),
    "condition" = 'refurbished'
FROM (VALUES
  ('uzat', 'Uzat', 'Uzat'),
  ('bun', 'Bun', 'Bun'),
  ('foarte-bun', 'Foarte bun', 'Foarte%20bun'),
  ('excelent', 'Excelent', 'Excelent'),
  ('ca-nou', 'Ca nou', 'Ca%20nou')
) AS g(id, label, param)
WHERE p."store" = 'flip'
  AND p."demo" = false
  AND position(':' in p."external_id") = 0
  AND right(p."title", length(g.label) + 2) = ', ' || g.label;
