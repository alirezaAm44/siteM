"use client";

/**
 * Admin campaign management (Phase 3).
 * Categories (dynamic), series and campaigns with scoped server-side
 * enforcement: permission errors from the API are shown verbatim.
 * Amounts are entered in Rial (minor units are stored server-side).
 * Rich-text description editing arrives with the CMS editor (Phase 5);
 * until then the fa description is a plain textarea accepting safe HTML
 * subsets (server sanitises on write).
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError, ensureCsrfToken } from "../../../lib/api";

interface Category { id: string; slug: string; isActive: boolean; sortOrder: number; translations?: Array<{ locale: string; name: string }> }
interface Series { id: string; slug: string; translations?: Array<{ locale: string; name: string }> }
interface Campaign { id: string; slug: string; status: string; categoryId: string; seriesId: string | null; targetMinor: string; collectedMinor?: string; progressPercent?: number; locationText?: string | null }

const STATUS_FA: Record<string, string> = {
  draft: "پیش‌نویس",
  active: "فعال",
  paused: "متوقف",
  completed: "تکمیل‌شده",
  archived: "آرشیوشده",
};

export default function AdminCampaignsPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [seriesList, setSeriesList] = useState<Series[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const [catSlug, setCatSlug] = useState("");
  const [catName, setCatName] = useState("");
  const [seriesSlug, setSeriesSlug] = useState("");
  const [seriesName, setSeriesName] = useState("");

  const [cSlug, setCSlug] = useState("");
  const [cCategory, setCCategory] = useState("");
  const [cSeries, setCSeries] = useState("");
  const [cTarget, setCTarget] = useState("");
  const [cLocation, setCLocation] = useState("");
  const [cEndsAt, setCEndsAt] = useState("");
  const [cTitle, setCTitle] = useState("");
  const [cSummary, setCSummary] = useState("");
  const [cDescription, setCDescription] = useState("");

  const load = useCallback(async () => {
    setError(null);
    try {
      const [cats, sers, camps] = await Promise.all([
        apiFetch<{ items: Category[] }>("/api/v1/admin/campaign-categories").catch(() => ({ items: [] as Category[] })),
        apiFetch<{ items: Series[] }>("/api/v1/admin/campaign-series").catch(() => ({ items: [] as Series[] })),
        apiFetch<{ items: Campaign[] }>("/api/v1/admin/campaigns"),
      ]);
      setCategories(cats.items);
      setSeriesList(sers.items);
      setCampaigns(camps.items);
      if (!cCategory && cats.items[0]) setCCategory(cats.items[0].id);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) router.replace("/admin/login");
      else setError(err instanceof ApiClientError ? err.message : "خطا در بارگذاری");
    } finally {
      setLoaded(true);
    }
  }, [router, cCategory]);

  useEffect(() => { void load(); }, [load]);

  async function submitCategory(e: FormEvent) {
    e.preventDefault();
    try {
      await ensureCsrfToken();
      await apiFetch("/api/v1/admin/campaign-categories", {
        method: "POST",
        body: { slug: catSlug, translations: [{ locale: "fa", name: catName }] },
      });
      setCatSlug(""); setCatName("");
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "خطا در ثبت دسته");
    }
  }

  async function submitSeries(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/admin/campaign-series", {
        method: "POST",
        body: { slug: seriesSlug, translations: [{ locale: "fa", name: seriesName }] },
      });
      setSeriesSlug(""); setSeriesName("");
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "خطا در ثبت سری");
    }
  }

  async function submitCampaign(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/admin/campaigns", {
        method: "POST",
        body: {
          slug: cSlug,
          categoryId: cCategory,
          seriesId: cSeries || null,
          targetMinor: String(Math.max(0, Math.floor(Number(cTarget) || 0))),
          locationText: cLocation || null,
          endsAt: cEndsAt ? new Date(cEndsAt).toISOString() : null,
          translation: {
            title: cTitle,
            summary: cSummary || null,
            descriptionHtml: cDescription || null,
          },
        },
      });
      setCSlug(""); setCTarget(""); setCLocation(""); setCEndsAt("");
      setCTitle(""); setCSummary(""); setCDescription("");
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "خطا در ثبت پویش");
    }
  }

  async function act(id: string, action: "publish" | "archive") {
    try {
      await apiFetch(`/api/v1/admin/campaigns/${id}/${action}`, { method: "POST" });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "خطا");
    }
  }

  async function toggleCategory(c: Category) {
    try {
      await apiFetch(`/api/v1/admin/campaign-categories/${c.id}`, {
        method: "PATCH", body: { isActive: !c.isActive },
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "خطا");
    }
  }

  if (!loaded) return <main className="admin-shell">در حال بارگذاری…</main>;

  return (
    <main className="admin-shell">
      <h1>مدیریت پویش‌ها</h1>
      {error ? <div className="error-box" role="alert">{error}</div> : null}

      <section className="admin-card">
        <h2>دسته‌های پویش</h2>
        <form onSubmit={submitCategory} className="form-grid">
          <div className="field">
            <label htmlFor="cat-slug">نامک (انگلیسی)</label>
            <input id="cat-slug" dir="ltr" required value={catSlug} onChange={(e) => setCatSlug(e.target.value)} placeholder="family-support" />
          </div>
          <div className="field">
            <label htmlFor="cat-name">نام فارسی</label>
            <input id="cat-name" required value={catName} onChange={(e) => setCatName(e.target.value)} />
          </div>
          <div className="field" style={{ justifyContent: "flex-end" }}>
            <button className="btn secondary" type="submit">افزودن دسته</button>
          </div>
        </form>
        <table className="data">
          <thead><tr><th>نام</th><th>نامک</th><th>وضعیت</th><th /></tr></thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.id}>
                <td>{c.translations?.find((x) => x.locale === "fa")?.name ?? c.slug}</td>
                <td dir="ltr">{c.slug}</td>
                <td>{c.isActive ? "فعال" : "غیرفعال"}</td>
                <td><button type="button" className="btn ghost" onClick={() => void toggleCategory(c)}>{c.isActive ? "غیرفعال‌کردن" : "فعال‌کردن"}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="admin-card">
        <h2>سری‌های پویش</h2>
        <form onSubmit={submitSeries} className="form-grid">
          <div className="field">
            <label htmlFor="ser-slug">نامک</label>
            <input id="ser-slug" dir="ltr" required value={seriesSlug} onChange={(e) => setSeriesSlug(e.target.value)} placeholder="support-families" />
          </div>
          <div className="field">
            <label htmlFor="ser-name">نام فارسی</label>
            <input id="ser-name" required value={seriesName} onChange={(e) => setSeriesName(e.target.value)} />
          </div>
          <div className="field" style={{ justifyContent: "flex-end" }}>
            <button className="btn secondary" type="submit">افزودن سری</button>
          </div>
        </form>
      </section>

      <section className="admin-card">
        <h2>پویش جدید</h2>
        <form onSubmit={submitCampaign}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="c-slug">نامک پویش</label>
              <input id="c-slug" dir="ltr" required value={cSlug} onChange={(e) => setCSlug(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="c-cat">دسته</label>
              <select id="c-cat" required value={cCategory} onChange={(e) => setCCategory(e.target.value)}>
                <option value="">انتخاب کنید…</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.translations?.find((x) => x.locale === "fa")?.name ?? c.slug}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="c-series">سری (اختیاری)</label>
              <select id="c-series" value={cSeries} onChange={(e) => setCSeries(e.target.value)}>
                <option value="">بدون سری</option>
                {seriesList.map((s) => (
                  <option key={s.id} value={s.id}>{s.translations?.find((x) => x.locale === "fa")?.name ?? s.slug}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="c-target">مبلغ هدف (ریال)</label>
              <input id="c-target" dir="ltr" inputMode="numeric" required value={cTarget} onChange={(e) => setCTarget(e.target.value)} placeholder="100000000" />
            </div>
            <div className="field">
              <label htmlFor="c-loc">مکان</label>
              <input id="c-loc" value={cLocation} onChange={(e) => setCLocation(e.target.value)} placeholder="کرمان" />
            </div>
            <div className="field">
              <label htmlFor="c-end">تاریخ پایان</label>
              <input id="c-end" type="date" dir="ltr" value={cEndsAt} onChange={(e) => setCEndsAt(e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="c-title">عنوان فارسی</label>
            <input id="c-title" required value={cTitle} onChange={(e) => setCTitle(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="c-summary">خلاصه</label>
            <input id="c-summary" value={cSummary} onChange={(e) => setCSummary(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="c-desc">شرح (HTML مجاز؛ در ویرایشگر فاز ۵ کامل می‌شود)</label>
            <textarea id="c-desc" rows={5} dir="ltr" value={cDescription} onChange={(e) => setCDescription(e.target.value)} />
          </div>
          <button className="btn" type="submit">ایجاد پویش (پیش‌نویس)</button>
        </form>
      </section>

      <section className="admin-card">
        <h2>پویش‌های شما</h2>
        {campaigns.length === 0 ? (
          <p className="small">پویشی در محدوده مجوز شما وجود ندارد.</p>
        ) : (
          <table className="data">
            <thead><tr><th>نامک</th><th>وضعیت</th><th>جمع‌آوری (ریال)</th><th>پیشرفت</th><th /></tr></thead>
            <tbody>
              {campaigns.map((c) => (
                <tr key={c.id}>
                  <td dir="ltr">{c.slug}</td>
                  <td><span className={c.status === "active" ? "badge" : "badge red"}>{STATUS_FA[c.status] ?? c.status}</span></td>
                  <td>{c.collectedMinor ? Number(c.collectedMinor).toLocaleString("fa-IR") : "۰"}</td>
                  <td>{c.progressPercent ?? 0}٪</td>
                  <td>
                    <div className="row-actions">
                      {c.status !== "active" && c.status !== "archived" ? (
                        <button type="button" className="btn secondary" onClick={() => void act(c.id, "publish")}>انتشار</button>
                      ) : null}
                      {c.status !== "archived" ? (
                        <button type="button" className="btn ghost" onClick={() => void act(c.id, "archive")}>آرشیو</button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
