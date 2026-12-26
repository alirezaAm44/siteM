"use client";

/**
 * Admin finance (Phase 4).
 * Manual donations, expenses with maker-checker approval, per-campaign
 * financial file (balance = confirmed donations − approved expenses),
 * and scoped exports. All enforcement is server-side; API errors
 * (403/404 scope denials) are shown as returned.
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError } from "../../../lib/api";

interface Campaign { id: string; slug: string; status: string }
interface Donation {
  id: string; campaignId: string; campaignSlug?: string; amountMinor: string;
  effectiveAmountMinor?: string; currency: string; donorPhone: string;
  type: string; status: string; settlementStatus: string; source: string; createdAt: string;
}
interface Expense {
  id: string; campaignId: string; amountMinor: string; effectiveAmountMinor?: string;
  category: string; description: string; occurredOn: string; status: string; createdById: string;
}
interface FinancialFile {
  campaign: { slug: string; currency: string };
  totals: { collectedMinor: string; approvedExpensesMinor: string; balanceMinor: string; currency: string };
}

const TYPE_FA: Record<string, string> = {
  online: "آنلاین", bank_transfer: "انتقال بانکی", cash: "نقدی", organisation: "سازمانی", non_cash: "غیرنقدی",
};
const STATUS_FA: Record<string, string> = {
  pending: "در انتظار", confirmed: "تأییدشده", failed: "ناموفق", cancelled: "لغوشده", reversed: "برگشت‌خورده",
  draft: "پیش‌نویس", pending_approval: "در انتظار تأیید", approved: "تأییدشده", rejected: "ردشده",
};

export default function AdminFinancePage() {
  const router = useRouter();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [fileCampaignId, setFileCampaignId] = useState("");
  const [file, setFile] = useState<FinancialFile | null>(null);

  const [dCampaign, setDCampaign] = useState("");
  const [dAmount, setDAmount] = useState("");
  const [dPhone, setDPhone] = useState("");
  const [dType, setDType] = useState("cash");
  const [dRef, setDRef] = useState("");

  const [eCampaign, setECampaign] = useState("");
  const [eAmount, setEAmount] = useState("");
  const [eCategory, setECategory] = useState("");
  const [eDesc, setEDesc] = useState("");
  const [eDate, setEDate] = useState("");

  const [adjDonationId, setAdjDonationId] = useState("");
  const [adjKind, setAdjKind] = useState("reversal");
  const [adjDelta, setAdjDelta] = useState("");
  const [adjReason, setAdjReason] = useState("");

  const load = useCallback(async () => {
    setError(null);
    try {
      const [camps, dons, exps] = await Promise.all([
        apiFetch<{ items: Campaign[] }>("/api/v1/admin/campaigns"),
        apiFetch<{ items: Donation[] }>("/api/v1/admin/donations?limit=50").catch(() => ({ items: [] as Donation[] })),
        apiFetch<{ items: Expense[] }>("/api/v1/admin/expenses?limit=50").catch(() => ({ items: [] as Expense[] })),
      ]);
      setCampaigns(camps.items);
      setDonations(dons.items);
      setExpenses(exps.items);
      if (!dCampaign && camps.items[0]) {
        setDCampaign(camps.items[0].id);
        setECampaign(camps.items[0].id);
        setFileCampaignId(camps.items[0].id);
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) router.replace("/admin/login");
      else setError(err instanceof ApiClientError ? err.message : "خطا در بارگذاری امور مالی");
    } finally {
      setLoaded(true);
    }
  }, [router, dCampaign]);

  useEffect(() => { void load(); }, [load]);

  async function submitDonation(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/admin/donations/manual", {
        method: "POST",
        body: {
          campaignId: dCampaign, amountMinor: String(Math.floor(Number(dAmount) || 0)),
          donorPhone: dPhone, type: dType, paymentReference: dRef || null,
        },
      });
      setDAmount(""); setDPhone(""); setDRef("");
      await load();
    } catch (err) { setError(err instanceof ApiClientError ? err.message : "خطا در ثبت کمک"); }
  }

  async function submitExpense(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/admin/expenses", {
        method: "POST",
        body: {
          campaignId: eCampaign, amountMinor: String(Math.floor(Number(eAmount) || 0)),
          category: eCategory, description: eDesc, occurredOn: eDate,
        },
      });
      setEAmount(""); setECategory(""); setEDesc(""); setEDate("");
      await load();
    } catch (err) { setError(err instanceof ApiClientError ? err.message : "خطا در ثبت هزینه"); }
  }

  async function expenseAction(id: string, action: "submit" | "approve" | "reject") {
    try {
      await apiFetch(`/api/v1/admin/expenses/${id}/${action}`, { method: "POST", body: {} });
      await load();
    } catch (err) { setError(err instanceof ApiClientError ? err.message : "خطا"); }
  }

  async function submitAdjustment(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/api/v1/admin/donations/${adjDonationId}/adjustments`, {
        method: "POST",
        body: {
          kind: adjKind, reason: adjReason,
          ...(adjKind === "adjustment" ? { deltaMinor: adjDelta } : {}),
        },
      });
      setAdjDelta(""); setAdjReason("");
      await load();
    } catch (err) { setError(err instanceof ApiClientError ? err.message : "خطا در ثبت اصلاحیه"); }
  }

  async function loadFile() {
    setError(null); setFile(null);
    try {
      const f = await apiFetch<FinancialFile>(`/api/v1/admin/campaigns/${fileCampaignId}/financial-file`);
      setFile(f);
    } catch (err) { setError(err instanceof ApiClientError ? err.message : "خطا در دریافت پرونده مالی"); }
  }

  const fmt = (minor: string) => Number(minor).toLocaleString("fa-IR");

  if (!loaded) return <main className="admin-shell">در حال بارگذاری…</main>;

  return (
    <main className="admin-shell">
      <h1>امور مالی</h1>
      <p className="small">مبالغ به ریال وارد می‌شوند. سوابق مالی حذف یا ویرایش نمی‌شوند؛ اصلاح فقط با سند اصلاحیه (برگشت/تعدیل) ثبت می‌شود.</p>
      {error ? <div className="error-box" role="alert">{error}</div> : null}

      <section className="admin-card">
        <h2>ثبت کمک دستی</h2>
        <form onSubmit={submitDonation} className="form-grid">
          <div className="field"><label htmlFor="d-camp">پویش</label>
            <select id="d-camp" required value={dCampaign} onChange={(e) => setDCampaign(e.target.value)}>
              <option value="">انتخاب کنید…</option>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.slug}</option>)}
            </select></div>
          <div className="field"><label htmlFor="d-amt">مبلغ (ریال)</label>
            <input id="d-amt" dir="ltr" inputMode="numeric" required value={dAmount} onChange={(e) => setDAmount(e.target.value)} /></div>
          <div className="field"><label htmlFor="d-phone">تلفن همراه اهداکننده</label>
            <input id="d-phone" dir="ltr" inputMode="tel" required value={dPhone} onChange={(e) => setDPhone(e.target.value)} placeholder="09123456789" /></div>
          <div className="field"><label htmlFor="d-type">نوع کمک</label>
            <select id="d-type" value={dType} onChange={(e) => setDType(e.target.value)}>
              {Object.entries(TYPE_FA).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select></div>
          <div className="field"><label htmlFor="d-ref">مرجع پرداخت / رسید</label>
            <input id="d-ref" dir="ltr" value={dRef} onChange={(e) => setDRef(e.target.value)} /></div>
          <div className="field" style={{ justifyContent: "flex-end" }}><button className="btn" type="submit">ثبت کمک تأییدشده</button></div>
        </form>
      </section>

      <section className="admin-card">
        <h2>کمک‌های ثبت‌شده</h2>
        <div className="row-actions" style={{ marginBlockEnd: 12 }}>
          <a className="btn ghost" href="/api/v1/admin/exports/donations.csv">خروجی CSV</a>
          <a className="btn ghost" href="/api/v1/admin/exports/donations.xlsx">خروجی Excel</a>
          {fileCampaignId ? (
            <a className="btn ghost" href={`/api/v1/admin/exports/campaign/${fileCampaignId}.pdf`}>گزارش PDF پویش</a>
          ) : null}
        </div>
        {donations.length === 0 ? <p className="small">کمکی در محدوده مجوز شما نیست.</p> : (
          <table className="data">
            <thead><tr><th>پویش</th><th>مبلغ مؤثر (ریال)</th><th>تلفن</th><th>نوع</th><th>وضعیت</th><th>منبع</th></tr></thead>
            <tbody>
              {donations.map((d) => (
                <tr key={d.id}>
                  <td dir="ltr">{d.campaignSlug ?? d.campaignId.slice(0, 8)}</td>
                  <td>{fmt(d.effectiveAmountMinor ?? d.amountMinor)}</td>
                  <td dir="ltr">{d.donorPhone}</td>
                  <td>{TYPE_FA[d.type] ?? d.type}</td>
                  <td>{STATUS_FA[d.status] ?? d.status}</td>
                  <td>{d.source === "manual" ? "ثبت دستی" : "وب‌سایت"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h3 style={{ marginBlockStart: 24 }}>سند اصلاحیه روی کمک</h3>
        <form onSubmit={submitAdjustment} className="form-grid">
          <div className="field"><label htmlFor="adj-id">کمک</label>
            <select id="adj-id" required value={adjDonationId} onChange={(e) => setAdjDonationId(e.target.value)}>
              <option value="">انتخاب کنید…</option>
              {donations.map((d) => <option key={d.id} value={d.id}>{d.campaignSlug} — {fmt(d.effectiveAmountMinor ?? d.amountMinor)} ریال — {STATUS_FA[d.status] ?? d.status}</option>)}
            </select></div>
          <div className="field"><label htmlFor="adj-kind">نوع اصلاح</label>
            <select id="adj-kind" value={adjKind} onChange={(e) => setAdjKind(e.target.value)}>
              <option value="reversal">برگشت کامل</option>
              <option value="adjustment">تعدیل مبلغ</option>
            </select></div>
          {adjKind === "adjustment" ? (
            <div className="field"><label htmlFor="adj-delta">مبلغ تعدیل (ریال، منفی یا مثبت)</label>
              <input id="adj-delta" dir="ltr" inputMode="numeric" required value={adjDelta} onChange={(e) => setAdjDelta(e.target.value)} placeholder="-20000" /></div>
          ) : null}
          <div className="field"><label htmlFor="adj-reason">دلیل (الزامی)</label>
            <input id="adj-reason" required value={adjReason} onChange={(e) => setAdjReason(e.target.value)} /></div>
          <div className="field" style={{ justifyContent: "flex-end" }}><button className="btn secondary" type="submit">ثبت اصلاحیه</button></div>
        </form>
      </section>

      <section className="admin-card">
        <h2>هزینه‌ها</h2>
        <form onSubmit={submitExpense} className="form-grid">
          <div className="field"><label htmlFor="e-camp">پویش</label>
            <select id="e-camp" required value={eCampaign} onChange={(e) => setECampaign(e.target.value)}>
              <option value="">انتخاب کنید…</option>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.slug}</option>)}
            </select></div>
          <div className="field"><label htmlFor="e-amt">مبلغ (ریال)</label>
            <input id="e-amt" dir="ltr" inputMode="numeric" required value={eAmount} onChange={(e) => setEAmount(e.target.value)} /></div>
          <div className="field"><label htmlFor="e-cat">دسته هزینه</label>
            <input id="e-cat" required value={eCategory} onChange={(e) => setECategory(e.target.value)} placeholder="حمل‌ونقل" /></div>
          <div className="field"><label htmlFor="e-date">تاریخ وقوع</label>
            <input id="e-date" type="date" dir="ltr" required value={eDate} onChange={(e) => setEDate(e.target.value)} /></div>
          <div className="field"><label htmlFor="e-desc">شرح</label>
            <input id="e-desc" required value={eDesc} onChange={(e) => setEDesc(e.target.value)} /></div>
          <div className="field" style={{ justifyContent: "flex-end" }}><button className="btn" type="submit">ثبت هزینه (پیش‌نویس)</button></div>
        </form>

        {expenses.length === 0 ? <p className="small">هزینه‌ای در محدوده مجوز شما نیست.</p> : (
          <table className="data">
            <thead><tr><th>شرح</th><th>مبلغ مؤثر (ریال)</th><th>وضعیت</th><th /></tr></thead>
            <tbody>
              {expenses.map((e) => (
                <tr key={e.id}>
                  <td>{e.description} <span className="small">({e.category})</span></td>
                  <td>{fmt(e.effectiveAmountMinor ?? e.amountMinor)}</td>
                  <td>{STATUS_FA[e.status] ?? e.status}</td>
                  <td>
                    <div className="row-actions">
                      {e.status === "draft" || e.status === "rejected" ? (
                        <button type="button" className="btn secondary" onClick={() => void expenseAction(e.id, "submit")}>ارسال برای تأیید</button>
                      ) : null}
                      {e.status === "pending_approval" ? (
                        <>
                          <button type="button" className="btn" onClick={() => void expenseAction(e.id, "approve")}>تأیید</button>
                          <button type="button" className="btn ghost" onClick={() => void expenseAction(e.id, "reject")}>رد</button>
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="small">تأییدکننده نمی‌تواند سازنده همان هزینه باشد (تفکیک سازنده/تأییدکننده در سرور اعمال می‌شود).</p>
      </section>

      <section className="admin-card">
        <h2>پرونده مالی پویش</h2>
        <div className="form-grid">
          <div className="field"><label htmlFor="f-camp">پویش</label>
            <select id="f-camp" value={fileCampaignId} onChange={(e) => setFileCampaignId(e.target.value)}>
              <option value="">انتخاب کنید…</option>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.slug}</option>)}
            </select></div>
          <div className="field" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="btn secondary" disabled={!fileCampaignId} onClick={() => void loadFile()}>مشاهده پرونده مالی</button>
          </div>
        </div>
        {file ? (
          <div className="stats-grid" style={{ marginBlockStart: 16 }}>
            <div className="stat"><span className="num">{fmt(file.totals.collectedMinor)}</span><span className="lbl">جمع کمک‌های تأییدشده ({file.totals.currency})</span></div>
            <div className="stat"><span className="num">{fmt(file.totals.approvedExpensesMinor)}</span><span className="lbl">هزینه‌های تأییدشده</span></div>
            <div className="stat"><span className="num">{fmt(file.totals.balanceMinor)}</span><span className="lbl">مانده پویش</span></div>
          </div>
        ) : null}
      </section>
    </main>
  );
}
