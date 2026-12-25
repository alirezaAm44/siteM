"use client";

/**
 * Horizontal campaign rail (UI refinement):
 * - Desktop: up to four cards fit; extra cards scroll horizontally
 *   with round edge arrows and position dots beneath the rail.
 * - Mobile: pure touch swipe with scroll-snap; card basis (~84%)
 *   shows a peek of the next card. Arrows/dots are desktop-only.
 * RTL scroll direction is handled via the computed direction.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

export default function CampaignRail({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(1);

  const measure = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const step = el.clientWidth * 0.9 || 1;
    setPages(Math.max(1, Math.ceil(max / step) + 1));
  }, []);

  useEffect(() => {
    measure();
    const onResize = () => measure();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [measure]);

  const onScroll = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    if (max <= 0) {
      setPage(0);
      return;
    }
    const dir = getComputedStyle(el).direction;
    const scrolled = dir === "rtl" ? Math.abs(el.scrollLeft) : el.scrollLeft;
    const step = el.clientWidth * 0.9 || 1;
    setPage(Math.min(pages - 1, Math.round(scrolled / step)));
  }, [pages]);

  const scrollByCard = useCallback((dirSign: 1 | -1) => {
    const el = trackRef.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>("article, .campaign-card");
    const w = card ? card.offsetWidth + 18 : el.clientWidth * 0.8;
    const rtl = getComputedStyle(el).direction === "rtl";
    el.scrollBy({ left: (rtl ? -1 : 1) * dirSign * w, behavior: "smooth" });
  }, []);

  return (
    <div className="campaign-rail" aria-label={label}>
      <div
        ref={trackRef}
        className="campaign-track"
        onScroll={onScroll}
        tabIndex={0}
        role="region"
        aria-label={label}
      >
        {children}
      </div>
      {pages > 1 ? (
        <>
          <button
            type="button"
            className="rail-arrow rail-prev"
            aria-label="›"
            onClick={() => scrollByCard(-1)}
          >
            ›
          </button>
          <button
            type="button"
            className="rail-arrow rail-next"
            aria-label="‹"
            onClick={() => scrollByCard(1)}
          >
            ‹
          </button>
        </>
      ) : null}
      {pages > 1 ? (
        <div className="rail-dots" aria-hidden="true">
          {Array.from({ length: pages }, (_, i) => (
            <span key={i} className={i === page ? "rail-dot rail-dot-active" : "rail-dot"} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
