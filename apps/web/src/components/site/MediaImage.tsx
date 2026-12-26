"use client";

/**
 * Public media image with variant fallback: card → thumb → original.
 * (Small sources legitimately have no card/hero variant — the API
 * never upscales — so a missing variant falls through instead of
 * breaking the layout.)
 */
import { useState } from "react";
import { mediaUrl } from "../../lib/format";

type Variant = "card" | "thumb" | "hero" | "original";
const CHAINS: Record<Variant, Variant[]> = {
  hero: ["hero", "card", "thumb", "original"],
  card: ["card", "thumb", "original"],
  thumb: ["thumb", "original"],
  original: ["original"],
};

export default function MediaImage({
  mediaId,
  variant = "card",
  alt,
  className,
}: {
  mediaId: string;
  variant?: Variant;
  alt: string;
  className?: string;
}) {
  const chain = CHAINS[variant];
  const [idx, setIdx] = useState(0);
  const v = chain[Math.min(idx, chain.length - 1)]!;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={mediaUrl(mediaId, v)}
      alt={alt}
      className={className}
      loading="lazy"
      onError={() => setIdx((i) => Math.min(i + 1, chain.length - 1))}
    />
  );
}
