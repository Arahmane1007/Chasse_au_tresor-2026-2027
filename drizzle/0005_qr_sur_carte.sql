ALTER TABLE "riddles" ADD COLUMN "map_x" integer;--> statement-breakpoint
ALTER TABLE "riddles" ADD COLUMN "map_y" integer;--> statement-breakpoint
ALTER TABLE "riddles" ADD CONSTRAINT "riddles_valid_map_point" CHECK (
    ("riddles"."map_x" IS NULL AND "riddles"."map_y" IS NULL) OR
    ("riddles"."map_x" IS NOT NULL AND "riddles"."map_y" IS NOT NULL AND "riddles"."map_x" BETWEEN 0 AND 100 AND "riddles"."map_y" BETWEEN 0 AND 100)
  );