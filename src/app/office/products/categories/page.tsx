import type { Metadata } from "next";
import { GroupPage } from "../group-page";

export const metadata: Metadata = { title: "Categories" };

/** Create, rename and deactivate product categories (FR-MGR-24). */
export default async function CategoriesPage({ searchParams }: PageProps<"/office/products/categories">) {
  return <GroupPage kind="category" searchParams={await searchParams} />;
}
