"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/app", label: "Overview" },
  { href: "/app/keys", label: "Keys" },
  { href: "/app/import", label: "Import" },
  { href: "/app/export", label: "Export" },
  { href: "/app/settings", label: "Settings" },
  { href: "/app/products", label: "Products" },
];

function isCurrent(pathname: string, href: string) {
  if (href === "/app") return pathname === "/app";
  return pathname === href || pathname.startsWith(`${href}/`);
}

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
            aria-current={isCurrent(pathname, link.href) ? "page" : undefined}
          >
            {link.label}
          </Link>
        ))}
        <a className="sign-out" href="/logout">
          Sign out
        </a>
      </nav>
    </header>
  );
}
