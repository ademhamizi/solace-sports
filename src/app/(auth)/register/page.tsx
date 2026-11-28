import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getViewer } from "@/server/auth/current";
import { policy } from "@/server/auth/policy";
import { AuthHeading } from "../heading";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Create an account" };

export default async function RegisterPage() {
  if (await getViewer()) redirect("/");

  return (
    <>
      <AuthHeading eyebrow="Join the team" title="Create an account">
        Save your sizes, build kits for every sport and follow each order to your door.
      </AuthHeading>
      <RegisterForm minLength={policy.password.customerMin} />
    </>
  );
}
