"use client";

import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/client";

type Product = {
  id: number;
  name: string;
  ls_store_id: number | null;
  ls_product_id: number | null;
  ls_variant_id: number | null;
  product_name: string | null;
  variant_name: string | null;
};

const emptyForm = {
  name: "",
  ls_store_id: "",
  ls_product_id: "",
  ls_variant_id: "",
  product_name: "",
  variant_name: "",
};

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function load() {
    const result = await api<{ products: Product[] }>("/api/app/products");
    if (!result.ok) setError(result.error);
    else setProducts(result.data.products);
  }

  useEffect(() => {
    load();
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const payload = {
      name: form.name.trim(),
      ls_store_id: form.ls_store_id.trim(),
      ls_product_id: form.ls_product_id.trim(),
      ls_variant_id: form.ls_variant_id.trim(),
      product_name: form.product_name.trim(),
      variant_name: form.variant_name.trim(),
    };
    const result = editing
      ? await api(`/api/app/products/${editing}`, { method: "PATCH", body: JSON.stringify(payload) })
      : await api("/api/app/products", { method: "POST", body: JSON.stringify(payload) });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setForm(emptyForm);
    setEditing(null);
    await load();
  }

  return (
    <main id="main-content" className="hero" tabIndex={-1}>
      <h1>Products</h1>
      <p className="muted">
        Store, product, and variant IDs appear in license API responses so your software can keep
        checking them.
      </p>
      <form className="card" onSubmit={onSubmit}>
        <h2>{editing ? "Rename product" : "Create product"}</h2>
        <div className="field">
          <label htmlFor="name">Name</label>
          <input
            id="name"
            name="name"
            required
            value={form.name}
            aria-describedby={error ? "product-error" : undefined}
            aria-invalid={error ? true : undefined}
            onChange={(e) => {
              setForm({ ...form, name: e.target.value });
              if (error) setError("");
            }}
          />
        </div>
        <div className="grid">
          <div className="field">
            <label htmlFor="ls_store_id">Store ID</label>
            <input
              id="ls_store_id"
              name="ls_store_id"
              inputMode="numeric"
              value={form.ls_store_id}
              onChange={(e) => {
                setForm({ ...form, ls_store_id: e.target.value });
                if (error) setError("");
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="ls_product_id">Product ID</label>
            <input
              id="ls_product_id"
              name="ls_product_id"
              inputMode="numeric"
              value={form.ls_product_id}
              onChange={(e) => {
                setForm({ ...form, ls_product_id: e.target.value });
                if (error) setError("");
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="ls_variant_id">Variant ID</label>
            <input
              id="ls_variant_id"
              name="ls_variant_id"
              inputMode="numeric"
              value={form.ls_variant_id}
              onChange={(e) => {
                setForm({ ...form, ls_variant_id: e.target.value });
                if (error) setError("");
              }}
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="product_name">Product name in API responses</label>
          <input
            id="product_name"
            name="product_name"
            value={form.product_name}
            onChange={(e) => {
              setForm({ ...form, product_name: e.target.value });
              if (error) setError("");
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="variant_name">Variant name</label>
          <input
            id="variant_name"
            name="variant_name"
            value={form.variant_name}
            onChange={(e) => {
              setForm({ ...form, variant_name: e.target.value });
              if (error) setError("");
            }}
          />
        </div>
        {error ? (
          <p id="product-error" className="error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="actions">
          <button type="submit" disabled={pending}>
            {pending ? "Saving…" : editing ? "Save product" : "Create product"}
          </button>
          {editing ? (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setEditing(null);
                setForm(emptyForm);
              }}
            >
              Cancel edit
            </button>
          ) : null}
        </div>
      </form>
      <section className="stack" style={{ marginTop: "1.5rem" }}>
        {products.length === 0 ? <p>No products yet.</p> : null}
        {products.map((product) => (
          <article className="card" key={product.id}>
            <h3>{product.name}</h3>
            <p className="muted num">
              Store {product.ls_store_id ?? "none"}, product {product.ls_product_id ?? "none"},
              variant {product.ls_variant_id ?? "none"}
            </p>
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setEditing(product.id);
                setForm({
                  name: product.name,
                  ls_store_id: product.ls_store_id?.toString() ?? "",
                  ls_product_id: product.ls_product_id?.toString() ?? "",
                  ls_variant_id: product.ls_variant_id?.toString() ?? "",
                  product_name: product.product_name ?? "",
                  variant_name: product.variant_name ?? "",
                });
              }}
            >
              Edit product
            </button>
          </article>
        ))}
      </section>
    </main>
  );
}
