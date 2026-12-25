import Link from "next/link";
import { PublicHeader } from "@/components/PublicHeader";
import { SiteFooter } from "@/components/SiteFooter";

export default function NotFound() {
  return (
    <>
      <PublicHeader />
      <main className="wrap hero">
        <h1>Page not found</h1>
        <p>That address is not part of this site.</p>
        <Link className="btn" href="/">
          Back to home
        </Link>
      </main>
      <SiteFooter />
    </>
  );
}
