import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { minPasswordLength, policy } from "@/server/auth/policy";
import { findResetTarget } from "@/server/auth/recovery";
import { AuthHeading } from "../../heading";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Choose a new password", referrer: "no-referrer" };

export default async function ResetPasswordPage({ params }: PageProps<"/reset-password/[token]">) {
  const { token } = await params;
  const target = await findResetTarget(token);

  if (!target) {
    return (
      <>
        <AuthHeading eyebrow="Link expired" title="Try again">
          This reset link has already been used or is more than {policy.resetLinkMinutes} minutes old. Ask for a fresh
          one and use it right away.
        </AuthHeading>
        <ButtonLink href="/forgot-password" className="w-full">
          Send a new link
        </ButtonLink>
      </>
    );
  }

  return (
    <>
      <AuthHeading eyebrow="Almost there" title="New password">
        Pick something long and memorable. Saving it signs this account out on every device.
      </AuthHeading>
      <ResetForm token={token} email={target.email} minLength={minPasswordLength(target.roleCode)} />
    </>
  );
}
