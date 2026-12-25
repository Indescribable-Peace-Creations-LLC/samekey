import Link from "next/link";

export function PublicHeader() {
  return (
    <header className="site-header wrap">
      <Link className="brand" href="/">
        SameKey
      </Link>
      <nav className="nav" aria-label="Account">
        <Link href="/login">Sign in</Link>
        <Link href="/signup">Sign up</Link>
      </nav>
    </header>
  );
}
