import { StoreFooter } from "@/components/store-footer";
import { StoreHeader } from "@/components/store-header";

export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <StoreHeader />
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">{children}</main>
      <StoreFooter />
    </>
  );
}
