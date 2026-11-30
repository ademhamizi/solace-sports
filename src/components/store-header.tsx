import { Heart, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { getViewer } from "@/server/auth/current";
import { isStaff, policy } from "@/server/auth/policy";
import { cartCount } from "@/server/modules/cart/cart";
import { Logo } from "./brand/logo";
import { AccountMenu } from "./account-menu";
import { SessionTimeout } from "./session-timeout";
import { ButtonLink } from "./ui/button";

export async function StoreHeader() {
  const viewer = await getViewer();
  const shopper = !viewer || !isStaff(viewer.roleCode);
  const items = viewer && shopper ? await cartCount(viewer.accountId) : 0;

  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-paper/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-1 sm:gap-5">
          <Logo />
          <nav aria-label="Main" className="flex items-center">
            <Link href="/shop" className="rounded-full px-2.5 py-2 text-sm font-semibold hover:bg-ink/5 sm:px-3">
              Shop
            </Link>
            {shopper && (
              <Link href="/kits" className="rounded-full px-2.5 py-2 text-sm font-semibold hover:bg-ink/5 sm:px-3">
                Kits
              </Link>
            )}
            <Link
              href="/gear-finder"
              className="rounded-full px-2.5 py-2 text-sm font-semibold whitespace-nowrap hover:bg-ink/5 sm:px-3"
            >
              Gear Finder
            </Link>
            <Link
              href="/contact"
              className="hidden rounded-full px-3 py-2 text-sm font-semibold hover:bg-ink/5 sm:block"
            >
              Contact
            </Link>
          </nav>
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          {shopper && (
            <Link
              href="/wishlist"
              className="grid size-10 place-items-center rounded-full hover:bg-ink/5"
              aria-label="Wishlist"
            >
              <Heart className="size-5" aria-hidden="true" />
            </Link>
          )}
          {shopper && (
            <Link
              href="/cart"
              className="relative grid size-10 place-items-center rounded-full hover:bg-ink/5"
              aria-label={items ? `Cart, ${items} ${items === 1 ? "item" : "items"}` : "Cart"}
            >
              <ShoppingBag className="size-5" aria-hidden="true" />
              {items > 0 && (
                <span className="absolute -top-0.5 -right-0.5 grid min-w-5 place-items-center rounded-full bg-lime px-1 text-[0.7rem] font-bold text-ink tabular-nums">
                  {items}
                </span>
              )}
            </Link>
          )}
          {viewer ? (
            <>
              <AccountMenu viewer={viewer} />
              <SessionTimeout idleMinutes={viewer.idleMinutes} warnSeconds={policy.session.warnSeconds} />
            </>
          ) : (
            <>
              <ButtonLink href="/login" variant="ghost" className="h-10 px-3 sm:px-4">
                Sign in
              </ButtonLink>
              <ButtonLink href="/register" variant="ink" className="h-10 px-3 sm:px-4">
                Join
              </ButtonLink>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
