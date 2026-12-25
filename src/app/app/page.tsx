"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { uiError } from "@/lib/ui-error";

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
      if (!result.ok) setError(uiError(result.error));
      else setData(result.data);
    });
  }, []);

  return (
    <main id="main-content" className="hero" tabIndex={-1}>
      <h1>Overview</h1>
      <p className="muted">
        Lemon Squeezy-hosted keys become inaccessible after March 31, 2027.
      </p>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {data ? (
        <>
          <table className="totals">
            <tbody>
              <tr>
                <th scope="row">Keys</th>
                <td>{data.keys}</td>
              </tr>
              <tr>
                <th scope="row">Active instances</th>
                <td>{data.instances}</td>
              </tr>
              <tr>
                <th scope="row">Disabled keys</th>
                <td>{data.disabled}</td>
              </tr>
              <tr>
                <th scope="row">Expired keys</th>
                <td>{data.expired}</td>
              </tr>
              <tr>
                <th scope="row">API calls, 7 days</th>
                <td>{data.apiCalls7d}</td>
              </tr>
            </tbody>
          </table>
          {data.keys === 0 ? (
            <p>
              No keys yet. <Link href="/app/import">Import license keys</Link>
            </p>
          ) : null}
          <section>
            <h2>Next steps</h2>
            <ol className="checklist">
              <li>
                <Link href="/app/products">Create a product</Link>
                {data.products > 0 ? " (done)" : ""}
              </li>
              <li>
                <Link href="/app/import">Import keys</Link>
                {data.keys > 0 ? " (done)" : ""}
              </li>
              <li>
                <Link href="/app/import">Import activations</Link>
                {data.instances > 0 ? " (done)" : ""}
              </li>
              <li>
                <Link href="/app/settings">Copy base URL</Link>
              </li>
              <li>Update the app to use this base URL</li>
            </ol>
          </section>
        </>
      ) : error ? null : (
        <p>Loading overview…</p>
      )}
    </main>
  );
}
