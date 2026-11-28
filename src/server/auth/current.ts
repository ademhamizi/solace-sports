import "server-only";
import { cookies, headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { cache } from "react";
import { recordAudit } from "@/server/modules/audit/record";
import { permissionsOf } from "./access";
import type { PermissionCode } from "./permissions";
import { isStaff, policy } from "./policy";
import { type RequestMeta, resumeSession, type SessionAccount } from "./sessions";

const secure = process.env.NODE_ENV === "production";
const COOKIE = secure ? "__Host-solace_session" : "solace_session";

export type Viewer = SessionAccount & { permissions: PermissionCode[] };

export async function requestMeta(): Promise<RequestMeta> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return { ip: forwarded || h.get("x-real-ip"), userAgent: h.get("user-agent") };
}

export async function sessionToken() {
  return (await cookies()).get(COOKIE)?.value;
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: policy.session.maxHours * 3600,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(COOKIE);
}

/** The signed-in account for this request, or null. Read once per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const token = await sessionToken();
  if (!token) return null;

  const account = await resumeSession(token);
  if (!account) return null;

  return { ...account, permissions: await permissionsOf(account.accountId, account.roleCode) };
});

export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (viewer) return viewer;
  redirect((await sessionToken()) ? "/login?reason=expired" : "/login");
}

export const can = (viewer: Viewer | null, code: PermissionCode) => !!viewer?.permissions.includes(code);

async function refuse(viewer: Viewer, what: string): Promise<never> {
  const { ip } = await requestMeta();
  await recordAudit({ event: "ACCESS_DENIED", accountId: viewer.accountId, details: what, ipAddress: ip });
  forbidden();
}

/** Every protected page and action starts here (FR-SYS-06). Refusals answer 403 and are logged. */
export async function requirePermission(code: PermissionCode): Promise<Viewer> {
  const viewer = await requireViewer();
  if (!can(viewer, code)) await refuse(viewer, code);
  return viewer;
}

/** For "Own" permissions: the record must belong to the signed-in customer. */
export async function requireOwnership(viewer: Viewer, ownerId: number, what = "record") {
  if (viewer.accountId !== ownerId) await refuse(viewer, `${what} owned by #${ownerId}`);
}

export async function requireStaff(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (!isStaff(viewer.roleCode)) await refuse(viewer, "back office");
  return viewer;
}
