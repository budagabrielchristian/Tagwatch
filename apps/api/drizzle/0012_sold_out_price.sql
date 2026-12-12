ALTER TABLE "products" ADD COLUMN "sold_out_price_bani" integer;--> statement-breakpoint
-- Produsele care acum sunt fără stoc se citesc din nou la pornire, ca să le aflăm prețul afișat.
UPDATE "products" AS p
SET "next_check_at" = now()
WHERE p."demo" = false AND p."state" = 'done'
  AND (SELECT pp."in_stock" FROM "price_points" pp WHERE pp."product_id" = p."id" ORDER BY pp."day" DESC LIMIT 1) = false;
