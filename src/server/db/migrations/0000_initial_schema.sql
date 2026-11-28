CREATE TABLE "account" (
	"account_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "account_account_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"role_code" varchar(20) NOT NULL,
	"full_name" varchar(100) NOT NULL,
	"email" varchar(254) NOT NULL,
	"password_hash" varchar(255) NOT NULL,
	"status" varchar(10) DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_login_at" timestamp with time zone,
	CONSTRAINT "account_email_unique" UNIQUE("email"),
	CONSTRAINT "ck_account_status" CHECK ("account"."status" in ('ACTIVE', 'DISABLED', 'CLOSED')),
	CONSTRAINT "ck_account_email_lowercase" CHECK ("account"."email" = lower("account"."email"))
);
--> statement-breakpoint
CREATE TABLE "customer" (
	"customer_id" integer PRIMARY KEY NOT NULL,
	"phone" varchar(20)
);
--> statement-breakpoint
CREATE TABLE "login_attempt" (
	"email" varchar(254) PRIMARY KEY NOT NULL,
	"failed_count" smallint DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"last_failed_at" timestamp with time zone,
	CONSTRAINT "ck_login_attempt_count" CHECK ("login_attempt"."failed_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "password_reset_token" (
	"token_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "password_reset_token_token_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"account_id" integer NOT NULL,
	"token_hash" char(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	CONSTRAINT "password_reset_token_tokenHash_unique" UNIQUE("token_hash"),
	CONSTRAINT "ck_password_reset_token_expiry" CHECK ("password_reset_token"."expires_at" > "password_reset_token"."created_at")
);
--> statement-breakpoint
CREATE TABLE "permission" (
	"permission_code" varchar(40) PRIMARY KEY NOT NULL,
	"description" varchar(255) NOT NULL,
	"area" varchar(40) NOT NULL,
	"is_delegable" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "role" (
	"role_code" varchar(20) PRIMARY KEY NOT NULL,
	"role_name" varchar(50) NOT NULL,
	"description" varchar(255)
);
--> statement-breakpoint
CREATE TABLE "role_permission" (
	"role_code" varchar(20) NOT NULL,
	"permission_code" varchar(40) NOT NULL,
	CONSTRAINT "role_permission_role_code_permission_code_pk" PRIMARY KEY("role_code","permission_code")
);
--> statement-breakpoint
CREATE TABLE "session" (
	"session_id" char(64) PRIMARY KEY NOT NULL,
	"account_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" varchar(45),
	"user_agent" varchar(255)
);
--> statement-breakpoint
CREATE TABLE "staff" (
	"staff_id" integer PRIMARY KEY NOT NULL,
	"created_by" integer
);
--> statement-breakpoint
CREATE TABLE "staff_permission" (
	"staff_id" integer NOT NULL,
	"permission_code" varchar(40) NOT NULL,
	"granted_by" integer NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_permission_staff_id_permission_code_pk" PRIMARY KEY("staff_id","permission_code")
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"log_id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_log_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"account_id" integer,
	"event_type" varchar(40) NOT NULL,
	"entity_type" varchar(40),
	"entity_id" varchar(40),
	"details" varchar(500),
	"old_value" jsonb,
	"new_value" jsonb,
	"ip_address" varchar(45),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "category" (
	"category_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "category_category_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" varchar(60) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "category_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "product" (
	"product_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "product_product_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"category_id" integer NOT NULL,
	"sport_id" integer NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" varchar(2000),
	"price" numeric(10, 2) NOT NULL,
	"image_url" varchar(500),
	"low_stock_threshold" integer DEFAULT 5 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_product_price" CHECK ("product"."price" >= 0),
	CONSTRAINT "ck_product_threshold" CHECK ("product"."low_stock_threshold" >= 0)
);
--> statement-breakpoint
CREATE TABLE "product_variant" (
	"variant_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "product_variant_variant_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"product_id" integer NOT NULL,
	"sku" varchar(40) NOT NULL,
	"size" varchar(20) NOT NULL,
	"color" varchar(30) NOT NULL,
	"stock_quantity" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "product_variant_sku_unique" UNIQUE("sku"),
	CONSTRAINT "uq_variant_size_color" UNIQUE("product_id","size","color"),
	CONSTRAINT "ck_variant_stock" CHECK ("product_variant"."stock_quantity" >= 0)
);
--> statement-breakpoint
CREATE TABLE "sport" (
	"sport_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sport_sport_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" varchar(60) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "sport_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "recommendation_rule" (
	"rule_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "recommendation_rule_rule_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"sport_id" integer NOT NULL,
	"experience_level" varchar(12) NOT NULL,
	"budget_min" numeric(10, 2) NOT NULL,
	"budget_max" numeric(10, 2) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"updated_by" integer,
	CONSTRAINT "ck_rule_level" CHECK ("recommendation_rule"."experience_level" in ('BEGINNER', 'INTERMEDIATE', 'ADVANCED')),
	CONSTRAINT "ck_rule_budget" CHECK ("recommendation_rule"."budget_min" >= 0 and "recommendation_rule"."budget_max" >= "recommendation_rule"."budget_min")
);
--> statement-breakpoint
CREATE TABLE "rule_category" (
	"rule_id" integer NOT NULL,
	"category_id" integer NOT NULL,
	CONSTRAINT "rule_category_rule_id_category_id_pk" PRIMARY KEY("rule_id","category_id")
);
--> statement-breakpoint
CREATE TABLE "rule_product" (
	"rule_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	CONSTRAINT "rule_product_rule_id_product_id_pk" PRIMARY KEY("rule_id","product_id")
);
--> statement-breakpoint
CREATE TABLE "customer_order" (
	"order_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "customer_order_order_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"order_number" varchar(20) NOT NULL,
	"customer_id" integer NOT NULL,
	"status_code" varchar(20) DEFAULT 'PENDING' NOT NULL,
	"order_date" timestamp with time zone DEFAULT now() NOT NULL,
	"total_amount" numeric(10, 2) NOT NULL,
	"delivery_street" varchar(200) NOT NULL,
	"delivery_city" varchar(100) NOT NULL,
	"delivery_phone" varchar(20) NOT NULL,
	"delivery_notes" varchar(300),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customer_order_orderNumber_unique" UNIQUE("order_number"),
	CONSTRAINT "ck_order_total" CHECK ("customer_order"."total_amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "order_item" (
	"order_id" integer NOT NULL,
	"variant_id" integer NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price" numeric(10, 2) NOT NULL,
	CONSTRAINT "order_item_order_id_variant_id_pk" PRIMARY KEY("order_id","variant_id"),
	CONSTRAINT "ck_order_item_quantity" CHECK ("order_item"."quantity" > 0),
	CONSTRAINT "ck_order_item_price" CHECK ("order_item"."unit_price" >= 0)
);
--> statement-breakpoint
CREATE TABLE "order_status" (
	"status_code" varchar(20) PRIMARY KEY NOT NULL,
	"display_name" varchar(40) NOT NULL,
	"sequence_no" smallint NOT NULL,
	"is_final" boolean NOT NULL,
	CONSTRAINT "order_status_sequenceNo_unique" UNIQUE("sequence_no")
);
--> statement-breakpoint
CREATE TABLE "order_status_history" (
	"history_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "order_status_history_history_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"order_id" integer NOT NULL,
	"status_code" varchar(20) NOT NULL,
	"changed_by" integer,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"note" varchar(300)
);
--> statement-breakpoint
CREATE TABLE "payment" (
	"payment_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "payment_payment_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"order_id" integer NOT NULL,
	"method" varchar(12) NOT NULL,
	"status" varchar(10) DEFAULT 'PENDING' NOT NULL,
	"amount" numeric(10, 2) NOT NULL,
	"transaction_ref" varchar(40),
	"card_last4" char(4),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_transactionRef_unique" UNIQUE("transaction_ref"),
	CONSTRAINT "ck_payment_method" CHECK ("payment"."method" in ('COD', 'ONLINE_SIM')),
	CONSTRAINT "ck_payment_status" CHECK ("payment"."status" in ('PENDING', 'PAID', 'DECLINED', 'FAILED', 'REFUNDED')),
	CONSTRAINT "ck_payment_amount" CHECK ("payment"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "address" (
	"address_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "address_address_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"customer_id" integer NOT NULL,
	"street" varchar(200) NOT NULL,
	"city" varchar(100) NOT NULL,
	"notes" varchar(300),
	"is_default" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cart" (
	"cart_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "cart_cart_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"customer_id" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cart_customerId_unique" UNIQUE("customer_id")
);
--> statement-breakpoint
CREATE TABLE "cart_item" (
	"cart_id" integer NOT NULL,
	"variant_id" integer NOT NULL,
	"quantity" integer NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cart_item_cart_id_variant_id_pk" PRIMARY KEY("cart_id","variant_id"),
	CONSTRAINT "ck_cart_item_quantity" CHECK ("cart_item"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "kit" (
	"kit_id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "kit_kit_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"customer_id" integer NOT NULL,
	"sport_id" integer,
	"name" varchar(80) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kit_item" (
	"kit_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "kit_item_kit_id_product_id_pk" PRIMARY KEY("kit_id","product_id"),
	CONSTRAINT "ck_kit_item_quantity" CHECK ("kit_item"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "wishlist_item" (
	"customer_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wishlist_item_customer_id_product_id_pk" PRIMARY KEY("customer_id","product_id")
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_role_code_role_role_code_fk" FOREIGN KEY ("role_code") REFERENCES "public"."role"("role_code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer" ADD CONSTRAINT "customer_customer_id_account_account_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."account"("account_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_token" ADD CONSTRAINT "password_reset_token_account_id_account_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("account_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_role_code_role_role_code_fk" FOREIGN KEY ("role_code") REFERENCES "public"."role"("role_code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_permission_code_permission_permission_code_fk" FOREIGN KEY ("permission_code") REFERENCES "public"."permission"("permission_code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_account_id_account_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("account_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_staff_id_account_account_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."account"("account_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_created_by_staff_staff_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."staff"("staff_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_permission" ADD CONSTRAINT "staff_permission_staff_id_staff_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("staff_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_permission" ADD CONSTRAINT "staff_permission_permission_code_permission_permission_code_fk" FOREIGN KEY ("permission_code") REFERENCES "public"."permission"("permission_code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_permission" ADD CONSTRAINT "staff_permission_granted_by_staff_staff_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."staff"("staff_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_account_id_account_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("account_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_category_id_category_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("category_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product" ADD CONSTRAINT "product_sport_id_sport_sport_id_fk" FOREIGN KEY ("sport_id") REFERENCES "public"."sport"("sport_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variant" ADD CONSTRAINT "product_variant_product_id_product_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("product_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendation_rule" ADD CONSTRAINT "recommendation_rule_sport_id_sport_sport_id_fk" FOREIGN KEY ("sport_id") REFERENCES "public"."sport"("sport_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendation_rule" ADD CONSTRAINT "recommendation_rule_updated_by_staff_staff_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."staff"("staff_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_category" ADD CONSTRAINT "rule_category_rule_id_recommendation_rule_rule_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."recommendation_rule"("rule_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_category" ADD CONSTRAINT "rule_category_category_id_category_category_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."category"("category_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_product" ADD CONSTRAINT "rule_product_rule_id_recommendation_rule_rule_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."recommendation_rule"("rule_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rule_product" ADD CONSTRAINT "rule_product_product_id_product_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("product_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_order" ADD CONSTRAINT "customer_order_customer_id_customer_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer"("customer_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_order" ADD CONSTRAINT "customer_order_status_code_order_status_status_code_fk" FOREIGN KEY ("status_code") REFERENCES "public"."order_status"("status_code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_order_id_customer_order_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."customer_order"("order_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item" ADD CONSTRAINT "order_item_variant_id_product_variant_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("variant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_order_id_customer_order_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."customer_order"("order_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_status_code_order_status_status_code_fk" FOREIGN KEY ("status_code") REFERENCES "public"."order_status"("status_code") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_status_history" ADD CONSTRAINT "order_status_history_changed_by_account_account_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."account"("account_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_order_id_customer_order_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."customer_order"("order_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "address" ADD CONSTRAINT "address_customer_id_customer_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer"("customer_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart" ADD CONSTRAINT "cart_customer_id_customer_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer"("customer_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_item" ADD CONSTRAINT "cart_item_cart_id_cart_cart_id_fk" FOREIGN KEY ("cart_id") REFERENCES "public"."cart"("cart_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_item" ADD CONSTRAINT "cart_item_variant_id_product_variant_variant_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variant"("variant_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kit" ADD CONSTRAINT "kit_customer_id_customer_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer"("customer_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kit" ADD CONSTRAINT "kit_sport_id_sport_sport_id_fk" FOREIGN KEY ("sport_id") REFERENCES "public"."sport"("sport_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kit_item" ADD CONSTRAINT "kit_item_kit_id_kit_kit_id_fk" FOREIGN KEY ("kit_id") REFERENCES "public"."kit"("kit_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kit_item" ADD CONSTRAINT "kit_item_product_id_product_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("product_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wishlist_item" ADD CONSTRAINT "wishlist_item_customer_id_customer_customer_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer"("customer_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wishlist_item" ADD CONSTRAINT "wishlist_item_product_id_product_product_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."product"("product_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_role_code_index" ON "account" USING btree ("role_code");--> statement-breakpoint
CREATE INDEX "password_reset_token_account_id_index" ON "password_reset_token" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "role_permission_permission_code_index" ON "role_permission" USING btree ("permission_code");--> statement-breakpoint
CREATE INDEX "session_account_id_index" ON "session" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "staff_created_by_index" ON "staff" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "staff_permission_permission_code_index" ON "staff_permission" USING btree ("permission_code");--> statement-breakpoint
CREATE INDEX "staff_permission_granted_by_index" ON "staff_permission" USING btree ("granted_by");--> statement-breakpoint
CREATE INDEX "audit_log_created_at_index" ON "audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_log_event_type_index" ON "audit_log" USING btree ("event_type");--> statement-breakpoint
CREATE INDEX "audit_log_account_id_index" ON "audit_log" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "product_category_id_index" ON "product" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "product_sport_id_index" ON "product" USING btree ("sport_id");--> statement-breakpoint
CREATE INDEX "recommendation_rule_sport_id_index" ON "recommendation_rule" USING btree ("sport_id");--> statement-breakpoint
CREATE INDEX "rule_category_category_id_index" ON "rule_category" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "rule_product_product_id_index" ON "rule_product" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "customer_order_customer_id_index" ON "customer_order" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "customer_order_status_code_index" ON "customer_order" USING btree ("status_code");--> statement-breakpoint
CREATE INDEX "customer_order_order_date_index" ON "customer_order" USING btree ("order_date");--> statement-breakpoint
CREATE INDEX "order_item_variant_id_index" ON "order_item" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "order_status_history_order_id_index" ON "order_status_history" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "order_status_history_changed_by_index" ON "order_status_history" USING btree ("changed_by");--> statement-breakpoint
CREATE INDEX "payment_order_id_index" ON "payment" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "address_customer_id_index" ON "address" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "cart_item_variant_id_index" ON "cart_item" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "kit_customer_id_index" ON "kit" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "kit_sport_id_index" ON "kit" USING btree ("sport_id");--> statement-breakpoint
CREATE INDEX "kit_item_product_id_index" ON "kit_item" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "wishlist_item_product_id_index" ON "wishlist_item" USING btree ("product_id");