import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="max-w-md text-center">
        <p className="font-mono text-sm text-mute">404</p>
        <h1 className="display mt-3 text-5xl">Out of bounds</h1>
        <p className="mt-4 text-mute">This page does not exist, or it is still being built.</p>
        <ButtonLink href="/" variant="ink" className="mt-8">
          Back to the store
        </ButtonLink>
      </div>
    </main>
  );
}
