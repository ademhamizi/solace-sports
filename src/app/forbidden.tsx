import { ButtonLink } from "@/components/ui/button";

export default function Forbidden() {
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="max-w-md text-center">
        <p className="font-mono text-sm text-mute">403</p>
        <h1 className="display mt-3 text-5xl">Off limits</h1>
        <p className="mt-4 text-mute">
          Your account does not have access to this page. If you need it for your work, ask a store manager. This
          attempt has been recorded.
        </p>
        <ButtonLink href="/" variant="ink" className="mt-8">
          Back to safety
        </ButtonLink>
      </div>
    </main>
  );
}
