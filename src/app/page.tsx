import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { StoreFooter } from "@/components/store-footer";
import { StoreHeader } from "@/components/store-header";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { getViewer } from "@/server/auth/current";
import { isStaff } from "@/server/auth/policy";
import { catalogFacets } from "@/server/modules/catalog/search";

const lanes = ["Football", "Basketball", "Tennis", "Padel", "Running", "Swimming", "Fitness"];

/** The sports in the shop, in the order above, each linking to its products. */
async function sportLinks() {
  const { sports } = await catalogFacets();
  const order = (name: string) => (lanes.includes(name) ? lanes.indexOf(name) : lanes.length);
  return sports.toSorted((a, b) => order(a.name) - order(b.name) || a.name.localeCompare(b.name));
}

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const [viewer, { closed }, sports] = await Promise.all([getViewer(), searchParams, sportLinks()]);

  return (
    <>
      <StoreHeader />
      {closed && (
        <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
          <Notice>Your account is closed and your personal details are removed. Thanks for playing with us.</Notice>
        </div>
      )}
      <main className="mx-auto grid max-w-6xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:py-24">
        <section className="animate-rise">
          <p className="eyebrow text-mute">SOLACE SPORTS · Lebanon</p>
          <h1 className="display mt-5 text-6xl sm:text-7xl xl:text-8xl">
            Gear for
            <br />
            <span className="box-decoration-clone bg-lime px-2">every</span> game.
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-mute">
            Boots, rackets, balls and everything between, picked by people who play. Delivered to your door across
            Lebanon.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/shop" variant="ink">
              Shop the gear <ArrowRight className="size-4" />
            </ButtonLink>
            {viewer ? (
              <ButtonLink href={isStaff(viewer.roleCode) ? "/office" : "/account"}>
                {isStaff(viewer.roleCode) ? "Open the back office" : "Go to my account"}{" "}
                <ArrowRight className="size-4" />
              </ButtonLink>
            ) : (
              <>
                <ButtonLink href="/register">
                  Create an account <ArrowRight className="size-4" />
                </ButtonLink>
                <ButtonLink href="/login" variant="outline">
                  Sign in
                </ButtonLink>
              </>
            )}
          </div>
        </section>

        <nav aria-label="Shop by sport">
          <ol className="rounded-3xl bg-ink p-3 text-chalk">
            {sports.map((sport, i) => (
              <li key={sport.id} className="border-b border-ink-3 last:border-0">
                <Link
                  href={`/shop?sport=${sport.id}`}
                  className="group flex items-center gap-4 rounded-2xl px-4 py-3.5 focus-visible:outline-2 focus-visible:outline-lime"
                >
                  <span className="font-mono text-xs text-fog">{String(i + 1).padStart(2, "0")}</span>
                  <span className="text-xl font-bold [font-stretch:125%] transition group-hover:text-lime">
                    {sport.name}
                  </span>
                  <span
                    className="ml-auto h-px flex-1 bg-ink-3 transition-colors group-hover:bg-lime"
                    aria-hidden="true"
                  />
                  <ArrowRight
                    className="size-4 text-fog transition group-hover:translate-x-0.5 group-hover:text-lime"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ol>
        </nav>
      </main>
      <StoreFooter />
    </>
  );
}
