-- Roles, permissions (Phase III Table 2 and Appendix D) and order statuses.
INSERT INTO "role" ("role_code", "role_name", "description") VALUES
  ('CUSTOMER', 'Customer', 'Registered shopper'),
  ('EMPLOYEE', 'Employee', 'Store staff account created by a manager'),
  ('MANAGER', 'Manager', 'Runs the store and its staff');
--> statement-breakpoint
INSERT INTO "permission" ("permission_code", "description", "area", "is_delegable") VALUES
  ('MANAGE_OWN_ACCOUNT', 'Manage own profile, addresses, cart, wishlist and kits', 'ACCOUNTS', false),
  ('PLACE_ORDERS', 'Place orders; view and track own orders', 'ORDERS', false),
  ('CANCEL_OWN_ORDER', 'Cancel own order while it is Pending', 'ORDERS', false),
  ('VIEW_ORDERS', 'View all orders and their delivery details', 'ORDERS', false),
  ('UPDATE_ORDER_STATUS', 'Update order status; record cash collected on delivery', 'ORDERS', false),
  ('CANCEL_ANY_ORDER', 'Cancel any order that is not Delivered or already Cancelled', 'ORDERS', false),
  ('VIEW_STOCK', 'View stock levels and low-stock alerts', 'INVENTORY', false),
  ('ADJUST_STOCK', 'Adjust stock quantities', 'INVENTORY', true),
  ('MANAGE_CATALOG', 'Manage products, variants, prices, categories and sports; set low-stock thresholds', 'CATALOG', false),
  ('MANAGE_GEAR_RULES', 'Manage Gear Finder recommendation rules', 'GEAR_FINDER', true),
  ('VIEW_SALES_REPORTS', 'View sales reports', 'REPORTS', true),
  ('MANAGE_EMPLOYEES', 'Create and disable employee accounts; grant permissions', 'ACCOUNTS', false),
  ('VIEW_AUDIT_LOG', 'View the audit log', 'AUDIT', false);
--> statement-breakpoint
INSERT INTO "role_permission" ("role_code", "permission_code") VALUES
  ('CUSTOMER', 'MANAGE_OWN_ACCOUNT'),
  ('CUSTOMER', 'PLACE_ORDERS'),
  ('CUSTOMER', 'CANCEL_OWN_ORDER'),
  ('EMPLOYEE', 'VIEW_ORDERS'),
  ('EMPLOYEE', 'UPDATE_ORDER_STATUS'),
  ('EMPLOYEE', 'CANCEL_ANY_ORDER'),
  ('EMPLOYEE', 'VIEW_STOCK'),
  ('MANAGER', 'VIEW_ORDERS'),
  ('MANAGER', 'UPDATE_ORDER_STATUS'),
  ('MANAGER', 'CANCEL_ANY_ORDER'),
  ('MANAGER', 'VIEW_STOCK'),
  ('MANAGER', 'ADJUST_STOCK'),
  ('MANAGER', 'MANAGE_CATALOG'),
  ('MANAGER', 'MANAGE_GEAR_RULES'),
  ('MANAGER', 'VIEW_SALES_REPORTS'),
  ('MANAGER', 'MANAGE_EMPLOYEES'),
  ('MANAGER', 'VIEW_AUDIT_LOG');
--> statement-breakpoint
INSERT INTO "order_status" ("status_code", "display_name", "sequence_no", "is_final") VALUES
  ('PENDING', 'Pending', 1, false),
  ('PROCESSING', 'Processing', 2, false),
  ('SHIPPED', 'Shipped', 3, false),
  ('DELIVERED', 'Delivered', 4, true),
  ('CANCELLED', 'Cancelled', 5, true);
