"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

type Overview = {
  keys: number;
  instances: number;
  disabled: number;
  expired: number;
  apiCalls7d: number;
  products: number;
  slug: string;
};

export default function OverviewPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Overview>("/api/app/overview").then((result) => {
      if (!result.ok) setError(result.error);
      else setData(result.data);
    });
  }, []);

  return (
    <main className="hero">
      <h1>Overview</h1>
      <p className="muted">
        Lemon Squeezy-hosted keys become inaccessible after March 31, 2027. Ship your app update
        early.
      </p>
      {error ? <p className="error">{error}</p> : null}
      {data ? (
        <>
          <div className="grid">
            <article className="card">
              <h2>Keys</h2>
              <p className="price">{data.keys}</p>
            </article>
            <article className="card">
              <h2>Active instances</h2>
              <p className="price">{data.instances}</p>
            </article>
            <article className="card">
              <h2>Disabled keys</h2>
              <p className="price">{data.disabled}</p>
            </article>
            <article className="card">
              <h2>Expired keys</h2>
              <p className="price">{data.expired}</p>
            </article>
            <article className="card">
              <h2>API calls, 7 days</h2>
              <p className="price">{data.apiCalls7d}</p>
            </article>
          </div>
          {data.keys === 0 ? (
            <p>
              No keys yet. <Link href="/app/import">Import your license keys</Link> to get started.
            </p>
          ) : null}
          <section className="card" style={{ marginTop: "1.5rem" }}>
            <h2>Setup checklist</h2>
            <ol className="checklist">
              <li>
                <Link href="/app/products">Create a product</Link>
                {data.products > 0 ? " — done" : ""}
              </li>
              <li>
                <Link href="/app/import">Import keys</Link>
                {data.keys > 0 ? " — done" : ""}
              </li>
              <li>
                <Link href="/app/import">Import activations</Link>
                {data.instances > 0 ? " — done" : ""}
              </li>
              <li>
                <Link href="/app/settings">Copy your base URL</Link>
              </li>
              <li>Ship the app update that points at SameKey</li>
            </ol>
          </section>
        </>
      ) : (
        <p>Loading overview…</p>
      )}
    </main>
  );
}
