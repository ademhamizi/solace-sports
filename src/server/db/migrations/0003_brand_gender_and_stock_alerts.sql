CREATE TABLE "stock_alert" (
	"alert_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "stock_alert_alert_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"variant_id" integer NOT NULL,
	"sent_by" integer NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"quantity_at_send" integer NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by" integer,
	CONSTRAINT "ck_stock_alert_quantity" CHECK ("stock_alert"."quantity_at_send" >= 0)
);
--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "brand" varchar(60);--> statement-breakpoint
ALTER TABLE "product" ADD COLUMN "gender" varchar(10);--> statement-breakpoint
ALTER TABLE "address" ADD COLUMN "phone" varchar(20);--> statement-breakpoint
ALTER TABLE "stock_alert" ADD CONSTRAINT "stock_alert_variant_id_product_variant_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("variant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_alert" ADD CONSTRAINT "stock_alert_sent_by_staff_staff_id_fk" FOREIGN KEY ("sent_by") REFERENCES "public"."staff"("staff_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_alert" ADD CONSTRAINT "stock_alert_closed_by_account_account_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."account"("account_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_stock_alert_open" ON "stock_alert" USING btree ("variant_id") WHERE "stock_alert"."closed_at" is null;--> statement-breakpoint
CREATE INDEX "stock_alert_sent_by_index" ON "stock_alert" USING btree ("sent_by");--> statement-breakpoint
CREATE INDEX "product_brand_index" ON "product" USING btree ("brand");--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "ck_product_gender" CHECK ("product"."gender" in ('MEN', 'WOMEN', 'UNISEX', 'KIDS'));