CREATE TABLE "catalog_items" (
	"store" text NOT NULL,
	"external_id" text NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"search" text NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_items_store_external_id_pk" PRIMARY KEY("store","external_id")
);
--> statement-breakpoint
CREATE TABLE "catalog_runs" (
	"store" text PRIMARY KEY NOT NULL,
	"finished_at" timestamp with time zone NOT NULL,
	"items" integer NOT NULL,
	"error" text
);
