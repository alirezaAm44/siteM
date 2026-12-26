"use client";

/**
 * CMS admin (Phase 5): news, pages, homepage slider, public reports.
 * Bodies are edited with TipTap and sanitised server-side on save.
 * Workflow gates (scheduled publishing, report maker-checker) are
 * enforced by the API; API errors are displayed verbatim.
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError } from "../../../lib/api";

const RichTextEditor = dynamic(() => import("../../../components/RichTextEditor"), { ssr: false });

interface NewsRow {
  id: string; slug: string; status: string; featuredMediaId: string | null;
  publishedAt: string | null;
  translations?: Array<{ locale: string; title: string; translationStatus: string; isManualLocked: boolean }>;
}
interface PageRow { id: string; slug: string; kind: string; status: string }
interface SliderRow { id: string; newsArticleId: string; summaryOverride: string | null; isEnabled: boolean; sortOrder: number }
interface ReportRow { id: string; campaignId: string | null; status: string; preparedById: string; approvedById: string | null }
interface Campaign { id: string; slug: string }

const STATUS_FA: Record<string, string> = {
  draft: "پیش‌نویس", scheduled: "زمان‌بندی‌شده", published: "منتشرشده", trashed: "زباله‌دان",
  pending_approval: "در انتظار تأیید", approved: "تأییدشده", rejected: "ردشده",
};

export default function AdminCmsPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const [news, setNews] = useState<NewsRow[]>([]);
  const [pages, setPages] = useState<PageRow[]>([]);
  const [slider, setSlider] = useState<SliderRow[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);

  // news create + translation edit
  const [nSlug, setNSlug] = useState("");
  const [nMedia, setNMedia] = useState("");
  const [nTitle, setNTitle] = useState("");
  const [nSummary, setNSummary] = useState("");
  const [nBody, setNBody] = useState("");
  const [editNewsId, setEditNewsId] = useState("");
  const [editLocale, setEditLocale] = useState("fa");
  const [editTitle, setEditTitle] = useState("");
  const [editSummary, setEditSummary] = useState("");
  const [editBody, setEditBody] = useState("");
  const [scheduleAt, setScheduleAt] = useState<Record<string, string>>({});

  // pages
  const [pSlug, setPSlug] = useState("");
  const [pKind, setPKind] = useState("general");
  const [pTitle, setPTitle] = useState("");
  const [pBody, setPBody] = useState("");

  // slider
  const [sNewsId, setSNewsId] = useState("");
  const [sSummary, setSSummary] = useState("");

  // reports
  const [rCampaign, setRCampaign] = useState("");
  const [rTitle, setRTitle] = useState("");
  const [rSummary, setRSummary] = useState("");
  const [rBody, setRBody] = useState("");

  const handleErr = useCallback((err: unknown, fallback: string) => {
    if (err instanceof ApiClientError && err.status === 401) { router.replace("/admin/login"); return; }
    setError(err instanceof ApiClientError ? err.message : fallback);
  }, [router]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [n, pg, sl, rp, camps] = await Promise.all([
        apiFetch<{ items: NewsRow[] }>("/api/v1/admin/news?limit=100"),
        apiFetch<{ items: PageRow[] }>("/api/v1/admin/pages"),
        apiFetch<{ items: SliderRow[] }>("/api/v1/admin/slider-items"),
        apiFetch<{ items: ReportRow[] }>("/api/v1/admin/public-reports"),
        apiFetch<{ items: Campaign[] }>("/api/v1/admin/campaigns").catch(() => ({ items: [] as Campaign[] })),
      ]);
      setNews(n.items); setPages(pg.items); setSlider(sl.items); setReports(rp.items); setCampaigns(camps.items);
    } catch (err) { handleErr(err, "خطا در بارگذاری محتوا"); }
    finally { setLoaded(true); }
  }, [handleErr]);

  useEffect(() => { void load(); }, [load]);

  async function act(fn: () => Promise<unknown>, okMsg?: string) {
    setError(null); setNotice(null);
    try { await fn(); if (okMsg) setNotice(okMsg); await load(); }
    catch (err) { handleErr(err, "خطا در انجام عملیات"); }
  }

  async function createNews(e: FormEvent) {
    e.preventDefault();
    await act(async () => {
      await apiFetch("/api/v1/admin/news", {
        method: "POST",
        body: {
          slug: nSlug, featuredMediaId: nMedia.trim() || null,
          translation: { title: nTitle, summary: nSummary || null, bodyHtml: nBody },
        },
      });
      setNSlug(""); setNMedia(""); setNTitle(""); setNSummary(""); setNBody("");
    }, "خبر ساخته شد (پیش‌نویس).");
  }

  async function saveTranslation(e: FormEvent) {
    e.preventDefault();
    await act(async () => {
      await apiFetch(`/api/v1/admin/news/${editNewsId}/translations/${editLocale}`, {
        method: "PUT",
        body: { title: editTitle, summary: editSummary || null, bodyHtml: editBody },
      });
    }, "ترجمه ذخیره شد. ترجمه‌های قفل‌شده دستی دست‌نخورده می‌مانند.");
  }

  async function createPage(e: FormEvent) {
    e.preventDefault();
    await act(async () => {
      await apiFetch("/api/v1/admin/pages", {
        method: "POST",
        body: { slug: pSlug, kind: pKind, translation: { title: pTitle, bodyHtml: pBody } },
      });
      setPSlug(""); setPTitle(""); setPBody("");
    }, "صفحه ساخته شد.");
  }

  async function addSlider(e: FormEvent) {
    e.preventDefault();
    await act(async () => {
      await apiFetch("/api/v1/admin/slider-items", {
        method: "POST",
        body: { newsArticleId: sNewsId, summaryOverride: sSummary.trim() || null },
      });
      setSSummary("");
    }, "به اسلایدر اضافه شد (فقط وقتی خبر منتشر است روی سایت دیده می‌شود).");
  }

  async function createReport(e: FormEvent) {
    e.preventDefault();
    await act(async () => {
      await apiFetch("/api/v1/admin/public-reports", {
        method: "POST",
        body: {
          campaignId: rCampaign || null,
          translation: { title: rTitle, summary: rSummary || null, bodyHtml: rBody },
        },
      });
      setRTitle(""); setRSummary(""); setRBody("");
    }, "گزارش پیش‌نویس ساخته شد.");
  }

  if (!loaded) return <main className="admin-shell">در حال بارگذاری…</main>;

  return (
    <main className="admin-shell">
      <h1>محتوا، اخبار و گزارش‌ها</h1>
      {error ? <div className="error-box" role="alert">{error}</div> : null}
      {notice ? <div className="ok-box" role="status">{notice}</div> : null}

      <section className="admin-card">
        <h2>خبر جدید</h2>
        <form onSubmit={createNews}>
          <div className="form-grid">
            <div className="field"><label htmlFor="n-slug">نشانی خبر (slug)</label>
              <input id="n-slug" dir="ltr" required value={nSlug} onChange={(e) => setNSlug(e.target.value)} placeholder="my-news-title" /></div>
            <div className="field"><label htmlFor="n-media">شناسه تصویر شاخص (رسانه)</label>
              <input id="n-media" dir="ltr" value={nMedia} onChange={(e) => setNMedia(e.target.value)} placeholder="اختیاری" /></div>
            <div className="field"><label htmlFor="n-title">عنوان فارسی</label>
              <input id="n-title" required value={nTitle} onChange={(e) => setNTitle(e.target.value)} /></div>
            <div className="field"><label htmlFor="n-summary">خلاصه</label>
              <input id="n-summary" value={nSummary} onChange={(e) => setNSummary(e.target.value)} /></div>
          </div>
          <div className="field" style={{ marginBlockStart: 12 }}>
            <label htmlFor="n-body">متن خبر</label>
            <RichTextEditor value={nBody} onChange={setNBody} label="متن خبر" />
          </div>
          <button className="btn" type="submit" style={{ marginBlockStart: 12 }}>ساخت خبر (پیش‌نویس)</button>
        </form>
      </section>

      <section className="admin-card">
        <h2>اخبار</h2>
        {news.length === 0 ? <p className="small">خبری ثبت نشده است.</p> : (
          <table className="data">
            <thead><tr><th>نشانی</th><th>وضعیت</th><th>عملیات</th></tr></thead>
            <tbody>
              {news.map((n) => (
                <tr key={n.id}>
                  <td dir="ltr">{n.slug}</td>
                  <td><span className="badge">{STATUS_FA[n.status] ?? n.status}</span></td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="btn" onClick={() => void act(async () => { await apiFetch(`/api/v1/admin/news/${n.id}/publish`, { method: "POST", body: {} }); }, "خبر منتشر شد.")}>انتشار فوری</button>
                      <input type="datetime-local" dir="ltr" aria-label="زمان انتشار" value={scheduleAt[n.id] ?? ""} onChange={(e) => setScheduleAt((m) => ({ ...m, [n.id]: e.target.value }))} />
                      <button type="button" className="btn secondary" onClick={() => {
                        const when = scheduleAt[n.id];
                        if (!when) { setError("زمان انتشار را انتخاب کنید."); return; }
                        void act(async () => { await apiFetch(`/api/v1/admin/news/${n.id}/publish`, { method: "POST", body: { publishedAt: new Date(when).toISOString() } }); }, "انتشار زمان‌بندی شد.");
                      }}>زمان‌بندی انتشار</button>
                      {n.status === "trashed"
                        ? <button type="button" className="btn ghost" onClick={() => void act(async () => { await apiFetch(`/api/v1/admin/news/${n.id}/restore`, { method: "POST", body: {} }); })}>بازیابی</button>
                        : <button type="button" className="btn ghost" onClick={() => void act(async () => { await apiFetch(`/api/v1/admin/news/${n.id}/trash`, { method: "POST", body: {} }); })}>انتقال به زباله‌دان</button>}
                      <button type="button" className="btn ghost" onClick={() => { setEditNewsId(n.id); setEditLocale("fa"); }}>ویرایش ترجمه</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h3 style={{ marginBlockStart: 20 }}>ویرایش ترجمه خبر</h3>
        <form onSubmit={saveTranslation}>
          <div className="form-grid">
            <div className="field"><label htmlFor="e-news">خبر</label>
              <select id="e-news" required value={editNewsId} onChange={(e) => setEditNewsId(e.target.value)}>
                <option value="">انتخاب کنید…</option>
                {news.map((n) => <option key={n.id} value={n.id} dir="ltr">{n.slug}</option>)}
              </select></div>
            <div className="field"><label htmlFor="e-locale">زبان</label>
              <select id="e-locale" value={editLocale} onChange={(e) => setEditLocale(e.target.value)}>
                <option value="fa">فارسی (متن مرجع)</option>
                <option value="ar">العربية</option>
                <option value="en">English</option>
              </select></div>
            <div className="field"><label htmlFor="e-title">عنوان</label>
              <input id="e-title" required value={editTitle} onChange={(e) => setEditTitle(e.target.value)} /></div>
            <div className="field"><label htmlFor="e-summary">خلاصه</label>
              <input id="e-summary" value={editSummary} onChange={(e) => setEditSummary(e.target.value)} /></div>
          </div>
          <div className="field" style={{ marginBlockStart: 12 }}>
            <label>متن</label>
            <RichTextEditor value={editBody} onChange={setEditBody} label="متن ترجمه" />
          </div>
          <button className="btn secondary" type="submit" style={{ marginBlockStart: 12 }}>ذخیره ترجمه</button>
        </form>
      </section>

      <section className="admin-card">
        <h2>اسلایدر صفحه اصلی</h2>
        <form onSubmit={addSlider} className="form-grid">
          <div className="field"><label htmlFor="s-news">خبر منتشرشده</label>
            <select id="s-news" required value={sNewsId} onChange={(e) => setSNewsId(e.target.value)}>
              <option value="">انتخاب کنید…</option>
              {news.filter((n) => n.status === "published").map((n) => <option key={n.id} value={n.id} dir="ltr">{n.slug}</option>)}
            </select></div>
          <div className="field"><label htmlFor="s-summary">خلاصه نمایشی (اختیاری)</label>
            <input id="s-summary" value={sSummary} onChange={(e) => setSSummary(e.target.value)} /></div>
          <div className="field" style={{ justifyContent: "flex-end" }}><button className="btn" type="submit">افزودن به اسلایدر</button></div>
        </form>
        {slider.length === 0 ? <p className="small">اسلایدری تنظیم نشده است.</p> : (
          <table className="data">
            <thead><tr><th>خبر</th><th>فعال</th><th /></tr></thead>
            <tbody>
              {slider.map((s) => {
                const linked = news.find((n) => n.id === s.newsArticleId);
                return (
                  <tr key={s.id}>
                    <td dir="ltr">{linked?.slug ?? s.newsArticleId.slice(0, 8)}</td>
                    <td>{s.isEnabled ? "بله" : "خیر"}</td>
                    <td>
                      <div className="row-actions">
                        <button type="button" className="btn secondary" onClick={() => void act(async () => { await apiFetch(`/api/v1/admin/slider-items/${s.id}`, { method: "PATCH", body: { isEnabled: !s.isEnabled } }); })}>{s.isEnabled ? "غیرفعال" : "فعال"}</button>
                        <button type="button" className="btn ghost" onClick={() => void act(async () => { await apiFetch(`/api/v1/admin/slider-items/${s.id}`, { method: "DELETE" }); })}>حذف از اسلایدر</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className="admin-card">
        <h2>صفحه جدید</h2>
        <form onSubmit={createPage}>
          <div className="form-grid">
            <div className="field"><label htmlFor="p-slug">نشانی صفحه</label>
              <input id="p-slug" dir="ltr" required value={pSlug} onChange={(e) => setPSlug(e.target.value)} placeholder="about-us" /></div>
            <div className="field"><label htmlFor="p-kind">نوع صفحه</label>
              <select id="p-kind" value={pKind} onChange={(e) => setPKind(e.target.value)}>
                <option value="general">عمومی</option>
                <option value="about">درباره ما</option>
                <option value="contact">تماس</option>
                <option value="faq">پرسش‌های متداول</option>
              </select></div>
            <div className="field"><label htmlFor="p-title">عنوان فارسی</label>
              <input id="p-title" required value={pTitle} onChange={(e) => setPTitle(e.target.value)} /></div>
          </div>
          <div className="field" style={{ marginBlockStart: 12 }}>
            <label>متن صفحه</label>
            <RichTextEditor value={pBody} onChange={setPBody} label="متن صفحه" />
          </div>
          <button className="btn" type="submit" style={{ marginBlockStart: 12 }}>ساخت صفحه (پیش‌نویس)</button>
        </form>
        {pages.length === 0 ? <p className="small">صفحه‌ای ثبت نشده است.</p> : (
          <table className="data">
            <thead><tr><th>نشانی</th><th>نوع</th><th>وضعیت</th><th /></tr></thead>
            <tbody>
              {pages.map((p) => (
                <tr key={p.id}>
                  <td dir="ltr">{p.slug}</td><td>{p.kind}</td>
                  <td><span className="badge">{STATUS_FA[p.status] ?? p.status}</span></td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="btn" onClick={() => void act(async () => { await apiFetch(`/api/v1/admin/pages/${p.id}/publish`, { method: "POST", body: {} }); }, "صفحه منتشر شد.")}>انتشار</button>
                      {p.status === "trashed"
                        ? <button type="button" className="btn ghost" onClick={() => void act(async () => { await apiFetch(`/api/v1/admin/pages/${p.id}/restore`, { method: "POST", body: {} }); })}>بازیابی</button>
                        : <button type="button" className="btn ghost" onClick={() => void act(async () => { await apiFetch(`/api/v1/admin/pages/${p.id}/trash`, { method: "POST", body: {} }); })}>زباله‌دان</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="admin-card">
        <h2>گزارش عمومی جدید</h2>
        <form onSubmit={createReport}>
          <div className="form-grid">
            <div className="field"><label htmlFor="r-camp">پویش مرتبط (اختیاری)</label>
              <select id="r-camp" value={rCampaign} onChange={(e) => setRCampaign(e.target.value)}>
                <option value="">بدون پویش مشخص</option>
                {campaigns.map((c) => <option key={c.id} value={c.id} dir="ltr">{c.slug}</option>)}
              </select></div>
            <div className="field"><label htmlFor="r-title">عنوان گزارش</label>
              <input id="r-title" required value={rTitle} onChange={(e) => setRTitle(e.target.value)} /></div>
            <div className="field"><label htmlFor="r-summary">خلاصه</label>
              <input id="r-summary" value={rSummary} onChange={(e) => setRSummary(e.target.value)} /></div>
          </div>
          <div className="field" style={{ marginBlockStart: 12 }}>
            <label>متن گزارش</label>
            <RichTextEditor value={rBody} onChange={setRBody} label="متن گزارش" />
          </div>
          <button className="btn" type="submit" style={{ marginBlockStart: 12 }}>ساخت گزارش (پیش‌نویس)</button>
        </form>
        <p className="small">گزارش پس از ارسال برای تأیید، باید توسط شخص دیگری تأیید و سپس منتشر شود؛ تا انتشار روی سایت عمومی دیده نمی‌شود.</p>
        {reports.length === 0 ? <p className="small">گزارشی ثبت نشده است.</p> : (
          <table className="data">
            <thead><tr><th>شناسه</th><th>وضعیت</th><th>عملیات</th></tr></thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <td dir="ltr">{r.id.slice(0, 8)}…</td>
                  <td><span className="badge">{STATUS_FA[r.status] ?? r.status}</span>{r.approvedById ? <span className="small"> تأییدشده</span> : null}</td>
                  <td>
                    <div className="row-actions">
                      {(r.status === "draft" || r.status === "rejected") ? (
                        <button type="button" className="btn secondary" onClick={() => void act(async () => { await apiFetch(`/api/v1/admin/public-reports/${r.id}/submit`, { method: "POST", body: {} }); }, "برای تأیید ارسال شد.")}>ارسال برای تأیید</button>
                      ) : null}
                      {r.status === "pending_approval" ? (
                        <>
                          <button type="button" className="btn" onClick={() => void act(async () => { await apiFetch(`/api/v1/admin/public-reports/${r.id}/approve`, { method: "POST", body: {} }); }, "گزارش تأیید شد؛ اکنون می‌توانید منتشر کنید.")}>تأیید</button>
                          <button type="button" className="btn ghost" onClick={() => void act(async () => { await apiFetch(`/api/v1/admin/public-reports/${r.id}/reject`, { method: "POST", body: {} }); }, "گزارش رد شد.")}>رد</button>
                        </>
                      ) : null}
                      {r.status === "pending_approval" && r.approvedById ? (
                        <button type="button" className="btn" onClick={() => void act(async () => { await apiFetch(`/api/v1/admin/public-reports/${r.id}/publish`, { method: "POST", body: {} }); }, "گزارش منتشر شد.")}>انتشار</button>
                      ) : null}
                      {r.status === "published" ? (
                        <button type="button" className="btn ghost" onClick={() => void act(async () => { await apiFetch(`/api/v1/admin/public-reports/${r.id}/unpublish`, { method: "POST", body: {} }); })}>لغو انتشار</button>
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
