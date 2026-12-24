"use client";

/**
 * Admin login (Phase 2). Persian UI per brief §6. Handles the two-step
 * MFA challenge honestly; errors come from the API (generic messages).
 * Full admin shell arrives in Phase 5 — this page is a real login flow,
 * not a mockup.
 */
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError } from "../../../lib/api";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaToken, setMfaToken] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ mfaRequired: boolean; mfaToken?: string }>(
        "/api/v1/auth/login",
        { method: "POST", body: { email, password }, csrf: false },
      );
      if (res.mfaRequired && res.mfaToken) {
        setMfaToken(res.mfaToken);
        return;
      }
      router.push("/admin");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "خطا در ورود");
    } finally {
      setBusy(false);
    }
  }

  async function onMfa(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiFetch("/api/v1/auth/mfa/verify", {
        method: "POST",
        body: { mfaToken, code },
        csrf: false,
      });
      router.push("/admin");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "کد تأیید نامعتبر است");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-wrap">
      <div className="admin-card">
        <h1>ورود مدیران</h1>
        <p className="small">میان‌دار خدمت — سامانه مدیریت</p>
        {error ? (
          <div className="error-box" role="alert">
            {error}
          </div>
        ) : null}

        {!mfaToken ? (
          <form onSubmit={onLogin}>
            <div className="field">
              <label htmlFor="email">ایمیل</label>
              <input
                id="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="password">رمز عبور</label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button className="btn" type="submit" disabled={busy}>
              ورود
            </button>
          </form>
        ) : (
          <form onSubmit={onMfa}>
            <p className="small">
              احراز هویت دومرحله‌ای فعال است. کد برنامه احراز هویت یا یکی از
              کدهای بازیابی را وارد کنید.
            </p>
            <div className="field">
              <label htmlFor="code">کد تأیید</label>
              <input
                id="code"
                type="text"
                inputMode="text"
                autoComplete="one-time-code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
            <button className="btn" type="submit" disabled={busy}>
              تأیید و ورود
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
