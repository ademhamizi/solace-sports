import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Track } from "./track";

const sports = ["Football", "Basketball", "Tennis", "Padel", "Running", "Swimming", "Fitness"];

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="flex flex-col bg-ink px-6 py-6 text-chalk sm:px-10 lg:sticky lg:top-0 lg:h-dvh lg:py-10">
        <Logo tone="light" />

        <div className="mt-6 max-w-md sm:mt-10 lg:mt-[12vh]">
          <p className="eyebrow hidden text-lime sm:block">Delivered across Lebanon</p>
          <h2 className="display text-4xl sm:mt-4 sm:text-6xl xl:text-7xl">
            Gear up.
            <br />
            <span className="text-lime">Show up.</span>
          </h2>
          <p className="mt-6 hidden max-w-xs text-sm leading-relaxed text-fog sm:block">
            One account for the store and the people who run it. Your orders, your kits, your next personal best.
          </p>
        </div>

        <div className="relative -mx-10 mt-6 hidden min-h-56 flex-1 overflow-hidden lg:block xl:-mx-10">
          <Track className="absolute top-6 left-10 w-[46rem] max-w-none -rotate-6 xl:w-[52rem]" />
        </div>

        <ul
          className="hidden flex-wrap gap-x-4 gap-y-1 border-t border-ink-3 pt-5 lg:flex"
          aria-label="Sports we carry"
        >
          {sports.map((sport) => (
            <li key={sport} className="eyebrow text-fog">
              {sport}
            </li>
          ))}
        </ul>
      </aside>

      <main className="flex flex-col px-6 py-6 sm:px-10 lg:py-10">
        <nav className="flex justify-end">
          <Link href="/" className="text-sm font-medium text-mute underline-offset-4 hover:text-ink hover:underline">
            Back to the store
          </Link>
        </nav>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
