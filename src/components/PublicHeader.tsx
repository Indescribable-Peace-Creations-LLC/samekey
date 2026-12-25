"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function PublicHeader() {
  const pathname = usePathname();
  return (
    <header className="site-header wrap">
      <Link className="brand" href="/">
        SameKey
      </Link>
      <nav className="nav" aria-label="Account">
        <Link href="/login" aria-current={pathname === "/login" ? "page" : undefined}>
          Sign in
        </Link>
        <Link href="/signup" aria-current={pathname === "/signup" ? "page" : undefined}>
          Sign up
        </Link>
      </nav>
    </header>
  );
}
