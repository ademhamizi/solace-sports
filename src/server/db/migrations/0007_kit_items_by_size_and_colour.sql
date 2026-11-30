-- A kit item is one size and colour (FR-CUS-42, FR-CUS-43, TC-CUS-43-01), not just a product,
-- so the whole kit can go to the cart in one action (FR-CUS-45). No kit items existed before.
DELETE FROM "kit_item";--> statement-breakpoint
ALTER TABLE "kit_item" DROP CONSTRAINT "kit_item_kit_id_product_id_pk";--> statement-breakpoint
ALTER TABLE "kit_item" DROP CONSTRAINT "kit_item_product_id_product_product_id_fk";--> statement-breakpoint
DROP INDEX "kit_item_product_id_index";--> statement-breakpoint
ALTER TABLE "kit_item" DROP COLUMN "product_id";--> statement-breakpoint
ALTER TABLE "kit_item" ADD COLUMN "variant_id" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "kit_item" ADD COLUMN "added_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "kit_item" ADD CONSTRAINT "kit_item_kit_id_variant_id_pk" PRIMARY KEY("kit_id","variant_id");--> statement-breakpoint
ALTER TABLE "kit_item" ADD CONSTRAINT "kit_item_variant_id_product_variant_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("variant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "kit_item_variant_id_index" ON "kit_item" USING btree ("variant_id");
