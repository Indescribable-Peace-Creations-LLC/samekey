"use client";

import Link from "next/link";
import { FormEvent, useRef, useState } from "react";
import { PasswordField } from "@/components/PasswordField";
import { PublicHeader } from "@/components/PublicHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { api } from "@/lib/client";
import { uiError } from "@/lib/ui-error";

export default function SignupPage() {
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
    const result = await api<{ seller: { slug: string } }>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ email: trimmedEmail, password }),
    });
    setPending(false);
    if (!result.ok) {
      setError(uiError(result.error));
      queueMicrotask(() => errorRef.current?.focus());
      return;
    }
    window.location.href = "/app";
  }

  return (
    <>
      <PublicHeader />
      <main id="main-content" className="wrap hero" tabIndex={-1}>
        <h1>Create a seller account</h1>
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
              aria-describedby={error ? "signup-error" : undefined}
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
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              invalid={Boolean(error)}
              describedBy={error ? "password-help signup-error" : "password-help"}
              onChange={(value) => {
                setPassword(value);
                clearError();
              }}
            />
            <p id="password-help" className="hint">
              Use at least 8 characters.
            </p>
          </div>
          {error ? (
            <p id="signup-error" className="error" role="alert" tabIndex={-1} ref={errorRef}>
              {error}
            </p>
          ) : null}
          <button type="submit" disabled={pending}>
            {pending ? "Creating account…" : "Create account"}
          </button>
        </form>
        <p>
          <Link href="/login">Sign in</Link>
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
