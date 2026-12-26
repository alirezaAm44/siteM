import { and, eq } from "drizzle-orm";
import type { Database } from "../db/client.js";
import { sha256Hex } from "../lib/tokens.js";
import { campaignTranslations, campaigns } from "../db/schema/campaigns.js";
import type { Locale } from "@miandar/shared";

/**
 * Machine-translation provider interface (Phase 3, ADR-0007).
 * No provider is configured in R1 (OQ-03): the default translator reports
 * `configured=false` and translates nothing. A real provider (DeepL/Google/
 * Azure/OpenAI…) plugs in behind this interface without touching callers.
 *
 * INVARIANT: a row with isManualLocked=true is NEVER overwritten by MT.
 * Human edits set the lock (see campaigns routes); only the separate,
 * audited `translations:force_overwrite_manual` action may clear it.
 */

export interface TranslatableContent {
  title: string;
  summary: string | null;
  descriptionHtml: string | null;
}

export interface MachineTranslator {
  readonly configured: boolean;
  translate(
    input: TranslatableContent,
    from: Locale,
    to: Locale,
  ): Promise<TranslatableContent>;
}

export class UnconfiguredTranslator implements MachineTranslator {
  readonly configured = false;
  async translate(): Promise<TranslatableContent> {
    throw new Error("Machine translation provider is not configured");
  }
}

export function sourceHashOf(content: TranslatableContent): string {
  return sha256Hex(
    JSON.stringify([content.title, content.summary ?? "", content.descriptionHtml ?? ""]),
  );
}

export interface AutoTranslateResult {
  providerConfigured: boolean;
  translated: Locale[];
  skippedLocked: Locale[];
  skippedMissingSource: Locale[];
}

/**
 * Translate a campaign's source (`fa`) content into target locales.
 * Locked rows are skipped and reported; stale detection uses sourceHash:
 * if the source changed since a machine translation was made, the row is
 * re-translated (status stays `machine`) unless locked.
 */
export async function autoTranslateCampaign(
  db: Database,
  campaignId: string,
  targetLocales: Locale[],
  translator: MachineTranslator,
): Promise<AutoTranslateResult> {
  const result: AutoTranslateResult = {
    providerConfigured: translator.configured,
    translated: [],
    skippedLocked: [],
    skippedMissingSource: [],
  };
  if (!translator.configured) return result;

  const [campaign] = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(eq(campaigns.id, campaignId))
    .limit(1);
  if (!campaign) return result;

  const [source] = await db
    .select()
    .from(campaignTranslations)
    .where(
      and(
        eq(campaignTranslations.campaignId, campaignId),
        eq(campaignTranslations.locale, "fa"),
      ),
    )
    .limit(1);
  if (!source) {
    result.skippedMissingSource = [...targetLocales];
    return result;
  }

  const sourceContent: TranslatableContent = {
    title: source.title,
    summary: source.summary,
    descriptionHtml: source.descriptionHtml,
  };
  const hash = sourceHashOf(sourceContent);

  for (const locale of targetLocales) {
    if (locale === "fa") continue;
    const [existing] = await db
      .select()
      .from(campaignTranslations)
      .where(
        and(
          eq(campaignTranslations.campaignId, campaignId),
          eq(campaignTranslations.locale, locale),
        ),
      )
      .limit(1);
    if (existing?.isManualLocked) {
      result.skippedLocked.push(locale);
      continue;
    }
    if (existing && existing.sourceHash === hash && existing.translationStatus !== "stale") {
      continue; // already up to date
    }
    const translated = await translator.translate(sourceContent, "fa", locale);
    if (existing) {
      await db
        .update(campaignTranslations)
        .set({
          title: translated.title,
          summary: translated.summary,
          descriptionHtml: translated.descriptionHtml,
          translationStatus: "machine",
          isManualLocked: false,
          sourceHash: hash,
        })
        .where(
          and(
            eq(campaignTranslations.campaignId, campaignId),
            eq(campaignTranslations.locale, locale),
          ),
        );
    } else {
      await db.insert(campaignTranslations).values({
        campaignId,
        locale,
        title: translated.title,
        summary: translated.summary,
        descriptionHtml: translated.descriptionHtml,
        translationStatus: "machine",
        isManualLocked: false,
        sourceHash: hash,
      });
    }
    result.translated.push(locale);
  }
  return result;
}
