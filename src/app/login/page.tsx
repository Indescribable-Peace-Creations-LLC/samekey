"use client";

import Link from "next/link";
import { FormEvent, useRef, useState } from "react";
import { PasswordField } from "@/components/PasswordField";
import { PublicHeader } from "@/components/PublicHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { api } from "@/lib/client";
import { uiError } from "@/lib/ui-error";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);

  function clearError() {
    if (error) setError("");
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const trimmedEmail = email.trim();
    setEmail(trimmedEmail);
    setPending(true);
    setError("");
    const result = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: trimmedEmail, password }),
    });
    setPending(false);
    if (!result.ok) {
      setError(uiError(result.error));
      queueMicrotask(() => errorRef.current?.focus());
      return;
    }
    const next = new URLSearchParams(window.location.search).get("next");
    window.location.href = next && next.startsWith("/app") ? next : "/app";
  }

  return (
    <>
      <PublicHeader />
      <main id="main-content" className="wrap hero" tabIndex={-1}>
        <h1>Sign in</h1>
        <form className="card" onSubmit={onSubmit} method="post">
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              value={email}
              aria-describedby={error ? "login-error" : undefined}
              aria-invalid={error ? true : undefined}
              onChange={(e) => {
                setEmail(e.target.value);
                clearError();
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <PasswordField
              id="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              invalid={Boolean(error)}
              describedBy={error ? "login-error" : undefined}
              onChange={(value) => {
                setPassword(value);
                clearError();
              }}
            />
          </div>
          {error ? (
            <p id="login-error" className="error" role="alert" tabIndex={-1} ref={errorRef}>
              {error}
            </p>
          ) : null}
          <button type="submit" disabled={pending}>
            {pending ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p>
          <Link href="/signup">Create account</Link>
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
