import { createHash, randomBytes } from "node:crypto";

/** A random URL-safe token. The default 16 bytes give the 128 bits FR-SYS-05 asks for. */
export const newToken = (bytes = 16) => randomBytes(bytes).toString("base64url");

/** Only this digest is stored, so a database leak does not hand out live tokens. */
export const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000);
