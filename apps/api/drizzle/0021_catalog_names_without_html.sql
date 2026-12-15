-- Numele GymBeam din catalog vin din link și păstrau „.html” la sfârșit (titleFromUrl nu-l tăia). Catalogul nu
-- rescrie un nume salvat, așa că îl tăiem aici, și din textul de căutare.
UPDATE "catalog_items"
SET "title" = regexp_replace("title", '\.html?$', '', 'i'),
    "search" = regexp_replace("search", ' html?$', '')
WHERE "title" ~* '\.html?$';
