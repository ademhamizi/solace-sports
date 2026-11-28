import { eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/server/db";
import { account, permission, type RoleCode, rolePermission, staffPermission } from "@/server/db/schema";
import type { PermissionCode } from "./permissions";

/** The role's permissions plus any a manager granted to this employee (FR-SYS-06). */
export async function permissionsOf(accountId: number, roleCode: RoleCode): Promise<PermissionCode[]> {
  const fromRole = db
    .select({ code: rolePermission.permissionCode })
    .from(rolePermission)
    .where(eq(rolePermission.roleCode, roleCode));

  const granted = db
    .select({ code: staffPermission.permissionCode })
    .from(staffPermission)
    .where(eq(staffPermission.staffId, accountId));

  const rows = await fromRole.union(granted);
  return rows.map((row) => row.code as PermissionCode);
}

export type AccessLine = {
  code: PermissionCode;
  description: string;
  grantedBy: string | null;
  grantedAt: Date | null;
};

/** What an account may do and where each right comes from: its role or a manager's grant. */
export async function accessSummary(accountId: number, roleCode: RoleCode): Promise<AccessLine[]> {
  const fromRole = await db
    .select({ code: permission.permissionCode, description: permission.description })
    .from(rolePermission)
    .innerJoin(permission, eq(permission.permissionCode, rolePermission.permissionCode))
    .where(eq(rolePermission.roleCode, roleCode));

  const manager = alias(account, "manager");
  const granted = await db
    .select({
      code: permission.permissionCode,
      description: permission.description,
      grantedBy: manager.fullName,
      grantedAt: staffPermission.grantedAt,
    })
    .from(staffPermission)
    .innerJoin(permission, eq(permission.permissionCode, staffPermission.permissionCode))
    .innerJoin(manager, eq(manager.accountId, staffPermission.grantedBy))
    .where(eq(staffPermission.staffId, accountId));

  return [
    ...fromRole.map((row) => ({ ...row, code: row.code as PermissionCode, grantedBy: null, grantedAt: null })),
    ...granted.map((row) => ({ ...row, code: row.code as PermissionCode })),
  ];
}
