"use client";

import { useEffect, useState } from "react";
import { CopyButton } from "@/components/CopyButton";
import { api } from "@/lib/client";

export default function SettingsPage() {
  const [email, setEmail] = useState("");
  const [slug, setSlug] = useState("");
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
    api<{ seller: { email: string; slug: string } }>("/api/app/me").then((result) => {
      if (result.ok) {
        setEmail(result.data.seller.email);
        setSlug(result.data.seller.slug);
      }
    });
  }, []);

  const base = slug && origin ? `${origin}/s/${slug}` : "";
  const activate = `curl -X POST ${base}/v1/licenses/activate -H "Accept: application/json" -d "license_key=YOUR_KEY" -d "instance_name=My Mac"`;
  const validate = `curl -X POST ${base}/v1/licenses/validate -H "Accept: application/json" -d "license_key=YOUR_KEY"`;
  const deactivate = `curl -X POST ${base}/v1/licenses/deactivate -H "Accept: application/json" -d "license_key=YOUR_KEY" -d "instance_id=INSTANCE_ID"`;

  return (
    <main className="hero">
      <h1>Settings</h1>
      <section className="card">
        <h2>Account</h2>
        <p>{email}</p>
        <a className="btn secondary" href="/logout">
          Sign out
        </a>
      </section>
      <section className="card" style={{ marginTop: "1rem" }}>
        <h2>License API base URL</h2>
        <p className="muted">Point activate, validate, and deactivate requests at this URL.</p>
        <p className="mono">{base}</p>
        {base ? <CopyButton value={base} label="Copy base URL" /> : null}
        <h3>Activate</h3>
        <pre>{activate}</pre>
        {base ? <CopyButton value={activate} label="Copy activate curl" /> : null}
        <h3>Validate</h3>
        <pre>{validate}</pre>
        {base ? <CopyButton value={validate} label="Copy validate curl" /> : null}
        <h3>Deactivate</h3>
        <pre>{deactivate}</pre>
        {base ? <CopyButton value={deactivate} label="Copy deactivate curl" /> : null}
      </section>
    </main>
  );
}
