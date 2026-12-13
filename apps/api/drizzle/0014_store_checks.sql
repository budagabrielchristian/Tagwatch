CREATE TABLE "store_checks" (
	"store" text PRIMARY KEY NOT NULL,
	"urls" jsonb NOT NULL,
	"status" text NOT NULL,
	"problems" jsonb NOT NULL,
	"had_image" boolean DEFAULT false NOT NULL,
	"checked_at" timestamp with time zone NOT NULL,
	"since" timestamp with time zone NOT NULL
);
