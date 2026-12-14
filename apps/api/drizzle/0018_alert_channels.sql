ALTER TABLE "watches" ADD COLUMN "channels" jsonb DEFAULT '["email"]'::jsonb NOT NULL;--> statement-breakpoint
-- Alertele de până acum păstrează canalul lor, acum ca listă.
UPDATE "watches" SET "channels" = jsonb_build_array("channel");--> statement-breakpoint
-- Setările: canalul pus dinainte la o alertă nouă devine o listă.
UPDATE "users" SET "settings" = jsonb_set("settings" #- '{notifications,channel}', '{notifications,channels}', jsonb_build_array(coalesce("settings" #>> '{notifications,channel}', 'email')));
