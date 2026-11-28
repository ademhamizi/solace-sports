import { getViewer } from "@/server/auth/current";
import { policy } from "@/server/auth/policy";
import { Logo } from "./brand/logo";
import { AccountMenu } from "./account-menu";
import { SessionTimeout } from "./session-timeout";
import { ButtonLink } from "./ui/button";

export async function StoreHeader() {
  const viewer = await getViewer();

  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-paper/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        {viewer ? (
          <>
            <AccountMenu viewer={viewer} />
            <SessionTimeout idleMinutes={viewer.idleMinutes} warnSeconds={policy.session.warnSeconds} />
          </>
        ) : (
          <div className="flex items-center gap-1">
            <ButtonLink href="/login" variant="ghost" className="h-10 px-4">
              Sign in
            </ButtonLink>
            <ButtonLink href="/register" variant="ink" className="h-10 px-4">
              Join
            </ButtonLink>
          </div>
        )}
      </div>
    </header>
  );
}
