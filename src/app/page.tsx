import Link from "next/link";
import { PublicHeader } from "@/components/PublicHeader";
import { SiteFooter } from "@/components/SiteFooter";

export default function HomePage() {
  return (
    <>
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <section className="wrap hero landing-hero">
          <h1>Keep existing license keys working after March 31, 2027.</h1>
          <p className="lede">
            Import your license keys and activations, then point your software at a new base URL.
          </p>
          <div className="actions">
            <Link className="btn" href="/signup">
              Sign up
            </Link>
            <Link className="btn secondary" href="/login">
              Sign in
            </Link>
          </div>
        </section>

        <section className="wrap split reverse">
          <div>
            <h2>Price and export</h2>
            <p className="price">$12/mo flat</p>
            <p>Export everything anytime. Download every key and activation as JSON or CSV.</p>
          </div>
          <div className="actions">
            <Link className="btn" href="/signup">
              Sign up
            </Link>
          </div>
        </section>

        <section className="wrap band">
          <h2>What changes on March 31, 2027</h2>
          <p>
            Lemon Squeezy-hosted license keys become inaccessible after that date. Customers can keep
            the same key if your app checks it on a server that still has the original key string.
          </p>
        </section>

        <section className="wrap split">
          <div>
            <h2>Compatible license checks</h2>
            <p>
              SameKey accepts the same activate, validate, and deactivate requests used by Lemon
              Squeezy.
            </p>
          </div>
          <pre className="example">{`POST /s/your-account/v1/licenses/activate
license_key=YOUR_KEY
instance_name=Office Mac`}</pre>
        </section>

        <section className="wrap band">
          <h2>Import the keys you already issued</h2>
          <p>
            Upload a Lemon Squeezy license-key export, an instances export, or the documented CSV
            files. Preview the rows, then confirm.
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
