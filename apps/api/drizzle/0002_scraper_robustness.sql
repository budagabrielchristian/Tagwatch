CREATE TABLE "scrape_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"product_id" text NOT NULL,
	"store" text NOT NULL,
	"outcome" text NOT NULL,
	"duration_ms" integer NOT NULL,
	"error" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "failures" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "misses" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "suspect_price_bani" integer;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "collect" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "scrape_attempts" ADD CONSTRAINT "scrape_attempts_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "scrape_attempts_store_at" ON "scrape_attempts" USING btree ("store","at");