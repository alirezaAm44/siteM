"use client";

/**
 * Public donation widget (Phase 6). Posts to the Phase-4 public endpoint
 * which records a PENDING donation (no real gateway in R1) — the widget
 * says so honestly and never claims payment success. Phone is required;
 * names are optional (per brief). Idempotency-Key makes retries safe.
 */
import { useState, type FormEvent } from "react";
import type { Locale } from "@miandar/shared";
import { pubMessages } from "../../lib/pub-i18n";
import { ensureCsrfToken } from "../../lib/api";

const PRESETS = ["100000", "500000", "1000000", "5000000"];

export default function DonateWidget({
  locale,
  campaignSlug,
}: {
  locale: Locale;
  campaignSlug: string;
}) {
  const t = pubMessages(locale);
  const [amount, setAmount] = useState("500000");
  const [preset, setPreset] = useState<string | null>("500000");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneId, setDoneId] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const token = await ensureCsrfToken();
      const res = await fetch("/api/v1/public/donations", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "x-csrf-token": token } : {}),
          "Idempotency-Key":
            typeof crypto !== "undefined" && "randomUUID" in crypto
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random()}`,
        },
        body: JSON.stringify({
          campaignSlug,
          amountMinor: amount,
          donorPhone: phone,
          donorFirstName: firstName.trim() || null,
          donorLastName: lastName.trim() || null,
        }),
      });
      const payload = (await res.json().catch(() => null)) as
        | { id?: string; error?: { message?: string } }
        | null;
      if (!res.ok) {
        throw new Error(payload?.error?.message ?? t.donateErrorGeneric);
      }
      setDoneId(payload?.id ?? "ok");
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t.donateErrorGeneric);
    } finally {
      setBusy(false);
    }
  }

  if (doneId) {
    return (
      <div className="donate-box donate-done" role="status">
        <h3>{t.donateSuccessTitle}</h3>
        <p>{t.donatePendingNote}</p>
        <p className="small">
          {t.donateRefLabel}: <span dir="ltr">{doneId}</span>
        </p>
      </div>
    );
  }

  return (
    <form className="donate-box" onSubmit={submit}>
      <h3>{t.donateTitle}</h3>
      {error ? (
        <div className="error-box" role="alert">
          {error}
        </div>
      ) : null}
      <div className="donate-presets" role="radiogroup" aria-label={t.donateAmount}>
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            role="radio"
            aria-checked={preset === p}
            className={preset === p ? "preset preset-active" : "preset"}
            onClick={() => {
              setPreset(p);
              setAmount(p);
            }}
          >
            {p}
          </button>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={preset === null}
          className={preset === null ? "preset preset-active" : "preset"}
          onClick={() => setPreset(null)}
        >
          {t.donateCustom}
        </button>
      </div>
      <div className="field">
        <label htmlFor="donate-amount">{t.donateAmount}</label>
        <input
          id="donate-amount"
          dir="ltr"
          inputMode="numeric"
          required
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value.replace(/[^\d]/g, ""));
            setPreset(null);
          }}
        />
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="donate-first">
            {t.donateFirstName} <span className="small">({t.optional})</span>
          </label>
          <input id="donate-first" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="donate-last">
            {t.donateLastName} <span className="small">({t.optional})</span>
          </label>
          <input id="donate-last" value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="donate-phone">{t.donatePhone}</label>
        <input
          id="donate-phone"
          dir="ltr"
          inputMode="tel"
          required
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="09123456789"
        />
      </div>
      <button className="btn-donate" type="submit" disabled={busy}>
        {t.donateSubmit}
      </button>
      <p className="small">{t.donatePendingNote}</p>
    </form>
  );
}
