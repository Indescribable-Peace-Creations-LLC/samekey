"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CopyButton } from "@/components/CopyButton";
import { api } from "@/lib/client";

type Detail = {
  id: number;
  key: string;
  customerEmail: string | null;
  customerName: string | null;
  productName: string | null;
  activationLimit: number | null;
  activationUsage: number;
  expiresAt: string | null;
  createdAt: string | null;
  status: string;
  disabled: boolean;
  subscriptionInactive: boolean;
  instances: { identifier: string; name: string; createdAt: string | null }[];
};

export default function KeyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [id, setId] = useState<string>("");
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [limit, setLimit] = useState("");
  const [expiry, setExpiry] = useState("");
  const [pending, setPending] = useState(false);
  const [dialog, setDialog] = useState<null | { kind: "reset" | "delete" | "instance"; instanceId?: string }>(
    null,
  );

  useEffect(() => {
    params.then((value) => setId(value.id));
  }, [params]);

  async function load(keyId: string) {
    const result = await api<{ key: Detail }>(`/api/app/keys/${keyId}`);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDetail(result.data.key);
    setLimit(result.data.key.activationLimit?.toString() ?? "");
    setExpiry(result.data.key.expiresAt ? result.data.key.expiresAt.slice(0, 10) : "");
  }

  useEffect(() => {
    if (id) void load(id);
  }, [id]);

  async function patch(body: Record<string, unknown>) {
    if (!detail || pending) return;
    setPending(true);
    setError("");
    const result = await api<{ key: Detail }>(`/api/app/keys/${detail.id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
    setPending(false);
    if (!result.ok) setError(result.error);
    else {
      setDetail(result.data.key);
      setLimit(result.data.key.activationLimit?.toString() ?? "");
      setExpiry(result.data.key.expiresAt ? result.data.key.expiresAt.slice(0, 10) : "");
    }
  }

  async function onSave(event: FormEvent) {
    event.preventDefault();
    await patch({ activation_limit: limit.trim(), expires_at: expiry });
  }

  async function confirmAction() {
    if (!detail || !dialog || pending) return;
    setPending(true);
    setError("");
    let result;
    if (dialog.kind === "delete") {
      result = await api(`/api/app/keys/${detail.id}`, { method: "DELETE" });
      setPending(false);
      if (!result.ok) setError(result.error);
      else window.location.href = "/app/keys";
      return;
    }
    if (dialog.kind === "reset") {
      result = await api<{ key: Detail }>(`/api/app/keys/${detail.id}/instances`, { method: "DELETE" });
    } else {
      result = await api<{ key: Detail }>(
        `/api/app/keys/${detail.id}/instances/${encodeURIComponent(dialog.instanceId ?? "")}`,
        { method: "DELETE" },
      );
    }
    setPending(false);
    setDialog(null);
    if (!result.ok) setError(result.error);
    else setDetail(result.data.key);
  }

  if (!detail) {
    return (
      <main id="main-content" className="hero" tabIndex={-1}>
        <h1>License key</h1>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : (
          <p>Loading key…</p>
        )}
        <Link href="/app/keys">Back to keys</Link>
      </main>
    );
  }

  return (
    <main id="main-content" className="hero" tabIndex={-1}>
      <p>
        <Link href="/app/keys">Back to keys</Link>
      </p>
      <h1>License key</h1>
      {error ? (
        <p id="key-error" className="error" role="alert">
          {error}
        </p>
      ) : null}
      <section className="card">
        <p className="mono break-anywhere">{detail.key}</p>
        <CopyButton value={detail.key} label="Copy key" />
        <p>Status: {detail.status}</p>
        <p>
          Customer: {detail.customerName ?? "None"}, {detail.customerEmail ?? "None"}
        </p>
        <p>Product: {detail.productName ?? "None"}</p>
        <p className="num">
          Usage: {detail.activationUsage}/{detail.activationLimit ?? "unlimited"}
        </p>
        <p>Created: {detail.createdAt ?? "None"}</p>
      </section>

      <form className="card" onSubmit={onSave} style={{ marginTop: "1rem" }}>
        <h2>Edit key</h2>
        <div className="field">
          <label htmlFor="limit">Activation limit</label>
          <input
            id="limit"
            name="limit"
            inputMode="numeric"
            value={limit}
            aria-describedby={error ? "key-error limit-help" : "limit-help"}
            onChange={(e) => {
              setLimit(e.target.value);
              if (error) setError("");
            }}
          />
          <p id="limit-help" className="hint">
            Leave blank for unlimited.
          </p>
        </div>
        <div className="field">
          <label htmlFor="expiry">Expiry date</label>
          <input
            id="expiry"
            name="expiry"
            type="date"
            value={expiry}
            onChange={(e) => {
              setExpiry(e.target.value);
              if (error) setError("");
            }}
          />
        </div>
        <div className="actions">
          <button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save changes"}
          </button>
          <button type="button" className="secondary" disabled={pending} onClick={() => patch({ expires_at: "" })}>
            Clear expiry
          </button>
        </div>
      </form>

      <section className="card" style={{ marginTop: "1rem" }}>
        <h2>Access</h2>
        <div className="actions">
          <button
            type="button"
            className={detail.disabled ? undefined : "danger"}
            disabled={pending}
            onClick={() => patch({ disabled: !detail.disabled })}
          >
            {detail.disabled ? "Enable key" : "Disable key"}
          </button>
          <button
            type="button"
            className="secondary"
            disabled={pending}
            onClick={() => patch({ subscription_inactive: !detail.subscriptionInactive })}
          >
            {detail.subscriptionInactive ? "Mark subscription active" : "Mark subscription inactive"}
          </button>
        </div>
      </section>

      <section className="card" style={{ marginTop: "1rem" }}>
        <h2>Instances</h2>
        {detail.instances.length === 0 ? <p>No activations yet.</p> : null}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Identifier</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {detail.instances.map((instance) => (
                <tr key={instance.identifier}>
                  <td>{instance.name}</td>
                  <td className="mono break-anywhere">{instance.identifier}</td>
                  <td>{instance.createdAt ?? "None"}</td>
                  <td>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => setDialog({ kind: "instance", instanceId: instance.identifier })}
                    >
                      Deactivate instance
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="actions actions-danger">
          <button type="button" className="danger" onClick={() => setDialog({ kind: "reset" })}>
            Reset activations
          </button>
          <button type="button" className="danger" onClick={() => setDialog({ kind: "delete" })}>
            Delete key
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={dialog !== null}
        title={
          dialog?.kind === "delete"
            ? "Delete this key?"
            : dialog?.kind === "reset"
              ? "Reset all activations?"
              : "Deactivate this instance?"
        }
        body="This cannot be undone."
        confirmLabel={
          dialog?.kind === "delete"
            ? "Delete key"
            : dialog?.kind === "reset"
              ? "Reset activations"
              : "Deactivate instance"
        }
        pending={pending}
        onCancel={() => setDialog(null)}
        onConfirm={() => void confirmAction()}
      />
    </main>
  );
}
