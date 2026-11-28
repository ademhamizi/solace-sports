"use client";

import { Timer } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { keepSessionAlive, signOutAction } from "@/server/auth/actions";
import { Button } from "./ui/button";

type Props = { idleMinutes: number; warnSeconds: number };

/**
 * Warns a minute before an idle session ends and lets the user stay (IF-1, WCAG 2.2.1).
 * Each navigation reaches the server and refreshes the session, so the clock restarts with the path.
 */
export function SessionTimeout(props: Props) {
  return <Countdown key={usePathname()} {...props} />;
}

function Countdown({ idleMinutes, warnSeconds }: Props) {
  const router = useRouter();
  const deadline = useRef(0);
  const [secondsLeft, setSecondsLeft] = useState(idleMinutes * 60);

  useEffect(() => {
    deadline.current = Date.now() + idleMinutes * 60_000;
    const id = setInterval(() => {
      const left = Math.ceil((deadline.current - Date.now()) / 1000);
      if (left <= 0) {
        clearInterval(id);
        router.replace("/login?reason=idle");
      }
      setSecondsLeft(Math.max(left, 0));
    }, 1000);
    return () => clearInterval(id);
  }, [idleMinutes, router]);

  async function stay() {
    if (!(await keepSessionAlive())) return router.replace("/login?reason=idle");
    deadline.current = Date.now() + idleMinutes * 60_000;
    setSecondsLeft(idleMinutes * 60);
  }

  if (secondsLeft > warnSeconds) return null;

  return (
    <div
      role="alertdialog"
      aria-labelledby="idle-title"
      aria-describedby="idle-body"
      className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-sm animate-rise rounded-2xl bg-ink p-5 text-chalk shadow-2xl sm:inset-x-auto sm:right-6 sm:bottom-6"
    >
      <div className="flex items-start gap-3">
        <Timer className="mt-0.5 size-5 shrink-0 text-lime" aria-hidden="true" />
        <div>
          <p id="idle-title" className="font-semibold">
            Still there?
          </p>
          <p id="idle-body" className="mt-1 text-sm text-fog">
            You will be signed out in <span className="font-mono tabular-nums text-lime">{secondsLeft}s</span> to keep
            your account safe.
          </p>
        </div>
      </div>
      <div className="mt-4 flex gap-2">
        <Button onClick={stay} autoFocus className="h-10 flex-1">
          Stay signed in
        </Button>
        <form action={signOutAction}>
          <Button variant="ghost" className="h-10 text-chalk hover:bg-chalk/10">
            Sign out
          </Button>
        </form>
      </div>
    </div>
  );
}
