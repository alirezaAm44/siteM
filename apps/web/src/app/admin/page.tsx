"use client";

/**
 * Admin dashboard (Phase 2 shell).
 * Numbers come from GET /api/v1/admin/dashboard/summary, which is computed
 * server-side inside the caller's permission scope. If the API says the
 * user has no dashboard permission, that is shown plainly.
 * Section pages (campaigns/finance/CMS/media/settings) are added in
 * Phases 3–5 and linked from here as they become real.
 */
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError } from "../../lib/api";

interface Me {
  user: { email: string; displayName: string; isSuperAdmin: boolean };
  grants: unknown[];
}
interface Summary {
  campaigns: { total: number; active: number };
  donations: { confirmedCount: number; confirmedTotalMinor: string };
  expenses: { approvedCount: number; approvedTotalMinor: string };
  recentActivity: Array<{ id: string; action: string; createdAt: string }>;
}

export default function AdminHomePage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const meRes = await apiFetch<Me>("/api/v1/auth/me");
        setMe(meRes);
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          router.replace("/admin/login");
          return;
        }
        setSummaryError("خطا در برقراری ارتباط با سامانه");
        setLoading(false);
        return;
      }
      try {
        const s = await apiFetch<Summary>("/api/v1/admin/dashboard/summary");
        setSummary(s);
      } catch (err) {
        setSummaryError(
          err instanceof ApiClientError && err.status === 403
            ? "شما مجوز مشاهده داشبورد ندارید."
            : "داشبورد در حال حاضر در دسترس نیست.",
        );
      }
      setLoading(false);
    })();
  }, [router]);

  async function logout() {
    await apiFetch("/api/v1/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/admin/login");
  }

  if (loading) return <main className="admin-shell">در حال بارگذاری…</main>;

  return (
    <main className="admin-shell">
      <div className="row-actions" style={{ justifyContent: "space-between" }}>
        <h1>داشبورد مدیریت</h1>
        <div className="row-actions">
          <span className="small">
            {me?.user.displayName} ({me?.user.email})
            {me?.user.isSuperAdmin ? " — مدیر کل" : ""}
          </span>
          <button type="button" className="btn ghost" onClick={logout}>
            خروج
          </button>
        </div>
      </div>

      {summary ? (
        <>
          <div className="stats-grid">
            <div className="stat">
              <span className="num">{summary.campaigns.active}</span>
              <span className="lbl">پویش فعال (از {summary.campaigns.total})</span>
            </div>
            <div className="stat">
              <span className="num">{summary.donations.confirmedCount.toLocaleString("fa-IR")}</span>
              <span className="lbl">کمک تأییدشده</span>
            </div>
            <div className="stat">
              <span className="num">{summary.expenses.approvedCount.toLocaleString("fa-IR")}</span>
              <span className="lbl">هزینه تأییدشده</span>
            </div>
          </div>

          <section className="admin-card">
            <h2>فعالیت‌های اخیر</h2>
            {summary.recentActivity.length === 0 ? (
              <p className="small">هنوز فعالیتی ثبت نشده است.</p>
            ) : (
              <table className="data">
                <thead>
                  <tr>
                    <th>اقدام</th>
                    <th>زمان</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.recentActivity.map((a) => (
                    <tr key={a.id}>
                      <td dir="ltr">{a.action}</td>
                      <td>{new Date(a.createdAt).toLocaleString("fa-IR")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      ) : (
        <div className="admin-card">
          <p>{summaryError ?? "داشبورد در حال حاضر در دسترس نیست."}</p>
          <p className="small">
            آمار فقط در محدوده مجوزهای شما نمایش داده می‌شود. بخش‌های مدیریت
            پویش‌ها، امور مالی و محتوا در فازهای بعدی فعال می‌شوند.
          </p>
        </div>
      )}
    </main>
  );
}
