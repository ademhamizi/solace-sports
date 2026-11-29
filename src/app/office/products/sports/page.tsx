import type { Metadata } from "next";
import { GroupPage } from "../group-page";

export const metadata: Metadata = { title: "Sports" };

/** Create, rename and deactivate sports (FR-MGR-25). */
export default async function SportsPage({ searchParams }: PageProps<"/office/products/sports">) {
  return <GroupPage kind="sport" searchParams={await searchParams} />;
}
