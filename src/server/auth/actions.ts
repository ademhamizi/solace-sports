"use server";

import { redirect } from "next/navigation";
import { clearSessionCookie, getViewer, requestMeta, sessionToken } from "./current";
import { signOut } from "./sign-in";

export async function signOutAction() {
  const token = await sessionToken();
  if (token) await signOut(token, await requestMeta());
  await clearSessionCookie();
  redirect("/login");
}

/** Called by the idle-timeout warning when the user chooses to stay signed in (IF-1). */
export async function keepSessionAlive() {
  return (await getViewer()) !== null;
}
