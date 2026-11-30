"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import { cx } from "@/lib/cx";
import type { FormState } from "@/lib/form-state";
import type { ProductVariantOption } from "@/server/modules/catalog/product";
import { addToCartAction } from "../../cart/actions";

type Props = {
  productId: number;
  variants: ProductVariantOption[];
  colors: string[];
  sizes: string[];
  lowStock: number;
  /** "customer" can buy, "guest" is asked to sign in (FR-CUS-23), "staff" only looks. */
  viewer: "customer" | "guest" | "staff";
  /** Where a guest returns after signing in. Defaults to this product's page. */
  signInNext?: string;
};

export function AddToCart({ productId, variants, colors, sizes, lowStock, viewer, signInNext }: Props) {
  const [state, action] = useActionState(addToCartAction, {} as FormState);
  // Start on the first colour that has stock, and pick the size only when there is one choice.
  const [color, setColor] = useState(
    () => colors.find((c) => variants.some((v) => v.color === c && v.stock > 0)) ?? colors[0],
  );
  const sizesOf = (c: string) => sizes.filter((s) => variants.some((v) => v.color === c && v.size === s));
  const [size, setSize] = useState<string | null>(() => (sizesOf(color).length === 1 ? sizesOf(color)[0] : null));
  const [quantity, setQuantity] = useState(1);

  const chosen = variants.find((v) => v.color === color && v.size === size);
  const maxQuantity = Math.min(chosen?.stock ?? 1, 10);

  function pickColor(next: string) {
    setColor(next);
    const options = sizesOf(next);
    setSize(options.length === 1 ? options[0] : size && options.includes(size) ? size : null);
    setQuantity(1);
  }

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="variantId" value={chosen && chosen.stock > 0 ? chosen.variantId : ""} />

      <fieldset>
        <legend className="text-sm font-semibold">
          Colour: <span className="font-normal text-mute">{color}</span>
        </legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {colors.map((c) => {
            const soldOut = !variants.some((v) => v.color === c && v.stock > 0);
            return (
              <button
                key={c}
                type="button"
                onClick={() => pickColor(c)}
                aria-pressed={c === color}
                className={cx(
                  "rounded-full border px-4 py-2 text-sm font-medium transition",
                  c === color ? "border-ink bg-ink text-chalk" : "border-line bg-chalk hover:border-ink",
                  soldOut && "text-fog line-through",
                )}
              >
                {c}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-semibold">Size</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {sizesOf(color).map((s) => {
            const stock = variants.find((v) => v.color === color && v.size === s)?.stock ?? 0;
            return (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setSize(s);
                  setQuantity(1);
                }}
                aria-pressed={s === size}
                aria-label={stock === 0 ? `${s}, out of stock` : s}
                className={cx(
                  "min-w-14 rounded-xl border px-3 py-2.5 text-sm font-medium transition",
                  s === size ? "border-ink ring-2 ring-ink" : "border-line bg-chalk hover:border-ink",
                  stock === 0 && "bg-paper text-fog line-through",
                )}
              >
                {s}
              </button>
            );
          })}
        </div>
      </fieldset>

      <p className="text-sm" role="status">
        {!chosen ? (
          <span className="text-mute">Choose a size to see if it is in stock.</span>
        ) : chosen.stock === 0 ? (
          <span className="font-semibold text-danger">Out of stock in this size and colour.</span>
        ) : chosen.stock <= lowStock ? (
          <span className="rounded-md bg-lime-soft px-2 py-1 font-semibold text-ink">
            Only {chosen.stock} left. Order soon.
          </span>
        ) : (
          <span className="font-semibold text-ok">In stock</span>
        )}
      </p>

      {viewer === "customer" && (
        <>
          <div className="flex items-end gap-3">
            <label className="space-y-2">
              <span className="block text-sm font-semibold">Quantity</span>
              <select
                name="quantity"
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                disabled={!chosen || chosen.stock === 0}
                className="block h-12 w-24 rounded-xl border border-line bg-chalk px-3"
              >
                {Array.from({ length: maxQuantity }, (_, i) => i + 1).map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <SubmitButton variant="ink" className="flex-1" disabled={chosen?.stock === 0} pendingLabel="Adding…">
              {chosen?.stock === 0 ? "Out of stock" : "Add to cart"}
            </SubmitButton>
          </div>
          {state.error && <Notice tone="error">{state.error}</Notice>}
          {state.notice && (
            <Notice tone="success">
              {state.notice}{" "}
              <Link href="/cart" className="font-semibold underline">
                View cart
              </Link>
            </Notice>
          )}
        </>
      )}

      {viewer === "guest" && (
        <div className="space-y-2">
          <ButtonLink
            href={`/login?next=${encodeURIComponent(signInNext ?? `/shop/${productId}`)}`}
            variant="ink"
            className="w-full"
          >
            Sign in to add to cart
          </ButtonLink>
          <p className="text-center text-sm text-mute">
            New here?{" "}
            <Link href="/register" className="font-semibold text-ink underline">
              Create an account
            </Link>
          </p>
        </div>
      )}

      {viewer === "staff" && <Notice>You are signed in with a staff account. Use a customer account to shop.</Notice>}
    </form>
  );
}
