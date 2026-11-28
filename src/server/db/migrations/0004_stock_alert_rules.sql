ALTER TABLE stock_alert ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

-- An open low-stock alert closes when a manager updates that variant's stock (FR-MGR-26, FR-EMP-30).
CREATE FUNCTION close_stock_alerts() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.stock_quantity IS DISTINCT FROM OLD.stock_quantity
     AND current_setting('app.actor_role', true) = 'MANAGER' THEN
    UPDATE stock_alert
       SET closed_at = now(), closed_by = audit_actor_id()
     WHERE variant_id = NEW.variant_id AND closed_at IS NULL;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER product_variant_close_alerts AFTER UPDATE ON product_variant
  FOR EACH ROW EXECUTE FUNCTION close_stock_alerts();
