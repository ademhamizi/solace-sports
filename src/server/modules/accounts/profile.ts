import { and, asc, count, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { verifyPassword } from "@/server/auth/password";
import { normalizeEmail } from "@/server/auth/tokens";
import { db } from "@/server/db";
import { isUniqueViolation } from "@/server/db/errors";
import { account, address, customer } from "@/server/db/schema";
import { checkDelivery, type DeliveryInput } from "@/server/modules/checkout/place-order";
import type { Result } from "@/server/result";

/** Most saved addresses one customer can keep. */
export const MAX_ADDRESSES = 10;

/** Name, email and phone of a customer (FR-CUS-06). */
export async function getProfile(customerId: number) {
  const [row] = await db
    .select({ fullName: account.fullName, email: account.email, phone: customer.phone })
    .from(account)
    .innerJoin(customer, eq(customer.customerId, account.accountId))
    .where(eq(account.accountId, customerId));
  return row ?? null;
}

const PHONE = /^\+?[\d\s()-]{7,20}$/;

const details = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(100, "Use at most 100 characters."),
  email: z.email("Enter a valid email address.").max(254),
  // Required: TC-CUS-06-02 expects an empty phone number to be refused.
  phone: z
    .string()
    .trim()
    .min(1, "Enter your phone number.")
    .max(20, "Use at most 20 characters.")
    .refine((value) => value === "" || PHONE.test(value), "Enter a valid phone number."),
});

export type ProfileInput = z.input<typeof details> & { currentPassword: string };

const emailTaken = {
  ok: false,
  fieldErrors: { email: "This email address is already used by another account." },
} as const;

/**
 * Updates the customer's name, email and phone (FR-CUS-06). Changing the email, which is
 * what the customer signs in with, needs their current password.
 */
export async function updateProfile(
  customerId: number,
  input: ProfileInput,
): Promise<Result<{ emailChanged: boolean }>> {
  const parsed = details.safeParse({ ...input, email: normalizeEmail(input.email ?? "") });
  if (!parsed.success) {
    return {
      ok: false,
      fieldErrors: Object.fromEntries(parsed.error.issues.map((issue) => [issue.path[0], issue.message])),
    };
  }
  const { fullName, email, phone } = parsed.data;

  const [current] = await db
    .select({ email: account.email, passwordHash: account.passwordHash })
    .from(account)
    .where(eq(account.accountId, customerId));
  if (!current) return { ok: false, error: "We could not find your account." };

  const emailChanged = email !== current.email;
  if (emailChanged) {
    if (!input.currentPassword) {
      return { ok: false, fieldErrors: { currentPassword: "Enter your current password to change your email." } };
    }
    if (!(await verifyPassword(current.passwordHash, input.currentPassword))) {
      return { ok: false, fieldErrors: { currentPassword: "Your current password is not correct." } };
    }
    const [other] = await db
      .select({ id: account.accountId })
      .from(account)
      .where(and(eq(account.email, email), ne(account.accountId, customerId)));
    if (other) return emailTaken;
  }

  try {
    await db.transaction(async (tx) => {
      await tx.update(account).set({ fullName, email }).where(eq(account.accountId, customerId));
      await tx.update(customer).set({ phone }).where(eq(customer.customerId, customerId));
    });
  } catch (error) {
    if (isUniqueViolation(error)) return emailTaken;
    throw error;
  }
  return { ok: true, emailChanged };
}

/** Saved delivery addresses, the default first (FR-CUS-08). */
export async function listAddresses(customerId: number) {
  return db
    .select()
    .from(address)
    .where(eq(address.customerId, customerId))
    .orderBy(desc(address.isDefault), asc(address.addressId));
}

export type SavedAddress = Awaited<ReturnType<typeof listAddresses>>[number];

/** Adds an address, or edits one of the customer's own when `addressId` is given (FR-CUS-08). */
export async function saveAddress(
  customerId: number,
  addressId: number | null,
  input: DeliveryInput & { makeDefault: boolean },
): Promise<Result> {
  const values = {
    street: input.street.trim(),
    city: input.city.trim(),
    phone: input.phone.trim(),
    notes: input.notes.trim(),
  };
  const errors = checkDelivery(values);
  if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };

  return db
    .transaction(async (tx) => {
      const [{ total }] = await tx.select({ total: count() }).from(address).where(eq(address.customerId, customerId));

      if (addressId === null && total >= MAX_ADDRESSES) {
        return { ok: false, error: `You can save up to ${MAX_ADDRESSES} addresses. Delete one first.` } as const;
      }
      // The first address is always the default; otherwise only when asked.
      const makeDefault = input.makeDefault || total === 0;
      if (makeDefault) {
        await tx.update(address).set({ isDefault: false }).where(eq(address.customerId, customerId));
      }

      const row = { ...values, notes: values.notes || null };
      if (addressId === null) {
        await tx.insert(address).values({ customerId, ...row, isDefault: makeDefault });
        return { ok: true } as const;
      }

      const updated = await tx
        .update(address)
        .set(makeDefault ? { ...row, isDefault: true } : row)
        .where(and(eq(address.addressId, addressId), eq(address.customerId, customerId)))
        .returning({ addressId: address.addressId });
      if (updated.length === 0) throw new AddressNotFound();
      return { ok: true } as const;
    })
    .catch((error) => {
      if (error instanceof AddressNotFound) return { ok: false, error: "We could not find that address." } as const;
      throw error;
    });
}

class AddressNotFound extends Error {}

/** Deletes one of the customer's addresses. If it was the default, the oldest one left takes over. */
export async function deleteAddress(customerId: number, addressId: number): Promise<Result> {
  return db.transaction(async (tx) => {
    const [removed] = await tx
      .delete(address)
      .where(and(eq(address.addressId, addressId), eq(address.customerId, customerId)))
      .returning({ isDefault: address.isDefault });
    if (!removed) return { ok: false, error: "We could not find that address." } as const;

    if (removed.isDefault) {
      const [next] = await tx
        .select({ addressId: address.addressId })
        .from(address)
        .where(eq(address.customerId, customerId))
        .orderBy(asc(address.addressId))
        .limit(1);
      if (next) await tx.update(address).set({ isDefault: true }).where(eq(address.addressId, next.addressId));
    }
    return { ok: true } as const;
  });
}

/** Makes one address the default; checkout selects it first. */
export async function setDefaultAddress(customerId: number, addressId: number): Promise<Result> {
  return db.transaction(async (tx) => {
    const [owned] = await tx
      .select({ addressId: address.addressId })
      .from(address)
      .where(and(eq(address.addressId, addressId), eq(address.customerId, customerId)));
    if (!owned) return { ok: false, error: "We could not find that address." } as const;

    await tx.update(address).set({ isDefault: false }).where(eq(address.customerId, customerId));
    await tx.update(address).set({ isDefault: true }).where(eq(address.addressId, addressId));
    return { ok: true } as const;
  });
}
