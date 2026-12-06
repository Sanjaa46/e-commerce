"use client";

import { createContext, useContext, useRef, useState, type FormEvent, type ReactNode } from "react";

/*
 * Account forms (login, signup, reset) post to route handlers and work without
 * JavaScript (lib/http/form.ts). With JavaScript they send the same form with
 * `Accept: application/json`, show errors beside the fields, and finish with a full
 * page load, so the Voicollo widget boots again with the visitor's identity.
 */

type Errors = Record<string, string>;
type Ctx = { errors: Errors; busy: boolean; text: (field: string, code: string) => string };

const FormContext = createContext<Ctx>({ errors: {}, busy: false, text: (_f, code) => code });

export function AuthForm({
  action,
  className,
  encType,
  errors: initial = {},
  messages,
  children,
}: {
  action: string;
  className?: string;
  /** `multipart/form-data` for a file (scripts send FormData either way). */
  encType?: "multipart/form-data";
  errors?: Errors;
  /** Error texts by `field.code` or `code`, from the server page. */
  messages: Record<string, string>;
  children: ReactNode;
}) {
  const [errors, setErrors] = useState<Errors>(initial);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const text = (field: string, code: string) =>
    messages[`${field}.${code}`] ?? messages[code] ?? messages["form.unknown"] ?? code;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const response = await fetch(action, {
        method: "POST",
        body: new FormData(event.currentTarget),
        headers: { Accept: "application/json" },
      });
      const body = (await response.json().catch(() => null)) as
        { ok: true; next: string } | { ok: false; errors: Errors } | null;
      if (body?.ok) {
        window.location.assign(body.next);
        return;
      }
      const next = body && !body.ok ? body.errors : { form: "unknown" };
      setErrors(next);
      const first = Object.keys(next).find((k) => k !== "form");
      requestAnimationFrame(() => {
        const target = first
          ? form.current?.querySelector<HTMLElement>(`[name="${first}"]`)
          : form.current?.querySelector<HTMLElement>(".form-alert");
        target?.focus();
      });
    } catch {
      setErrors({ form: "network" });
    }
    setBusy(false);
  }

  return (
    <FormContext.Provider value={{ errors, busy, text }}>
      <form
        ref={form}
        action={action}
        method="post"
        encType={encType}
        className={className}
        onSubmit={onSubmit}
        noValidate
        aria-busy={busy || undefined}
      >
        {errors.form ? (
          <p className="form-alert" role="alert" tabIndex={-1}>
            {text("form", errors.form)}
          </p>
        ) : null}
        {children}
      </form>
    </FormContext.Provider>
  );
}

export function AuthField({
  name,
  label,
  hint,
  type = "text",
  autoComplete,
  inputMode,
  required = false,
  defaultValue,
}: {
  name: string;
  label: string;
  hint?: string;
  type?: "text" | "email" | "tel" | "password";
  autoComplete?: string;
  inputMode?: "text" | "email" | "tel" | "numeric";
  required?: boolean;
  defaultValue?: string;
}) {
  const { errors, text } = useContext(FormContext);
  const code = errors[name];
  const id = `f-${name}`;
  const described = [hint ? `${id}-hint` : null, code ? `${id}-error` : null].filter(Boolean).join(" ");
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        type={type}
        className="input"
        autoComplete={autoComplete}
        inputMode={inputMode}
        required={required}
        defaultValue={defaultValue}
        aria-invalid={code ? true : undefined}
        aria-describedby={described || undefined}
      />
      {hint ? (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
      {code ? (
        <p id={`${id}-error`} className="field-msg">
          {text(name, code)}
        </p>
      ) : null}
    </div>
  );
}

export function FileField({
  name,
  label,
  hint,
  accept,
}: {
  name: string;
  label: string;
  hint?: string;
  accept: string;
}) {
  const { errors, text } = useContext(FormContext);
  const code = errors[name];
  const id = `f-${name}`;
  const described = [hint ? `${id}-hint` : null, code ? `${id}-error` : null].filter(Boolean).join(" ");
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        type="file"
        className="input-file"
        accept={accept}
        aria-invalid={code ? true : undefined}
        aria-describedby={described || undefined}
      />
      {hint ? (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
      {code ? (
        <p id={`${id}-error`} className="field-msg">
          {text(name, code)}
        </p>
      ) : null}
    </div>
  );
}

export function SubmitButton({ children }: { children: ReactNode }) {
  const { busy } = useContext(FormContext);
  return (
    <button type="submit" className="btn btn-ink btn-block" disabled={busy} data-loading={busy || undefined}>
      {children}
    </button>
  );
}

export function SelectField({
  name,
  label,
  options,
  defaultValue,
  required = false,
  hint,
}: {
  name: string;
  label: string;
  options: { value: string; label: string }[];
  defaultValue?: string;
  required?: boolean;
  hint?: string;
}) {
  const { errors, text } = useContext(FormContext);
  const code = errors[name];
  const id = `f-${name}`;
  const described = [hint ? `${id}-hint` : null, code ? `${id}-error` : null].filter(Boolean).join(" ");
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        name={name}
        className="select"
        defaultValue={defaultValue}
        required={required}
        aria-invalid={code ? true : undefined}
        aria-describedby={described || undefined}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint ? (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
      {code ? (
        <p id={`${id}-error`} className="field-msg">
          {text(name, code)}
        </p>
      ) : null}
    </div>
  );
}
