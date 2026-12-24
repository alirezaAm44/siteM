"use client";

/**
 * Audit-log viewer (Phase 5). Server scopes rows to the caller's
 * authority (global audit grant or campaign-scoped read); this page
 * only filters by action/resource text.
 */
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError } from "../../../lib/api";

interface AuditRow {
  id: string; actorUserId: string | null; action: string; resource: string;
  resourceId: string | null; campaignId: string | null; ip: string | null; createdAt: string;
  metadata: unknown;
}

export default function AdminAuditPage() {
  const router = useRouter();
  const [items, setItems] = useState<AuditRow[]>([]);
  const [action, setAction] = useState("");
  const [resource, setResource] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ limit: "100" });
    if (action.trim()) qs.set("action", action.trim());
    if (resource.trim()) qs.set("resource", resource.trim());
    try {
      const res = await apiFetch<{ items: AuditRow[] }>(`/api/v1/admin/audit-logs?${qs.toString()}`);
      setItems(res.items);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) router.replace("/admin/login");
      else setError(err instanceof ApiClientError ? err.message : "خطا در بارگذاری گزارش حسابرسی");
    } finally { setLoaded(true); }
  }, [action, resource, router]);

  useEffect(() => { void load(); }, [load]);

  return (
    <main className="admin-shell">
      <h1>گزارش حسابرسی</h1>
      <p className="small">هر عملیات مهم (ورود، تغییر محتوا، امور مالی، تغییر مجوزها) ثبت می‌شود. شما فقط رویدادهای داخل محدوده اختیار خود را می‌بینید؛ داده‌های حساس در ثبت‌نامه به‌صورت پوشانده‌شده ذخیره می‌شوند.</p>
      {error ? <div className="error-box" role="alert">{error}</div> : null}
      <section className="admin-card">
        <div className="form-grid">
          <div className="field"><label htmlFor="a-action">عمل (مثلاً news.publish)</label>
            <input id="a-action" dir="ltr" value={action} onChange={(e) => setAction(e.target.value)} /></div>
          <div className="field"><label htmlFor="a-resource">منبع (مثلاً news)</label>
            <input id="a-resource" dir="ltr" value={resource} onChange={(e) => setResource(e.target.value)} /></div>
        </div>
        {!loaded ? <p className="small">در حال بارگذاری…</p>
          : items.length === 0 ? <p className="small">رویدادی در محدوده اختیار شما یافت نشد.</p> : (
            <table className="data">
              <thead><tr><th>زمان</th><th>عمل</th><th>منبع</th><th>شناسه منبع</th><th>پویش</th><th>IP</th></tr></thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id}>
                    <td dir="ltr">{new Date(r.createdAt).toLocaleString("fa-IR")}</td>
                    <td dir="ltr">{r.action}</td>
                    <td dir="ltr">{r.resource}</td>
                    <td dir="ltr" className="small">{r.resourceId ? `${r.resourceId.slice(0, 8)}…` : "—"}</td>
                    <td dir="ltr" className="small">{r.campaignId ? `${r.campaignId.slice(0, 8)}…` : "—"}</td>
                    <td dir="ltr">{r.ip ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </section>
    </main>
  );
}
