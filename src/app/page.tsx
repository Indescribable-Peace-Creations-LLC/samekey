import Link from "next/link";
import { PublicHeader } from "@/components/PublicHeader";
import { SiteFooter } from "@/components/SiteFooter";

export default function HomePage() {
  return (
    <>
      <PublicHeader />
      <main className="wrap hero">
        <p className="muted">License-key hosting for software sellers</p>
        <h1>Keep every existing license key working after March 31, 2027.</h1>
        <p className="lede">
          SameKey is a Lemon Squeezy-compatible license server. Import your keys and activations,
          then change one base URL in your app. Customers keep the same key they already have.
        </p>
        <p className="price">$12/mo flat</p>
        <p>Export everything anytime.</p>
        <div className="actions">
          <Link className="btn" href="/signup">
            Sign up
          </Link>
          <Link className="btn secondary" href="/login">
            Sign in
          </Link>
        </div>
        <section className="card" style={{ marginTop: "2rem" }}>
          <h2>Compatibility</h2>
          <p>
            SameKey implements the public activate, validate, and deactivate license endpoints used
            by Lemon Squeezy. Point your software at your SameKey base URL. Lemon Squeezy is named
            here only to describe that compatibility.
          </p>
          <p className="muted">
            Lemon Squeezy-hosted keys become inaccessible after March 31, 2027. Ship your app update
            early.
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
