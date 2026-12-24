"use client";

/**
 * Site settings (Phase 5). Only the public subset (site name, tagline,
 * contact info, slogan) is shown on the public site; the JSON field is
 * for structured values such as social links.
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError } from "../../../lib/api";

const TEXT_KEYS: Array<{ key: string; label: string }> = [
  { key: "siteName", label: "نام سایت" },
  { key: "tagline", label: "شعار کوتاه" },
  { key: "heroSlogan", label: "شعار بخش اصلی صفحه اول" },
  { key: "contactEmail", label: "ایمیل تماس" },
  { key: "contactPhone", label: "تلفن تماس" },
  { key: "address", label: "نشانی دفتر" },
];

export default function AdminSettingsPage() {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [socialJson, setSocialJson] = useState("{}");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ values: Record<string, unknown> }>("/api/v1/admin/settings");
      setValues(res.values);
      if (res.values.socialLinks !== undefined) {
        setSocialJson(JSON.stringify(res.values.socialLinks, null, 2));
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) router.replace("/admin/login");
      else setError(err instanceof ApiClientError ? err.message : "خطا در بارگذاری تنظیمات");
    } finally { setLoaded(true); }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null); setNotice(null);
    let social: unknown;
    try { social = JSON.parse(socialJson) as unknown; }
    catch { setError("پیوندهای اجتماعی باید JSON معتبر باشد."); return; }
    try {
      const out: Record<string, unknown> = { ...values, socialLinks: social };
      await apiFetch("/api/v1/admin/settings", { method: "PUT", body: { values: out } });
      setNotice("تنظیمات ذخیره شد.");
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "خطا در ذخیره تنظیمات");
    }
  }

  if (!loaded) return <main className="admin-shell">در حال بارگذاری…</main>;

  return (
    <main className="admin-shell">
      <h1>تنظیمات سایت</h1>
      {error ? <div className="error-box" role="alert">{error}</div> : null}
      {notice ? <div className="ok-box" role="status">{notice}</div> : null}
      <section className="admin-card">
        <form onSubmit={save}>
          <div className="form-grid">
            {TEXT_KEYS.map(({ key, label }) => (
              <div className="field" key={key}>
                <label htmlFor={`s-${key}`}>{label}</label>
                <input
                  id={`s-${key}`}
                  dir={key === "contactEmail" || key === "contactPhone" ? "ltr" : undefined}
                  value={typeof values[key] === "string" ? (values[key] as string) : ""}
                  onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                />
              </div>
            ))}
          </div>
          <div className="field" style={{ marginBlockStart: 12 }}>
            <label htmlFor="s-social">پیوندهای اجتماعی (JSON)</label>
            <textarea id="s-social" dir="ltr" rows={4} value={socialJson} onChange={(e) => setSocialJson(e.target.value)} placeholder='{"instagram":"https://…","telegram":"https://…"}' />
          </div>
          <button className="btn" type="submit" style={{ marginBlockStart: 12 }}>ذخیره تنظیمات</button>
        </form>
        <p className="small">کلیدهای داخلی (غیر از موارد بالا) در سایت عمومی نمایش داده نمی‌شوند؛ سرور فقط زیرمجموعه عمومی را منتشر می‌کند.</p>
      </section>
    </main>
  );
}
