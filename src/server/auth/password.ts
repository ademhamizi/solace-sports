import { hash, verify } from "@node-rs/argon2";
import type { RoleCode } from "@/server/db/schema";
import { breachedPasswords } from "./breached-passwords";
import { minPasswordLength, policy } from "./policy";

export function hashPassword(password: string) {
  return hash(password, policy.argon2);
}

export async function verifyPassword(passwordHash: string, password: string) {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

// Verifying against a throwaway hash keeps unknown emails as slow as real ones.
let decoyHash: Promise<string> | undefined;
export function decoyPasswordHash() {
  decoyHash ??= hashPassword("decoy-password-for-unknown-accounts");
  return decoyHash;
}

/** Returns why a password is not acceptable for this role, or null if it is fine. */
export function passwordProblem(password: string, role: RoleCode): string | null {
  const min = minPasswordLength(role);
  const length = [...password].length;

  if (length < min) return `Use at least ${min} characters.`;
  if (length > policy.password.max) return `Use at most ${policy.password.max} characters.`;
  if (breachedPasswords.has(password.toLowerCase())) {
    return "This password is known from data breaches. Choose a different one.";
  }
  return null;
}
