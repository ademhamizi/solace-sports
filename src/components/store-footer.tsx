import { Mail, MapPin, Phone } from "lucide-react";
import Link from "next/link";
import { storeInfo, telHref } from "@/lib/store-info";
import { Wordmark } from "./brand/wordmark";

export function StoreFooter() {
  return (
    <footer className="mt-16 border-t border-line bg-ink text-chalk">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="space-y-4">
          <Wordmark className="h-9 w-auto" />
          <p className="max-w-xs text-sm text-chalk/70">Gear for every game, delivered across Lebanon.</p>
        </div>

        <nav aria-label="Shop" className="space-y-3 text-sm">
          <p className="eyebrow text-chalk/50">Shop</p>
          <ul className="space-y-2">
            <li>
              <Link href="/shop" className="hover:text-lime">
                All products
              </Link>
            </li>
            <li>
              <Link href="/cart" className="hover:text-lime">
                Cart
              </Link>
            </li>
            <li>
              <Link href="/account" className="hover:text-lime">
                My account
              </Link>
            </li>
          </ul>
        </nav>

        <div className="space-y-3 text-sm">
          <p className="eyebrow text-chalk/50">Contact us</p>
          <ul className="space-y-2">
            <li>
              <a href={telHref(storeInfo.phone)} className="flex items-center gap-2 hover:text-lime">
                <Phone className="size-4 shrink-0" aria-hidden="true" /> {storeInfo.phone}
              </a>
            </li>
            <li>
              <a href={`mailto:${storeInfo.email}`} className="flex items-center gap-2 break-all hover:text-lime">
                <Mail className="size-4 shrink-0" aria-hidden="true" /> {storeInfo.email}
              </a>
            </li>
            <li className="flex gap-2 text-chalk/80">
              <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{storeInfo.address.join(", ")}</span>
            </li>
          </ul>
        </div>

        <div className="space-y-3 text-sm">
          <p className="eyebrow text-chalk/50">Opening hours</p>
          <ul className="space-y-1 text-chalk/80">
            {storeInfo.hours.map((row) => (
              <li key={row.days}>
                {row.days}: {row.time}
              </li>
            ))}
          </ul>
          <Link href="/contact" className="inline-block font-semibold text-lime hover:underline">
            All contact details
          </Link>
        </div>
      </div>
      <p className="border-t border-chalk/10 px-4 py-5 text-center text-xs text-chalk/50">
        © {new Date().getFullYear()} SOLACE SPORTS. A CSC 490 project.
      </p>
    </footer>
  );
}
