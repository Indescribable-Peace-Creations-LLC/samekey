import { redirect } from "next/navigation";
import { AppNav } from "@/components/AppNav";
import { SiteFooter } from "@/components/SiteFooter";
import { getSellerFromCookies } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const seller = await getSellerFromCookies();
  if (!seller) redirect("/login");
  return (
    <>
      <AppNav />
      <div className="wrap">{children}</div>
      <SiteFooter />
    </>
  );
}
