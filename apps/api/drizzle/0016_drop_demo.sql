-- Datele demo ies: contul demo, produsele inventate (cu istoricul, urmăririle și alertele lor, șterse în cascadă)
-- și vitrina de pe prima pagină. Seriile de preț rămân doar ca teste (packages/shared/src/demo.ts).
DELETE FROM "users" WHERE "id" = 'u-demo';--> statement-breakpoint
DELETE FROM "products" WHERE "demo" = true;--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "showcase";--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "demo";
