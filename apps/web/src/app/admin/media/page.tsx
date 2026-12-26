"use client";

/**
 * Media library (Phase 5): upload public/private files, list assets,
 * delete unreferenced assets. Public images are served from web-safe
 * re-encoded variants; private files are never web-served (finance
 * document downloads are the only path, Phase 4).
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError } from "../../../lib/api";

interface MediaAsset {
  id: string; mime: string; storageClass: string; width: number | null; height: number | null;
  sizeBytes: number; checksumSha256: string; altText: string | null; createdAt: string;
}

const KIND_FA: Record<string, string> = { public: "عمومی", private: "خصوصی" };

export default function AdminMediaPage() {
  const router = useRouter();
  const [items, setItems] = useState<MediaAsset[]>([]);
  const [filter, setFilter] = useState("public");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [storageClass, setStorageClass] = useState("public");
  const [alt, setAlt] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ items: MediaAsset[] }>(
        `/api/v1/admin/media?storageClass=${filter}&limit=100`,
      );
      setItems(res.items);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) router.replace("/admin/login");
      else setError(err instanceof ApiClientError ? err.message : "خطا در بارگذاری رسانه‌ها");
    } finally { setLoaded(true); }
  }, [filter, router]);

  useEffect(() => { void load(); }, [load]);

  async function upload(e: FormEvent) {
    e.preventDefault();
    setError(null); setNotice(null);
    if (!file) { setError("فایلی انتخاب کنید."); return; }
    try {
      // CSRF cookie is attached by apiFetch (same-origin client).
      const form = new FormData();
      form.append("file", file);
      form.append("storageClass", storageClass);
      if (alt.trim()) form.append("altText", alt.trim());
      await apiFetch("/api/v1/admin/media", { method: "POST", body: form, rawFormData: true });
      setFile(null); setAlt("");
      setNotice("فایل بارگذاری شد.");
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "خطا در بارگذاری فایل");
    }
  }

  async function remove(id: string) {
    setError(null); setNotice(null);
    try {
      await apiFetch(`/api/v1/admin/media/${id}`, { method: "DELETE" });
      setNotice("رسانه حذف شد.");
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "خطا در حذف رسانه");
    }
  }

  if (!loaded) return <main className="admin-shell">در حال بارگذاری…</main>;

  return (
    <main className="admin-shell">
      <h1>کتابخانه رسانه</h1>
      <p className="small">فقط PDF و تصاویر واقعی (با بررسی سربرگ فایل) پذیرفته می‌شوند؛ حداکثر ۱۰ مگابایت. فایل‌های عمومی پس از حذف فراداده (EXIF) با اندازه‌های کوچک/متوسط/بزرگ ذخیره می‌شوند. فایل‌های خصوصی هرگز روی وب در دسترس نیستند.</p>
      {error ? <div className="error-box" role="alert">{error}</div> : null}
      {notice ? <div className="ok-box" role="status">{notice}</div> : null}

      <section className="admin-card">
        <h2>بارگذاری فایل</h2>
        <form onSubmit={upload} className="form-grid">
          <div className="field"><label htmlFor="m-file">فایل</label>
            <input id="m-file" type="file" accept="image/*,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></div>
          <div className="field"><label htmlFor="m-class">دسته ذخیره</label>
            <select id="m-class" value={storageClass} onChange={(e) => setStorageClass(e.target.value)}>
              <option value="public">عمومی (قابل نمایش روی سایت)</option>
              <option value="private">خصوصی (فقط اسناد مالی)</option>
            </select></div>
          <div className="field"><label htmlFor="m-alt">متن جایگزین تصویر</label>
            <input id="m-alt" value={alt} onChange={(e) => setAlt(e.target.value)} /></div>
          <div className="field" style={{ justifyContent: "flex-end" }}><button className="btn" type="submit">بارگذاری</button></div>
        </form>
      </section>

      <section className="admin-card">
        <div className="row-actions" style={{ marginBlockEnd: 12 }}>
          <button type="button" className={filter === "public" ? "btn" : "btn ghost"} onClick={() => setFilter("public")}>عمومی</button>
          <button type="button" className={filter === "private" ? "btn" : "btn ghost"} onClick={() => setFilter("private")}>خصوصی</button>
        </div>
        {items.length === 0 ? <p className="small">فایلی در این دسته نیست.</p> : (
          <table className="data">
            <thead><tr><th>پیش‌نمایش</th><th>نوع</th><th>ابعاد</th><th>حجم</th><th>دسته</th><th /></tr></thead>
            <tbody>
              {items.map((m) => (
                <tr key={m.id}>
                  <td>
                    {m.mime.startsWith("image/") && m.storageClass === "public" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="media-thumb" src={`/api/v1/public/media/${m.id}/thumb`} alt={m.altText ?? ""} />
                    ) : (
                      <span dir="ltr">{m.mime}</span>
                    )}
                  </td>
                  <td dir="ltr">{m.mime}</td>
                  <td dir="ltr">{m.width && m.height ? `${m.width}×${m.height}` : "—"}</td>
                  <td dir="ltr">{(m.sizeBytes / 1024).toFixed(1)} KB</td>
                  <td>{KIND_FA[m.storageClass] ?? m.storageClass}</td>
                  <td>
                    <button type="button" className="btn ghost" onClick={() => void remove(m.id)}>حذف</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="small">رسانه‌ای که در خبر، پویش، گزارش یا سند مالی استفاده شده باشد حذف نمی‌شود (پیام خطای سرور دلیل را نشان می‌دهد). شناسه هر فایل را می‌توانید در فرم‌های محتوا برای تصویر شاخص وارد کنید.</p>
      </section>
    </main>
  );
}
