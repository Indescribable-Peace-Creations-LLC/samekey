"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";

type KeyItem = {
  id: number;
  keyShort: string;
  customerEmail: string | null;
  productName: string | null;
  activationLimit: number | null;
  activationUsage: number;
  expiresAt: string | null;
  status: string;
};

type Product = { id: number; name: string };

export default function KeysPage() {
  const [keys, setKeys] = useState<KeyItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [q, setQ] = useState("");
  const [product, setProduct] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [create, setCreate] = useState({
    product_id: "",
    activation_limit: "",
    expires_at: "",
    customer_name: "",
    customer_email: "",
  });

  const load = useCallback(
    async (nextPage = 1) => {
      const params = new URLSearchParams({ page: String(nextPage) });
      if (q) params.set("q", q);
      if (product) params.set("product", product);
      if (status) params.set("status", status);
      const importId = new URLSearchParams(window.location.search).get("import");
      if (importId) params.set("import", importId);
      const result = await api<{ keys: KeyItem[]; total: number; page: number }>(
        `/api/app/keys?${params.toString()}`,
      );
      if (!result.ok) setError(result.error);
      else {
        setKeys(result.data.keys);
        setTotal(result.data.total);
        setPage(result.data.page);
      }
    },
    [q, product, status],
  );

  useEffect(() => {
    api<{ products: Product[] }>("/api/app/products").then((result) => {
      if (result.ok) setProducts(result.data.products);
    });
    void load(1);
  }, [load]);

  async function onSearch(event: FormEvent) {
    event.preventDefault();
    await load(1);
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const result = await api("/api/app/keys", {
      method: "POST",
      body: JSON.stringify({
        product_id: Number(create.product_id),
        activation_limit: create.activation_limit,
        expires_at: create.expires_at,
        customer_name: create.customer_name,
        customer_email: create.customer_email,
      }),
    });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setCreate({
      product_id: create.product_id,
      activation_limit: "",
      expires_at: "",
      customer_name: "",
      customer_email: "",
    });
    await load(1);
  }

  const pages = Math.max(1, Math.ceil(total / 25));

  return (
    <main className="hero">
      <h1>Keys</h1>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <search>
        <form className="card" onSubmit={onSearch}>
          <div className="grid">
            <div className="field">
              <label htmlFor="q">Search key, email, or name</label>
              <input
                id="q"
                name="q"
                value={q}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="product">Product</label>
              <select id="product" name="product" value={product} onChange={(e) => setProduct(e.target.value)}>
                <option value="">All products</option>
                {products.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="status">Status</label>
              <select id="status" name="status" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">All statuses</option>
                <option value="inactive">Inactive</option>
                <option value="active">Active</option>
                <option value="expired">Expired</option>
                <option value="disabled">Disabled</option>
              </select>
            </div>
          </div>
          <button type="submit">Apply filters</button>
        </form>
      </search>

      <form className="card" onSubmit={onCreate} style={{ marginTop: "1rem" }}>
        <h2>Create a key</h2>
        <div className="field">
          <label htmlFor="product_id">Product</label>
          <select
            id="product_id"
            name="product_id"
            required
            value={create.product_id}
            onChange={(e) => setCreate({ ...create, product_id: e.target.value })}
          >
            <option value="">Choose a product</option>
            {products.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid">
          <div className="field">
            <label htmlFor="activation_limit">Activation limit</label>
            <input
              id="activation_limit"
              name="activation_limit"
              inputMode="numeric"
              value={create.activation_limit}
              onChange={(e) => setCreate({ ...create, activation_limit: e.target.value })}
            />
            <p className="hint">Leave blank for unlimited.</p>
          </div>
          <div className="field">
            <label htmlFor="expires_at">Expiry date</label>
            <input
              id="expires_at"
              name="expires_at"
              type="date"
              value={create.expires_at}
              onChange={(e) => setCreate({ ...create, expires_at: e.target.value })}
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="customer_name">Customer name</label>
          <input
            id="customer_name"
            name="customer_name"
            value={create.customer_name}
            onChange={(e) => setCreate({ ...create, customer_name: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor="customer_email">Customer email</label>
          <input
            id="customer_email"
            name="customer_email"
            type="email"
            value={create.customer_email}
            onChange={(e) => setCreate({ ...create, customer_email: e.target.value })}
          />
        </div>
        <button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create key"}
        </button>
      </form>

      {keys.length === 0 ? (
        <p>
          No keys match this view. <Link href="/app/import">Import keys</Link>
        </p>
      ) : (
        <>
          <div className="table-wrap desktop-table" style={{ marginTop: "1rem" }}>
            <table>
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Customer</th>
                  <th>Product</th>
                  <th>Usage</th>
                  <th>Expiry</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {keys.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Link href={`/app/keys/${item.id}`}>{item.keyShort}</Link>
                    </td>
                    <td>{item.customerEmail ?? "None"}</td>
                    <td>{item.productName ?? "None"}</td>
                    <td>
                      {item.activationUsage}/{item.activationLimit ?? "Unlimited"}
                    </td>
                    <td>{item.expiresAt ?? "None"}</td>
                    <td>{item.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="key-cards" style={{ marginTop: "1rem" }}>
            {keys.map((item) => (
              <article className="key-card" key={item.id}>
                <p>
                  <Link href={`/app/keys/${item.id}`}>{item.keyShort}</Link>
                </p>
                <p>{item.customerEmail ?? "None"}</p>
                <p>
                  {item.productName ?? "None"}, {item.status}, {item.activationUsage}/
                  {item.activationLimit ?? "unlimited"}
                </p>
              </article>
            ))}
          </div>
        </>
      )}
      <div className="actions" style={{ marginTop: "1rem" }}>
        <button type="button" className="secondary" disabled={page <= 1} onClick={() => load(page - 1)}>
          Previous page
        </button>
        <span>
          Page {page} of {pages}
        </span>
        <button
          type="button"
          className="secondary"
          disabled={page >= pages}
          onClick={() => load(page + 1)}
        >
          Next page
        </button>
      </div>
    </main>
  );
}
