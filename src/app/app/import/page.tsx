"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { uiError } from "@/lib/ui-error";

type Product = { id: number; name: string };
type Preview = {
  detectedFormat: string;
  emptyMessage: string | null;
  parseError: string | null;
  counts: {
    keys: { willImport: number; duplicates: number; skipped: number; errors: number };
    instances: { willImport: number; duplicates: number; skipped: number; errors: number };
  };
  rows: { index: number; kind: string; disposition: string; reason: string; label: string }[];
  hiddenRowCount: number;
  needsProductChoice: boolean;
};

export default function ImportPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [content, setContent] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [productId, setProductId] = useState("");
  const [createName, setCreateName] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [importId, setImportId] = useState<number | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    api<{ products: Product[] }>("/api/app/products").then((res) => {
      if (res.ok) setProducts(res.data.products);
    });
  }, []);

  function buildForm(): FormData {
    const form = new FormData();
    if (file) form.set("file", file);
    else form.set("content", content);
    if (productId) form.set("default_product_id", productId);
    if (createName.trim()) form.set("create_product_name", createName.trim());
    return form;
  }

  async function onPreview(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    setResult("");
    const response = await fetch("/api/app/import/preview", {
      method: "POST",
      body: buildForm(),
      credentials: "same-origin",
    });
    const data = (await response.json()) as { error?: string; preview?: Preview };
    setPending(false);
    if (!response.ok) {
      setError(uiError(data.error ?? "Preview failed. Check the file format and try again."));
      return;
    }
    setPreview(data.preview ?? null);
  }

  async function onConfirm() {
    if (pending || !preview) return;
    setPending(true);
    setError("");
    const response = await fetch("/api/app/import/confirm", {
      method: "POST",
      body: buildForm(),
      credentials: "same-origin",
    });
    const data = (await response.json()) as {
      error?: string;
      imported?: { keys: number; instances: number; products: number };
      importId?: number | null;
    };
    setPending(false);
    if (!response.ok) {
      setError(uiError(data.error ?? "Import failed. Preview the file again, then confirm."));
      return;
    }
    setImportId(data.importId ?? null);
    setResult(
      `Imported ${data.imported?.keys ?? 0} keys, ${data.imported?.instances ?? 0} instances, and ${data.imported?.products ?? 0} products.`,
    );
  }

  const canConfirm =
    !!preview &&
    !preview.parseError &&
    !preview.emptyMessage &&
    (preview.counts.keys.willImport > 0 || preview.counts.instances.willImport > 0);

  return (
    <main id="main-content" className="hero" tabIndex={-1}>
      <h1>Import</h1>
      <p>
        Download each page of license keys and instances, then upload the saved files here. SameKey
        does not need the API key used to download them.
      </p>
      <pre>{`curl "https://api.lemonsqueezy.com/v1/license-keys?page[size]=100&page[number]=1" \\
  -H "Accept: application/vnd.api+json" \\
  -H "Authorization: Bearer YOUR_API_KEY"`}</pre>
      <p>
        Sample data for testing, not live customer records:{" "}
        <a href="/samples/sample-keys.json">keys JSON</a>,{" "}
        <a href="/samples/sample-instances.json">instances JSON</a>,{" "}
        <a href="/samples/sample-keys.csv">keys CSV</a>,{" "}
        <a href="/samples/sample-instances.csv">instances CSV</a>.
      </p>
      <div className="actions" style={{ marginBottom: "1rem" }}>
        {[
          ["sample-keys.json", "Load sample keys JSON"],
          ["sample-instances.json", "Load sample instances JSON"],
          ["sample-keys.csv", "Load sample keys CSV"],
          ["sample-instances.csv", "Load sample instances CSV"],
        ].map(([file, label]) => (
          <button
            key={file}
            type="button"
            className="secondary"
            onClick={async () => {
              const text = await (await fetch(`/samples/${file}`)).text();
              setFile(null);
              setContent(text);
              if (error) setError("");
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <form className="card" onSubmit={onPreview}>
        <div className="field">
          <label htmlFor="file">Upload a JSON or CSV file</label>
          <input
            id="file"
            name="file"
            type="file"
            accept=".json,.csv,application/json,text/csv,text/plain"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              if (error) setError("");
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="content">Or paste JSON or CSV</label>
          <textarea
            id="content"
            name="content"
            value={content}
            aria-describedby={error ? "import-error" : undefined}
            onChange={(e) => {
              setContent(e.target.value);
              if (error) setError("");
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="product">Product for unmatched keys</label>
          <select id="product" value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">Match by product ID</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="create_product_name">Or create a product</label>
          <input
            id="create_product_name"
            name="create_product_name"
            value={createName}
            onChange={(e) => {
              setCreateName(e.target.value);
              if (error) setError("");
            }}
          />
        </div>
        {error ? (
          <p id="import-error" className="error" role="alert">
            {error}
          </p>
        ) : null}
        <button type="submit" disabled={pending}>
          {pending ? "Parsing…" : "Preview import"}
        </button>
      </form>

      {preview ? (
        <section className="card" style={{ marginTop: "1rem" }}>
          <h2>Preview</h2>
          <p>Detected format: {preview.detectedFormat}</p>
          {preview.parseError ? (
            <p className="error" role="alert">
              {preview.parseError} Fix the file and preview it again.
            </p>
          ) : null}
          {preview.emptyMessage ? <p>{preview.emptyMessage}</p> : null}
          <p className="num">
            Keys: {preview.counts.keys.willImport} will import, {preview.counts.keys.duplicates}{" "}
            duplicates, {preview.counts.keys.skipped} skipped, {preview.counts.keys.errors} errors.
          </p>
          <p className="num">
            Instances: {preview.counts.instances.willImport} will import,{" "}
            {preview.counts.instances.duplicates} duplicates, {preview.counts.instances.skipped}{" "}
            skipped, {preview.counts.instances.errors} errors.
          </p>
          {preview.needsProductChoice ? (
            <p className="error" role="alert">
              Choose or create a product before confirming. Select a product or enter a new product
              name, then preview again.
            </p>
          ) : null}
          <ul>
            {preview.rows.map((row, idx) => (
              <li key={`${row.kind}-${row.index}-${idx}`}>
                {row.kind} {row.label}: {row.disposition}. {row.reason}
              </li>
            ))}
          </ul>
          {preview.hiddenRowCount > 0 ? <p>{preview.hiddenRowCount} more rows not shown.</p> : null}
          <button type="button" disabled={!canConfirm || pending} onClick={() => void onConfirm()}>
            {pending ? "Importing…" : "Confirm import"}
          </button>
        </section>
      ) : null}

      {result ? (
        <p className="success" aria-live="polite">
          {result}{" "}
          {importId ? <Link href={`/app/keys?import=${importId}`}>View imported keys</Link> : null}
        </p>
      ) : null}
    </main>
  );
}
