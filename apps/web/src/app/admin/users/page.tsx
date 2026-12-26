"use client";

/**
 * User & permission administration (Phase 5 UI for the Phase-2 engine).
 * Grants are resource × action × scope (global / category / series /
 * campaign(s)); the server rejects any grant beyond the actor's own
 * authority, and errors are shown verbatim. There are deliberately no
 * fixed "roles" — each user carries explicit grant rows.
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError } from "../../../lib/api";

interface UserRow {
  id: string; email: string; displayName: string; isSuperAdmin: boolean; isActive: boolean;
  mfaEnabled?: boolean;
}
interface Grant {
  resource: string; action: string; scopeType: string; scopeId?: string | null;
}
interface Catalogue { resources: string[]; actions: string[] }
interface Campaign { id: string; slug: string }

const SCOPE_FA: Record<string, string> = {
  global: "سراسری", category: "دسته", series: "زنجیره", campaign: "پویش مشخص",
};

interface GrantRow extends Grant { key: number }

export default function AdminUsersPage() {
  const router = useRouter();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [catalogue, setCatalogue] = useState<Catalogue>({ resources: [], actions: [] });
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [selectedGrants, setSelectedGrants] = useState<Grant[]>([]);
  const [draftGrants, setDraftGrants] = useState<GrantRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [superAdmin, setSuperAdmin] = useState(false);

  const handleErr = useCallback((err: unknown, fallback: string) => {
    if (err instanceof ApiClientError && err.status === 401) { router.replace("/admin/login"); return; }
    setError(err instanceof ApiClientError ? err.message : fallback);
  }, [router]);

  const load = useCallback(async () => {
    try {
      const [u, cat, camps] = await Promise.all([
        apiFetch<{ items: UserRow[] }>("/api/v1/admin/users"),
        apiFetch<Catalogue>("/api/v1/permissions/catalogue"),
        apiFetch<{ items: Campaign[] }>("/api/v1/admin/campaigns").catch(() => ({ items: [] as Campaign[] })),
      ]);
      setUsers(u.items); setCatalogue(cat); setCampaigns(camps.items);
    } catch (err) { handleErr(err, "خطا در بارگذاری کاربران"); }
    finally { setLoaded(true); }
  }, [handleErr]);

  useEffect(() => { void load(); }, [load]);

  async function selectUser(id: string) {
    setSelectedId(id); setError(null); setNotice(null);
    try {
      const detail = await apiFetch<UserRow & { grants: Grant[] }>(`/api/v1/admin/users/${id}`);
      setSelectedGrants(detail.grants);
      setDraftGrants(detail.grants.map((g, i) => ({ ...g, key: i + 1 })));
    } catch (err) { handleErr(err, "خطا در دریافت مجوزهای کاربر"); }
  }

  async function createUser(e: FormEvent) {
    e.preventDefault();
    setError(null); setNotice(null);
    try {
      await apiFetch("/api/v1/admin/users", {
        method: "POST",
        body: { email, displayName: name, password, isSuperAdmin: superAdmin },
      });
      setEmail(""); setName(""); setPassword(""); setSuperAdmin(false);
      setNotice("کاربر ساخته شد. اکنون مجوزهای او را از فهرست انتخاب کنید.");
      await load();
    } catch (err) { handleErr(err, "خطا در ساخت کاربر"); }
  }

  function addGrantRow() {
    setDraftGrants((rows) => [
      ...rows,
      { key: Date.now() + rows.length, resource: catalogue.resources[0] ?? "campaigns", action: "read", scopeType: "global", scopeId: null },
    ]);
  }

  function patchGrant(key: number, patch: Partial<GrantRow>) {
    setDraftGrants((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  async function saveGrants(e: FormEvent) {
    e.preventDefault();
    setError(null); setNotice(null);
    if (!selectedId) { setError("ابتدا کاربر را انتخاب کنید."); return; }
    const grants = draftGrants.map(({ resource, action, scopeType, scopeId }) => ({
      resource, action, scopeType, scopeId: scopeType === "global" ? null : (scopeId ?? null),
    }));
    try {
      await apiFetch(`/api/v1/admin/users/${selectedId}/grants`, { method: "PUT", body: { grants } });
      setNotice("مجوزهای کاربر ذخیره شد.");
      await selectUser(selectedId);
    } catch (err) { handleErr(err, "خطا در ذخیره مجوزها"); }
  }

  async function toggleActive(user: UserRow) {
    setError(null); setNotice(null);
    try {
      await apiFetch(`/api/v1/admin/users/${user.id}`, {
        method: "PATCH",
        body: { isActive: !user.isActive },
      });
      await load();
      if (selectedId === user.id) await selectUser(user.id);
    } catch (err) { handleErr(err, "خطا در تغییر وضعیت کاربر"); }
  }

  if (!loaded) return <main className="admin-shell">در حال بارگذاری…</main>;

  return (
    <main className="admin-shell">
      <h1>کاربران و مجوزها</h1>
      <p className="small">نقش‌های ثابت وجود ندارد؛ هر کاربر مجموعه‌ای از مجوزهای «منبع × عمل × محدوده» دارد. محدوده می‌تواند سراسری، یک دسته، یک زنجیره یا یک/چند پویش مشخص باشد. شما نمی‌توانید مجوزی فراتر از اختیار خودتان اعطا کنید (سرور بررسی می‌کند).</p>
      {error ? <div className="error-box" role="alert">{error}</div> : null}
      {notice ? <div className="ok-box" role="status">{notice}</div> : null}

      <section className="admin-card">
        <h2>کاربر جدید</h2>
        <form onSubmit={createUser} className="form-grid">
          <div className="field"><label htmlFor="u-email">ایمیل</label>
            <input id="u-email" type="email" dir="ltr" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="field"><label htmlFor="u-name">نام نمایشی</label>
            <input id="u-name" required value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="field"><label htmlFor="u-pass">گذرواژه (حداقل ۱۲ نویسه)</label>
            <input id="u-pass" type="password" dir="ltr" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          <div className="field"><label htmlFor="u-super">
            <input id="u-super" type="checkbox" checked={superAdmin} onChange={(e) => setSuperAdmin(e.target.checked)} /> ابر مدیر (دسترسی کامل)</label></div>
          <div className="field" style={{ justifyContent: "flex-end" }}><button className="btn" type="submit">ساخت کاربر</button></div>
        </form>
      </section>

      <section className="admin-card">
        <h2>کاربران</h2>
        {users.length === 0 ? <p className="small">کاربری نیست.</p> : (
          <table className="data">
            <thead><tr><th>ایمیل</th><th>نام</th><th>دسترسی</th><th>وضعیت</th><th /></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={u.id === selectedId ? "row-selected" : undefined}>
                  <td dir="ltr">{u.email}</td>
                  <td>{u.displayName}</td>
                  <td>{u.isSuperAdmin ? "ابر مدیر" : "مجوزهای مشخص"}</td>
                  <td>{u.isActive ? "فعال" : "غیرفعال"}</td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="btn secondary" onClick={() => void selectUser(u.id)}>مجوزها</button>
                      <button type="button" className="btn ghost" onClick={() => void toggleActive(u)}>{u.isActive ? "غیرفعال‌کردن" : "فعال‌کردن"}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {selectedId ? (
        <section className="admin-card">
          <h2>مجوزهای کاربر انتخاب‌شده</h2>
          {selectedGrants.length === 0 ? <p className="small">این کاربر هنوز مجوزی ندارد (دسترسی ندارد مگر ابر مدیر باشد).</p> : null}
          <form onSubmit={saveGrants}>
            {draftGrants.map((g) => (
              <div className="form-grid" key={g.key} style={{ marginBlockEnd: 8 }}>
                <div className="field"><label>منبع</label>
                  <select dir="ltr" value={g.resource} onChange={(e) => patchGrant(g.key, { resource: e.target.value })}>
                    {catalogue.resources.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select></div>
                <div className="field"><label>عمل</label>
                  <select dir="ltr" value={g.action} onChange={(e) => patchGrant(g.key, { action: e.target.value })}>
                    {catalogue.actions.map((a) => <option key={a} value={a}>{a}</option>)}
                  </select></div>
                <div className="field"><label>محدوده</label>
                  <select value={g.scopeType} onChange={(e) => patchGrant(g.key, { scopeType: e.target.value, scopeId: null })}>
                    {Object.entries(SCOPE_FA).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select></div>
                {g.scopeType === "campaign" ? (
                  <div className="field"><label>پویش</label>
                    <select dir="ltr" value={g.scopeId ?? ""} onChange={(e) => patchGrant(g.key, { scopeId: e.target.value || null })}>
                      <option value="">انتخاب کنید…</option>
                      {campaigns.map((c) => <option key={c.id} value={c.id}>{c.slug}</option>)}
                    </select></div>
                ) : g.scopeType !== "global" ? (
                  <div className="field"><label>شناسه محدوده</label>
                    <input dir="ltr" value={g.scopeId ?? ""} onChange={(e) => patchGrant(g.key, { scopeId: e.target.value || null })} placeholder="شناسه دسته/زنجیره" /></div>
                ) : null}
                <div className="field" style={{ justifyContent: "flex-end" }}>
                  <button type="button" className="btn ghost" onClick={() => setDraftGrants((rows) => rows.filter((r) => r.key !== g.key))}>حذف ردیف</button>
                </div>
              </div>
            ))}
            <div className="row-actions">
              <button type="button" className="btn secondary" onClick={addGrantRow}>افزودن مجوز</button>
              <button className="btn" type="submit">ذخیره مجوزها</button>
            </div>
          </form>
        </section>
      ) : null}
    </main>
  );
}
