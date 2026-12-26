import { and, eq, lte } from "drizzle-orm";
import type { Database } from "../db/client.js";
import { newsArticles, pages } from "../db/schema/cms.js";
import { writeAudit } from "./audit.js";

/**
 * Scheduled publishing promoter (Phase 5).
 * Polls for due `scheduled` news/pages and flips them to `published` in a
 * guarded update (status check in WHERE makes concurrent runs idempotent).
 * Started by the API server process only (see server.ts start()); the
 * function itself is exported for direct testing.
 */
export async function promoteScheduled(db: Database): Promise<{
  news: number;
  pages: number;
}> {
  const now = new Date();
  let news = 0;
  let pageCount = 0;

  const dueNews = await db.select({ id: newsArticles.id }).from(newsArticles)
    .where(and(eq(newsArticles.status, "scheduled"), lte(newsArticles.publishedAt, now)));
  for (const n of dueNews) {
    const updated = await db.update(newsArticles)
      .set({ status: "published" })
      .where(and(eq(newsArticles.id, n.id), eq(newsArticles.status, "scheduled")))
      .returning({ id: newsArticles.id });
    if (updated.length > 0) {
      news += 1;
      await writeAudit(db, {
        action: "news.schedule_publish",
        resource: "news",
        resourceId: n.id,
      }).catch(() => undefined);
    }
  }

  const duePages = await db.select({ id: pages.id }).from(pages)
    .where(and(eq(pages.status, "scheduled"), lte(pages.publishedAt, now)));
  for (const pg of duePages) {
    const updated = await db.update(pages)
      .set({ status: "published" })
      .where(and(eq(pages.id, pg.id), eq(pages.status, "scheduled")))
      .returning({ id: pages.id });
    if (updated.length > 0) {
      pageCount += 1;
      await writeAudit(db, {
        action: "pages.schedule_publish",
        resource: "pages",
        resourceId: pg.id,
      }).catch(() => undefined);
    }
  }

  return { news, pages: pageCount };
}

export function startScheduler(
  db: Database,
  log: (msg: string, meta?: Record<string, unknown>) => void,
  intervalMs = 30_000,
): () => void {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const r = await promoteScheduled(db);
      if (r.news > 0 || r.pages > 0) log("scheduled content published", { ...r });
    } catch (err) {
      log("scheduler tick failed", { error: err instanceof Error ? err.message : "unknown" });
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void tick(), intervalMs);
  timer.unref?.();
  void tick();
  return () => clearInterval(timer);
}
