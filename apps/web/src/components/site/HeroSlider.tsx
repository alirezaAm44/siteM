"use client";

/**
 * Homepage hero slider (UI refinement per approved reference):
 * full-bleed media, dark gradient anchored at the inline-start side,
 * right-aligned (RTL) headline block with a red rule and outlined pill
 * button, round edge arrows only. Autoplay pauses on hover/focus and
 * respects prefers-reduced-motion. Missing imagery degrades to the
 * deep-green composition — never a broken-image glyph.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Locale } from "@miandar/shared";
import type { PublicSliderItem } from "../../lib/server-api";
import MediaImage from "./MediaImage";

export default function HeroSlider({
  items,
  locale,
  viewAllLabel,
}: {
  items: PublicSliderItem[];
  locale: Locale;
  viewAllLabel: string;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const touchStartX = useRef<number | null>(null);

  const go = useCallback(
    (next: number) => setIndex(((next % items.length) + items.length) % items.length),
    [items.length],
  );

  useEffect(() => {
    if (items.length < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    timer.current = setInterval(() => setIndex((i) => (i + 1) % items.length), 6000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [items.length, paused]);

  if (items.length === 0) return null;
  const current = items[index]!;

  return (
    <section
      className="hero-slider"
      aria-roledescription="carousel"
      aria-label={current.title}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(dx) < 40) return;
        // Physical swipe: left = next slide, right = previous (both directions).
        if (dx < 0) go(index + 1);
        else go(index - 1);
      }}
    >
      <div className="hero-slide" key={current.id}>
        {current.featuredMediaId ? (
          <MediaImage mediaId={current.featuredMediaId} variant="hero" alt="" className="hero-img" />
        ) : (
          <div className="hero-img hero-placeholder" aria-hidden="true" />
        )}
        <div className="hero-shade" aria-hidden="true" />
        <div className="hero-overlay">
          <h2 className="hero-title">{current.title}</h2>
          <span className="hero-red-rule" aria-hidden="true" />
          {current.summary ? <p className="hero-summary">{current.summary}</p> : null}
          <Link className="btn-outline-light" href={`/${locale}/news/${current.newsSlug}`}>
            {viewAllLabel}
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" className="btn-chevron">
              <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </Link>
        </div>
      </div>
      {items.length > 1 ? (
        <>
          <button type="button" className="hero-arrow hero-prev" aria-label="‹" onClick={() => go(index - 1)}>‹</button>
          <button type="button" className="hero-arrow hero-next" aria-label="›" onClick={() => go(index + 1)}>›</button>
        </>
      ) : null}
    </section>
  );
}
