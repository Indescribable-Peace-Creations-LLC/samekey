"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/app", label: "Overview" },
  { href: "/app/keys", label: "Keys" },
  { href: "/app/import", label: "Import" },
  { href: "/app/export", label: "Export" },
  { href: "/app/settings", label: "Settings" },
];

export function AppNav() {
  const pathname = usePathname();
  return (
    <header className="app-header wrap">
      <Link className="brand" href="/app">
        SameKey
      </Link>
      <nav className="nav" aria-label="Dashboard">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={pathname === link.href ? "page" : undefined}
          >
            {link.label}
          </Link>
        ))}
        <Link href="/app/products">Products</Link>
        <a href="/logout">Sign out</a>
      </nav>
    </header>
  );
}
