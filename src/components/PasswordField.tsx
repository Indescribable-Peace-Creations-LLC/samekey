"use client";

import { useId, useState } from "react";

export function PasswordField({
  id,
  name,
  autoComplete,
  value,
  onChange,
  describedBy,
  minLength,
  required,
  invalid,
}: {
  id: string;
  name: string;
  autoComplete: string;
  value: string;
  onChange: (value: string) => void;
  describedBy?: string;
  minLength?: number;
  required?: boolean;
  invalid?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const toggleId = useId();

  return (
    <div className="password-field">
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        minLength={minLength}
        required={required}
        value={value}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      <button
        id={toggleId}
        type="button"
        className="secondary password-toggle"
        aria-controls={id}
        aria-pressed={visible}
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? "Hide password" : "Show password"}
      </button>
    </div>
  );
}
