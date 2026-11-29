"use client";

import { Banknote, ChevronLeft, CreditCard, Lock, Smartphone } from "lucide-react";
import { type ReactNode, useActionState, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import { cx } from "@/lib/cx";
import type { FormState } from "@/lib/form-state";
import { formatPrice } from "@/lib/money";
import { checkoutAction } from "../cart/actions";

type Item = {
  variantId: number;
  name: string;
  size: string;
  color: string;
  quantity: number;
  lineTotal: string;
  imageUrl: string | null;
};
type SavedAddress = { addressId: number; street: string; city: string; phone: string | null; notes: string | null };

const PHONE = /^\+?[\d\s()-]{7,20}$/;
/** Lebanese mobile numbers, the same rule the server uses for Whish accounts. */
const LEBANESE_MOBILE = /^(?:\+?961|0)?(3\d{6}|7[016-9]\d{6}|81\d{6})$/;

export function CheckoutForm({ items, total, addresses }: { items: Item[]; total: string; addresses: SavedAddress[] }) {
  const [state, action] = useActionState(checkoutAction, {} as FormState);
  const form = useRef<HTMLFormElement>(null);
  const values = state.values ?? {};

  const [addressId, setAddressId] = useState(values.addressId ?? String(addresses[0]?.addressId ?? "new"));
  const [method, setMethod] = useState(values.method ?? "COD");
  const [step, setStep] = useState<"details" | "review">("details");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState({ street: "", city: "", phone: "", notes: "", last4: "" });
  // A failed confirm sends the customer back to the form with the server's messages.
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    setStep("details");
    setErrors(state.fieldErrors ?? {});
  }

  const read = (name: string) => String(new FormData(form.current ?? undefined).get(name) ?? "").trim();
  const chosen = addresses.find((a) => String(a.addressId) === addressId);

  /** The same checks the server makes (FR-CUS-26), so mistakes show before the review. */
  function review() {
    const found: Record<string, string> = {};
    if (!chosen) {
      if (!read("street")) found.street = "Enter the street and building.";
      if (!read("city")) found.city = "Enter the city.";
      if (!read("phone")) found.phone = "Enter a phone number for the delivery.";
      else if (!PHONE.test(read("phone"))) found.phone = "Enter a valid phone number.";
    } else if (!chosen.phone) {
      found.addressId = "This address has no phone number. Enter a new address.";
    }
    if (method === "ONLINE_SIM") {
      if (!read("cardName")) found.cardName = "Enter the name on the card.";
      if (!/^\d{13,19}$/.test(read("cardNumber").replace(/[\s-]/g, "")))
        found.cardNumber = "Enter a valid card number.";
      if (!/^\d{2}\s*\/\s*\d{2}$/.test(read("cardExpiry"))) found.cardExpiry = "Enter the expiry date as MM/YY.";
      if (!/^\d{3,4}$/.test(read("cardCvc"))) found.cardCvc = "Enter the 3 or 4 digit security code.";
    }
    if (method === "WHISH_SIM") {
      if (!LEBANESE_MOBILE.test(read("whishPhone").replace(/[\s()-]/g, "")))
        found.whishPhone = "Enter the Lebanese mobile number of your Whish account, like 70 123 456.";
      if (!/^\d{6}$/.test(read("whishCode"))) found.whishCode = "Enter the 6-digit code from your Whish app.";
    }
    setErrors(found);
    if (Object.keys(found).length === 0) {
      setSummary({
        ...(chosen
          ? { street: chosen.street, city: chosen.city, phone: chosen.phone ?? "", notes: chosen.notes ?? "" }
          : { street: read("street"), city: read("city"), phone: read("phone"), notes: read("notes") }),
        last4: read(method === "WHISH_SIM" ? "whishPhone" : "cardNumber")
          .replace(/\D/g, "")
          .slice(-4),
      });
      setStep("review");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
    }
  }

  const delivery = summary;
  const last4 = summary.last4;

  return (
    <form
      ref={form}
      action={action}
      noValidate
      className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start"
    >
      <div className="space-y-6">
        {state.error && <Notice tone="error">{state.error}</Notice>}

        {/* Step 1: kept in the page during the review so the details are sent on confirm. */}
        <div className={cx("space-y-6", step === "review" && "hidden")}>
          <section className="space-y-4 rounded-3xl border border-line bg-chalk p-5 sm:p-6">
            <h2 className="text-lg font-semibold">1. Delivery address</h2>

            {addresses.length > 0 && (
              <fieldset className="space-y-2">
                <legend className="sr-only">Choose an address</legend>
                {addresses.map((a) => (
                  <Choice
                    key={a.addressId}
                    name="addressId"
                    value={String(a.addressId)}
                    checked={addressId === String(a.addressId)}
                    onChange={setAddressId}
                  >
                    <span className="font-medium">{a.street}</span>
                    <span className="block text-sm text-mute">
                      {a.city}
                      {a.phone && ` · ${a.phone}`}
                    </span>
                  </Choice>
                ))}
                <Choice name="addressId" value="new" checked={addressId === "new"} onChange={setAddressId}>
                  <span className="font-medium">A new address</span>
                </Choice>
                {errors.addressId && <p className="text-xs font-medium text-danger">{errors.addressId}</p>}
              </fieldset>
            )}
            {addresses.length === 0 && <input type="hidden" name="addressId" value="new" />}

            <div className={cx("grid gap-4 sm:grid-cols-2", addressId !== "new" && "hidden")}>
              <Field
                name="street"
                label="Street and building"
                autoComplete="street-address"
                defaultValue={values.street}
                error={errors.street}
                className="sm:col-span-2"
              />
              <Field
                name="city"
                label="City"
                autoComplete="address-level2"
                defaultValue={values.city}
                error={errors.city}
              />
              <Field
                name="phone"
                label="Phone number"
                type="tel"
                autoComplete="tel"
                placeholder="+961 70 123 456"
                defaultValue={values.phone}
                error={errors.phone}
              />
              <Field
                name="notes"
                label="Notes for the driver (optional)"
                defaultValue={values.notes}
                maxLength={300}
                error={errors.notes}
                className="sm:col-span-2"
              />
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input type="checkbox" name="saveAddress" defaultChecked className="size-4 accent-ink" />
                Save this address for next time
              </label>
            </div>
          </section>

          <section className="space-y-4 rounded-3xl border border-line bg-chalk p-5 sm:p-6">
            <h2 className="text-lg font-semibold">2. Payment</h2>
            <fieldset className="grid gap-2 sm:grid-cols-3">
              <legend className="sr-only">Payment method</legend>
              <Choice name="method" value="COD" checked={method === "COD"} onChange={setMethod}>
                <span className="flex items-center gap-2 font-medium">
                  <Banknote className="size-4" aria-hidden="true" /> Cash on delivery
                </span>
                <span className="block text-sm text-mute">Pay the driver when your order arrives.</span>
              </Choice>
              <Choice name="method" value="ONLINE_SIM" checked={method === "ONLINE_SIM"} onChange={setMethod}>
                <span className="flex items-center gap-2 font-medium">
                  <CreditCard className="size-4" aria-hidden="true" /> Card
                </span>
                <span className="block text-sm text-mute">Visa or Mastercard. Simulated, no real money.</span>
              </Choice>
              <Choice name="method" value="WHISH_SIM" checked={method === "WHISH_SIM"} onChange={setMethod}>
                <span className="flex items-center gap-2 font-medium">
                  <Smartphone className="size-4" aria-hidden="true" /> Whish
                </span>
                <span className="block text-sm text-mute">Pay from your Whish wallet. Simulated, no real money.</span>
              </Choice>
            </fieldset>

            <div className={cx("grid gap-4 sm:grid-cols-2", method !== "ONLINE_SIM" && "hidden")}>
              <Field
                name="cardName"
                label="Name on card"
                autoComplete="cc-name"
                defaultValue={values.cardName}
                error={errors.cardName}
                className="sm:col-span-2"
              />
              <Field
                name="cardNumber"
                label="Card number"
                inputMode="numeric"
                autoComplete="cc-number"
                placeholder="4242 4242 4242 4242"
                error={errors.cardNumber}
                className="sm:col-span-2"
                hint="Test cards: 4242 4242 4242 4242 is approved, 4000 0000 0000 0002 is declined."
              />
              <Field
                name="cardExpiry"
                label="Expiry (MM/YY)"
                inputMode="numeric"
                autoComplete="cc-exp"
                placeholder="12/28"
                error={errors.cardExpiry}
              />
              <Field
                name="cardCvc"
                label="Security code"
                inputMode="numeric"
                autoComplete="cc-csc"
                placeholder="123"
                error={errors.cardCvc}
              />
              <p className="flex items-center gap-2 text-xs text-mute sm:col-span-2">
                <Lock className="size-3.5" aria-hidden="true" /> We keep only the last four digits of your card.
              </p>
            </div>

            <div className={cx("grid gap-4 sm:grid-cols-2", method !== "WHISH_SIM" && "hidden")}>
              <Field
                name="whishPhone"
                label="Whish mobile number"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="70 123 456"
                defaultValue={values.whishPhone}
                error={errors.whishPhone}
              />
              <Field
                name="whishCode"
                label="Approval code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="6 digits"
                error={errors.whishCode}
                hint="Open the Whish app and approve the payment to get the code. Test codes: 000000 is declined, any other 6 digits are approved."
              />
              <p className="flex items-center gap-2 text-xs text-mute sm:col-span-2">
                <Lock className="size-3.5" aria-hidden="true" /> We keep only the last four digits of your Whish number.
              </p>
            </div>
          </section>

          <Button type="button" variant="ink" className="w-full" onClick={review}>
            Review order
          </Button>
        </div>

        {/* Step 2: the order summary before confirming (FR-CUS-27). */}
        {step === "review" && (
          <section
            className="space-y-5 rounded-3xl border border-ink bg-chalk p-5 sm:p-6"
            aria-labelledby="review-title"
          >
            <h2 id="review-title" className="text-lg font-semibold">
              3. Check and confirm
            </h2>
            <dl className="grid gap-5 sm:grid-cols-2">
              <div>
                <dt className="eyebrow text-mute">Deliver to</dt>
                <dd className="mt-2 text-sm leading-relaxed">
                  {delivery.street}
                  <br />
                  {delivery.city}
                  <br />
                  {delivery.phone}
                  {delivery.notes && <span className="block text-mute">“{delivery.notes}”</span>}
                </dd>
              </div>
              <div>
                <dt className="eyebrow text-mute">Payment</dt>
                <dd className="mt-2 text-sm">
                  {method === "COD"
                    ? "Cash on delivery"
                    : method === "WHISH_SIM"
                      ? `Whish, number ending in ${last4} (simulated)`
                      : `Card ending in ${last4} (simulated)`}
                </dd>
              </div>
            </dl>
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <Button type="button" variant="outline" onClick={() => setStep("details")}>
                <ChevronLeft className="size-4" aria-hidden="true" /> Change details
              </Button>
              <SubmitButton variant="lime" className="flex-1" pendingLabel="Placing your order…">
                Confirm order · {formatPrice(total)}
              </SubmitButton>
            </div>
          </section>
        )}
      </div>

      <aside
        aria-label="Order summary"
        className="space-y-4 rounded-3xl border border-line bg-chalk p-5 sm:p-6 lg:sticky lg:top-24"
      >
        <h2 className="font-semibold">Your order</h2>
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.variantId} className="flex gap-3">
              <div className="size-14 shrink-0 overflow-hidden rounded-lg bg-ink">
                {item.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.imageUrl} alt="" className="size-full object-cover" />
                )}
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium leading-snug">{item.name}</p>
                <p className="text-mute">
                  {item.size} · {item.color} · ×{item.quantity}
                </p>
              </div>
              <p className="font-mono text-sm tabular-nums">{formatPrice(item.lineTotal)}</p>
            </li>
          ))}
        </ul>
        <dl className="space-y-2 border-t border-line pt-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-mute">Delivery</dt>
            <dd>Free</dd>
          </div>
          <div className="flex justify-between text-lg font-semibold">
            <dt>Total</dt>
            <dd className="font-mono tabular-nums">{formatPrice(total)}</dd>
          </div>
        </dl>
      </aside>
    </form>
  );
}

function Choice({
  name,
  value,
  checked,
  onChange,
  children,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label
      className={cx(
        "flex cursor-pointer gap-3 rounded-2xl border p-4 transition",
        checked ? "border-ink bg-paper ring-1 ring-ink" : "border-line hover:border-fog",
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={() => onChange(value)}
        className="mt-1 size-4 accent-ink"
      />
      <span className="min-w-0">{children}</span>
    </label>
  );
}
