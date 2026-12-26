/**
 * Server-side client for public CMS/campaign APIs (Phase 6).
 * Uses API_INTERNAL_URL (container-to-container); browsers never see it.
 * Returns status+data instead of throwing so pages can render honest
 * empty states / 404s.
 */

export interface PublicCampaignSummary {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  locale: string;
  categoryId: string;
  seriesId: string | null;
  locationText: string | null;
  featuredMediaId: string | null;
  featuredMediaPath: string | null;
  targetMinor: string;
  currency: string;
  collectedMinor: string;
  progressPercent: number;
  startsAt: string;
  endsAt: string | null;
  status: string;
}

export interface PublicCampaignDetail extends PublicCampaignSummary {
  descriptionHtml: string | null;
  gallery: Array<{ id: string; kind: string; sortOrder: number; mediaId: string; path: string }>;
  seriesStages: Array<PublicCampaignSummary & { publishedReportsCount: number; isCurrent: boolean }>;
  relatedCampaigns: PublicCampaignSummary[];
}

export interface PublicCategory {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  locale: string;
  sortOrder: number;
  previewCampaigns: PublicCampaignSummary[];
}

export interface PublicSliderItem {
  id: string;
  newsSlug: string;
  title: string;
  summary: string | null;
  featuredMediaId: string | null;
  publishedAt: string | null;
}

export interface PublicNewsSummary {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  featuredMediaId: string | null;
  publishedAt: string | null;
  locale: string;
}

export interface PublicNewsDetail extends PublicNewsSummary {
  bodyHtml: string | null;
}

export interface PublicReportSummary {
  id: string;
  campaignId: string | null;
  cardMediaId: string | null;
  title: string;
  summary: string | null;
  publishedAt: string | null;
  locale: string;
}

export interface PublicReportDetail extends PublicReportSummary {
  bodyHtml: string | null;
  campaignSlug: string | null;
}

export interface PublicPageContent {
  id: string;
  slug: string;
  kind: string;
  title: string;
  bodyHtml: string | null;
  locale: string;
  publishedAt: string | null;
}

export interface PublicStats {
  campaignsCount: number;
  collectedMinor: string;
  reportsCount: number;
}

export type PublicSettings = Record<string, unknown>;

export interface FetchResult<T> {
  status: number;
  data: T | null;
}

function apiBase(): string {
  return (process.env.API_INTERNAL_URL ?? "http://127.0.0.1:4000").replace(/\/$/, "");
}

export async function fetchPublic<T>(path: string): Promise<FetchResult<T>> {
  try {
    const res = await fetch(`${apiBase()}${path}`, { cache: "no-store" });
    if (!res.ok) return { status: res.status, data: null };
    return { status: res.status, data: (await res.json()) as T };
  } catch {
    return { status: 0, data: null };
  }
}

export function settingText(settings: PublicSettings | null, key: string): string | null {
  const v = settings?.[key];
  return typeof v === "string" && v.trim() !== "" ? v : null;
}
