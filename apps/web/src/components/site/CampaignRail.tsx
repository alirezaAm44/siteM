"use client";

/**
 * Campaigns track per the supplied design: a five-column grid on desktop
 * (featured intro card + up to four campaign cards), switching to a
 * horizontal scroll-snap flex row at ≤1100px. Position dots appear only
 * while the row actually scrolls.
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
    if (max <= 4) {
      setPages(1);
      setPage(0);
      return;
    }
    const step = el.clientWidth * 0.85 || 1;
    setPages(Math.ceil(max / step) + 1);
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
    const step = el.clientWidth * 0.85 || 1;
    setPage(Math.min(pages - 1, Math.round(scrolled / step)));
  }, [pages]);

  return (
    <div className="campaigns-wrapper" aria-label={label}>
      <div
        ref={trackRef}
        className="campaigns-grid"
        onScroll={onScroll}
        tabIndex={0}
        role="region"
        aria-label={label}
      >
        {children}
      </div>
      {pages > 1 ? (
        <div className="slider-dots" aria-hidden="true">
          {Array.from({ length: pages }, (_, i) => (
            <span key={i} className={i === page ? "dot dot-active" : "dot"} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
