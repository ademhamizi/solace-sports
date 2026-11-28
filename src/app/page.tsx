import { ArrowRight } from "lucide-react";
import { StoreHeader } from "@/components/store-header";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { getViewer } from "@/server/auth/current";
import { isStaff } from "@/server/auth/policy";

const lanes = ["Football", "Basketball", "Tennis", "Padel", "Running", "Swimming", "Fitness"];

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const viewer = await getViewer();
  const { closed } = await searchParams;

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

        <ol className="rounded-3xl bg-ink p-3 text-chalk" aria-label="Sports we carry">
          {lanes.map((sport, i) => (
            <li key={sport} className="group flex items-center gap-4 border-b border-ink-3 px-4 py-3.5 last:border-0">
              <span className="font-mono text-xs text-fog">{String(i + 1).padStart(2, "0")}</span>
              <span className="text-xl font-bold [font-stretch:125%] transition group-hover:text-lime">{sport}</span>
              <span className="ml-auto h-px flex-1 bg-ink-3 transition-colors group-hover:bg-lime" aria-hidden="true" />
            </li>
          ))}
        </ol>
      </main>
    </>
  );
}
