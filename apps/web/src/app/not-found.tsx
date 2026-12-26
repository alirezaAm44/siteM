import Link from "next/link";

/** Fallback for routes outside /{locale} (e.g. unknown top-level paths). */
export default function RootNotFound() {
  return (
    <main style={{ padding: "60px 20px", textAlign: "center" }}>
      <h1>صفحه یافت نشد</h1>
      <p>Page not found.</p>
      <p>
        <Link href="/fa">فارسی</Link> · <Link href="/ar">العربية</Link> ·{" "}
        <Link href="/en">English</Link>
      </p>
    </main>
  );
}
