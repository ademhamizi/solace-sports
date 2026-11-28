import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { resumeSession, startSession } from "@/server/auth/sessions";
import { signIn } from "@/server/auth/sign-in";
import { db } from "@/server/db";
import { account, address, customer, customerOrder } from "@/server/db/schema";
import { registerCustomer } from "@/server/modules/accounts/register";
import { changePassword, closeAccount } from "@/server/modules/accounts/security";
import { auditFor, createAccount, meta, uniqueEmail } from "./helpers";
import { createOrder } from "./fixtures";

describe("FR-CUS-01 and FR-CUS-02 registration", () => {
  it("TC-CUS-01-01 creates a customer account and signs it in", async () => {
    const email = uniqueEmail("rami");
    const result = await registerCustomer({ fullName: "Rami Khoury", email, password: "RunFast2026" }, meta);
    if (!result.ok) throw new Error(JSON.stringify(result));

    expect(await resumeSession(result.token)).toMatchObject({ email, roleCode: "CUSTOMER" });
    const [row] = await db.select().from(account).where(eq(account.email, email));
    expect(await db.select().from(customer).where(eq(customer.customerId, row.accountId))).toHaveLength(1);
  });

  it("TC-CUS-01-02 only ever creates Customer accounts", async () => {
    const email = uniqueEmail();
    const input = { fullName: "Sneaky", email, password: "RunFast2026", roleCode: "MANAGER" };
    await registerCustomer(input, meta);

    const [row] = await db.select().from(account).where(eq(account.email, email));
    expect(row.roleCode).toBe("CUSTOMER");
  });

  it("refuses an address that is already registered, in any letter case", async () => {
    const existing = await createAccount();
    const result = await registerCustomer(
      { fullName: "Copy Cat", email: existing.email.toUpperCase(), password: "RunFast2026" },
      meta,
    );
    expect(result).toMatchObject({ ok: false, fieldErrors: { email: expect.stringMatching(/already registered/) } });
  });

  it("explains what is wrong with each field", async () => {
    const result = await registerCustomer({ fullName: "", email: "not-an-email", password: "short" }, meta);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.fieldErrors ?? {})).toEqual(expect.arrayContaining(["fullName", "email"]));

    const weak = await registerCustomer(
      { fullName: "Weak Password", email: uniqueEmail(), password: "password1" },
      meta,
    );
    expect(weak).toMatchObject({ fieldErrors: { password: expect.stringMatching(/breaches/) } });
  });
});

describe("FR-CUS-07 and FR-EMP-05 changing a password", () => {
  it("needs the current password, then signs out other devices", async () => {
    const person = await createAccount();
    const otherDevice = await startSession(person.accountId, meta);

    const wrong = await changePassword(person, "not it", "a fresh password", meta);
    expect(wrong).toMatchObject({ ok: false, fieldErrors: { currentPassword: expect.any(String) } });

    const result = await changePassword(person, person.password, "a fresh password", meta);
    if (!result.ok) throw new Error("change failed");

    expect(await resumeSession(otherDevice)).toBeNull();
    expect(await resumeSession(result.token)).not.toBeNull();
    expect((await signIn(person.email, "a fresh password", meta)).ok).toBe(true);
    expect(await auditFor(person.accountId, "PASSWORD_CHANGED")).toHaveLength(1);
  });

  it("holds staff to the 15-character minimum", async () => {
    const employee = await createAccount({ role: "EMPLOYEE" });
    const result = await changePassword(employee, employee.password, "twelve chars", meta);
    expect(result).toMatchObject({ ok: false, fieldErrors: { newPassword: expect.stringMatching(/15/) } });
  });
});

describe("FR-SYS-10 closing an account", () => {
  async function closedCustomer() {
    const person = await createAccount({ fullName: "Maya Haddad" });
    await db.update(customer).set({ phone: "+961 3 000 000" }).where(eq(customer.customerId, person.accountId));
    await db.insert(address).values({ customerId: person.accountId, street: "Hamra St", city: "Beirut" });
    const order = await createOrder(person.accountId, "DELIVERED");
    const session = await startSession(person.accountId, meta);

    expect(await closeAccount(person, person.password, meta)).toEqual({ ok: true });
    return { person, order, session };
  }

  it("TC-SYS-10-01 ends every session and blocks sign-in", async () => {
    const { person, session } = await closedCustomer();
    expect(await resumeSession(session)).toBeNull();
    expect((await signIn(person.email, person.password, meta)).ok).toBe(false);
  });

  it("TC-SYS-10-02 removes the name, email, phone and addresses", async () => {
    const { person } = await closedCustomer();
    const [row] = await db.select().from(account).where(eq(account.accountId, person.accountId));
    const [details] = await db.select().from(customer).where(eq(customer.customerId, person.accountId));

    expect(row).toMatchObject({ status: "CLOSED", fullName: "Closed account" });
    expect(row.email).not.toContain(person.email.split("@")[0]);
    expect(details.phone).toBeNull();
    expect(await db.select().from(address).where(eq(address.customerId, person.accountId))).toHaveLength(0);
  });

  it("TC-SYS-10-03 keeps orders, linked only to the anonymous account", async () => {
    const { person, order } = await closedCustomer();
    const [kept] = await db.select().from(customerOrder).where(eq(customerOrder.orderId, order.orderId));
    expect(kept.customerId).toBe(person.accountId);
  });

  it("asks for the password first and leaves staff accounts to managers", async () => {
    const person = await createAccount();
    expect(await closeAccount(person, "wrong", meta)).toMatchObject({ ok: false });

    const employee = await createAccount({ role: "EMPLOYEE" });
    expect(await closeAccount(employee, employee.password, meta)).toMatchObject({ ok: false });
  });
});
