-- Numele Technomani luate din JSON-LD se terminau în „ - Technomani.ro”. Parserul îl taie acum; aici reparăm
-- produsele salvate deja (și catalogul, dacă vreun nume a ajuns acolo).
UPDATE "products"
SET "title" = regexp_replace("title", '\s*[-–|]\s*technomani(\.ro)?\s*$', '', 'i')
WHERE "store" = 'technomani' AND "title" ~* '[-–|]\s*technomani(\.ro)?\s*$';
--> statement-breakpoint
UPDATE "catalog_items"
SET "title" = regexp_replace("title", '\s*[-–|]\s*technomani(\.ro)?\s*$', '', 'i'),
    "search" = regexp_replace("search", '\s+technomani(\s+ro)?\s*$', '')
WHERE "store" = 'technomani' AND "title" ~* '[-–|]\s*technomani(\.ro)?\s*$';
