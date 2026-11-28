import { describe, expect, it } from "vitest";
import { hashPassword, passwordProblem, verifyPassword } from "@/server/auth/password";

describe("FR-SYS-03 password rules", () => {
  it("TC-SYS-03-01 asks customers for 8 characters and nothing else", () => {
    expect(passwordProblem("short12", "CUSTOMER")).toMatch(/at least 8/);
    expect(passwordProblem("alllowercase", "CUSTOMER")).toBeNull();
    expect(passwordProblem("RunFast2026", "CUSTOMER")).toBeNull();
  });

  it("TC-SYS-03-02 asks staff for 15 characters", () => {
    expect(passwordProblem("fourteen chars", "EMPLOYEE")).toMatch(/at least 15/);
    expect(passwordProblem("fifteen chars!!", "MANAGER")).toBeNull();
  });

  it("TC-SYS-03-03 accepts a 64-character password in full, without truncating it", async () => {
    const long = "correct horse battery staple ".repeat(3).slice(0, 64);
    expect(passwordProblem(long, "EMPLOYEE")).toBeNull();

    const hash = await hashPassword(long);
    expect(await verifyPassword(hash, long)).toBe(true);
    expect(await verifyPassword(hash, long.slice(0, 63))).toBe(false);
  });

  it("TC-SYS-03-04 refuses passwords known from breaches, whatever their case", () => {
    expect(passwordProblem("password123", "CUSTOMER")).toMatch(/breaches/);
    expect(passwordProblem("QwertyUiop", "CUSTOMER")).toMatch(/breaches/);
  });
});

describe("NFR-04 password storage", () => {
  it("stores Argon2id hashes with 19 MiB, 2 iterations and a unique salt", async () => {
    const first = await hashPassword("the same password");
    const second = await hashPassword("the same password");

    expect(first).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(first).not.toEqual(second);
  });

  it("treats a malformed stored hash as a wrong password instead of crashing", async () => {
    expect(await verifyPassword("!", "anything")).toBe(false);
  });
});
