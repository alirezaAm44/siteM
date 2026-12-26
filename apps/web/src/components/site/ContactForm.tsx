"use client";

/** Public contact form → POST /api/v1/public/contact-messages (Phase 5 API). */
import { useState, type FormEvent } from "react";
import type { Locale } from "@miandar/shared";
import { pubMessages } from "../../lib/pub-i18n";
import { ensureCsrfToken } from "../../lib/api";

export default function ContactForm({ locale }: { locale: Locale }) {
  const t = pubMessages(locale);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const token = await ensureCsrfToken();
      const res = await fetch("/api/v1/public/contact-messages", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "x-csrf-token": token } : {}),
        },
        body: JSON.stringify({
          name,
          contact,
          subject: subject.trim() || null,
          message,
        }),
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        throw new Error(payload?.error?.message ?? t.contactErrorGeneric);
      }
      setSent(true);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t.contactErrorGeneric);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="ok-box" role="status">
        {t.contactSent}
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="contact-form">
      {error ? (
        <div className="error-box" role="alert">
          {error}
        </div>
      ) : null}
      <div className="form-grid">
        <div className="field">
          <label htmlFor="c-name">{t.contactName}</label>
          <input id="c-name" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="c-contact">{t.contactInfo}</label>
          <input id="c-contact" dir="ltr" required value={contact} onChange={(e) => setContact(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="c-subject">
            {t.contactSubject} <span className="small">({t.optional})</span>
          </label>
          <input id="c-subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="c-message">{t.contactMessage}</label>
        <textarea id="c-message" required rows={6} value={message} onChange={(e) => setMessage(e.target.value)} />
      </div>
      <button className="btn" type="submit" disabled={busy}>
        {t.contactSubmit}
      </button>
    </form>
  );
}
