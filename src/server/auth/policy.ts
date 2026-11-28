import type { RoleCode } from "@/server/db/schema";

/** Security limits from the Phase III SRS. Change them here and nowhere else. */
export const policy = {
  // FR-SYS-02
  lockout: { maxFailures: 5, minutes: 15 },
  // FR-SYS-03
  password: { customerMin: 8, staffMin: 15, max: 128 },
  // FR-SYS-04
  resetLinkMinutes: 30,
  // FR-SYS-05 and IF-1
  session: {
    idleMinutes: { CUSTOMER: 30, EMPLOYEE: 15, MANAGER: 15 } satisfies Record<RoleCode, number>,
    maxHours: 12,
    warnSeconds: 60,
  },
  // NFR-04: Argon2id, 19 MiB, 2 iterations, one lane
  argon2: { memoryCost: 19_456, timeCost: 2, parallelism: 1 },
} as const;

export const isStaff = (role: RoleCode) => role !== "CUSTOMER";

export const minPasswordLength = (role: RoleCode) =>
  isStaff(role) ? policy.password.staffMin : policy.password.customerMin;
