-- Business rules the database enforces on its own (Appendix B, FR-SYS-07, FR-SYS-08).
-- The app sets app.actor_id / app.actor_role per transaction (see withActor in src/server/db).

CREATE FUNCTION audit_actor_id() RETURNS integer
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.actor_id', true), '')::integer
$$;
--> statement-breakpoint
CREATE FUNCTION audit_record(_event text, _entity text, _entity_id text, _label text, _old jsonb, _new jsonb)
RETURNS void
LANGUAGE sql AS $$
  INSERT INTO audit_log (account_id, event_type, entity_type, entity_id, details, old_value, new_value)
  SELECT audit_actor_id(), _event, _entity, _entity_id, _label, _old, _new
  WHERE coalesce(current_setting('app.actor_role', true), '') <> 'CUSTOMER'
$$;
--> statement-breakpoint

-- The audit log is append-only. Rows older than one year may be purged (Appendix B retention).
CREATE FUNCTION audit_log_append_only() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.created_at < now() - interval '1 year' THEN
      RETURN OLD;
    END IF;
  END IF;
  RAISE EXCEPTION 'The audit log is append-only' USING ERRCODE = 'insufficient_privilege';
END $$;
--> statement-breakpoint
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION audit_log_append_only();
--> statement-breakpoint
CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_append_only();
--> statement-breakpoint

CREATE FUNCTION audit_product() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.price IS DISTINCT FROM OLD.price THEN
    PERFORM audit_record('PRICE_CHANGED', 'PRODUCT', OLD.product_id::text, NEW.name,
      jsonb_build_object('price', OLD.price), jsonb_build_object('price', NEW.price));
  END IF;
  IF NEW.low_stock_threshold IS DISTINCT FROM OLD.low_stock_threshold THEN
    PERFORM audit_record('THRESHOLD_CHANGED', 'PRODUCT', OLD.product_id::text, NEW.name,
      jsonb_build_object('threshold', OLD.low_stock_threshold), jsonb_build_object('threshold', NEW.low_stock_threshold));
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER product_audit AFTER UPDATE ON product
  FOR EACH ROW EXECUTE FUNCTION audit_product();
--> statement-breakpoint

CREATE FUNCTION audit_variant_stock() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.stock_quantity IS DISTINCT FROM OLD.stock_quantity THEN
    PERFORM audit_record('STOCK_CHANGED', 'VARIANT', OLD.variant_id::text,
      (SELECT name FROM product WHERE product_id = NEW.product_id) || ' (' || NEW.size || ', ' || NEW.color || ')',
      jsonb_build_object('stock', OLD.stock_quantity), jsonb_build_object('stock', NEW.stock_quantity));
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER product_variant_audit AFTER UPDATE ON product_variant
  FOR EACH ROW EXECUTE FUNCTION audit_variant_stock();
--> statement-breakpoint

CREATE FUNCTION audit_order_status() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status_code IS DISTINCT FROM OLD.status_code THEN
    PERFORM audit_record('ORDER_STATUS_CHANGED', 'ORDER', OLD.order_id::text, NEW.order_number,
      jsonb_build_object('status', OLD.status_code), jsonb_build_object('status', NEW.status_code));
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER customer_order_audit AFTER UPDATE ON customer_order
  FOR EACH ROW EXECUTE FUNCTION audit_order_status();
--> statement-breakpoint

-- Delivered and Cancelled orders cannot change.
CREATE FUNCTION lock_final_orders() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM order_status WHERE status_code = OLD.status_code AND is_final) THEN
    RAISE EXCEPTION 'Order % is % and can no longer change', OLD.order_number, OLD.status_code
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER customer_order_final BEFORE UPDATE ON customer_order
  FOR EACH ROW EXECUTE FUNCTION lock_final_orders();
--> statement-breakpoint

CREATE FUNCTION audit_account_status() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.role_code <> 'CUSTOMER' THEN
    PERFORM audit_record('ACCOUNT_STATUS_CHANGED', 'ACCOUNT', OLD.account_id::text, NEW.full_name,
      jsonb_build_object('status', OLD.status), jsonb_build_object('status', NEW.status));
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER account_status_audit AFTER UPDATE ON account
  FOR EACH ROW EXECUTE FUNCTION audit_account_status();
--> statement-breakpoint

-- A grant needs a delegable permission, an active employee and an active manager (FR-SYS-07).
CREATE FUNCTION check_permission_grant() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM permission WHERE permission_code = NEW.permission_code AND is_delegable) THEN
    RAISE EXCEPTION 'Permission % cannot be granted', NEW.permission_code USING ERRCODE = 'check_violation';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM account WHERE account_id = NEW.staff_id AND role_code = 'EMPLOYEE' AND status = 'ACTIVE') THEN
    RAISE EXCEPTION 'Permissions can only be granted to active employees' USING ERRCODE = 'check_violation';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM account WHERE account_id = NEW.granted_by AND role_code = 'MANAGER' AND status = 'ACTIVE') THEN
    RAISE EXCEPTION 'Only an active manager can grant permissions' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER staff_permission_check BEFORE INSERT OR UPDATE ON staff_permission
  FOR EACH ROW EXECUTE FUNCTION check_permission_grant();
--> statement-breakpoint

CREATE FUNCTION audit_permission_grant() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO audit_log (account_id, event_type, entity_type, entity_id, details, new_value)
    VALUES (NEW.granted_by, 'PERMISSION_GRANTED', 'ACCOUNT', NEW.staff_id::text,
      (SELECT full_name FROM account WHERE account_id = NEW.staff_id),
      jsonb_build_object('permission', NEW.permission_code));
    RETURN NEW;
  END IF;
  INSERT INTO audit_log (account_id, event_type, entity_type, entity_id, details, old_value)
  VALUES (audit_actor_id(), 'PERMISSION_REVOKED', 'ACCOUNT', OLD.staff_id::text,
    (SELECT full_name FROM account WHERE account_id = OLD.staff_id),
    jsonb_build_object('permission', OLD.permission_code));
  RETURN OLD;
END $$;
--> statement-breakpoint
CREATE TRIGGER staff_permission_audit AFTER INSERT OR DELETE ON staff_permission
  FOR EACH ROW EXECUTE FUNCTION audit_permission_grant();
--> statement-breakpoint

-- Only the application server reaches the data (IF-3). On Supabase this also closes the public Data API.
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;
