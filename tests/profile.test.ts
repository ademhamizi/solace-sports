import { beforeEach, describe, expect, it } from "vitest";
import { signIn } from "@/server/auth/sign-in";
import {
  deleteAddress,
  getProfile,
  listAddresses,
  MAX_ADDRESSES,
  saveAddress,
  setDefaultAddress,
  updateProfile,
} from "@/server/modules/accounts/profile";
import { savedAddresses } from "@/server/modules/checkout/place-order";
import { CUSTOMER_PASSWORD, createAccount, meta, uniqueEmail } from "./helpers";

let me: Awaited<ReturnType<typeof createAccount>>;

const home = { street: "Hamra Street 12", city: "Beirut", phone: "+961 70 123 456", notes: "", makeDefault: false };
const work = {
  street: "Bliss Street 5",
  city: "Beirut",
  phone: "+961 3 123 456",
  notes: "Reception",
  makeDefault: false,
};

beforeEach(async () => {
  me = await createAccount({ fullName: "Lea Haddad" });
});

describe("FR-CUS-06 personal details", () => {
  it("shows and edits the name and phone", async () => {
    expect(await getProfile(me.accountId)).toEqual({ fullName: "Lea Haddad", email: me.email, phone: null });

    const result = await updateProfile(me.accountId, {
      fullName: "Lea Haddad Khoury",
      email: me.email,
      phone: "+961 70 555 444",
      currentPassword: "",
    });
    expect(result).toEqual({ ok: true, emailChanged: false });
    expect(await getProfile(me.accountId)).toMatchObject({ fullName: "Lea Haddad Khoury", phone: "+961 70 555 444" });
  });

  it("TC-CUS-06-02 refuses an empty phone number and keeps the old one", async () => {
    await updateProfile(me.accountId, { fullName: "Lea", email: me.email, phone: "71 999 888", currentPassword: "" });
    const result = await updateProfile(me.accountId, {
      fullName: "Lea",
      email: me.email,
      phone: " ",
      currentPassword: "",
    });
    expect(result).toMatchObject({ ok: false, fieldErrors: { phone: "Enter your phone number." } });
    expect((await getProfile(me.accountId))?.phone).toBe("71 999 888");
  });

  it("changes the email only with the current password, and the new email signs in", async () => {
    const next = uniqueEmail("lea-new");
    const base = { fullName: "Lea Haddad", email: next, phone: "71 999 888" };

    expect(await updateProfile(me.accountId, { ...base, currentPassword: "" })).toMatchObject({
      ok: false,
      fieldErrors: { currentPassword: expect.any(String) },
    });
    expect(await updateProfile(me.accountId, { ...base, currentPassword: "wrong password" })).toMatchObject({
      ok: false,
      fieldErrors: { currentPassword: "Your current password is not correct." },
    });

    expect(
      await updateProfile(me.accountId, { ...base, email: next.toUpperCase(), currentPassword: CUSTOMER_PASSWORD }),
    ).toEqual({
      ok: true,
      emailChanged: true,
    });
    expect((await getProfile(me.accountId))?.email).toBe(next);
    expect(await signIn(next, CUSTOMER_PASSWORD, meta)).toMatchObject({ ok: true });
  });

  it("refuses an email that another account uses, and checks every field", async () => {
    const other = await createAccount();
    expect(
      await updateProfile(me.accountId, {
        fullName: "Lea",
        email: other.email,
        phone: "71 999 888",
        currentPassword: CUSTOMER_PASSWORD,
      }),
    ).toMatchObject({ ok: false, fieldErrors: { email: "This email address is already used by another account." } });

    const result = await updateProfile(me.accountId, {
      fullName: " ",
      email: "not-an-email",
      phone: "abc",
      currentPassword: "",
    });
    expect(!result.ok && Object.keys(result.fieldErrors ?? {}).sort()).toEqual(["email", "fullName", "phone"]);
  });
});

describe("FR-CUS-08 saved addresses", () => {
  it("adds addresses; the first becomes the default and checkout lists it first", async () => {
    expect(await saveAddress(me.accountId, null, work)).toEqual({ ok: true });
    expect(await saveAddress(me.accountId, null, home)).toEqual({ ok: true });

    const rows = await listAddresses(me.accountId);
    expect(rows.map((a) => [a.street, a.isDefault])).toEqual([
      ["Bliss Street 5", true],
      ["Hamra Street 12", false],
    ]);
    expect((await savedAddresses(me.accountId))[0].street).toBe("Bliss Street 5");
  });

  it("edits an address and changes the default", async () => {
    await saveAddress(me.accountId, null, work);
    await saveAddress(me.accountId, null, home);
    const homeRow = (await listAddresses(me.accountId)).find((a) => a.street === "Hamra Street 12")!;

    expect(await saveAddress(me.accountId, homeRow.addressId, { ...home, city: "Jounieh", makeDefault: true })).toEqual(
      {
        ok: true,
      },
    );
    const [first, second] = await listAddresses(me.accountId);
    expect(first).toMatchObject({ street: "Hamra Street 12", city: "Jounieh", isDefault: true });
    expect(second.isDefault).toBe(false);

    expect(await setDefaultAddress(me.accountId, second.addressId)).toEqual({ ok: true });
    expect((await listAddresses(me.accountId))[0].addressId).toBe(second.addressId);
  });

  it("deletes an address and passes the default on", async () => {
    await saveAddress(me.accountId, null, work);
    await saveAddress(me.accountId, null, home);
    const [defaultRow] = await listAddresses(me.accountId);

    expect(await deleteAddress(me.accountId, defaultRow.addressId)).toEqual({ ok: true });
    expect((await listAddresses(me.accountId)).map((a) => [a.street, a.isDefault])).toEqual([
      ["Hamra Street 12", true],
    ]);
  });

  it("requires street, city and phone", async () => {
    const result = await saveAddress(me.accountId, null, {
      street: "",
      city: "",
      phone: "",
      notes: "",
      makeDefault: false,
    });
    expect(!result.ok && Object.keys(result.fieldErrors ?? {})).toEqual(["street", "city", "phone"]);
  });

  it("never touches another customer's addresses", async () => {
    await saveAddress(me.accountId, null, home);
    const [mine] = await listAddresses(me.accountId);
    const other = await createAccount();

    expect((await saveAddress(other.accountId, mine.addressId, work)).ok).toBe(false);
    expect((await deleteAddress(other.accountId, mine.addressId)).ok).toBe(false);
    expect((await setDefaultAddress(other.accountId, mine.addressId)).ok).toBe(false);
    expect(await listAddresses(me.accountId)).toMatchObject([{ street: "Hamra Street 12" }]);
  });

  it(`keeps at most ${MAX_ADDRESSES} addresses`, async () => {
    for (let i = 0; i < MAX_ADDRESSES; i++) await saveAddress(me.accountId, null, { ...home, street: `Street ${i}` });
    expect(await saveAddress(me.accountId, null, home)).toMatchObject({ ok: false });
  });
});
