"use client";

/**
 * Admin shell navigation (Persian, RTL via root layout).
 * Links appear only for sections that exist; the API enforces real
 * permissions server-side regardless of what is shown here.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const LINKS: Array<{ href: string; label: string }> = [
  { href: "/admin", label: "داشبورد" },
  { href: "/admin/campaigns", label: "پویش‌ها" },
  { href: "/admin/finance", label: "امور مالی" },
  { href: "/admin/cms", label: "محتوا و اخبار" },
  { href: "/admin/media", label: "کتابخانه رسانه" },
  { href: "/admin/users", label: "کاربران و مجوزها" },
  { href: "/admin/settings", label: "تنظیمات" },
  { href: "/admin/audit", label: "گزارش حسابرسی" },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/admin/login") return <>{children}</>;

  return (
    <div>
      <header className="admin-nav">
        <strong>میان‌دار خدمت</strong>
        <nav aria-label="مدیریت">
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={pathname === l.href ? "page" : undefined}
              className={pathname === l.href ? "active" : undefined}
            >
              {l.label}
            </Link>
          ))}
        </nav>
      </header>
      {children}
    </div>
  );
}
