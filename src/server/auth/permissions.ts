/** Permission codes, one per row of Phase III Table 2. They match the `permission` table. */
export const Permission = {
  ManageOwnAccount: "MANAGE_OWN_ACCOUNT",
  PlaceOrders: "PLACE_ORDERS",
  CancelOwnOrder: "CANCEL_OWN_ORDER",
  ViewOrders: "VIEW_ORDERS",
  UpdateOrderStatus: "UPDATE_ORDER_STATUS",
  CancelAnyOrder: "CANCEL_ANY_ORDER",
  ViewStock: "VIEW_STOCK",
  AdjustStock: "ADJUST_STOCK",
  ManageCatalog: "MANAGE_CATALOG",
  ManageGearRules: "MANAGE_GEAR_RULES",
  ViewSalesReports: "VIEW_SALES_REPORTS",
  ManageEmployees: "MANAGE_EMPLOYEES",
  ViewAuditLog: "VIEW_AUDIT_LOG",
} as const;

export type PermissionCode = (typeof Permission)[keyof typeof Permission];
