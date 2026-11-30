export type AuditKind = "access" | "alert" | "permission" | "change";

/** Every event the audit log can hold (FR-SYS-08). Trigger-written events are marked. */
export const auditEvents = {
  LOGIN: { label: "Signed in", kind: "access" },
  LOGOUT: { label: "Signed out", kind: "access" },
  LOGIN_FAILED: { label: "Failed sign-in", kind: "alert" },
  LOCKOUT: { label: "Address locked", kind: "alert" },
  ACCESS_DENIED: { label: "Access refused", kind: "alert" },
  PASSWORD_RESET_REQUESTED: { label: "Reset link requested", kind: "access" },
  PASSWORD_RESET: { label: "Password reset", kind: "access" },
  PASSWORD_CHANGED: { label: "Password changed", kind: "access" },
  ACCOUNT_CLOSED: { label: "Account closed", kind: "access" },
  PERMISSION_GRANTED: { label: "Permission granted", kind: "permission" }, // trigger
  PERMISSION_REVOKED: { label: "Permission withdrawn", kind: "permission" }, // trigger
  ACCOUNT_STATUS_CHANGED: { label: "Staff account status", kind: "permission" }, // trigger
  PRICE_CHANGED: { label: "Price changed", kind: "change" }, // trigger
  THRESHOLD_CHANGED: { label: "Low-stock threshold", kind: "change" }, // trigger
  STOCK_CHANGED: { label: "Stock adjusted", kind: "change" }, // trigger
  ORDER_STATUS_CHANGED: { label: "Order status", kind: "change" }, // trigger
  PAYMENT_REFUNDED: { label: "Payment refunded", kind: "change" },
  GEAR_RULE_CREATED: { label: "Gear rule added", kind: "change" },
  GEAR_RULE_CHANGED: { label: "Gear rule edited", kind: "change" },
  GEAR_RULE_STATUS_CHANGED: { label: "Gear rule status", kind: "change" },
} as const satisfies Record<string, { label: string; kind: AuditKind }>;

export type AuditEvent = keyof typeof auditEvents;

export const eventsOfKind = (kind: AuditKind) =>
  (Object.keys(auditEvents) as AuditEvent[]).filter((event) => auditEvents[event].kind === kind);
