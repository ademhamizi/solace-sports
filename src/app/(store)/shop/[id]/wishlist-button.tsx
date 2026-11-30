"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { Notice } from "@/components/ui/notice";
import { SubmitButton } from "@/components/ui/submit-button";
import { cx } from "@/lib/cx";
import type { FormState } from "@/lib/form-state";
import { toggleWishlistAction } from "../../wishlist/actions";

type Props = {
  productId: number;
  saved: boolean;
  /** "customer" can save, "guest" is asked to sign in (FR-CUS-23), "staff" sees nothing. */
  viewer: "customer" | "guest" | "staff";
};

/** Add to wishlist, or remove a product already saved (FR-CUS-21). */
export function WishlistButton({ productId, saved, viewer }: Props) {
  const [state, action] = useActionState(toggleWishlistAction, {} as FormState);
  if (viewer === "staff") return null;

  if (viewer === "guest") {
    return (
      <Link
        href={`/login?next=/shop/${productId}`}
        className="flex items-center justify-center gap-2 rounded-full border border-line py-3 text-sm font-semibold hover:border-ink"
      >
        <Heart className="size-4" aria-hidden="true" /> Sign in to save to your wishlist
      </Link>
    );
  }

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="intent" value={saved ? "remove" : "add"} />
      <SubmitButton
        variant="ghost"
        className="w-full border border-line"
        aria-pressed={saved}
        pendingLabel={saved ? "Removing…" : "Saving…"}
      >
        <Heart className={cx("size-4", saved && "fill-danger text-danger")} aria-hidden="true" />
        {saved ? "Saved to wishlist" : "Add to wishlist"}
      </SubmitButton>
      {state.error && <Notice tone="error">{state.error}</Notice>}
      {state.notice && (
        <Notice tone="success">
          {state.notice}{" "}
          <Link href="/wishlist" className="font-semibold underline">
            View wishlist
          </Link>
        </Notice>
      )}
    </form>
  );
}
