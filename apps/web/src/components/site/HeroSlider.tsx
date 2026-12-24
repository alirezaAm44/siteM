"use client";

/**
 * Homepage hero slider (Phase 6): autoplays, pauses on hover/focus and
 * for prefers-reduced-motion; prev/next arrows + dots; slides link to
 * their news article. Images are the article's featured media.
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
    >
      <div className="hero-slide" key={current.id}>
        {current.featuredMediaId ? (
          <MediaImage mediaId={current.featuredMediaId} variant="hero" alt={current.title} className="hero-img" />
        ) : (
          <div className="hero-img hero-placeholder" aria-hidden="true" />
        )}
        <div className="hero-overlay">
          <h2 className="hero-title">{current.title}</h2>
          {current.summary ? <p className="hero-summary">{current.summary}</p> : null}
          <Link className="btn-outline-light" href={`/${locale}/news/${current.newsSlug}`}>
            {viewAllLabel} ←
          </Link>
        </div>
      </div>
      {items.length > 1 ? (
        <>
          <button type="button" className="hero-arrow hero-prev" aria-label="‹" onClick={() => go(index - 1)}>‹</button>
          <button type="button" className="hero-arrow hero-next" aria-label="›" onClick={() => go(index + 1)}>›</button>
          <div className="hero-dots" role="tablist" aria-label="slides">
            {items.map((it, i) => (
              <button
                key={it.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={it.title}
                className={i === index ? "dot dot-active" : "dot"}
                onClick={() => go(i)}
              />
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
