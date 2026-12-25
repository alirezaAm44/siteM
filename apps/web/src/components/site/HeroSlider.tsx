"use client";

/**
 * Homepage hero per the supplied design: 460px full-width photo with a
 * dark-green gradient (90deg, anchored left), content block at the
 * inline-end side (h2 title, h3 soft-green subtitle, summary, outlined
 * pill button), round edge arrows on desktop. On mobile the hero is
 * 390px with a vertical gradient and centred text; arrows are hidden
 * and touch swipe drives the slides. Autoplay pauses on hover/focus
 * and respects prefers-reduced-motion. Missing imagery degrades to
 * the deep-green composition — never a broken-image glyph.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Locale } from "@miandar/shared";
import type { PublicSliderItem } from "../../lib/server-api";
import MediaImage from "./MediaImage";

export default function HeroSlider({
  items,
  locale,
  subtitle,
  viewAllLabel,
  prevLabel = "‹",
  nextLabel = "›",
}: {
  items: PublicSliderItem[];
  locale: Locale;
  subtitle?: string | null;
  viewAllLabel: string;
  prevLabel?: string;
  nextLabel?: string;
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
      className="hero"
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
        // Physical swipe: left = next slide, right = previous.
        if (dx < 0) go(index + 1);
        else go(index - 1);
      }}
    >
      {current.featuredMediaId ? (
        <MediaImage mediaId={current.featuredMediaId} variant="hero" alt="" className="hero-img" />
      ) : (
        <div className="hero-img hero-placeholder" aria-hidden="true" />
      )}
      <div className="hero-shade" aria-hidden="true" />
      <div className="hero-content" key={current.id}>
        <h2>{current.title}</h2>
        {subtitle ? <h3>{subtitle}</h3> : null}
        {current.summary ? <p>{current.summary}</p> : null}
        <Link className="btn-hero-outline" href={`/${locale}/news/${current.newsSlug}`}>
          {viewAllLabel}
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" className="btn-chevron">
            <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
      </div>
      {items.length > 1 ? (
        <>
          <button
            type="button"
            className="hero-arrow hero-prev"
            aria-label={prevLabel}
            onClick={() => go(index - 1)}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            className="hero-arrow hero-next"
            aria-label={nextLabel}
            onClick={() => go(index + 1)}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </>
      ) : null}
    </section>
  );
}
