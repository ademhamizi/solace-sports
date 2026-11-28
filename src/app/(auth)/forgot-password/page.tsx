import type { Metadata } from "next";
import { policy } from "@/server/auth/policy";
import { AuthHeading } from "../heading";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <AuthHeading eyebrow="Locked out?" title="Reset password">
        Tell us the email you use with SOLACE. We will send a link that works once and expires in{" "}
        {policy.resetLinkMinutes} minutes.
      </AuthHeading>
      <ForgotForm minutes={policy.resetLinkMinutes} />
    </>
  );
}
