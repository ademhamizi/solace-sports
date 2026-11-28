import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/server/auth/current";
import { isStaff } from "@/server/auth/policy";
import { AuthHeading } from "../heading";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

const notices: Record<string, string> = {
  idle: "You were signed out after a period of inactivity.",
  expired: "Your session has ended. Sign in again to continue.",
  reset: "Password updated. Sign in with your new password.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const viewer = await getViewer();
  if (viewer) redirect(isStaff(viewer.roleCode) ? "/office" : "/");

  const { reason, next } = await searchParams;

  return (
    <>
      <AuthHeading eyebrow="Welcome back" title="Sign in">
        Customers and staff use the same door. We will take you to the right place.
      </AuthHeading>
      <LoginForm notice={notices[String(reason)]} next={typeof next === "string" ? next : ""} />
    </>
  );
}
